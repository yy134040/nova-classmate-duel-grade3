// Optional G/H columns. Old six-column banks stay unchanged.
const splitAnswer=a=>a.split(/[、|｜]/).map(clean);
const isSequence=kind=>kind==='排序题'||kind==='单词拼写';
const answerParts=(kind,answer)=>kind==='单词拼写'?[...answer]:splitAnswer(answer);
const sequenceText=(kind,parts)=>parts.join(kind==='单词拼写'?'':'、');
// Equal labels still represent separate tiles. Never start with a solved prefix.
function shuffledOptions(kind,answer,items){
 const result=shuffle(items);
 if(isSequence(kind)){
  const parts=answerParts(kind,answer);
  if(parts.every((v,i)=>result[i]===v)){
   const other=result.findIndex(v=>v!==result[0]);
   if(other>0)[result[0],result[other]]=[result[other],result[0]];
  }
 }
 return result;
}
function spareTiles(kind,answer,options){
 const left=[...options];
 for(const value of answerParts(kind,answer)){
  const i=left.indexOf(value);if(i>=0)left.splice(i,1);
 }
 return left;
}
const validNumber=s=>s.length<=14&&/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s);
// 随机计算：题库行只存规格码（row[1]），出题时现场生成数字，刷再多遍也不重样。
// 生成结果是普通单选题，AI 作答、战报、判分都走原有路径；消消乐按 kind 排除。
const randomSpecs=['mul9','div9','mulMissing','koujue','add3','sub3','mixedMulAdd','mixedDivSub','paren','decimalAdd','unitConvert','money','weekday'];
function ri(min,max){return min+Math.floor(Math.random()*(max-min+1))}
function pickOne(list){return list[Math.floor(Math.random()*list.length)]}
function cnNum(n){
 const digit='零一二三四五六七八九';
 if(n<10)return digit[n];
 const tens=Math.floor(n/10),ones=n%10;
 return (tens>1?digit[tens]:'')+'十'+(ones?digit[ones]:'');
}
// 从候选错答里挑 3 个与答案互异、非负的；不够时用答案附近的数补齐。
function wrongNums(answer,candidates){
 const out=[];
 for(const value of candidates){
  const n=Math.round(value*100)/100;
  if(Number.isFinite(n)&&n>=0&&n!==answer&&!out.includes(n))out.push(n);
  if(out.length===3)return out;
 }
 for(const step of [1,-1,2,10,-10,3,20,100]){
  const n=Math.round((answer+step)*100)/100;
  if(n>=0&&n!==answer&&!out.includes(n))out.push(n);
  if(out.length===3)return out;
 }
 return out;
}
const trimNum=n=>String(Math.round(n*100)/100);
function randomMath(spec){
 const hard=[[6,7],[7,8],[7,9],[8,9],[6,8],[6,9],[7,7],[8,8],[6,6],[9,9]];
 const pair=()=>Math.random()<0.45?shuffle([...pickOne(hard)]):[ri(2,9),ri(2,9)];
 if(spec==='div9'){
  const b=ri(2,9),q=ri(2,9),a=b*q;
  return {prompt:`口算：${a}÷${b}=（　）`,answer:String(q),wrong:wrongNums(q,[q+1,q-1,q+2,b===q?q+3:q-2]).map(String),
   note:`【随机计算·表内除法】想口诀：${cnNum(Math.min(b,q))}${cnNum(Math.max(b,q))}${a<10?'得':''}${cnNum(a)}，所以 ${a}÷${b}=${q}。`};
 }
 if(spec==='mulMissing'){
  const a=ri(2,9),x=ri(2,9),left=Math.random()<0.5;
  return {prompt:left?`填空：（　）×${a}=${a*x}，括号里填____。`:`填空：${a}×（　）=${a*x}，括号里填____。`,
   answer:String(x),wrong:wrongNums(x,[x+1,x-1,x+2]).map(String),
   note:`【随机计算·乘除互逆】${a*x}÷${a}=${x}，所以括号里填 ${x}。`};
 }
 if(spec==='koujue'){
  let a,b;
  if(Math.random()<0.15){a=1;b=ri(2,9)}
  else{[a,b]=pair();if(a>b)[a,b]=[b,a]}
  const product=a*b,result=product<10?'得'+cnNum(product):cnNum(product);
  if(Math.random()<0.35&&a>1){
   const wrong=[b-1,b+1,b+2].filter(v=>v>=1&&v<=9&&v!==b).map(cnNum);
   for(const v of ['六','七','八','九','五'])if(wrong.length<3&&v!==cnNum(b)&&!wrong.includes(v))wrong.push(v);
   return {prompt:`乘法口诀：${cnNum(a)}（　）${result}`,answer:cnNum(b),wrong: wrong.slice(0,3),
    note:`【随机计算·九九乘法表】口诀是「${cnNum(a)}${cnNum(b)}${result}」，${a}×${b}=${product}。`};
  }
  const wrong=(a===1?[b+1,b-1,b+2]:[(a+1)*b,a*(b+1),(a-1)*b,product+1])
   .filter(v=>v>0&&v!==product).map(v=>v<10?'得'+cnNum(v):cnNum(v));
  return {prompt:`乘法口诀：${cnNum(a)}${cnNum(b)}（　）`,answer:result,wrong:[...new Set(wrong)].slice(0,3),
   note:`【随机计算·九九乘法表】${a}×${b}=${product}，口诀是「${cnNum(a)}${cnNum(b)}${result}」。`};
 }
 if(spec==='add3'){
  let a=ri(125,780),b=ri(115,780);
  if(a+b>1000)b=1000-a-ri(0,60);
  const sum=a+b;
  return {prompt:`计算：${a}+${b}=（　）`,answer:String(sum),wrong:wrongNums(sum,[sum+10,sum-10,sum+100,sum-100,sum+1]).map(String),
   note:`【随机计算·三位数加法】相同数位对齐，从个位加起，满十向前一位进 1：${a}+${b}=${sum}。`};
 }
 if(spec==='sub3'){
  const a=ri(320,980),b=ri(115,a-60),diff=a-b;
  return {prompt:`计算：${a}-${b}=（　）`,answer:String(diff),wrong:wrongNums(diff,[diff+10,diff-10,diff+100,diff-100,diff+1]).map(String),
   note:`【随机计算·三位数减法】相同数位对齐，从个位减起，不够减向前一位借 1：${a}-${b}=${diff}。`};
 }
 if(spec==='mixedMulAdd'){
  const [b,c]=pair(),a=ri(6,68),form=ri(0,2);
  if(form===0)return {prompt:`计算：${a}+${b}×${c}=（　）`,answer:String(a+b*c),
   wrong:wrongNums(a+b*c,[(a+b)*c,a+b*c+10,a+b*c-10,a+b+c]).map(String),
   note:`【随机计算·混合运算】先算乘法 ${b}×${c}=${b*c}，再算 ${a}+${b*c}=${a+b*c}。`};
  if(form===1)return {prompt:`计算：${b}×${c}+${a}=（　）`,answer:String(b*c+a),
   wrong:wrongNums(b*c+a,[b*(c+a),b*c+a+10,b*c+a-10]).map(String),
   note:`【随机计算·混合运算】先算乘法 ${b}×${c}=${b*c}，再算 ${b*c}+${a}=${b*c+a}。`};
  const sub=ri(3,Math.min(40,b*c-2));
  return {prompt:`计算：${b}×${c}-${sub}=（　）`,answer:String(b*c-sub),
   wrong:wrongNums(b*c-sub,[b*(c-sub>0?c-sub:c+1),b*c-sub+10,b*c-sub-10]).map(String),
   note:`【随机计算·混合运算】先算乘法 ${b}×${c}=${b*c}，再算 ${b*c}-${sub}=${b*c-sub}。`};
 }
 if(spec==='mixedDivSub'){
  const b=ri(2,9),q=ri(3,12),a=b*q,form=ri(0,2);
  if(form===0){const c=ri(4,48);return {prompt:`计算：${a}÷${b}+${c}=（　）`,answer:String(q+c),
   wrong:wrongNums(q+c,[q+c+10,q+c-10,a+b+c]).map(String),
   note:`【随机计算·混合运算】先算除法 ${a}÷${b}=${q}，再算 ${q}+${c}=${q+c}。`}}
  if(form===1){const c=ri(2,q-1);return {prompt:`计算：${a}÷${b}-${c}=（　）`,answer:String(q-c),
   wrong:wrongNums(q-c,[q-c+10,q+c,q-c+1]).map(String),
   note:`【随机计算·混合运算】先算除法 ${a}÷${b}=${q}，再算 ${q}-${c}=${q-c}。`}}
  const c=q+ri(6,60);
  return {prompt:`计算：${c}-${a}÷${b}=（　）`,answer:String(c-q),
   wrong:wrongNums(c-q,[c-q+10,c-q-10,Math.round((c-a)/b)]).map(String),
   note:`【随机计算·混合运算】先算除法 ${a}÷${b}=${q}，再算 ${c}-${q}=${c-q}。`};
 }
 if(spec==='paren'){
  if(Math.random()<0.55){
   const c=ri(2,9),q=ri(3,14),b=ri(6,72),a=b+c*q;
   return {prompt:`计算：（${a}-${b}）÷${c}=（　）`,answer:String(q),
    wrong:wrongNums(q,[q+1,q-1,q+2,q+10]).map(String),
    note:`【随机计算·带括号的混合运算】先算括号里 ${a}-${b}=${c*q}，再算 ${c*q}÷${c}=${q}。`};
  }
  const a=ri(14,86),b=ri(12,86),c=ri(2,6),sum=a+b;
  return {prompt:`计算：（${a}+${b}）×${c}=（　）`,answer:String(sum*c),
   wrong:wrongNums(sum*c,[a+b*c,sum*c+10,sum*c-10,sum*(c+1)]).map(String),
   note:`【随机计算·带括号的混合运算】先算括号里 ${a}+${b}=${sum}，再算 ${sum}×${c}=${sum*c}。`};
 }
 if(spec==='decimalAdd'){
  const two=Math.random()<0.25,unit=two?100:10;
  let x=ri(unit/10,9*unit+9*(unit/10)),y=ri(unit/10,6*unit+9*(unit/10));
  const add=Math.random()<0.5;
  if(!add&&y>x)[x,y]=[y,x];
  const result=add?x+y:x-y,fx=trimNum(x/unit),fy=trimNum(y/unit),fr=trimNum(result/unit);
  return {prompt:`计算：${fx}${add?'+':'-'}${fy}=（　）`,answer:fr,
   wrong:wrongNums(result/unit,[result/unit+1/unit,result/unit-1/unit,result/unit+1,result/unit+2/unit]).map(trimNum),
   note:`【随机计算·小数加减】小数点对齐再算：${fx}${add?'+':'-'}${fy}=${fr}。`};
 }
 if(spec==='unitConvert'){
  const [big,small,rate]=pickOne([['分米','厘米',10],['厘米','毫米',10],['米','分米',10],['米','厘米',100],['千米','米',1000],['千克','克',1000]]);
  const n=ri(2,9);
  if(Math.random()<0.5)return {prompt:`${n}${big}=（　）${small}`,answer:String(n*rate),
   wrong:wrongNums(n*rate,[n*rate*10,n*rate/10,n*(rate+10)]).map(String),
   note:`【随机计算·单位换算】1${big}=${rate}${small}，${n}${big}=${n*rate}${small}。`};
  return {prompt:`${n*rate}${small}=（　）${big}`,answer:String(n),
   wrong:wrongNums(n,[n*10,n+1,n+10]).map(String),
   note:`【随机计算·单位换算】${rate}${small}=1${big}，${n*rate}${small}=${n}${big}。`};
 }
 if(spec==='money'){
  const form=ri(0,2);
  if(form===0){
   const yuan=ri(1,18),jiao=ri(1,9),total=yuan*10+jiao;
   return {prompt:`${yuan}元${jiao}角用小数表示是（　）元。`,answer:trimNum(total/10)+'元',
    wrong:wrongNums(total/10,[yuan+jiao/100,total/10+1,total/10+0.1]).map(v=>trimNum(v)+'元'),
    note:`【随机计算·认识小数】${jiao}角是 0.${jiao} 元，${yuan}元${jiao}角=${trimNum(total/10)}元。`};
  }
  if(form===1){
   const yuan=ri(1,15),jiao=ri(1,9),total=yuan*10+jiao;
   return {prompt:`${trimNum(total/10)}元=（　）角`,answer:total+'角',
    wrong:wrongNums(total,[yuan+jiao,total+10,total-10]).map(v=>v+'角'),
    note:`【随机计算·认识小数】1元=10角，${trimNum(total/10)}元=${total}角。`};
  }
  const pay=pickOne([5,10,20]),price=ri(11,pay*10-1),back=pay*10-price;
  return {prompt:`付${pay}元买一本${trimNum(price/10)}元的练习本，应找回（　）。`,answer:trimNum(back/10)+'元',
   wrong:wrongNums(back/10,[back/10+1,back/10-0.1,back/10+0.1]).map(v=>trimNum(v)+'元'),
   note:`【随机计算·小数减法】${pay}-${trimNum(price/10)}=${trimNum(back/10)}，应找回 ${trimNum(back/10)} 元。`};
 }
 if(spec==='weekday'){
  const names=['一','二','三','四','五','六','日'],start=ri(0,6),gap=pickOne([1,2,3,6,7,8,13,14,15,21]);
  const end=(start+gap)%7;
  return {prompt:`今天是星期${names[start]}，再过${gap}天是星期几？`,answer:'星期'+names[end],
   wrong:[1,2,6].map(step=>'星期'+names[(end+step)%7]),
   note:`【随机计算·年月日】一星期有 7 天，${gap}天${gap%7?`是 ${Math.floor(gap/7)} 个星期又 ${gap%7} 天`:'正好是整星期'}，所以是星期${names[end]}。`};
 }
 const [a,b]=pair();
 return {prompt:`口算：${a}×${b}=（　）`,answer:String(a*b),
  wrong:wrongNums(a*b,[(a+1)*b,a*(b+1),(a-1)*b,a*b+1]).map(String),
  note:`【随机计算·表内乘法】想口诀：${cnNum(Math.min(a,b))}${cnNum(Math.max(a,b))}${a*b<10?'得':''}${cnNum(a*b)}，${a}×${b}=${a*b}。`};
}
function mixedQuestion([prompt,answer,b,c,d,note,kind,pic],tag){
 const base={prompt,answer,note,kind,tag,pic};
 if(kind==='随机计算'){
  // 规格码不认识时退回表内乘法，绝不把规格码当答案出题。
  const made=randomMath(randomSpecs.includes(answer)?answer:'mul9');
  return {prompt:made.prompt,answer:made.answer,note:made.note,kind:'单选题',tag,options:shuffle([made.answer,...made.wrong])};
 }
 if(kind==='整题截图')return {...base,options:['A','B','C','D']};
 if(kind==='判断题')return {...base,options:['对','错']};
 if(kind==='数字填空')return {...base,options:[]};
 const parts=answerParts(kind,answer);
 const options=shuffledOptions(kind,answer,parts.concat([b,c,d].filter(Boolean)));
 return {...base,options};
}
const compound=q=>q.kind==='数字填空'||q.kind==='多选题'||isSequence(q.kind);
// Keep each picked option intact until grading. A single distractor can itself
// contain a separator, e.g. the button “2、3” alongside buttons “2” and “3”.
function chosenText(value){
 return Array.isArray(value)?value.map(x=>/[、|｜]/.test(x)?'「'+x+'」':x).join('、'):value;
}
function isRight(q,value){
 if(q.kind==='数字填空')return validNumber(value)&&Number(value)===Number(q.answer);
 if(q.kind==='多选题'){
  const picked=Array.isArray(value)?value:splitAnswer(value),expected=splitAnswer(q.answer);
  return picked.length===expected.length&&expected.every(x=>picked.includes(x));
 }
 // Portable decks and saved reports may retain the original | or ｜ separators.
 return value===q.answer||q.kind==='排序题'&&value===sequenceText(q.kind,splitAnswer(q.answer));
}
// Only generate the markup below. No evaluation or HTML from imported cells.
const mathCache=new Map();
const mathSymbols=new Map([['times','×'],['div','÷'],['pi','π'],['pm','±'],['le','≤'],['ge','≥'],['ne','≠'],['cdot','·'],
 ['leq','≤'],['geq','≥'],['neq','≠'],['approx','≈'],['infty','∞'],['angle','∠'],['triangle','△'],['circ','°'],['alpha','α'],['beta','β'],['theta','θ'],['Delta','Δ']]);
