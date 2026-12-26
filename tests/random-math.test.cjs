'use strict';
// 随机计算生成器 + 九九乘法表专项题组：直接加载 src 源码在 vm 里验算，
// 每种规格码生成 200 次，答案用独立解析题干的方式复核。
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..');
const read=name=>fs.readFileSync(path.join(root,'src',name),'utf8');
const shuffle=arr=>{for(let i=arr.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[arr[i],arr[j]]=[arr[j],arr[i]]}return arr};
// 读集成后的 src/questions.json（CI 叠加构建时没有 banks/ 目录）。
const questionGroups=JSON.parse(fs.readFileSync(path.join(root,'src','questions.json'),'utf8'));
const mathRows=questionGroups.find(g=>g[0]==='数学 · 三上')[1];
const rows99=questionGroups.find(g=>g[0]==='数学 · 九九乘法表')[1];
const context={shuffle,console,
 groups:[['语文 · 三上',[['语','a','b','c','d','']]],['数学 · 三上',mathRows],
  ['英语 · 三上',[['英','a','b','c','d','']]],['数学 · 九九乘法表',rows99]],
 builtins:[['三上 · 单词卡',[['apple','苹果']]]],
 clamp:(n,lo,hi)=>Math.min(hi,Math.max(lo,n)),
 norm:s=>String(s).trim().toLowerCase(),isBuilt:()=>false,baseDeck:()=>null,act:{},
 esc:s=>String(s),clean:s=>String(s).trim(),
 S:{unitChanges:{},rules:{}}};
const api=vm.runInNewContext('(()=>{'+read('rich.js')+'\n'+read('decks.js')+'\n'+read('pairs.js')+
 '\nreturn {randomMath,mixedQuestion,cnNum,randomSpecs,makeUnits,pairPool,otherAnswers};})();',context);
const {randomMath,mixedQuestion,cnNum,randomSpecs}=api;

// 中文数字解析（口诀答案独立复核）
const digit={'一':1,'二':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9};
function parseCn(text){
 assert.ok(typeof text==='string'&&text,'中文数字为空');
 if(text.startsWith('得'))return digit[text[1]];
 if(!text.includes('十'))return digit[text];
 const [tens,ones]=text.split('十');
 return (tens?digit[tens]:1)*10+(ones?digit[ones]:0);
}
const evalExpr=expr=>Function('"use strict";return ('+expr.replace(/×/g,'*').replace(/÷/g,'/').replace(/（/g,'(').replace(/）/g,')')+')')();

function verify(spec,q){
 const {prompt,answer}=q;
 let m;
 if(spec==='mul9'){m=prompt.match(/(\d+)×(\d+)/);assert.ok(m,prompt);
  const a=+m[1],b=+m[2];assert.ok(a>=2&&a<=9&&b>=2&&b<=9,prompt);assert.equal(+answer,a*b,prompt)}
 else if(spec==='div9'){m=prompt.match(/(\d+)÷(\d+)/);assert.ok(m,prompt);
  assert.equal(+m[1]%+m[2],0,'必须整除 '+prompt);assert.equal(+answer,+m[1]/+m[2],prompt);
  assert.ok(+answer>=2&&+answer<=9,prompt)}
 else if(spec==='mulMissing'){
  m=prompt.match(/（　）×(\d+)=(\d+)/)||prompt.match(/(\d+)×（　）=(\d+)/);assert.ok(m,prompt);
  assert.equal(+answer*+m[1],+m[2],prompt);assert.ok(+answer>=2&&+answer<=9,prompt)}
 else if(spec==='koujue'){
  m=prompt.match(/乘法口诀：(.)(.)（　）/);
  if(m){assert.equal(parseCn(answer),digit[m[1]]*digit[m[2]],prompt+' => '+answer)}
  else{m=prompt.match(/乘法口诀：(.)（　）(.+)/);assert.ok(m,prompt);
   assert.equal(digit[m[1]]*digit[answer],parseCn(m[2]),prompt+' => '+answer)}}
 else if(spec==='add3'||spec==='sub3'){
  m=prompt.match(/(\d+)([+-])(\d+)/);assert.ok(m,prompt);
  assert.ok(+m[1]>=100&&+m[3]>=100,prompt);
  assert.equal(+answer,m[2]==='+'?+m[1]+ +m[3]:+m[1]-+m[3],prompt);
  assert.ok(+answer>=0&&+answer<=1000,prompt)}
 else if(['mixedMulAdd','mixedDivSub','paren'].includes(spec)){
  m=prompt.match(/计算：(.+)=（　）/);assert.ok(m,prompt);
  const value=evalExpr(m[1]);
  assert.ok(Number.isInteger(value)&&value>=0,prompt);
  assert.equal(+answer,value,prompt)}
 else if(spec==='decimalAdd'){
  m=prompt.match(/([\d.]+)([+-])([\d.]+)=（　）/);assert.ok(m,prompt);
  const value=Math.round((m[2]==='+'?+m[1]+ +m[3]:+m[1]-+m[3])*100)/100;
  assert.ok(value>=0,prompt);assert.equal(+answer,value,prompt);
  assert.ok((answer.split('.')[1]||'').length<=2,'小数位超限 '+answer)}
 else if(spec==='unitConvert'){
  const rates={'分米-厘米':10,'厘米-毫米':10,'米-分米':10,'米-厘米':100,'千米-米':1000,'千克-克':1000,
   '厘米-分米':0.1,'毫米-厘米':0.1,'分米-米':0.1,'厘米-米':0.01,'米-千米':0.001,'克-千克':0.001};
  m=prompt.match(/(\d+)(千米|千克|厘米|毫米|分米|米|克)=（　）(千米|千克|厘米|毫米|分米|米|克)/);
  assert.ok(m,prompt);assert.equal(+answer,+m[1]*rates[m[2]+'-'+m[3]],prompt)}
 else if(spec==='money'){
  if((m=prompt.match(/(\d+)元(\d)角用小数表示是（　）元/)))assert.equal(answer,(+m[1]+ +m[2]/10)+'元',prompt);
  else if((m=prompt.match(/([\d.]+)元=（　）角/)))assert.equal(answer,Math.round(+m[1]*10)+'角',prompt);
  else{m=prompt.match(/付(\d+)元买一本([\d.]+)元的练习本/);assert.ok(m,prompt);
   assert.equal(answer,Math.round((+m[1]-+m[2])*10)/10+'元',prompt)}}
 else if(spec==='weekday'){
  const names='一二三四五六日';
  m=prompt.match(/今天是星期(.)，再过(\d+)天/);assert.ok(m,prompt);
  assert.equal(answer,'星期'+names[(names.indexOf(m[1])+ +m[2])%7],prompt)}
 else assert.fail('未知规格 '+spec);
}

