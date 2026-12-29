const fs=require('fs'),vm=require('vm'),assert=require('assert');
let openingLayer=null,flaps=[],state=new Set(),frames=[],styles=[{},{}],calls=[],clock=0,pending=[],failures=0,drawCount=0,reflows=0,writes=0;
const items=[{tagName:'SUP',style:{getPropertyValue:()=>'',setProperty:(k,v,imp)=>styles[0][k]=[v,imp]}},{tagName:'SPAN',style:{getPropertyValue:()=> 'super',setProperty:(k,v,imp)=>styles[1][k]=[v,imp]}}];
function element(tag){return {tag,style:{},dataset:{},classList:{add(){}},children:[],setAttribute(){},append(...els){this.children.push(...els)},remove(){calls.push(['shield removed',clock])},addEventListener(){}}}
const body={classList:{add:k=>state.add(k),remove:k=>state.delete(k),contains:k=>state.has(k)},append(el){openingLayer=el;calls.push(['shield attached',clock])}};
const main={scrollTop:200,scrollHeight:1000,clientHeight:400,addEventListener(){}},shelf={addEventListener(){}},panel={},read={style:{display:'none'}},view={replaceChildren(){calls.push(['old pages cleared',clock])},querySelectorAll(){return []}};
const ctx={console,performance:{now:()=>clock},innerWidth:410,innerHeight:760,cols:1,bookId:0,books:[{t:'Book A'},{t:'Book B'}],pages:['Old page'],titles:[],document:{querySelector:()=>main,getElementById:id=>({shelf,panel,read,view})[id],body,createElement(tag){if(tag==='template')return {content:{querySelectorAll:()=>items},innerHTML:'<sup>x</sup>'};return element(tag)}},requestAnimationFrame:f=>frames.push(f),setTimeout,clearTimeout,shelf(){},hidePanel(){},scheduleReflow(){reflows++},modal(){failures++},
 FoldBridge:{setReaderMode(on){if(on)assert(state.has('foldLocalOpening'));else assert(!state.has('foldLocalOpening'));calls.push([on?'native enter':'native exit',clock]);ctx.innerHeight=on?820:760}},
 async enter(){assert(state.has('foldLocalOpening'));const ready=await ctx.foldLocalEnterImmersive();if(!ready)return false;
  calls.push(['reader displayed',clock]);read.style.display='block';state.add('foldReading');ctx.scheduleReflow();
  const id=ctx.bookId;const ok=await new Promise(resolve=>pending.push(resolve));
  if(!ok||ctx.bookId!==id)return false;
  ctx.pages=['Correct page '+id];drawCount++;calls.push(['page drawn',clock]);return true;},
 back(){if(!ctx.foldLocalOpeningInProgress())writes++;state.delete('foldReading');main.scrollTop=0;read.style.display='none';ctx.bookId=-1;ctx.foldLocalExitImmersive()},
 htmlOf(){return '<sup>x</sup><span style="vertical-align: super">y</span>'}};
ctx.window=ctx;vm.createContext(ctx);vm.runInContext(fs.readFileSync('official-v1/v1.2-r2/assets/library-stability.js','utf8'),ctx);
async function advance(n=80){for(let i=0;i<n;i++){clock+=16;const next=frames;frames=[];next.forEach(f=>f(clock));for(let j=0;j<5;j++)await Promise.resolve();if(state.has('foldLocalOpening')&&openingLayer?.children[1]?.style.transform)flaps.push({wide:openingLayer.dataset.wide,transform:openingLayer.children[1].style.transform,opacity:openingLayer.children[1].style.opacity,clock})}}
(async()=>{
 ctx.htmlOf({u:'https://docs.google.com/document/d/example'});for(const v of styles){assert.deepEqual(v['vertical-align'],['.5em','important']);assert.deepEqual(v['line-height'],['0','important']);assert(!v['font-size'])}
 const entry=ctx.enter();await advance();
 // Actual reader is displaying its still-blank surface behind the overlay.
 assert.equal(read.style.display,'block');assert(state.has('foldLocalOpening'));assert.equal(ctx.pages.length,0);assert.equal(reflows,0);
 pending.shift()(true);await advance();assert(await entry);assert(!state.has('foldLocalOpening'));assert.equal(ctx.pages[0],'Correct page 0');
 const at=name=>calls.find(x=>x[0]===name)[1];
 assert(at('native enter')>=at('shield attached')+32);assert(at('reader displayed')>=at('native enter')+320);assert(at('shield removed')>at('page drawn'));
 assert(flaps.some(x=>x.wide==='0'&&x.transform.startsWith('rotateY(-')&&x.clock>at('page drawn')));
 assert(openingLayer.children[1].children[0].children[0].textContent==='Book A');
 assert(openingLayer.children[1].style.opacity==='0');
 const beforeClose=clock;ctx.back();assert(!state.has('foldLocalOpening'));assert.equal(main.scrollTop,200);assert.equal(read.style.display,'none');assert(calls.some(x=>x[0]==='native exit'&&x[1]===beforeClose));await advance();
 // Cancel a slow opening and reopen a different book before it completes:
 // no old pages, stale callback or saved position write.
 const beforeWrites=writes;ctx.bookId=0;const slow=ctx.enter();await advance();ctx.back();assert.equal(writes,beforeWrites);assert(!state.has('foldLocalOpening'));ctx.bookId=1;const next=ctx.enter();await advance();pending.shift()(true);await advance();assert.equal(await slow,false);assert(state.has('foldLocalOpening'));pending.shift()(true);await advance();assert(await next);assert.equal(ctx.pages[0],'Correct page 1');assert.equal(drawCount,2);assert.equal(failures,0);
 ctx.back();
 ctx.bookId=0;ctx.cols=2;ctx.innerWidth=1100;ctx.innerHeight=700;const wide=ctx.enter();await advance();pending.shift()(true);await advance();assert(await wide);
 assert(flaps.some(x=>x.wide==='1'&&x.transform.startsWith('rotateY(-')));assert(openingLayer.children[1].style.transform==='rotateY(-180.000deg)');assert(!state.has('foldLocalOpening'));ctx.back();
 ctx.bookId=0;const failed=ctx.enter();await advance();pending.shift()(false);await advance();assert.equal(await failed,false);assert(!state.has('foldLocalOpening'));assert.equal(read.style.display,'none');assert.equal(failures,1);
 console.log('PASS: opening overlay survives unfinished pagination, only the correct page is revealed, immediate shelf return, cancellation and failure recover without stale progress.');
})().catch(e=>{console.error(e);process.exit(1)});
