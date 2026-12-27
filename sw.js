// 离线缓存（单文件版，v1.0.9 回滚）：游戏回到单个 index.html（素材内联，
// 约 64MB），不再分包、不再走加速镜像。激活时清掉分包/镜像时代的全部旧缓存
// （含素材缓存），只保留本版核心缓存；核心文件后台缓存并报进度
// （封面/家长设置显示「离线缓存 x%」）。localStorage 名单/战绩/奖项不受影响。
// __VERSION__ 由组装脚本按 package.json 版本盖章。
const CORE_CACHE = 'nova-classmate-duel-core-__VERSION__';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon.png'];

let precaching = null;
let progress = { done: 0, total: 0 };

async function broadcast() {
  const clients = await self.clients.matchAll({ includeUncontrolled: true });
  for (const client of clients) client.postMessage({ type: 'nova-cache', ...progress });
}

// 下载单个核心文件并存入缓存；index.html 很大，按流式读取报字节进度。
async function cacheCoreFile(cache, path) {
  const res = await fetch(path, { cache: 'no-store' });
  if (!res.ok) throw Error(res.status);
  const total = +(res.headers.get('content-length') || 0);
  if (path.endsWith('index.html') && total) progress.total = total;
  if (res.body && res.body.getReader && path.endsWith('index.html')) {
    const reader = res.body.getReader();
    const chunks = [];
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.byteLength;
      progress.done = received;
      await broadcast();
    }
    const buf = new Uint8Array(received);
    let offset = 0;
    for (const chunk of chunks) { buf.set(chunk, offset); offset += chunk.byteLength; }
    await cache.put(path, new Response(buf, {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': String(received) },
    }));
    progress.done = progress.total || received;
  } else {
    await cache.put(path, res);
  }
}

async function precacheCore() {
  const cache = await caches.open(CORE_CACHE);
  const hit = await cache.match('./index.html', { ignoreVary: true });
  if (hit) {
    const len = +(hit.headers.get('content-length') || 0);
    progress = { done: len || 1, total: len || 1 };
    await broadcast();
    return;
  }
  progress = { done: 0, total: 0 };
  await broadcast();
  for (const path of CORE) {
    try { await cacheCoreFile(cache, path); } catch {}
  }
  await broadcast();
}

function ensurePrecache() {
  if (!precaching) precaching = precacheCore().catch(() => {}).finally(() => { precaching = null; });
  return precaching;
}

// 清掉分包/镜像时代的全部旧缓存（素材缓存、旧核心缓存），只留本版核心缓存。
async function cleanOldCaches() {
  const keys = await caches.keys();
  await Promise.all(keys.filter(k => k !== CORE_CACHE).map(k => caches.delete(k)));
}

self.addEventListener('install', event => {
  // 不阻塞安装等 64MB 下载，先接管页面，后台再缓存单文件。
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', event => {
  event.waitUntil(
    cleanOldCaches()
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
    caches.match(event.request, { ignoreSearch: true, ignoreVary: true }).then(async hit => {
      if (hit) return hit;
      try {
        const res = await fetch(event.request);
        if (res.ok && CORE.some(p => url.pathname.endsWith(p.replace('./', '/')) || url.pathname.endsWith('/'))) {
          const copy = res.clone();
          caches.open(CORE_CACHE).then(cache => cache.put(event.request, copy)).catch(() => {});
        }
        return res;
      } catch (err) {
        if (event.request.mode === 'navigate') {
          const cached = await caches.match('./index.html', { ignoreVary: true });
          if (cached) return cached;
        }
        throw err;
      }
    })
  );
});
