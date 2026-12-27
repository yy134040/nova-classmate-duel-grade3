'use strict';
// 分包版（Pages 部署）断言：首屏 index 体积上限、素材外置清单、SW 后台预缓存。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.join(__dirname, '..');

test('split build keeps first screen small and externalizes media', () => {
  execFileSync(process.execPath, ['scripts/build.cjs', '--preview'], { cwd: root, stdio: 'pipe' });
  const index = fs.readFileSync(path.join(root, 'dist/index.html'), 'utf8');
  const bytes = Buffer.byteLength(index);
  assert.ok(bytes < 6 * 1024 * 1024, 'index.html 应小于 6MB，实际 ' + bytes);
  assert.ok(!index.includes('data:image/webp;base64,'), '图片素材不应再内联');
  assert.ok(!index.includes('data:image/png;base64,'), 'PNG 素材不应再内联');
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'dist/assets.json'), 'utf8'));
  assert.equal(manifest.version, require(path.join(root, 'package.json')).version);
  assert.ok(manifest.files.length > 300, '素材文件数应 >300，实际 ' + manifest.files.length);
  for (const f of manifest.files) {
    const file = path.join(root, 'dist', f.path);
    assert.ok(fs.existsSync(file), '素材缺失 ' + f.path);
    assert.equal(fs.statSync(file).size, f.size, '素材大小不符 ' + f.path);
  }
  // 模板里只留相对路径引用
  const refs = [...index.matchAll(/<i id="art-[a-z0-9-]+">([^<]+)<\/i>/g)].map(m => m[1]);
  assert.ok(refs.length > 300);
  assert.ok(refs.every(r => r.startsWith('assets/')), '素材引用应为相对路径');
  // 焰尾/折光分层图、音乐、字体都在清单里
  for (const name of ['assets/duel.png', 'assets/music-skyward.mp3', 'assets/music-ignite.mp3', 'assets/title.woff2'])
    assert.ok(manifest.files.some(f => f.path === name), '清单缺 ' + name);
});

test('service worker precaches assets in background with progress', () => {
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  assert.match(sw, /assets\.json/);
  assert.match(sw, /nova-cache/);
  assert.match(sw, /nova-precache/);
  assert.match(sw, /version\.json/);
  const build = fs.readFileSync(path.join(root, 'scripts/build.cjs'), 'utf8');
  assert.match(build, /cacheStatus/);
});

test('asset manifest maps big assets to jsDelivr mirror, keeps all files', () => {
  execFileSync(process.execPath, ['scripts/build.cjs', '--preview'], { cwd: root, stdio: 'pipe' });
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'dist/assets.json'), 'utf8'));
  assert.equal(manifest.files.length, 421, '素材一个不少');
  const mirrored = manifest.files.filter(f => f.mirror);
  assert.equal(mirrored.length, 101, '101 个大素材走镜像');
  assert.ok(mirrored.every(f => /^src\//.test(f.mirror)));
  const mirrorBytes = mirrored.reduce((n, f) => n + f.size, 0);
  assert.ok(mirrorBytes > 40 * 1024 * 1024, '镜像覆盖绝大部分字节');
  // words/mandarin 源自上游 JSON 内嵌，无独立文件，走本站
  assert.ok(manifest.files.filter(f => /assets\/(words|mandarin)-/.test(f.path)).every(f => !f.mirror));
  const byPath = Object.fromEntries(manifest.files.map(f => [f.path, f.mirror]));
  assert.equal(byPath['assets/duel.png'], 'src/ring/duel.png');
  assert.equal(byPath['assets/portrait-0.webp'], 'src/art/sky.webp');
  assert.equal(byPath['assets/real-12.webp'], 'src/rigs-real/sheets/idle.webp');
  assert.equal(byPath['assets/music-ignite.mp3'], 'src/ignite.mp3');
});