function typeset(value){
 const s=String(value??'');
 if(!/[\\^_]/.test(s))return esc(s);
 if(mathCache.has(s))return mathCache.get(s);
 let i=0;
 function arg(depth){
  if(s[i]!=='{')throw Error();
  i++;const x=parse(depth+1);
  if(s[i++]!=='}')throw Error();
  return x;
 }
 function parse(depth){
  if(depth>8)throw Error();
  let html='';
  while(i<s.length&&(!depth||s[i]!=='}')){
   const c=s[i++];
   if(c==='\\'){
    const cmd=s.slice(i).match(/^[a-zA-Z]+/)?.[0]||'';i+=cmd.length;
    if(cmd==='frac'||cmd==='dfrac'||cmd==='tfrac')html+='<span class="mFrac"><b>'+arg(depth)+'</b><b>'+arg(depth)+'</b></span>';
    else if(cmd==='sqrt')html+='<span class="mRoot">√<b>'+arg(depth)+'</b></span>';
    else html+=mathSymbols.get(cmd)||esc(c+cmd);
   }else if((c==='^'||c==='_')&&(s[i]==='{'||/\d/.test(s[i]||''))){
    const tag=c==='^'?'sup':'sub';
    const digits=s.slice(i).match(/^\d+/)?.[0];
    if(digits)i+=digits.length;
    html+='<'+tag+'>'+(digits||arg(depth))+'</'+tag+'>';
   }else html+=esc(c);
  }
  return html;
 }
 let result;try{result=parse(0)}catch{return esc(s)}
 if(mathCache.size>=256)mathCache.clear();
 mathCache.set(s,result);return result;
}
function pictureSlot(name){
 return name?`<button type="button" class="problemArt" data-do="zoomProblem" title="点按放大" aria-label="放大题图"><img decoding="async" alt="${esc(name)}"><small>放大 ⤢</small></button>`:'';
}
function showArt(root,source,name){
 const img=root.querySelector('.problemArt img');if(!img)return;
 const lane=game?.sides.find(p=>p.nextArt?.name===name);
 if(lane){const ready=lane.nextArt.img;ready.alt=name;img.replaceWith(ready);lane.nextArt=null;return}
 try{const src=source?.[name];if(src){img.src=src;return}}catch{}
 img.alt='题图暂时无法读取';say('题图暂时无法读取，请检查原图是否可用');
}
function cancelProblemWarmup(p){
 const job=p.warmJob;if(!job)return;
 p.warmJob=null;
 if(job.idle)window.cancelIdleCallback?.(job.handle);else clearTimeout(job.handle);
}
// Only two lanes can hold a warm image. Desktop image properties perform a
// synchronous bridge read on first access, so resolve them inside the idle job.
function warmProblem(p,n){
 if(p.i>1||p.i===1&&game.mode==='rush'||typeof Image==='undefined')return;
 const owner=game,name=p.questions[n+1]?.pic;
 if(p.warmJob?.n===n&&p.warmJob.name===name)return;
 cancelProblemWarmup(p);
 if(p.nextArt?.name!==name)p.nextArt=null;
 if(!name||name===p.questions[n].pic||p.nextArt)return;
 const job=p.warmJob={name,n,idle:!!window.requestIdleCallback};
 const load=()=>{
  if(p.warmJob!==job)return;
  p.warmJob=null;
  if(owner!==game||document.hidden||p.log.length!==n||owner.state!=='play'||owner.sides.some(s=>s.nextArt?.name===name))return;
  // A disconnected desktop drive can fail a speculative read. Leave the
  // current question usable and let the normal display path retry later.
  let src;try{src=deck().images?.[name]}catch{return}
  if(!src)return;
  const img=new Image();img.decoding='async';img.src=src;
  p.nextArt={name,img};img.decode?.().catch(()=>{});
 };
 job.handle=job.idle?window.requestIdleCallback(load,{timeout:750}):setTimeout(load,180);
}
function drawCenter(q){
 const area=$('.quizArea');if(!area)return;
 let card=$('#problemCenter');
 area.classList.toggle('withPicture',!!q.pic);
 if(!q.pic){card?.remove();return}
 if(!card){
  card=document.createElement('section');card.id='problemCenter';
  area.insertBefore(card,$('#board1'));
 }
 if(card.dataset.pic!==q.pic){
  card.innerHTML='<h3></h3>'+pictureSlot(q.pic);
  card.dataset.pic=q.pic;showArt(card,deck().images,q.pic);
 }
 card.firstElementChild.innerHTML=typeset(q.prompt);
 card.firstElementChild.scrollTop=0;
}
act.zoomProblem=(_,button)=>{
 if(game?.state!=='play')return;
 const img=button.querySelector('img');if(!img?.hasAttribute('src'))return;
 if(game.mode==='multi'&&button.closest('.partyLane'))return openStationArt(button,img);
 paused();if(game.state!=='paused')return;
 panel('查看题图 · 已暂停','<img class="largeArt" alt="题图">',btn('resume','返回答题','primary'),{close:act.resume,size:'zoomArt',block:true});
 $('.largeArt').src=img.src;
};
function reportArt(q,r){
 if(!q.pic)return '';
 // The desktop bridge can lose access to a picture after a report was saved.
 // Keep text, answers and practice usable. Reopening a review retries the read.
 const images=r?.deckId&&deckById(r.deckId)?.images;
 let src;try{src=images?.[q.pic]}catch{}
 return src?`<img loading="lazy" class="reportArt" src="${esc(src)}" alt="题图">`:
  '<span class="note">题图暂时无法读取，请检查原题库或重新连接存储设备。</span>';
}
function sequenceDisplay(kind,picks,choices,total){
 const values=picks.map(i=>choices[i]);
 if(kind==='单词拼写')return values.join(' ')+(values.length?'  ':'')+Array(total-values.length).fill('＿').join(' ');
 return values.length?values.join(' → '):'按顺序点选';
}
function orderCount(selected,total){return `已选 ${selected}/${total}`}
function sequenceMarkup(kind,picks,choices,total){
 const spell=kind==='单词拼写';
 const value=`<output aria-live="polite" aria-label="${spell?'拼写进度':'已选顺序'}">${esc(sequenceDisplay(kind,picks,choices,total))}</output>`;
 return spell?value:`<div class="orderStatus">${value}<small class="orderCount">${orderCount(picks.length,total)}</small></div>`;
}
function updateSequence(out,kind,picks,choices,total){
 out.textContent=sequenceDisplay(kind,picks,choices,total);
 if(kind==='排序题')out.nextElementSibling.textContent=orderCount(picks.length,total);
 followSequence(out);
}
function inputPanel(q,p,practiceMode=false){
 const number=q.kind==='数字填空',ordered=isSequence(q.kind),disabled=!practiceMode&&aiSide(p.i);
 const hints=practiceMode||mode==='multi'||disabled?'ABCD':keys[p.i];
 const key=(label,v,style='')=>`<button class="mixKey ${style}" data-do="${practiceMode?'practiceInput':'mixInput'}" data-v="${p.i}:${v}:${p.stamp}" ${disabled?'disabled':''}>${label}</button>`;
 if(ordered){
  const spell=q.kind==='单词拼写',target=answerParts(q.kind,q.answer).length;
  const keyboard=!practiceMode&&!disabled&&!!keys[p.i]&&(!usesSeats(mode)||mode==='randomOne');
  const compact=q.options.every(v=>v.length<=9),columns=compact?Math.min(4,Math.ceil(q.options.length/2)):2;
  const tiles=q.options.map((v,j)=>key(`<kbd data-hint="${keyboard?hints[j%4]:''}">${keyboard&&j<4?hints[j]:''}</kbd><span>${typeset(v)}</span>`,j,'mixChoice')).join('');
  const group=keyboard&&q.options.length>4?key((p.i?'U':'Q')+' 换键','group','keyGroup'):'';
  return `<div class="mixInput sequenceInput ${compact?'shortTiles':''} ${spell?'spellTiles':''}" style="--tile-cols:${Math.max(2,columns)}"><div class="mixKeys">${tiles}</div>
   <div class="mixBar${group?' withGroup':''}">${sequenceMarkup(q.kind,[],q.options,target)}
   ${group}${key('撤回','undo')}${key('清空','clear')}${key('提交','ok','mixOK')}</div></div>`;
 }
 const body=number?['1','2','3','4','5','6','7','8','9','-','0','.'].map(x=>key(x,x)).join(''):
  q.options.map((x,j)=>key('<kbd data-hint="'+hints[j]+'">'+hints[j]+'</kbd><span>'+typeset(x)+'</span>',j,'mixChoice')).join('');
 return `<div class="mixInput ${number?'digits':''}"><div class="mixKeys">${body}</div><div class="mixBar"><output>${number?'输入数字':'可选多项'}</output>${number?key('手写','pen','penToggle'):''}${key(number?'⌫':'重选','clear')}${key('提交','ok','mixOK')}</div></div>`;
}
// Selection and scoring stay synchronous. Read all progress heights together
// before the next paint, skipping outputs replaced by a submit or a new round.
const sequenceScroll=new Set();
function followSequence(out){
 if(!out.isConnected)return;
 if(!sequenceScroll.size)requestAnimationFrame(()=>{
  const pending=[];
  for(const node of sequenceScroll)if(node.isConnected)pending.push([node,node.scrollHeight]);
  sequenceScroll.clear();
  for(const [node,height] of pending)node.scrollTop=height;
 });
 sequenceScroll.add(out);
}
function pickInput(q,p,key,root){
 const number=q.kind==='数字填空',ordered=isSequence(q.kind);
 const total=ordered&&q.answer?answerParts(q.kind,q.answer).length:q.options?.length;
 const a=p.picks;
 if(key==='pen'){togglePad(root,p);return}
 if(key==='write'){if(number&&p.pad)p.pad.commit();return}
 if(p.pad?.writing){
  if(key==='clear'){p.pad.clear();return}
  if(key==='ok'&&!p.pad.commit())return;
 }
 if(key==='ok'){
  if(number&&!validNumber(a.join('')))return say('请填写有效数字');
  if(ordered&&a.length!==total)return say('请按顺序选满 '+total+' 项再提交');
  if(!a.length)return say('请先选择答案');
  if(number)return a.join('');
  const picked=a.map(j=>q.options[j]);
  return ordered?sequenceText(q.kind,picked):picked;
 }
 if(ordered&&key==='group')p.tilePage=((p.tilePage||0)+1)%Math.ceil(q.options.length/4);
 else if(ordered&&key==='undo')a.pop();
 else if(key==='clear'){if(number)a.pop();else a.length=0}
 else if(number){
  if(key==='-'){if(a[0]==='-')a.shift();else if(a.length<14)a.unshift('-')}
  else if(a.length<14&&(/^\d$/.test(key)||key==='.'&&!a.includes('.')))a.push(key);
 }else if(q.options[+key]!=null){
  const pos=a.indexOf(+key);
  if(pos>=0)a.splice(pos,1);
  else if(ordered&&a.length===total)return say('已选满，请撤回或提交');
  else a.push(+key);
 }
 const out=root.querySelector('output');
 const choices=root.querySelectorAll('.mixChoice');
 if(number)out.textContent=a.join('')||'输入数字';
 else if(ordered)updateSequence(out,q.kind,a,q.options,total);
 else out.textContent=a.map(i=>choices[i].firstElementChild.dataset.hint).join(' + ')||'可选多项';
 choices.forEach((b,j)=>{
  const index=a.indexOf(j),badge=b.firstElementChild;
  b.classList.toggle('marked',index>=0);
  b.setAttribute('aria-pressed',String(index>=0));
  const inGroup=!ordered||Math.floor(j/4)===(p.tilePage||0);
  const label=ordered&&index>=0?String(index+1):inGroup?badge.dataset.hint:'';
  if(badge.textContent!==label)badge.textContent=label;
 });
 if(key==='group')choices[p.tilePage*4]?.scrollIntoView({block:'nearest',inline:'nearest'});
}
function lockInput(root,q,conceal){
 root.querySelectorAll('.mixKey').forEach(b=>b.disabled=true);
 if(!conceal){
  const bar=root.querySelector('.mixBar');if(bar)bar.innerHTML='<output>答案　'+typeset(q.answer)+'</output>';
 }
}
act.mixInput=v=>{
 const [i,key,stamp]=v.split(':'),p=game?.sides[i];
 if(!p||game.state!=='play'||modal.open||+stamp!==p.stamp||!canAnswer(game,p)||aiSide(p.i))return;
 const q=p.questions[p.log.length];if(!q||!compound(q))return;
 const value=pickInput(q,p,key,$('#board'+i));
 if(value!=null)submitChoice(p.i,-1,p.stamp,value);
};