test('每种随机规格生成 200 次：答案验算正确、选项互异、数字有变化',()=>{
 for(const spec of randomSpecs){
  const prompts=new Set();
  for(let i=0;i<200;i++){
   const q=mixedQuestion(['模板',spec,'','','','说明','随机计算'],'数学');
   assert.equal(q.kind,'单选题');
   assert.equal(q.options.length,4,spec+' '+q.prompt);
   assert.equal(new Set(q.options).size,4,spec+' 选项重复 '+q.prompt+' '+q.options);
   assert.ok(q.options.includes(q.answer),spec+' 选项不含答案 '+q.prompt);
   assert.ok(!q.options.some(o=>o.startsWith('-')),spec+' 出现负数选项 '+q.prompt+' '+q.options);
   assert.ok(q.note.length>4,spec+' 缺解析');
   verify(spec,q);
   prompts.add(q.prompt);
  }
  assert.ok(prompts.size>15,spec+' 变化太少，只生成了 '+prompts.size+' 种题干');
 }
});

test('规格码不认识时退回表内乘法，绝不把规格码当答案',()=>{
 const q=mixedQuestion(['模板','不存在的规格','','','','说明','随机计算'],'数学');
 assert.ok(!q.options.includes('不存在的规格'));
 assert.match(q.prompt,/口算：\d×\d/);
});

test('中文口诀数字转换正确，口诀覆盖 1-9',()=>{
 assert.equal(cnNum(10),'十');assert.equal(cnNum(21),'二十一');
 assert.equal(cnNum(56),'五十六');assert.equal(cnNum(81),'八十一');
 assert.equal(cnNum(9),'九');assert.equal(cnNum(20),'二十');assert.equal(cnNum(36),'三十六');
 const seen=new Set();let hasOne=false;
 for(let i=0;i<3000;i++){
  const q=randomMath('koujue');
  if(q.prompt.includes('一'))hasOne=true;
  for(const ch of q.prompt)if(digit[ch])seen.add(digit[ch]);
 }
 assert.ok(hasOne,'口诀应少量包含 1（如一九得九）');
 for(let n=2;n<=9;n++)assert.ok(seen.has(n),'口诀未覆盖 '+n);
 const factors=new Set();
 for(let i=0;i<2000;i++){const m=randomMath('mul9').prompt.match(/(\d)×(\d)/);factors.add(+m[1]);factors.add(+m[2])}
 for(let n=2;n<=9;n++)assert.ok(factors.has(n),'表内乘法未覆盖因数 '+n);
});

test('九九乘法表是独立题组，tag 为数学，且不进全科挑战',()=>{
 const units=api.makeUnits();
 const table=units.find(d=>d.name==='数学 · 九九乘法表');
 assert.ok(table,'题组列表应有「数学 · 九九乘法表」');
 assert.equal(table.tag,'数学');
 assert.equal(table.list.length,rows99.length);
 const mix=units.find(d=>d.id==='mix');
 const mixPrompts=new Set(mix.list.map(r=>r[0]));
 for(const row of rows99)assert.ok(!mixPrompts.has(row[0]),'全科挑战不应包含九九专项模板行');
 assert.equal(mix.subjects.length,mix.list.length,'全科挑战学科标注应与题数对齐');
});

test('随机行不进消消乐题池，也不进干扰答案池',()=>{
 const deck={name:'数学 · 九九乘法表',list:rows99,tag:'数学'};
 assert.equal(api.pairPool(deck).length,0,'消消乐应排除全部随机行');
 const wrong=api.otherAnswers(rows99,'42');
 assert.ok(!wrong.some(v=>randomSpecs.includes(v)),'干扰答案池不应出现规格码');
});

test('题库随机模板行规格码都合法、题干不重复',()=>{
 for(const rows of [mathRows,rows99]){
  assert.equal(new Set(rows.map(r=>r[0])).size,rows.length,'题干重复');
  for(const row of rows)if(row[6]==='随机计算')
   assert.ok(randomSpecs.includes(row[1]),'未知规格码 '+row[1]);
 }
 assert.ok(rows99.every(r=>r[6]==='随机计算'),'九九专项应全部为随机模板行');
 assert.ok(rows99.length>=24&&rows99.length<=36);
});
