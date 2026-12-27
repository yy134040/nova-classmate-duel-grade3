'use strict';
// v1.0.9 回滚断言：恢复分包瘦身之前的单文件版（素材内联、无镜像、无分包缓存），
// 新 SW 清理分包/镜像时代旧缓存并离线缓存单文件。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.join(__dirname, '..');

test('rollback build is single-file with inline media and no mirror', () => {
  execFileSync(process.execPath, ['scripts/build.cjs', '--preview'], { cwd: root, stdio: 'pipe' });
  const index = fs.readFileSync(path.join(root, 'dist/index.html'), 'utf8');
  const bytes = Buffer.byteLength(index);
  assert.ok(bytes > 50 * 1024 * 1024, '单文件 index.html 应约64MB，实际 ' + bytes);
  assert.ok(index.includes('data:image/webp;base64,'), '图片素材应内联');
  assert.ok(index.includes('data:image/png;base64,'), 'PNG 素材应内联');
  assert.ok(!index.includes('jsdelivr'), '不应再有加速镜像');
  const refs = [...index.matchAll(/<i id="art-[a-z0-9-]+">([^<]+)<\/i>/g)].map(m => m[1]);
  assert.ok(refs.length > 300);
  assert.ok(refs.every(r => !r.startsWith('assets/')), '素材引用不应是分包相对路径');
  const build = fs.readFileSync(path.join(root, 'scripts/build.cjs'), 'utf8');
  assert.ok(!build.includes('splitAssets'), '构建不应再分包');
  assert.match(build, /cacheStatus/, '保留离线缓存进度显示');
});

test('service worker cleans split/mirror caches and caches single file', async () => {
  const vm = require('node:vm');
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  assert.ok(!sw.includes('jsdelivr'), 'SW 不应再走镜像');
  assert.ok(!sw.includes('assets.json'), 'SW 不应再读分包清单');
  assert.match(sw, /nova-cache/);
  assert.match(sw, /version\.json/);
  const classmate = fs.readFileSync(path.join(root, 'src/classmate.js'), 'utf8');
  assert.match(classmate, /caches\.delete/, '更新应清缓存');

  const stores = new Map();
  const makeCache = () => {
    const map = new Map();
    return {
      map,
      async match(req) { const hit = map.get(typeof req === 'string' ? req : req.url); return hit && hit.clone ? hit.clone() : hit; },
      async put(req, res) { map.set(typeof req === 'string' ? req : req.url, res); },
      async delete(req) { return map.delete(typeof req === 'string' ? req : req.url); },
      async keys() { return [...map.keys()].map(url => ({ url })); },
    };
  };
  // 分包/镜像时代的旧缓存：素材缓存 + 旧核心缓存，激活时应全部清掉
  const oldAssets = makeCache();
  oldAssets.map.set('./assets/portrait-1.webp', new Response('x'));
  stores.set('nova-classmate-duel-assets', oldAssets);
  const oldCore = makeCache();
  oldCore.map.set('./index.html', new Response('old'));
  stores.set('nova-classmate-duel-core-1.0.7', oldCore);

  const listeners = {};
  const messages = [];
  const sandbox = {
    console, URL, setTimeout, clearTimeout, Promise, Response, Uint8Array,
    fetch: async url => new Response('x'.repeat(String(url).includes('index') ? 100 : 4), {
      status: 200,
      headers: { 'Content-Length': String(String(url).includes('index') ? 100 : 4) },
    }),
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
  vm.runInContext(sw.replaceAll('__VERSION__', '1.0.9'), sandbox);
  let done;
  listeners.activate({ waitUntil: p => { done = p; } });
  await done;

  assert.ok(!stores.has('nova-classmate-duel-assets'), '分包素材缓存应清掉');
  assert.ok(!stores.has('nova-classmate-duel-core-1.0.7'), '旧核心缓存应清掉');
  const core = stores.get('nova-classmate-duel-core-1.0.9');
  assert.ok(core, '新核心缓存应建立');
  assert.ok(core.map.has('./index.html'), '单文件 index.html 应离线缓存');
  const last = messages[messages.length - 1];
  assert.equal(last.done, last.total, '缓存进度应到 100%');
  assert.equal(last.total, 100, '进度按 index 字节计');

  // 离线导航回退到已缓存单文件
  sandbox.fetch = async () => { throw Error('offline'); };
  let responded;
  listeners.fetch({
    request: { url: 'https://example.test/game/', method: 'GET', mode: 'navigate' },
    respondWith: p => { responded = p; },
  });
  const nav = await responded;
  assert.ok(nav, '离线导航应回退缓存');
});