// Decode in sequence to bound peak memory on classroom PCs. Original files never leave this machine.
let readDigit;
function prepareDigits(){
const samples=[
 ['506021031626486989977451','50301103061939497896937050','60402103061739497896937160','501106294978949160'],
 ['03195059','13125059','105059','5059','2413504929/2979','135059/2979','1059','7049'],
 ['02113060918263452709197999','031130608184650999','03116081917345081999','0110608294070899','031060829363362816295987','0110608193753719094898'],
 ['01206081926445458698693907','01107082634454858779492807','0090448496792907','023070926435659698693907','001060917345849698693807','0091448587692907'],
 ['6015269606/7079','60150696/7179','606909/060696','6059160696/6169','707919050190/0595','00150797/7079','60150696/6169','00670696/7179','010696/7179','7064150595/6169','70790696060570'],
 ['9010033453949678491807','9000043453849698792908','90101443739597692907','90000443749698793907','90000533638597692907','10041343639497692907/1090'],
 ['9011200417396887957463441516','801004173958789674431525','701203061839698795634415','801203173969879564431517','604112041739698795643425','903111041839798695643416'],
 ['00905839','01009039','01917959','009049/1474','02009039','019159','10805039','009039/2474','009079'],
 ['5483938150200213448698794907143454','5050130223558597784918072555828150','54938150201103245585977849071554','502002147586976939071454839260','5021022445548496784918072454','5021032454828150/5415072969898654'],
 ['8492714020031545838179','6092846415032150919659','9093643414032040819399','615011032455848160/8189','905011042553819179','70927354041230609289','70916345041130609179','60917354140221609079']
];
function cloud(strokes){
 let xmin=Infinity,ymin=Infinity,xmax=-Infinity,ymax=-Infinity;
 for(const line of strokes)for(const [x,y] of line){xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);ymin=Math.min(ymin,y);ymax=Math.max(ymax,y)}
 const w=xmax-xmin,h=ymax-ymin,s=[];
 for(const line of strokes){
  let last;
  for(const [x,y] of line){
   const p=[(x-xmin)/Math.max(w,.001),(y-ymin)/Math.max(h,.001)];
   if(!last)s.push(p);
   else{
    const steps=Math.ceil(Math.hypot(p[0]-last[0],p[1]-last[1])*15);
    for(let k=1;k<=steps;k++)s.push([last[0]+(p[0]-last[0])*k/steps,last[1]+(p[1]-last[1])*k/steps])
   }
   last=p;
  }
 }
 return {points:s.length>72?Array.from({length:72},(_,i)=>s[Math.round(i*(s.length-1)/71)]):s,w,h};
}
const templates=samples.map(group=>group.map(v=>cloud(v.split('/').map(line=>line.match(/../g).map(pair=>[+pair[0],+pair[1]]))).points));
function gap(a,b){
 let sum=0;
 for(const [x,y] of a){
  let min=3;
  for(const p of b){const dx=x-p[0],dy=y-p[1],d=dx*dx+dy*dy;if(d<min)min=d}
  sum+=min;
 }
 return sum/a.length
}
return function read(lines){
 if(!lines.length)return '';
 const {points,w,h}=cloud(lines);
 if(h<.1||h<.32*w)return '';
 if(w<.18*h)return '1';
 let dist=Infinity,n='';
 for(let k=0;k<10;k++)for(const sample of templates[k]){
  const d=gap(points,sample)+gap(sample,points);
  if(d<dist){dist=d;n=String(k)}
 }
 return dist<.066?n:'';
}

}
function togglePad(root,p){
 const grid=root.querySelector('.mixKeys'),toggle=root.querySelector('.penToggle');
 if(p.pad){
  p.pad.clear();p.pad=null;grid.hidden=false;root.querySelector('.inkRow').remove();toggle.textContent='手写';return;
 }
 if(!readDigit)readDigit=prepareDigits();
 grid.hidden=true;toggle.textContent='键盘';
 const wrap=document.createElement('div');wrap.className='inkRow';
 wrap.innerHTML='<canvas aria-label="每次写一个数字"></canvas><div><small>每次写一位</small><button type="button" class="mixKey">写入</button></div>';
 grid.after(wrap);
 const canvas=wrap.firstElementChild,ctx=canvas.getContext('2d'),write=wrap.querySelector('button');
 const lines=[];let id=null,rect=null;
 const clear=()=>{lines.length=0;ctx.clearRect(0,0,canvas.width,canvas.height);id=null};
 const commit=()=>{
  const digit=readDigit(lines);
  if(!digit){say('没看清，请点 ⌫ 重写，或切换键盘');return false}
  if(p.picks.length>=14){say('最多输入 14 位');return false}
  p.picks.push(digit);root.querySelector('output').textContent=p.picks.join('');clear();return true;
 };
 p.pad={get writing(){return lines.length>0},clear,commit};
 // Use the same stamped action as the other keys. Only the primary finger
 // is guaranteed a synthetic click on multi-touch displays.
 write.dataset.do=toggle.dataset.do;
 write.dataset.v=toggle.dataset.v.replace(':pen:',':write:');
 function point(e){
  return [(e.clientX-rect.left)*canvas.width/rect.width,(e.clientY-rect.top)*canvas.height/rect.height];
 }
 canvas.onpointerdown=e=>{
  if(toggle.disabled||id!==null||e.button!==0||lines.length>=15)return;
  e.preventDefault();id=e.pointerId;canvas.setPointerCapture(id);rect=canvas.getBoundingClientRect();
  if(!lines.length){
   canvas.width=Math.max(1,Math.round(rect.width*1.5));canvas.height=Math.max(1,Math.round(rect.height*1.5));
   ctx.lineWidth=5;ctx.strokeStyle='#ffedaf';ctx.lineCap='round';ctx.lineJoin='round';
  }
  lines.push([point(e)]);
 };
 canvas.onpointermove=e=>{
  if(id!==e.pointerId||toggle.disabled)return;
  const line=lines[lines.length-1];if(line.length>=512)return;
  const pt=point(e);ctx.beginPath();ctx.moveTo(...line[line.length-1]);ctx.lineTo(...pt);ctx.stroke();line.push(pt);
 };
 canvas.onpointerup=canvas.onpointercancel=e=>{if(id===e.pointerId)id=null};
}
