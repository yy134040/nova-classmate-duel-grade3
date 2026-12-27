// 离线缓存（分包版）：首屏只缓存核心文件快速打开，素材在后台分批预缓存，
// 进度通过 postMessage 报给页面（封面/家长设置显示「离线缓存 x%」）。
// __VERSION__ 由组装脚本按 package.json 版本盖章；版本变化清旧缓存。
// localStorage（名单/战绩/奖项）不受影响。
const CACHE = 'nova-classmate-duel-__VERSION__';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon.png', './assets.json'];

let precaching = null;
let progress = { done: 0, total: 0 };

async function broadcast() {
  const clients = await self.clients.matchAll({ includeUncontrolled: true });
  for (const client of clients) client.postMessage({ type: 'nova-cache', ...progress });
}

async function precacheAssets() {
  const cache = await caches.open(CACHE);
  let files = [];
  try {
    const res = await fetch('./assets.json', { cache: 'no-store' });
    if (res.ok) {
      await cache.put('./assets.json', res.clone());
      files = (await res.json()).files.map(f => './' + f.path);
    }
  } catch {}
  if (!files.length) {
    const hit = await cache.match('./assets.json');
    if (hit) { try { files = (await hit.json()).files.map(f => './' + f.path); } catch {} }
  }
  progress = { done: 0, total: files.length };
  const missing = [];
  for (const file of files) {
    if (await cache.match(file)) progress.done++;
    else missing.push(file);
  }
  await broadcast();
  // 分批并发下载，失败的轮次重试（断网时停下，下次打开/恢复联网再继续）。
  let queue = missing;
  for (let round = 0; round < 4 && queue.length; round++) {
    if (round) await new Promise(r => setTimeout(r, 2000 * round));
    const failed = [];
    let index = 0;
    const worker = async () => {
      while (index < queue.length) {
        const file = queue[index++];
        try {
          const res = await fetch(file);
          if (!res.ok) throw Error(res.status);
          await cache.put(file, res);
          progress.done++;
          if (progress.done % 5 === 0 || progress.done === progress.total) await broadcast();
        } catch { failed.push(file); }
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
    queue = failed;
  }
  await broadcast();
}

function ensurePrecache() {
  if (!precaching) precaching = precacheAssets().catch(() => {}).finally(() => { precaching = null; });
  return precaching;
}

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(CORE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
      .then(() => ensurePrecache())
  );
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'nova-precache') {
    event.waitUntil(ensurePrecache().then(broadcast));
    broadcast();
  }
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  // version.json 必须联网拿最新，绝不走缓存，否则查不到新版。
  if (url.pathname.endsWith('/version.json')) {
    event.respondWith(fetch(event.request));
    return;
  }
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then(hit => {
      if (hit) return hit;
      return fetch(event.request).then(res => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(cache => cache.put(event.request, copy));
        }
        return res;
      }).catch(err => {
        // 离线且未缓存：页面导航回退到已缓存的首屏，素材请求如实失败走游戏内兜底。
        if (event.request.mode === 'navigate') return caches.match('./index.html');
        throw err;
      });
    })
  );
});
