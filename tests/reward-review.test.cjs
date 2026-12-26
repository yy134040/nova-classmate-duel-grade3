'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const read = name => fs.readFileSync(path.join(__dirname, '../src', name + '.js'), 'utf8');
const code = ['mode-info', 'leaderboard', 'draw', 'boss-lobby', 'reward'].map(read).join('\n');
const idle = () => {};

function setup(lastReport = null) {
  const S = {
    classes: [{id:'a',label:'一班',people:['甲']}, {id:'b',label:'二班',people:['乙','丙']}],
    lastClass: 'b', groups: [
      {id:'r',name:'红队',members:['小红','小明'],played:[]},
      {id:'b',name:'蓝队',members:['小蓝','小白'],played:[]}
    ]
  };
  const act = {}, timers = new Map(), modal = {querySelectorAll:() => []};
  let nodes, seq = 0;
  function $(selector) {
    return nodes[selector] ??= {value:'',style:{},textContent:'',hidden:false,offsetTop:0,offsetHeight:10,clientHeight:100,scrollTop:0,scrollIntoView:idle,classList:{add:idle,remove:idle}};
  }
  function panel(title, body, footer, options) {
    nodes = {};
    Object.assign(modal, {open:true, body, close:options.close});
  }
  const env = {
    $$:()=>[],
    S, act, lastReport, modal, $, panel, screen:'modes',
    clean:v=>String(v??'').trim(), norm:v=>String(v??'').trim().normalize('NFKC').toLowerCase(), esc:v=>String(v).replaceAll('<','&lt;'),
    idxList:n=>Array.from({length:n},(_,i)=>i),
    mateSelfName:()=>'小朋友',btn:(a,label)=>label||'', ib:()=>'', icon:()=>'', say:idle, play:idle, victoryShower:idle, lowFX:()=>false,
    save:()=>!modal.full, dismiss:()=>{modal.open=false},
    setTimeout:fn=>{timers.set(++seq, fn);return seq}, clearTimeout:id=>timers.delete(id),
    Math:Object.assign(Object.create(Math),{random:()=>.9999})
  };
  const api = vm.runInNewContext(code + '\n({state:luckyState,luckyCandidates,numberRange,saveNumberRange,rollData})', env);
  const choose = (selector,value) => $(selector).onchange({target:{value}});
  return {...env,...api,choose,finish:()=>timers.get(api.state.timer)(),timers};
}

test('Parent reward wheel defaults to family prizes and fixed child target',()=>{
  const a=setup();
  a.act.luckyHub();
  assert.equal(a.state.source,'child');
  assert.equal(a.state.target,'小朋友');
  assert.equal(a.luckyCandidates().join(),'小朋友');
  assert.match(a.modal.body,/多读一本绘本/);
  assert.match(a.modal.body,/神秘大奖/);
  assert.doesNotMatch(a.modal.body,/学号|班级/);
});
test('Parent wheel spins and awards a prize to the child',()=>{
  const a=setup();
  a.act.drawReward();
  a.act.spinLuckyWheel();
  assert.equal(a.state.spinning,true);
  a.finish();
  assert.equal(a.state.spinning,false);
  assert.equal(a.state.award.who,'小朋友');
  assert.ok(a.state.award.prize);
});
test('Old classroom defaults migrate, parent edits persist in S.rewards',()=>{
  const a=setup();
  a.S.rewards={win:['星穹积分 +10 分','免写一次小作业 / 抄写券','老师小印章 / 贴纸兑换券','小零食 / 神秘小礼物','优先选座权一次','点一首课间音乐特权'],lose:['x']};
  a.act.luckyHub();
  assert.match(a.modal.body,/亲子游戏 30 分钟/);
  a.act.editRewards();
  a.$('#rwWinText').value='去公园玩\n选一本书';
  a.$('#rwLoseText').value='唱一首歌';
  a.act.saveRewards();
  assert.equal(a.S.rewards.win.join(),'去公园玩,选一本书');
});