test('service worker mirror-first with origin fallback and cache migration', async () => {
  const vm = require('node:vm');
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  assert.match(sw, /cdn\.jsdelivr\.net/);
  assert.match(sw, /gcore\.jsdelivr\.net/);
  assert.match(sw, /nova-classmate-duel-assets/);
  const classmate = fs.readFileSync(path.join(root, 'src/classmate.js'), 'utf8');
  assert.ok(!/caches\.delete/.test(classmate), '更新不应清素材缓存');

  const stores = new Map();
  const makeCache = () => {
    const map = new Map();
    return {
      map,
      async match(req) { const hit = map.get(typeof req === 'string' ? req : req.url); return hit && hit.clone ? hit.clone() : hit; },
      async put(req, res) { map.set(typeof req === 'string' ? req : req.url, res); },
      async delete(req) { return map.delete(typeof req === 'string' ? req : req.url); },
      async addAll() {},
      async keys() { return [...map.keys()].map(url => ({ url })); },
    };
  };
  const resp = (size, body, opts = {}) => ({
    ok: true, status: 200, type: opts.type || 'basic',
    headers: { get: k => k === 'content-length' ? String(size) : k === 'vary' ? (opts.vary || null) : k === 'content-type' ? (opts.contentType || null) : null },
    clone() { return resp(size, body, opts); },
    async json() { return body; },
    async arrayBuffer() { return new ArrayBuffer(opts.bodySize ?? size); },
  });
  // 旧版混合缓存里已有一份素材，激活时应迁移保留
  const old = makeCache();
  old.map.set('https://example.test/game/assets/duel.png', resp(10));
  stores.set('nova-classmate-duel-1.0.6', old);
  const listeners = {};
  const fetched = [];
  const messages = [];
  const sandbox = {
    console, URL, AbortController, setTimeout, clearTimeout, Promise, Response,
    fetch: async url => {
      fetched.push(String(url));
      if (String(url).includes('assets.json')) return resp(0, { files: [
        { path: 'assets/duel.png', size: 10, mirror: 'src/ring/duel.png' },
        { path: 'assets/words-0.mp3', size: 5 },
      ] });
      if (String(url).includes('jsdelivr')) throw Error('mirror down');
      return resp(String(url).includes('duel') ? 10 : 5);
    },
    caches: {
      async open(name) { if (!stores.has(name)) stores.set(name, makeCache()); return stores.get(name); },
      async match(req) {
        for (const c of stores.values()) { const hit = await c.match(req); if (hit) return hit; }
      },
      async keys() { return [...stores.keys()]; },
      async delete(name) { return stores.delete(name); },
    },
  };
  sandbox.self = {
    location: { origin: 'https://example.test' },
    clients: { matchAll: async () => [{ postMessage: m => messages.push(m) }], claim: async () => {} },
    skipWaiting: async () => {},
    addEventListener: (type, fn) => { listeners[type] = fn; },
  };
  vm.createContext(sandbox);
  vm.runInContext(sw, sandbox);
  let done;
  listeners.activate({ waitUntil: p => { done = p; } });
  await done;
  const assets = stores.get('nova-classmate-duel-assets');
  assert.ok(assets, '素材缓存应建立');
  assert.ok(assets.map.has('./assets/words-0.mp3'), '无镜像素材应回退本站下载');
  assert.ok([...assets.map.keys()].some(k => k.includes('assets/duel.png')), '已缓存素材应迁移保留');
  assert.ok(!stores.has('nova-classmate-duel-1.0.6'), '旧缓存迁移后删除');
  assert.ok(fetched.some(u => u.includes('cdn.jsdelivr.net')), '应先试镜像');
  const last = messages[messages.length - 1];
  assert.equal(last.done, last.total, '进度应到 100%');
  assert.equal(last.total, 15, '进度按字节计');
});

