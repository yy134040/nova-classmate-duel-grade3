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
