const distinctPick=()=>!usesSeats()&&mode!=='boss'&&mode!=='bomb'&&!isAIMode(mode)&&S.rules.draft==='turn';
// Keep the existing preference values in saved lessons. Only an early perfect score can stop a points match.
const perfectWinEnabled=(id=mode)=>canRace(id)&&S.rules.finish==='first';
const SOLO_BOSS='nova23';
const sideData=i=>mode==='bomb'?{name:matchLabel(i),hero:'nova04',classId:game?.bomb?.classId}:mode==='boss'?bossSide(i):usesSeats()?playingSeat(game?.sides?.[i]?.seat??i):isAIMode(mode)?(i===1?{...S.teams[1],name:mateLabel(1),hero:ensureMate().hero}:{...S.teams[0],name:mateLabel(0)}):S.teams[i];
function refreshSetup(){if(screen==='voyage')voyage.refresh();else if(screen==='modes')hall();else if(screen==='draw')drawRoom();else home()}
let soloName='',soloClass=null;
function matchLabel(i){if(game?.voyage)return game.voyage.names[i]||'全班';if(mode==='bomb')return game?.bomb?.label||'全班';if(mode==='boss')return bossSide(i).name;if(mode==='relay')return relayTeamName(i);if(isAIMode(mode))return mateLabel(i);if(supportsLineup(mode))return contestLabel(mode,i);if(mode==='randomOne')return pair?.[0]||'答题同学';const seat=game?.sides?.[i]?.seat??i;return usesSeats()?(playingSeat(seat)?.name||`${seat+1} 号选手`):mode==='solo'&&i===1?'星核守卫':mode==='random'&&pair?pair[i]:S.teams[i].name}
function dock(inHall=false,inSeats=false){
 const r=S.rules,bank=deck();
 const item=(id,glyph,label,extra='')=>'<button type="button" data-do="'+id+'" '+extra+'>'+icon(glyph)+'<span>'+label+'</span></button>';
 const library=item('library','book','题库','aria-haspopup="dialog" title="'+(bank.id?'当前题库 · '+esc(bank.name)+'（'+bank.list.length+' 题）':'请选择题库')+'"');
 const more=item('classTools','layers','课堂工具','aria-haspopup="dialog"');
 if(inHall)return '<div class="dock hallDock">'+library+item('rules','gear','对局设置')+
  item('history','trophy','战绩战报')+item('luckyHub','spark','家长奖励转盘')+item('parentSettings','people','家长设置')+'</div>';
 const count=mode==='pairs'?`每人 ${questionCount()} 对`:mode==='rush'||mode==='randomOne'?`共 ${questionCount()} 题`:`每${['random','multi','solo'].includes(mode)||useIndividuals()?'人':'队'} ${questionCount()} 题`;
 return '<div class="dock">'+library+
  item('rules','gear','对局设置<b>'+count+' · '+(r.timer?r.timer+' 秒':'不限时')+'</b>')+
  item('leaderboard','trophy','排行榜')+'</div>';
}
act.classTools=()=>{
 const tool=(id,glyph,title,note)=>btn(id,icon(glyph)+'<span><b>'+title+'</b><small>'+note+'</small></span>'+icon('right'),'classTool');
 const body=(screen==='modes'?'':tool('leaderboard','star','排行榜','查看个人和团队积分'))+
  (screen==='modes'||supportsLineup(mode)?tool('manageGroups','people','管理分组','分配队员和轮换顺序'):'')+
  tool('history','trophy','课堂战报','查看对局和错题')+tool('packQuick','download','导出课件','保存题库和班级名单');
 panel(icon('layers')+'课堂工具','<div class="classToolsGrid">'+body+'</div>','',{size:'classToolsPanel'});
};
function hallHeader(){
 const link=(id,glyph,title)=>btn(id,icon(glyph)+'<span>'+title+'</span>','hallShortcut','','aria-label="'+title+'" title="'+title+'"');
 return '<header class="topbar hallHeader"><div class="hallActions">'+backBtn('cover','返回封面')+
  btn('help',icon('help')+'<span>玩法说明</span>','toolbar-btn helpbtn','','aria-label="玩法说明" title="玩法说明"')+'</div>'+
  '<div class="hallCenter">'+link('leaderboard','trophy','排行榜')+ornament('选择模式')+link('parentSettings','people','家长设置')+'</div>'+toolsBar(false)+'</header>';
}
function backBtn(what='hall',text='模式大厅'){return btn(what,icon('back')+`<span>${text}</span>`,'toolbar-btn backBtn','',`aria-label="${text}"`)}
const hallArt={duo:['nova03','nova00'],flags:'nova25',classic:'nova00',random:'nova10',rush:'nova05',tug:'nova17',solo:SOLO_BOSS,multi:['nova06','nova16','nova08'],pairs:'nova21',grid:'nova18',chaos:'nova20'};
const scene=(()=>{
 const art=(hero,cls='')=>`<i class="poster art ${hero} ${cls}"></i>`;
 const artwork={
 classic:art(hallArt.classic),
 random:`<i class="cardBack"><i class="art ${hallArt.random}"></i></i><i class="cardFront"><b>?</b></i><i class="die">${[0,1,2,3,4].map(()=>'<i></i>').join('')}</i>`,
 rush:`<i class="zap"></i>`+art(hallArt.rush),
 tug:art(hallArt.tug)+'<i class="braid"></i><i class="pennant"></i>',
 solo:art(hallArt.solo),
 multi:hallArt.multi.map(hero=>`<i class="teamSlice ${hero}"><span></span></i>`).join(''),
 pairs:art(hallArt.pairs)+`<i class="matchGem">${icon('star')}</i><i class="matchGem twin">${icon('star')}</i>`,
 grid:`<i class="constellation">${idxList(9).map(n=>`<i class="${[0,4,8].includes(n)?'lit':[2,3].includes(n)?'rival':''}"></i>`).join('')}</i>`+art(hallArt.grid),
 chaos:`<i class="zap"></i>`+art(hallArt.chaos)+`<i class="matchGem">${icon('bolt')}</i>`
 };
 return id=>`<span class="scene" aria-hidden="true"><i class="rays"></i><i class="scenery"></i>${artwork[id]}<i class="gleams"></i></span>`;
})();
// The two wide cards share the same full-size art URLs as the hero archive.
function newJourneys(){
 const duo=hallArt.duo.map((id,i)=>`<i class="twinArt twin${i} ${id}"></i>`).join('');
 const flag=`<i class="flagArt ${hallArt.flags}"></i><svg class="fleetFlag" aria-hidden="true" viewBox="0 0 116 123" fill="none">
 <path d="M25 116 42 14" stroke="#ffe6a4" stroke-width="2.1"/>
 <path fill="#ffe6a4" d="M37 14 44 0 47 15 41 22Z"/>
 <path d="M42 18C59 4 75 26 109 22L91 39 109 61C75 67 58 45 35 62Z" fill="#ad3445" stroke="#ffe5a2" stroke-width="2"/>
 <path d="M41 25Q56 15 74 23T97 27M36 55Q57 43 75 51L97 56" stroke="#ffd780" stroke-width="1.2"/>
 <path d="M54 27 75 29 64 36 72 37 51 50 57 40 48 39Z" fill="#ffedb4"/>
 <path d="M33 65Q47 55 62 61T99 69Q87 79 66 69T33 65" fill="#f1c674"/>
 </svg>`;
 return [duoMode].map((m,i)=>`<button type="button" class="journeyGate ${m.id}Gate" data-do="mode" data-v="${m.id}" aria-label="${m.name}，${m.tag}，${m.short}">
 <span class="journeyScene" aria-hidden="true">${i?flag:duo}<i class="journeyArc"></i></span>
 <span class="gateLabel"><small>${icon(m.icon)}${m.tag}</small><b>${m.name}</b><span>${m.short}</span></span>
 <span class="journeyHint">${icon('right')}</span></button>`).join('');
}
function hall(){
 stopGame();stopRolling();soloName='';soloClass=null;duelPlayers=null;matchTeams=null;mode='classic';pair=null;locked=[false,false];aiMate=null;
 installArtwork(Object.values(hallArt).flat());
 warmArtwork(S.teams.flatMap((t,i)=>realmHeroes[heroOf(t,i).group??0].map(h=>h.id)));
 cinema.warm();
 const hallModes=['solo','classic','rush','tug','pairs'].map(modeInfo);
 if(window.requestIdleCallback)setTimeout(()=>{
  if(screen==='modes'||screen==='home')requestIdleCallback(ringStage.warm);
 },620);
 setView('modes',`<div class="stage hall starHall">${hallHeader()}<div class="portals">${newJourneys()}${hallModes.map((m,i)=>`<button class="portal ${m.id}" style="--n:${i}" data-do="mode" data-v="${m.id}" aria-label="${m.name}，${m.short}">${scene(m.id)}<span class="portalText"><small>${icon(m.icon)}${m.tag}</small><b>${m.name}</b><span>${m.short}</span></span><span class="portalArrow">${icon('right')}</span></button>`).join('')}</div>${dock(true)}</div>`);
}
act.hall=hall;
act.mode=id=>{
 if(screen!=='modes')return;
 if(!deck().id)return act.library();
 mode=modeInfo(id).id;playCue('mode',modes.findIndex(m=>m.id===mode));draftFirst=S.nextFirst===1?1:0;aiMate=null;ensureMate();
 if(mode==='duo'||mode==='flags')return voyage.setup(mode);
 if(mode==='random')return drawRoom();home();
};
function scoreFor(hit){return hit%3===0?20:10}
function pullLimit(n){return Math.min(4,n+Math.floor(n/3))}
const lines=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
function boardLine(cells){return lines.find(line=>cells[line[0]]!=null&&line.every(pos=>cells[pos]===cells[line[0]]))||null}
function objective(g){
 if(g.mode==='bomb')return bombObjective(g);
 if(g.mode==='boss')return bossObjective(g);
 if(g.mode==='relay')return relayObjective(g);
 if(g.mode==='gomoku')return gomokuObjective(g);
 if(g.mode==='pairs'||g.mode==='randomOne')return {};
 const [a,b]=g.sides,delta=(a.score-b.score)/10,details={};
 if(g.mode==='tug'){
  details.limit=pullLimit(g.goal);details.pull=clamp(delta,-details.limit,details.limit);
  if(Math.abs(delta)>=details.limit)details.finish='旗帜到达终点';
 }else if(g.mode==='grid'){
  details.cells=Array(9).fill(null);
  for(const p of g.sides)for(const q of p.log)if(q.cell!=null)details.cells[q.cell]=p.i;
  details.line=boardLine(details.cells);details.count=[0,1].map(i=>details.cells.filter(x=>x===i).length);
  if(details.line)details.finish='三格连线';else if(!details.cells.includes(null))details.finish='棋盘已满';
 }
 return details;
}
function modeHint(){
 if(mode==='bomb')return `答对传递 · 答错留在原位 · 累计答对 ${questionCount()} 题完成传花`;
 if(mode==='boss')return `全班一队 · 共 ${questionCount()} 题 · 每题思考 8 秒后点名`;
 if(mode==='randomOne')return `独立答题 · 共 ${questionCount()} 题${questionCount()>=3?' · 答对 3 题放大招':''}`;
 if(mode==='pairs')return `左右各选一张 · ${pairTarget(seatCount(),questionCount())} · 消除 3 对放大招`;
 if(game?.series)return `${batches.title(game.series)} · 每人 ${game.goal} 题 · 统一比总分`;
 if(mode==='multi')return `${partyCount()} 人独立答题 · 每人 ${questionCount()} 题 · ${ruleName(perfectWinEnabled())}`;
 if(mode==='solo')return '你 vs '+mateLabel(1)+' · 答对三题放大招 · 结算比总分';
 if(mode==='duo')return '和 '+mateLabel(1)+' 并肩闯关 · 一起合击点亮星图';
 if(canRace(mode))return scoreHint(perfectWinEnabled());
 if(mode==='tug')return `领先 ${pullLimit(questionCount())} 格就赢 · 普通技能拉一格，大招拉两格`;
 if(mode==='relay')return Math.min(Number(S.rules.relaySize??3)||Infinity,...relayTeams().map(g=>g.members.length))>5?'每人 1 血 · 三连胜轮休':'每人 3 血 · 胜者留场回血';
 if(mode==='grid')return `轮流答题，答对落子，三格连线即胜 · ${sideLabel[draftFirst]}先答`;
 if(mode==='gomoku')return `轮流答题，9×9 五子连珠即胜（大招连落 2 子） · ${sideLabel[draftFirst]}先答`;
 if(mode==='chaos'){const cfg=getChaosCfg();return (cfg.opening?'开局选卡':'定时选卡')+(cfg.intervalSec?` · 每 ${cfg.intervalSec} 秒补给`:' · 仅限一次')}
 if(mode==='rush')return '同题各有一次机会，先答对的一方得分';
 return '左右独立答题 · 答对三题放大招，分高者胜';
}
function explain(){
 const list=['cover','modes'].includes(screen)?[duoMode,...modes.filter(m=>['solo','classic','rush','tug','pairs'].includes(m.id))]:[activeMode()];
 panel(icon('help')+'玩法说明',`<div class="prose guide"><h3>选好玩法，选择英雄</h3><p>左边是你，右边是班里的一位 AI 同学（每局换一位，抽完一轮再重新洗牌）。点头像选你的英雄，锁定后开始答题。答对三题放大招，答错不扣分。</p>${list.map(m=>`<h3>${m.name}</h3><p>${m.rule}</p>`).join('')}<h3>家长提示</h3><p>在模式大厅点「家长设置」导入班级名单（只存在本机）；点「题库」切换语文、数学、英语或全科挑战；在「对局设置」改题数和时间。战绩战报里可以看错题、重练错题。</p></div>`,btn('close','明白了','primary'));
}