test('mirror cors responses are normalized and bad cached entries self-heal', async () => {
  // v1.0.8 回归：镜像响应是 cors 类型带 Vary，原样回给同源图片请求 Safari 拒绝，
  // 人物消失。SW 必须规范化后入库/返回，旧缓存坏条目就地自愈不重复下载。
  const vm = require('node:vm');
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const build = fs.readFileSync(path.join(root, 'scripts/build.cjs'), 'utf8');
  assert.match(build, /img-src[^;]*mirrorPolicy/, 'CSP img-src 应放行镜像');
  assert.match(build, /media-src[^;]*mirrorPolicy/, 'CSP media-src 应放行镜像');
  assert.match(build, /font-src[^;]*mirrorPolicy/, 'CSP font-src 应放行镜像');

  const stores = new Map();
  const makeCache = () => {
    const map = new Map();
    return {
      map,
      async match(req) { const key = typeof req === 'string' ? req : req.url; let hit = map.get(key); if (!hit) for (const [k, v] of map) if (key.endsWith(k.replace('./', '/'))) { hit = v; break; } return hit && hit.clone ? hit.clone() : hit; },
      async put(req, res) { map.set(typeof req === 'string' ? req : req.url, res); },
      async delete(req) { return map.delete(typeof req === 'string' ? req : req.url); },
      async addAll() {},
      async keys() { return [...map.keys()].map(url => ({ url })); },
    };
  };
  const resp = (size, body, opts = {}) => ({
    ok: true, status: 200, type: opts.type || 'basic',
    headers: { get: k => k === 'content-length' ? String(size) : k === 'vary' ? (opts.vary || null) : k === 'content-type' ? (opts.contentType || null) : null },
    clone() { return resp(size, body, opts); },
    async json() { return body; },
    async arrayBuffer() { return new ArrayBuffer(opts.bodySize ?? size); },
  });
  const manifest = { files: [
    { path: 'assets/portrait-1.webp', size: 10, mirror: 'src/art/nova00.webp' },
    { path: 'assets/fighter-0.webp', size: 8, mirror: 'src/rigs/nova01.webp' },
    { path: 'assets/real-0.webp', size: 12, mirror: 'src/rigs-real/sheets/iron.webp' },
  ] };
  // 旧版本缓存：portrait 是镜像 cors 响应（字节正确），fighter 字节已损坏
  const assetsCache = makeCache();
  assetsCache.map.set('./assets/portrait-1.webp', resp(10, null, { type: 'cors', vary: 'Accept-Encoding', contentType: 'image/webp' }));
  assetsCache.map.set('./assets/fighter-0.webp', resp(8, null, { type: 'cors', vary: 'Accept-Encoding', bodySize: 3 }));
  stores.set('nova-classmate-duel-assets', assetsCache);

  const listeners = {};
  const fetched = [];
  const sandbox = {
    console, URL, AbortController, setTimeout, clearTimeout, Promise, Response,
    fetch: async url => {
      fetched.push(String(url));
      if (String(url).includes('assets.json')) return resp(0, manifest);
      if (String(url).includes('nova00')) throw Error('不应重复下载已缓存的 portrait');
      if (String(url).includes('jsdelivr'))
        return resp(String(url).includes('iron') ? 12 : 8, null, { type: 'cors', vary: 'Accept-Encoding', contentType: 'image/webp' });
      throw Error('unexpected fetch ' + url);
    },
    caches: {
      async open(name) { if (!stores.has(name)) stores.set(name, makeCache()); return stores.get(name); },
      async match(req) {
        for (const c of stores.values()) { const hit = await c.match(req); if (hit) return hit; }
      },
      async keys() { return [...stores.keys()]; },
      async delete(name) { return stores.delete(name); },
    },
  };
  sandbox.self = {
    location: { origin: 'https://example.test' },
    clients: { matchAll: async () => [{ postMessage: () => {} }], claim: async () => {} },
    skipWaiting: async () => {},
    addEventListener: (type, fn) => { listeners[type] = fn; },
  };
  vm.createContext(sandbox);
  vm.runInContext(sw, sandbox);
  let done;
  listeners.activate({ waitUntil: p => { done = p; } });
  await done;

  const portrait = assetsCache.map.get('./assets/portrait-1.webp');
  assert.ok(portrait, 'portrait 应保留在缓存');
  assert.notEqual(portrait.type, 'cors', 'portrait 应已规范化为同源响应');
  assert.equal(portrait.headers.get('vary'), null, '规范化后不应带 Vary');
  assert.equal(portrait.headers.get('content-type'), 'image/webp');
  assert.equal(portrait.headers.get('content-length'), '10');
  const fighter = assetsCache.map.get('./assets/fighter-0.webp');
  assert.ok(fighter && fighter.type !== 'cors', '损坏的 fighter 应删掉重下并规范化');
  assert.equal(fighter.headers.get('content-length'), '8');
  const real = assetsCache.map.get('./assets/real-0.webp');
  assert.ok(real && real.type !== 'cors', '镜像下载的 real 图集应规范化入库');

  // 运行时图片请求（同源 assets 路径）拿到的必须是规范化响应
  let responded;
  listeners.fetch({
    request: { url: 'https://example.test/game/assets/portrait-1.webp', method: 'GET', mode: 'no-cors' },
    respondWith: p => { responded = p; },
  });
  const imgRes = await responded;
  assert.notEqual(imgRes.type, 'cors', '图片请求不能拿到 cors 类型响应');
  assert.equal((await imgRes.arrayBuffer()).byteLength, 10);
});
