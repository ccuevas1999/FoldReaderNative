const fs=require('fs'),vm=require('vm'),assert=require('assert');
const src=fs.readFileSync('official-v1/v1.2/assets/realistic-curl.js','utf8').replace(/\}\)\(\);\s*$/, 'window._test={geometry,spineDy,gesturePose,mode,selectMode,prepare,apply,clear,cornerAt};})();');
const storage={};let frames=[],clock=0,soundCount=0,nextFrame=0;
function element(cls=''){
 const e={className:cls,style:{},dataset:{},children:[],offsetWidth:0,offsetHeight:0,offsetLeft:0,clientWidth:0,clientHeight:0,
 setAttribute(){},removeAttribute(){},classList:{contains(k){return e.className.split(' ').includes(k)},add(...ks){e.className=[...new Set([...e.className.split(' '),...ks])].join(' ')},remove(k){e.className=e.className.split(' ').filter(x=>x!==k).join(' ')}},querySelectorAll(){return []},append(...nodes){for(let n of nodes){this.children.push(n);n.parent=this}},
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this)},querySelector(sel){return this.children.find(x=>x.className.includes(sel.slice(1)))||null},
 cloneNode(){return element(this.className)},handlers:{},addEventListener(type,fn){(this.handlers[type]??=[]).push(fn)},getBoundingClientRect(){return {left:this.offsetLeft,top:0,width:this.clientWidth,height:this.clientHeight}}};return e;
}
const view=element('view'),read=element('read');
const s={console,document:{getElementById(id){return ({view,read})[id]},createElement(){return element()}},localStorage:{getItem:k=>storage[k]??null,setItem:(k,v)=>storage[k]=String(v)},performance:{now:()=>clock},requestAnimationFrame:f=>{const id=++nextFrame;frames.push({id,f});return id},cancelAnimationFrame:id=>{frames=frames.filter(v=>v.id!==id)},bookId:0,working:false,drag:null,down:null,spread:0,cols:1,pages:Array(8).fill('<p>text</p>'),makePage(){return element('leaf')},startTurn(){throw Error('unexpected fallback')},rustle(){soundCount++},setSpread(n){s.spread=n;s.draw(n)},addEventListener(){},draw(){view.children=[]},back(){s.bookId=-1},visual(){},settle(){},modal(){},foldViewportChanged(){}};
s.window=s;vm.createContext(s);vm.runInContext(src,s);
const {geometry,gesturePose,cornerAt}=s._test;
const r={left:400,right:800,top:0,width:400,height:780};
assert.equal(cornerAt(r,793,17,1),1);assert.equal(cornerAt(r,793,765,1),-1);
for(let y of [60,100,180,390,600,720])assert.equal(cornerAt(r,793,y,1),0);
assert.equal(cornerAt(r,690,17,1),0);assert.equal(cornerAt(r,407,18,-1),1);
storage.foldLocalCurlModeV1='apple';assert.equal(s._test.mode(),'realistic');
function next(){clock+=16;const queued=frames;frames=[];queued.forEach(o=>o.f(clock))}

