// 家长本地名单 + AI 同学（三年级单人版新增模块）。
// 名单只存在这台设备的 localStorage 独立键里，不进游戏存档 S，
// 因此导出课件/战报不会带出名单，版本更新清缓存也不会清掉它。
// 未导入名单时游戏照常可玩，AI 用默认称呼「星核守卫」。
const mateStoreKey='novaClassmate.roster.v1';
let mateCache=null,aiMate=null;
function mateData(){
 if(mateCache)return mateCache;
 let data={students:[],bag:[],last:''};
 try{
  const raw=JSON.parse(localStorage.getItem(mateStoreKey));
  if(raw&&Array.isArray(raw.students))data={students:raw.students.filter(s=>s&&clean(s.name)),bag:Array.isArray(raw.bag)?raw.bag:[],last:raw.last||''};
 }catch{}
 return mateCache=data;
}
function mateSave(){
 try{localStorage.setItem(mateStoreKey,JSON.stringify(mateCache));return true}catch{return false}
}
function mateSelf(){return mateData().students.find(s=>s.self)||null}
function mateSelfName(){return mateSelf()?.name||''}
function matePool(){return mateData().students.filter(s=>!s.self)}
// 每位同学按姓名哈希固定配 30 位英雄之一，不绑定个人强弱。
function mateHeroId(name){
 let h=2166136261;
 for(const ch of String(name)){h^=ch.codePointAt(0);h=Math.imul(h,16777619)}
 return 'nova'+String((h>>>0)%30).padStart(2,'0');
}
// 从同学池不重复抽取，抽完一轮再洗牌；进度存 localStorage。
function drawMate(){
 const pool=matePool();
 if(!pool.length)return {name:'星核守卫',hero:'nova23',fallback:true};
 const data=mateData(),valid=new Set(pool.map(s=>s.name));
 data.bag=data.bag.filter(n=>valid.has(n));
 if(!data.bag.length)data.bag=shuffle(pool.map(s=>s.name));
 let name=data.bag.pop();
 if(name===data.last&&data.bag.length){const other=data.bag.pop();data.bag.push(name);name=other}
 data.last=name;mateSave();
 return {name,hero:mateHeroId(name)};
}
function isAIMode(id){return ['solo','classic','rush','tug','duo'].includes(id)}
function aiSide(i){return i===1&&isAIMode(mode)}
function ensureMate(){
 if(!isAIMode(mode))return aiMate;
 if(!aiMate||aiMate.mode!==mode)aiMate={...drawMate(),mode};
 return aiMate;
}
function mateLabel(i){
 if(i===1)return aiMate?.name||'星核守卫';
 return mateSelfName()||'我';
}
function aiAccuracy(id){return {solo:.65,classic:.65,rush:.60,tug:.65,duo:.70}[id]||.65}
function aiDelay(q,id){
 const len=String(q.prompt||'').length+(q.options||[]).reduce((n,v)=>n+String(v).length,0)/2;
 let base=len<=14?2600:len<=35?3800:len<=80?5200:len<=160?7000:8500;
 if(q.kind==='数字填空')base-=600;
 if(q.kind==='多选题'||isSequence(q.kind))base+=1200;
 if(id==='rush')base*=.85;
 return clamp(base+Math.random()*1800,2400,10000);
}
// 复用现有 act.respond / submitChoice 作答路径；暂停或弹窗时顺延，不丢题。
function scheduleClassmateAI(g,p){
 if(!g||p?.i!==1||!isAIMode(g.mode)||g.state!=='play')return;
 if(g.mode!=='duo'&&p.until!==null)return;
 const q=p.questions[p.log.length];
 if(!q)return;
 clearTimeout(soloTimer);
 const stamp=p.stamp;
 const fire=()=>{
  soloTimer=0;
  if(game!==g||p.stamp!==stamp)return;
  if(g.state==='paused'||modal.open){soloTimer=setTimeout(fire,700);return}
  if(g.state!=='play'||g.phase!=='answer')return;
  const hit=Math.random()<aiAccuracy(g.mode);
  if(compound(q))return submitChoice(1,-1,stamp,soloCompoundAnswer(q,hit));
  const answer=q.options.findIndex(x=>x===q.answer);
  let pick=answer;
  if(!hit){
   const wrong=q.options.map((_,i)=>i).filter(i=>i!==answer);
   pick=wrong.length?wrong[Math.floor(Math.random()*wrong.length)]:answer;
  }
  act.respond(`1:${pick}:${stamp}`);
 };
 soloTimer=setTimeout(fire,aiDelay(q,g.mode));
}
// ---- 家长设置：本地导入名单 ----
function mateValidate(list){
 if(!Array.isArray(list)||list.length<2||list.length>200)throw Error('名单需要 2 至 200 人');
 const students=list.map((s,i)=>{
  const name=clean(typeof s==='string'?s:s?.name);
  if(!name||name.length>12)throw Error(`第 ${i+1} 个姓名为空或超过 12 个字符`);
  return {no:s?.no??i+1,name,self:!!s?.self};
 });
 if(new Set(students.map(s=>norm(s.name))).size!==students.length)throw Error('名单里有重名，请加学号区分后重新导入');
 if(students.filter(s=>s.self).length>1)throw Error('名单里标记了多个本人（self），请只保留一个');
 return students;
}
function mateImport(students){
 mateCache={students,bag:[],last:''};
 aiMate=null;
 if(!mateSave())throw Error('本机存储空间不足，名单未能保存');
}
function mateParseText(text){
 const rows=String(text||'').split(/\r?\n/).map(line=>{
  let s=line.trim();
  if(!s)return null;
  let self=false;
  if(/^[*＊]/.test(s)){self=true;s=s.slice(1).trim()}
  s=s.replace(/^\d+\s*[.、:：)）]\s*/,'');
  const name=clean(s.split(/[\t,，;；]/).pop());
  return name?{name,self}:null;
 }).filter(Boolean);
 return mateValidate(rows);
}
function cacheStatusText(){
 const st=window.__novaCache;
 if(!st||!st.total)return '';
 return st.done>=st.total?'离线缓存完成，可断网玩':'离线缓存中 '+Math.floor(st.done*100/st.total)+'%（联网等待即可，先玩也行）';
}
function parentSettings(){
 const data=mateData(),self=mateSelf();
 const status=data.students.length
  ?`已导入 <b>${data.students.length}</b> 人${self?`，本人是 <b>${esc(self.name)}</b>，其余 ${data.students.length-1} 位同学会轮流当 AI 对手/队友`:'，<b>还没指定本人</b>，请在下方点选'}。`
  :'还没有导入名单。导入后，对手和队友会是班里的同学；不导入也能玩，AI 用默认称呼。';
 const pick=self||!data.students.length?'':`<p class="note">点选本人（孩子自己）：</p><div class="studentGrid lineGrid">${data.students.map((s,i)=>btn('matePickSelf',esc(s.name),'studentChoice',i)).join('')}</div>`;
 panel(icon('people')+'家长设置 · 同学名单',
  `<p class="note">${status}</p>
   <p class="note">名单只保存在这台设备里，不上传、不进游戏文件；更新版本也不会清掉。每台设备（iPad / 手机）各导入一次。</p>
   <div class="row">${btn('mateImportFile',icon('upload')+'选文件导入 JSON','primary')}<input type="file" id="mateFile" hidden accept=".json,application/json"></div>
   <p class="note">文件格式：{"students":[{"no":1,"name":"姓名","self":true}, …]}，self 标记本人。</p>
   <label>或粘贴名单（每行一个名字，本人那行以 * 开头；不标 * 也可以，导入后点选本人）
   <textarea id="mateText" rows="7" placeholder="*本人的名字&#10;同学甲&#10;同学乙"></textarea></label>
   <div class="row">${btn('matePasteImport',icon('check')+'导入粘贴的名单')}</div>
   ${pick}
   <div class="row">${btn('editRewards',icon('edit')+'编辑奖项','','parent')}</div>
   <div class="row">${btn('library',icon('book')+'题库管理')}${btn('clearReports','清空战报记录')}${btn('lbClear','排行榜开启新赛季')}</div>
   <p class="note">题库、战报清空、排行榜重置都在这里操作，孩子在外面进不去。</p>
   <p class="note">当前版本 ${esc(window.__NOVA_VERSION__||'')}。<span id="cacheStatus">${esc(cacheStatusText())}</span></p>
   <div class="row">${btn('checkUpdate',icon('spark')+'检查更新')}<span id="updateStatus" class="note"></span></div>`,
  (data.students.length?btn('mateClear','清除名单','bad'):'')+'<i class="fill"></i>'+btn('close','关闭','primary'),
  {size:'wide',close:()=>{parentUnlocked=false;dismiss()}});
 const file=$('#mateFile');
 file.onchange=async()=>{
  const f=file.files[0];file.value='';
  if(!f)return;
  try{
   const parsed=JSON.parse(await f.text());
   mateImport(mateValidate(Array.isArray(parsed)?parsed:parsed.students));
   parentSettings();say('名单已导入，共 '+mateData().students.length+' 人');
  }catch(e){say('导入失败：'+e.message,4500)}
 };
}
// ---- 家长密码门：防孩子误入（非真安全）。输入只显示横线，绝不显示数字。 ----
let parentUnlocked=false,parentPin='',parentPending=null;
function parentGate(after){if(parentUnlocked)return after();parentPending=after;parentPinPanel()}
function parentLock(){parentUnlocked=false;parentPending=null}
const PARENT_PIN='4040';
function parentPinPanel(){
 parentPin='';
 const slots=[0,1,2,3].map(i=>`<i class="pinSlot" data-i="${i}"></i>`).join('');
 const keys=['1','2','3','4','5','6','7','8','9','cancel','0','del'].map(k=>
  k==='cancel'?btn('close','取消','pinKey'):btn('parentPinKey',k==='del'?'删除':k,'pinKey',k)).join('');
 panel(icon('people')+'家长设置',
  `<p class="note pinNote">请输入家长密码</p><div class="pinSlots" id="pinSlots" aria-label="密码输入">${slots}</div><div class="pinPad">${keys}</div>`,
  '',{size:'small'});
}
function parentPinRender(){
 const box=$('#pinSlots');if(!box)return;
 box.querySelectorAll('.pinSlot').forEach((el,i)=>el.classList.toggle('filled',i<parentPin.length));
}
act.parentPinKey=v=>{
 if(v==='del'){parentPin=parentPin.slice(0,-1);parentPinRender();return}
 if(!/^\d$/.test(v)||parentPin.length>=4)return;
 parentPin+=v;parentPinRender();
 if(parentPin.length<4)return;
 if(parentPin===PARENT_PIN){parentUnlocked=true;parentPin='';const after=parentPending;parentPending=null;(after||parentSettings)();return}
 const box=$('#pinSlots');
 box?.classList.add('pinShake');
 say('密码不对，再试一次');
 setTimeout(()=>{parentPin='';box?.classList.remove('pinShake');parentPinRender()},500);
};
act.parentSettings=()=>parentGate(parentSettings);
// ---- 手动检查更新（家长设置内触发，首页不自动弹） ----
act.checkUpdate=async()=>{
 const status=$('#updateStatus');
 const set=t=>{if(status)status.textContent=t};
 if(!navigator.onLine)return set('当前离线，无法检查更新');
 set('正在检查…');
 try{
  const r=await fetch('version.json?t='+Date.now(),{cache:'no-store'});
  if(!r.ok)throw Error(r.status);
  const v=await r.json();
  if(v&&v.version&&v.version!==window.__NOVA_VERSION__){
   status.innerHTML='有新版本 '+esc(v.version)+' '+btn('doUpdate','一键更新','primary');
  }else set('已是最新版本');
 }catch{set('检查失败，请确认联网后重试')}
};
act.doUpdate=async()=>{
 say('更新中…');
 // 单文件版更新：清掉全部缓存（含分包/镜像时代的素材缓存）并注销旧 SW，
 // 刷新后下载新版单文件并重新离线缓存；localStorage 名单/战绩/奖项不丢。
 const jobs=[];
 if(window.caches)jobs.push(caches.keys().then(keys=>Promise.all(keys.map(k=>caches.delete(k)))));
 if('serviceWorker' in navigator)jobs.push(navigator.serviceWorker.getRegistrations().then(rs=>Promise.all(rs.map(r=>r.unregister()))));
 await Promise.allSettled(jobs);
 location.reload();
};
act.mateImportFile=()=>$('#mateFile')?.click();
act.matePasteImport=()=>{
 try{
  mateImport(mateParseText($('#mateText').value));
  parentSettings();say('名单已导入，共 '+mateData().students.length+' 人');
 }catch(e){say('导入失败：'+e.message,4500)}
};
act.matePickSelf=v=>{
 const data=mateData(),s=data.students[+v];
 if(!s)return;
 data.students.forEach(x=>x.self=x===s);
 data.bag=[];aiMate=null;mateSave();
 parentSettings();say('本人已设为 '+s.name);
};
act.mateClear=()=>confirmBox('清除名单','<p>清除后 AI 同学恢复默认称呼，战绩不受影响。</p>','确认清除',()=>{
 mateCache={students:[],bag:[],last:''};aiMate=null;
 try{localStorage.removeItem(mateStoreKey)}catch{}
 parentSettings();say('名单已清除');
},parentSettings,'bad');
