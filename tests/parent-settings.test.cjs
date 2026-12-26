'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const src = name => fs.readFileSync(path.join(__dirname, '../src', name), 'utf8');

function setup() {
  const act = {}, said = [];
  const slots = [0,1,2,3].map(() => ({filled:false, classList:{toggle(c,on){this._f=on}, add(){}, remove(){}}}));
  slots.forEach((s,i)=>{ s.classList.toggle=(c,on)=>{s.filled=on}; });
  const pinBox = {classList:{add(){},remove(){}}, querySelectorAll:()=>slots};
  const status = {textContent:'', innerHTML:''};
  let panelCall = null;
  const env = {
    act, console, setTimeout:(fn)=>{fn();return 0}, clearTimeout:()=>{},
    localStorage:{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},
    clean:v=>String(v??'').trim(), norm:v=>String(v??'').trim().toLowerCase(),
    esc:v=>String(v), shuffle:a=>a, clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),
    isSequence:()=>false, compound:()=>false, submitChoice:()=>{},
    icon:()=>'', btn:(a,label,cls,val)=>`<button data-do="${a}" data-v="${val||''}">${label}</button>`,
    panel:(title,body,foot,opts)=>{panelCall={title,body,foot,opts}},
    say:t=>said.push(t), dismiss:()=>{}, confirmBox:()=>{},
    $:sel=>sel==='#pinSlots'?pinBox:sel==='#updateStatus'?status:{},
    window:{__NOVA_VERSION__:'1.0.2'}, navigator:{onLine:true},
    fetch:async()=>({ok:true,json:async()=>({version:'1.0.2'})}),
    location:{reload:()=>{}},
  };
  vm.runInNewContext(src('classmate.js'), env);
  return {act, said, slots, status, env, panel:()=>panelCall};
}