function area(q){if(q.length<3)return 0;return Math.abs(q.reduce((a,v,i)=>{const n=q[(i+1)%q.length];return a+v.x*n.y-v.y*n.x},0))/2}
let count=0;
for(const W of [360,670])for(const H of [640,900])for(const dir of [-1,1])for(const y of [0,H*.25,H*.5,H])for(const i of Array.from({length:51},(_,j)=>j))for(const factor of [-1.3,-.5,0,.5,1.3]){
 const d=W*2*i/50,dy=Math.sin(Math.PI*i/50)*factor*H;
 const g=geometry(W,H,dir,y,d,dy);
 assert(Math.abs(area(g.front)+area(g.fold)-W*H)<.001);
 assert(Math.abs(area(g.back)-area(g.fold))<.001);
 const [a,b,c,e,tx,ty]=g.matrix;
 assert(Math.abs(a*(W-g.anchor.x)+c*g.anchor.y+tx-g.target.x)<.001);
 assert(Math.abs(b*(W-g.anchor.x)+e*g.anchor.y+ty-g.target.y)<.001);
 assert(Math.abs(a*e-b*c-1)<.00001);assert(Math.abs(a*a+b*b-1)<1e-8);assert(Math.abs(c*c+e*e-1)<1e-8);assert(Math.abs(a*c+b*e)<1e-8);
 const spine=dir>0?0:W;
 for(const sy of [0,H]){const normalDistance=(spine-g.mid.x)*g.n.x+(sy-g.mid.y)*g.n.y;assert(normalDistance<.00001,JSON.stringify({W,H,dir,y,d,dy,normalDistance}));}
 assert(g.cast.every(v=>Number.isFinite(v.x+v.y)));assert(Math.abs(area(g.cast)-area(g.fold))<.001);
 if(i===0)assert(area(g.fold)<.001);
 if(i===50){assert(area(g.front)<.001);assert(Math.abs(a-1)<.001&&Math.abs(ty)<.001&&Math.abs(tx+dir*W)<.001)}
 count++;
}
let pose=gesturePose({d:{dir:1},W:400,H:800,corner:1},.25);
assert(pose.dy>0);assert(area(geometry(400,800,1,0,pose.distance,pose.dy).fold)<area(geometry(400,800,1,400,pose.distance,0).fold));
let last=-1;
for(let i=0;i<=100;i++){let p=gesturePose({d:{dir:1},W:400,H:800,corner:0},i/100);assert(p.distance>=last);last=p.distance}
assert(Math.abs(last-640)<.00001);
assert(gesturePose({d:{dir:1},W:400,H:800,corner:0},1.5).distance===640);
console.log('PASS',count,'single-sheet geometries, exact area partition, reflected corner, spine anchored, and shadow projection; manual limit 80%.');
function start(dir,p,cols=2){
 s.bookId=0;s.working=false;s.drag=null;s.spread=1;s.cols=cols;view.children=[];view.clientWidth=400*cols;view.clientHeight=780;
 const leaves=Array.from({length:cols},(_,i)=>{let l=element('leaf');l.clientWidth=400;l.clientHeight=780;l.offsetLeft=i*400;l.style.fontSize='19px';l.style.width='';return l});
 view.append(...leaves);const source=leaves[dir>0?cols-1:0],before=source.style.fontSize;
 assert(s.startTurn(dir,78));s.drag.p=p;s.visual(s.drag,p);next();
 assert(view.querySelector('.foldLocalCurlLayer'));
 assert.equal(view.children[dir>0?cols-1:0],source,'original live page must remain in its flex slot');
 assert.equal(source.style.fontSize,before);assert.equal(source.style.width,'');assert.equal(source.style.transform,undefined);
 const layer=view.querySelector('.foldLocalCurlLayer');assert.equal(layer.children.length,3);
 const shadow=layer.children[0];assert(p===0?shadow.style.opacity==='0.000':shadow.style.opacity>0);assert(shadow.children[0].style.clipPath.startsWith('polygon('));
 for(let i=0;i<=20;i++){
  s.visual(s.drag,i/20);next();assert.equal(source.style.fontSize,before);assert.equal(source.style.width,'');assert.equal(source.style.transform,undefined);assert(!source.style.display);
 }
 s.visual(s.drag,p);next();
}
function finish(){for(let i=0;frames.length&&i<120;i++){next()}assert(!frames.length)}
for(const cols of [1,2]){
 start(1,1,cols);s.settle(true);finish();assert.equal(s.spread,2);assert(!s.working&&!s.drag&&!view.querySelector('.foldLocalCurlLayer'));
 start(-1,.18,cols);s.settle(false);finish();assert.equal(s.spread,1);assert(!view.querySelector('.foldLocalCurlLayer'));
 start(-1,0,cols);s.settle(true);finish();assert.equal(s.spread,0);
 start(1,.3,cols);view.clientWidth+=50;s.foldViewportChanged();assert(!s.drag&&!s.working&&!view.querySelector('.foldLocalCurlLayer'));
}
assert.equal(soundCount,4);
s.bookId=0;s.cols=1;s.spread=1;view.clientWidth=400;view.clientHeight=780;view.children=[];const l=element('leaf');l.clientWidth=400;l.clientHeight=780;view.append(l);
function fire(type,x,y){for(const fn of view.handlers[type])fn({isPrimary:true,button:0,pointerId:3,clientX:x,clientY:y})}
fire('pointerdown',390,390);clock+=16;fire('pointermove',355,12);assert(s.startTurn(1,1));s.visual(s.drag,.28);next();assert.equal(l.style.clipPath.split(',')[0],'polygon(0.000px 0.000px');
assert.equal(s._test.gesturePose({d:{dir:1},W:400,H:780,corner:0},.4).dy,0);
s.settle(false);finish();
console.log('PASS: tight true-corner hit region, locked center pulls, coalesced frames and realistic-only mode.');console.log('PASS: forward/reverse, cancel, one sound per commit, viewport cleanup, unchanged live page element and font styles, stable two cast-shadow layers.');
