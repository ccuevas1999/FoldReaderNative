const fs=require('fs'),vm=require('vm'),assert=require('assert');
const full=fs.readFileSync('official-v1/v1.2-r3/assets/v35.js','utf8');
const snippet=full.slice(full.indexOf(' const HOLD_MS='),full.indexOf(' // User requested a safe cache'));
let time=1000,next=1,timers=new Map(),frames=new Map(),opens=[],saves=0,scroll=200,busy=false,renderCount=0;
function node(cls=''){
 const handlers={},classes=new Set(cls.split(' ').filter(Boolean));
 const n={handlers,style:{},dataset:{},isConnected:true,classList:{add(...ks){ks.forEach(k=>classes.add(k))},remove(...ks){ks.forEach(k=>classes.delete(k))},contains(k){return classes.has(k)}},
  addEventListener(type,fn){(handlers[type]??=[]).push(fn)},removeEventListener(type,fn){handlers[type]=(handlers[type]||[]).filter(f=>f!==fn)},setAttribute(){},removeAttribute(){},getAttribute(k){return k==='aria-busy'&&busy?'true':null},
  getBoundingClientRect(){return {left:0,top:0,width:100,height:140}},setPointerCapture(){},remove(){},append(){},cloneNode(){return node('cover')}};
 return n;
}
const ui=node(),read=node();read.style.display='none';
const main=node();Object.defineProperties(main,{scrollTop:{get:()=>scroll,set:v=>{scroll=Math.max(0,Math.min(1000,v))}},scrollHeight:{get:()=>1600},clientHeight:{get:()=>600}});
const books=[{t:'A'},{t:'B'},{t:'C'}],cards=books.map((b,i)=>{const card=node('book'),cover=node('cover');card._foldBook=b;card.querySelector=()=>cover;card.getBoundingClientRect=()=>({left:i*110,top:0,width:100,height:140});card.cover=cover;card.closest=()=>card;return card});
const shelfNode=node();shelfNode.querySelectorAll=sel=>sel==='.book'?cards:sel==='.fold35DropTarget'?cards.filter(x=>x.classList.contains('fold35DropTarget')):[];
const doc=node();doc.body=ui;doc.querySelector=()=>main;doc.elementFromPoint=()=>cards[1];
const win=node();
const ctx={window:win,document:doc,read,shelfNode,books,bookId:-1,navigator:{vibrate(){}},performance:{now:()=>time},Date:{now:()=>time},save:()=>saves++,setTimeout:(fn,delay)=>{const id=next++;timers.set(id,{fn,at:time+delay});return id},clearTimeout:id=>timers.delete(id),requestAnimationFrame:fn=>{const id=next++;frames.set(id,fn);return id},cancelAnimationFrame:id=>frames.delete(id),console};
win.shelf=()=>renderCount++;win.coverSettings=i=>opens.push(books[i].t);win.matchMedia=()=>({matches:false});
vm.createContext(ctx);vm.runInContext(snippet+';window.debugGesture=()=>({down,drag,holdTouchBlock});',ctx);
function advance(ms){time+=ms;for(const [id,t] of [...timers])if(t.at<=time){timers.delete(id);t.fn()};const f=[...frames];frames.clear();for(const [,fn] of f)fn(time)}
function ev(x,y,extras={}){return {button:0,isPrimary:true,pointerType:'touch',pointerId:1,clientX:x,clientY:y,cancelable:true,detail:1,target:cards[0].cover,preventDefault(){this.prevented=true},stopImmediatePropagation(){this.stopped=true},stopPropagation(){this.stopped=true},...extras}}
function dispatch(el,type,e){for(const fn of el.handlers[type]||[])fn(e);return e}
function down(x=40,y=300,extras={}){let e=ev(x,y,extras);dispatch(doc,'pointerdown',e);dispatch(cards[0].cover,'pointerdown',e)}
function move(x,y,ms=16){advance(ms);const e=dispatch(doc,'pointermove',ev(x,y));advance(8);return e}
function up(x,y){return dispatch(doc,'pointerup',ev(x,y))}
function click(){return dispatch(cards[0].cover,'click',ev(40,300))}
function cancel(){dispatch(doc,'pointercancel',ev(40,300))}
function tap(){down();up(40,300);return click()}
const debug=()=>win.debugGesture();
assert(!tap().prevented,'normal tap must still open');
down();assert(!move(40,294).prevented);assert.equal(scroll,200,'native compositor alone owns scrollTop');assert(debug().down.scrolling);
move(40,194);assert.equal(scroll,200);advance(600);assert(!debug().down.held);assert(!debug().drag);assert(!debug().holdTouchBlock);
cancel();assert(!debug().down);assert(click().prevented,'cancelled native swipe must not open book');
scroll=500;down();assert(!move(80,330).prevented);assert(debug().down.scrolling);up(80,330);assert(click().prevented);
scroll=600;busy=true;down();move(40,250);assert(debug().down.scrolling);assert.equal(scroll,600);up(40,250);busy=false;
down();move(65,300);advance(550);assert(!debug().down.held);move(70,250);assert(debug().down.scrolling);up(70,250);
down();advance(530);assert(debug().down.held&&debug().holdTouchBlock);up(40,300);assert.deepEqual(opens,['A']);assert(!debug().holdTouchBlock);assert(click().prevented);
down();advance(530);move(180,300);assert(debug().drag,'deliberate hold then drag reorders');up(180,300);assert(!debug().drag&&!debug().holdTouchBlock);assert.equal(saves,1);assert.deepEqual(books.map(b=>b.t),['B','A','C']);assert(renderCount>0);
// Keyboard/accessibility click must not be swallowed by touch suppression.
assert(!dispatch(cards[0].cover,'click',ev(0,0,{detail:0})).prevented);
console.log('PASS: tap, vertical/diagonal cover-origin swipes, native scroll without JS writes, busy covers, reversals, click suppression, cancellation, hold options, reorder, keyboard clicks.');