test('reward wheel renamed, edit entry only in parent settings, hall entry deduped', () => {
  const modes = src('modes.js'), reward = src('reward.js'), mate = src('classmate.js'), results = src('results.js');
  for (const s of [modes, reward, results]) assert.doesNotMatch(s, /家长奖励转盘/);
  assert.match(modes, /'奖励转盘'/);
  assert.match(reward, /'奖励转盘'/);
  assert.match(results, /'奖励转盘'/);
  // 转盘内不再有编辑奖项入口
  assert.doesNotMatch(reward.split('act.editRewards')[0].split('openLuckyDraw').pop(), /editRewards/);
  // 家长设置里有编辑奖项（parent 来源）和检查更新
  assert.match(mate, /btn\('editRewards'.*'parent'\)/);
  assert.match(mate, /btn\('checkUpdate'/);
  // 编辑奖项/清空战报/开启新赛季与检查更新同为默认按钮样式（无 subtle 无框类）
  assert.doesNotMatch(mate, /btn\('(?:editRewards|clearReports|lbClear)'[^)]*'subtle'/);
  assert.match(mate, /btn\('editRewards',icon\('edit'\)\+'编辑奖项','','parent'\)/);
  assert.match(mate, /btn\('clearReports','清空战报记录'\)/);
  assert.match(mate, /btn\('lbClear','排行榜开启新赛季'\)/);
  // 大厅上边入口去掉，底下 dock 保留
  const header = modes.split('function hallHeader')[1].split('function backBtn')[0];
  assert.doesNotMatch(header, /parentSettings/);
  assert.match(modes.split('function dock')[1].split('act.classTools')[0], /item\('parentSettings','people','家长设置'\)/);
});

test('bank management and destructive actions live behind parent gate', () => {
  const modes = src('modes.js'), mate = src('classmate.js'), banks = src('banks.js');
  const history = src('history.js'), board = src('leaderboard.js');
  // dock 不再有题库入口
  assert.doesNotMatch(modes.split('function dock')[1].split('act.classTools')[0], /library/);
  // 家长设置里有题库管理/清空战报/开启新赛季
  for (const id of ['library','clearReports','lbClear']) assert.match(mate, new RegExp(`btn\\('${id}'`));
  // 战绩/排行榜公开面板不再有删数据按钮（纯查看保留）
  assert.doesNotMatch(history.split('act.clearReports')[0], /btn\('clearReports'/);
  assert.doesNotMatch(board.split('act.lbClear')[0], /btn\('lbClear'/);
  // 动作本身走密码门，离开题库重新上锁
  assert.match(banks, /parentGate\(open\)/);
  assert.match(banks, /parentLock\(\)/);
  assert.match(history, /parentGate\(run\)/);
  assert.match(board, /parentGate\(run\)/);
});

test('no automatic update popup; manual check only', async () => {
  const build = fs.readFileSync(path.join(__dirname, '../scripts/build.cjs'), 'utf8');
  assert.doesNotMatch(build, /visibilitychange|banner\(/);
  const a = setup();
  await a.act.checkUpdate();
  assert.equal(a.status.textContent, '已是最新版本');
  a.env.fetch = async () => ({ok:true, json:async()=>({version:'9.9.9'})});
  await a.act.checkUpdate();
  assert.match(a.status.innerHTML, /有新版本 9\.9\.9/);
  assert.match(a.status.innerHTML, /一键更新/);
  a.env.navigator.onLine = false;
  await a.act.checkUpdate();
  assert.match(a.status.textContent, /离线/);
});

test('parent PIN gate: slots show lines only, wrong clears, correct unlocks', () => {
  const a = setup();
  a.act.parentSettings();
  const body = a.panel().body;
  assert.equal((body.match(/pinSlot/g) || []).length >= 4, true);
  // 输入区不显示已输入数字：槽位是空的横线元素
  assert.doesNotMatch(body, /pinSlot[^>]*>\d/);
  // 输错：提示并清空
  for (const d of ['1','2','3','4']) a.act.parentPinKey(d);
  assert.ok(a.said.some(t => /密码不对/.test(t)));
  assert.equal(a.slots.filter(s=>s.filled).length, 0);
  // 删除键
  a.act.parentPinKey('4'); a.act.parentPinKey('del');
  assert.equal(a.slots.filter(s=>s.filled).length, 0);
  // 输对进入家长设置（标题含同学名单，且含编辑奖项/检查更新）
  for (const d of ['4','0','4','0']) a.act.parentPinKey(d);
  assert.match(a.panel().title, /家长设置/);
  assert.match(a.panel().body, /编辑奖项/);
  assert.match(a.panel().body, /检查更新/);
});

test('mode hall cards uniform in landscape, portrait grid unchanged', () => {
  const css = src('starlight.css');
  // 横屏（宽屏与手机矮横屏）均为 3 列 x 2 行等分，双星卡不再跨两列
  assert.equal((css.match(/grid-template-columns:repeat\(3,minmax\(0,1fr\)\);grid-template-rows:repeat\(2,minmax\(0,1fr\)\)/g) || []).length, 2);
  assert.doesNotMatch(css, /grid-column:span 2/);
  // 竖屏/窄屏保持原两列统一网格
  assert.match(css, /grid-template-columns:repeat\(2,minmax\(0,1fr\)\);grid-template-rows:repeat\(5,minmax\(0,1fr\)\)/);
});

test('startup password entry hidden, unlock flow retained', () => {
  const app = src('app.js');
  // passwordButton 不再渲染入口（对局设置/消消乐设置两处调用都拿到空串）
  const fn = app.split('function passwordButton()')[1].split('\n}')[0];
  assert.match(fn, /return '';/);
  assert.doesNotMatch(fn, /btn\(/);
  // 全源码无渲染启动密码按钮的地方
  for (const f of fs.readdirSync(path.join(__dirname, '../src')).filter(n=>n.endsWith('.js')))
    assert.doesNotMatch(src(f), /btn\('startupSettings'/, f);
  // 已开启设备的解锁流程保留（代码不删）
  assert.match(src('startup-screen.js'), /请输入启动密码/);
  assert.match(app, /act\.lockPage/);
});
