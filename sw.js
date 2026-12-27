// 离线缓存（分包版）：首屏只缓存核心文件快速打开，素材在后台分批预缓存，
// 进度通过 postMessage 报给页面（封面/家长设置显示「离线缓存 x%」，按字节计）。
// 素材下载优先走 jsDelivr 加速镜像（上游仓库固定 commit，逐字节一致），
// 超时/失败自动回退本站；缓存键始终是本站相对路径，离线命中不变。
// 核心缓存随版本更新，素材缓存跨版本保留：已下载素材不因升级重复下载，
// 旧版混合缓存里的素材在激活时迁移过来。localStorage 不受影响。
// __VERSION__ 由组装脚本按 package.json 版本盖章。
const CORE_CACHE = 'nova-classmate-duel-core-__VERSION__';
const ASSET_CACHE = 'nova-classmate-duel-assets';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon.png', './assets.json'];
const MIRROR_HOSTS = ['https://cdn.jsdelivr.net', 'https://gcore.jsdelivr.net'];
const MIRROR_BASE = '/gh/HiJiQiMao/star-duel-classroom@5cbcd2bcd9bb691ea896672203aa4e92edbd1077/';

let precaching = null;
let progress = { done: 0, total: 0 };
let manifestPromise = null;

async function broadcast() {
  const clients = await self.clients.matchAll({ includeUncontrolled: true });
  for (const client of clients) client.postMessage({ type: 'nova-cache', ...progress });
}

function loadManifest() {
  if (!manifestPromise) {
    manifestPromise = (async () => {
      try {
        const res = await fetch('./assets.json', { cache: 'no-store' });
        if (res.ok) {
          const cache = await caches.open(CORE_CACHE);
          await cache.put('./assets.json', res.clone());
          return (await res.json()).files;
        }
      } catch {}
      const hit = await caches.match('./assets.json');
      if (hit) { try { return (await hit.json()).files; } catch {} }
      return [];
    })();
  }
  return manifestPromise;
}

function fetchTimeout(url, ms) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  return fetch(url, { signal: ctrl.signal }).finally(() => clearTimeout(timer));
}

function sizeOk(res, size) {
  const len = res.headers && res.headers.get('content-length');
  return !len || !size || +len === size;
}

// 单个素材：镜像节点依次尝试（超时按大小放宽），最后回退本站。
async function fetchAsset(entry) {
  const timeout = Math.min(60000, 15000 + (entry.size || 0) / 100);
  if (entry.mirror) {
    for (const host of MIRROR_HOSTS) {
      try {
        const res = await fetchTimeout(host + MIRROR_BASE + entry.mirror, timeout);
        if (res.ok && sizeOk(res, entry.size)) return res;
      } catch {}
    }
  }
  const res = await fetchTimeout('./' + entry.path, Math.max(timeout, 30000));
  if (!res.ok) throw Error(res.status);
  return res;
}

async function precacheAssets() {
  const files = await loadManifest();
  const cache = await caches.open(ASSET_CACHE);
  progress = { done: 0, total: files.reduce((n, f) => n + (f.size || 0), 0) };
  const missing = [];
  for (const entry of files) {
    const hit = await cache.match('./' + entry.path);
    if (hit && sizeOk(hit, entry.size)) progress.done += entry.size || 0;
    else missing.push(entry);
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
        const entry = queue[index++];
        try {
          const res = await fetchAsset(entry);
          await cache.put('./' + entry.path, res);
          progress.done += entry.size || 0;
          await broadcast();
        } catch { failed.push(entry); }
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

// 把旧版缓存（核心+素材混合）里的素材迁到素材缓存，再删旧缓存。
async function migrateAndClean() {
  const keys = await caches.keys();
  const assetCache = await caches.open(ASSET_CACHE);
  for (const key of keys) {
    if (key === CORE_CACHE || key === ASSET_CACHE) continue;
    try {
      const old = await caches.open(key);
      for (const req of await old.keys()) {
        if (!new URL(req.url).pathname.includes('/assets/')) continue;
        if (await assetCache.match(req)) continue;
        const res = await old.match(req);
        if (res) await assetCache.put(req, res);
      }
    } catch {}
    await caches.delete(key);
  }
}

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CORE_CACHE)
      .then(cache => cache.addAll(CORE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    migrateAndClean()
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
  const isAsset = url.pathname.includes('/assets/');
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then(async hit => {
      if (hit) return hit;
      try {
        let res;
        if (isAsset) {
          const files = await loadManifest();
          const entry = files.find(f => url.pathname.endsWith('/' + f.path)) || { path: url.pathname.split('/').slice(-2).join('/') };
          res = await fetchAsset(entry);
        } else {
          res = await fetch(event.request);
        }
        if (res.ok) {
          const copy = res.clone();
          caches.open(isAsset ? ASSET_CACHE : CORE_CACHE).then(cache => cache.put(event.request, copy));
        }
        return res;
      } catch (err) {
        // 离线且未缓存：页面导航回退到已缓存的首屏，素材请求如实失败走游戏内兜底。
        if (event.request.mode === 'navigate') return caches.match('./index.html');
        throw err;
      }
    })
  );
});
