// 离线缓存（分包版）：首屏只缓存核心文件快速打开，素材在后台分批预缓存，
// 进度通过 postMessage 报给页面（封面/家长设置显示「离线缓存 x%」，按字节计）。
// 素材下载优先走 jsDelivr 加速镜像（上游仓库固定 commit，逐字节一致），
// 超时/失败自动回退本站；缓存键始终是本站相对路径，离线命中不变。
// 核心缓存随版本更新，素材缓存跨版本保留：已下载素材不因升级重复下载，
// 旧版混合缓存里的素材在激活时迁移过来。localStorage 不受影响。
// __VERSION__ 由组装脚本按 package.json 版本盖章。
//
// 重要（v1.0.8 人物消失修复）：镜像响应是跨域 cors 类型且带 Vary 头，
// 原样存入缓存再原样回给同源图片请求，Safari 会拒绝（人物/立绘全不见）。
// 所以所有素材响应入库/返回前必须规范化：读出字节、校验大小、
// 重建为干净的同源响应（只留 Content-Type/Content-Length）。
// 旧版本已缓存的 cors/Vary 条目在预缓存和运行时请求时就地规范化自愈，
// 不清数据、不重复下载（字节校验不过的才删掉重下）。
const CORE_CACHE = 'nova-classmate-duel-core-__VERSION__';
const ASSET_CACHE = 'nova-classmate-duel-assets';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon.png', './assets.json'];
const MIRROR_HOSTS = ['https://cdn.jsdelivr.net', 'https://gcore.jsdelivr.net'];
const MIRROR_BASE = '/gh/HiJiQiMao/star-duel-classroom@5cbcd2bcd9bb691ea896672203aa4e92edbd1077/';
const MIME = { webp: 'image/webp', png: 'image/png', mp3: 'audio/mpeg', woff2: 'font/woff2' };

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
      const hit = await caches.match('./assets.json', { ignoreVary: true });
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

// 把任意来源的素材响应规范化为干净的同源响应；字节数与清单不符则抛错。
async function normalizeAsset(res, entry) {
  const buf = await res.arrayBuffer();
  if (entry && entry.size && buf.byteLength !== entry.size)
    throw Error('asset size mismatch ' + (entry.path || '') + ' ' + buf.byteLength + '!=' + entry.size);
  const ext = entry && entry.path ? entry.path.split('.').pop() : '';
  const type = MIME[ext] || (res.headers && res.headers.get('content-type')) || 'application/octet-stream';
  return new Response(buf, {
    status: 200,
    headers: {
      'Content-Type': type,
      'Content-Length': String(buf.byteLength),
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}

// 旧缓存条目是否需要规范化自愈（跨域 cors 类型或带 Vary 头）。
function needsNormalize(res) {
  return res.type === 'cors' || res.type === 'opaque' ||
    !!(res.headers && res.headers.get && res.headers.get('vary'));
}

// 单个素材：镜像节点依次尝试（超时按大小放宽），最后回退本站；返回已规范化。
async function fetchAsset(entry) {
  const timeout = Math.min(60000, 15000 + (entry.size || 0) / 100);
  if (entry.mirror) {
    for (const host of MIRROR_HOSTS) {
      try {
        const res = await fetchTimeout(host + MIRROR_BASE + entry.mirror, timeout);
        if (res.ok && sizeOk(res, entry.size)) return await normalizeAsset(res, entry);
      } catch {}
    }
  }
  const res = await fetchTimeout('./' + entry.path, Math.max(timeout, 30000));
  if (!res.ok) throw Error(res.status);
  return normalizeAsset(res, entry);
}

async function precacheAssets() {
  const files = await loadManifest();
  const cache = await caches.open(ASSET_CACHE);
  progress = { done: 0, total: files.reduce((n, f) => n + (f.size || 0), 0) };
  const missing = [];
  for (const entry of files) {
    const hit = await cache.match('./' + entry.path, { ignoreVary: true });
    if (hit && sizeOk(hit, entry.size)) {
      if (needsNormalize(hit)) {
        // 旧版本缓存的镜像响应就地规范化，字节对得上就不重复下载。
        try {
          await cache.put('./' + entry.path, await normalizeAsset(hit, entry));
          progress.done += entry.size || 0;
        } catch {
          await cache.delete('./' + entry.path);
          missing.push(entry);
        }
      } else progress.done += entry.size || 0;
    } else {
      if (hit) await cache.delete('./' + entry.path);
      missing.push(entry);
    }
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

// 把旧版缓存（核心+素材混合）里的素材规范化后迁到素材缓存，再删旧缓存。
// 某个旧缓存迁移失败时保留它不删，运行时 caches.match 还能找到并自愈。
async function migrateAndClean() {
  const keys = await caches.keys();
  const assetCache = await caches.open(ASSET_CACHE);
  const files = await loadManifest().catch(() => []);
  const byPath = new Map(files.map(f => [f.path, f]));
  for (const key of keys) {
    if (key === CORE_CACHE || key === ASSET_CACHE) continue;
    let migrated = true;
    try {
      const old = await caches.open(key);
      for (const req of await old.keys()) {
        const pathname = new URL(req.url).pathname;
        if (!pathname.includes('/assets/')) continue;
        if (await assetCache.match(req, { ignoreVary: true })) continue;
        const res = await old.match(req, { ignoreVary: true });
        if (!res) continue;
        const entry = byPath.get('assets/' + pathname.split('/assets/').pop());
        try {
          await assetCache.put(req, needsNormalize(res) || entry ? await normalizeAsset(res, entry) : res);
        } catch { migrated = false; }
      }
    } catch { migrated = false; }
    if (migrated) await caches.delete(key);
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
    caches.match(event.request, { ignoreSearch: true, ignoreVary: true }).then(async hit => {
      if (hit && isAsset && needsNormalize(hit)) {
        // 已缓存的镜像响应就地规范化自愈，修好后替换缓存条目。
        const files = await loadManifest();
        const entry = files.find(f => url.pathname.endsWith('/' + f.path));
        try {
          const fixed = await normalizeAsset(hit, entry);
          const copy = fixed.clone();
          caches.open(ASSET_CACHE).then(cache => cache.put(event.request, copy)).catch(() => {});
          return fixed;
        } catch {
          // 字节对不上说明缓存已损坏，删掉走下面重新下载。
          caches.open(ASSET_CACHE).then(cache => cache.delete(event.request)).catch(() => {});
          hit = null;
        }
      }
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
        if (event.request.mode === 'navigate') return caches.match('./index.html', { ignoreVary: true });
        throw err;
      }
    })
  );
});
