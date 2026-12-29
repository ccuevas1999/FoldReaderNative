const fs=require('fs'),vm=require('vm'),assert=require('assert');
const full=fs.readFileSync('official-v1/v1.2/assets/v35.js','utf8');
const snippet=full.slice(full.indexOf(' const HOLD_MS='),full.indexOf(' // User requested a safe cache'));
let time=1000,next=1,timers=new Map(),frames=new Map(),opens=[],saves=0,scroll=200,busy=false,renderCount=0;
function node(cls=''){
 const handlers={},classes=new Set(cls.split(' ').filter(Boolean));
 const n={handlers,style:{},dataset:{},isConnected:true,classList:{add(...ks){ks.forEach(k=>classes.add(k))},remove(...ks){ks.forEach(k=>classes.delete(k))},contains(k){return classes.has(k)}},
  addEventListener(type,fn){(handlers[type]??=[]).push(fn)},setAttribute(){},removeAttribute(){},getAttribute(k){return k==='aria-busy'&&busy?'true':null},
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
vm.createContext(ctx);vm.runInContext(snippet+';window.debugGesture=()=>({down,drag,flingFrame});',ctx);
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
down();assert(move(40,294).prevented);assert.equal(scroll,206);assert(debug().down.scrolling);move(40,194);assert.equal(scroll,306);advance(600);assert(!debug().down.held);assert(!debug().drag);move(42,174);up(42,174);assert(click().prevented,'swipe cannot open the book');let from=scroll;advance(16);assert(scroll>from,'release preserves momentum');
const stoppedScroll=scroll;down();advance(16);assert.equal(scroll,stoppedScroll,'new contact stops momentum');up(40,300);assert(!click().prevented,'new tap is not blocked by preceding swipe');
scroll=500;down();move(80,330);assert.equal(scroll,470,'diagonal downward swipe scrolls up');up(80,330);assert(click().prevented);down();cancel();advance(100);
scroll=600;busy=true;down();move(40,250);assert.equal(scroll,650,'busy covers can still scroll');up(40,250);busy=false;dispatch(doc,'pointerdown',ev(300,200));advance(32);
scroll=400;down();move(65,300);advance(550);assert(!debug().down.held);assert(!debug().drag);move(70,250);assert.equal(scroll,450,'horizontal onset can become vertical scrolling');up(70,250);assert(click().prevented);dispatch(doc,'pointerdown',ev(300,200));
scroll=0;down();move(40,350);assert.equal(scroll,0);move(40,320);assert.equal(scroll,30,'reversing at boundary scrolls immediately');cancel();let after=scroll;advance(300);assert.equal(scroll,after,'cancellation stops fling');
down();advance(530);assert(debug().down.held);up(40,300);assert.deepEqual(opens,['A']);assert(click().prevented,'long hold opens options and not reader');
down();advance(530);move(180,300);assert(debug().drag,'deliberate hold then drag reorders');up(180,300);assert(!debug().drag);assert.equal(saves,1);assert.deepEqual(books.map(b=>b.t),['B','A','C']);assert(renderCount>0);
// Keyboard/accessibility click must not be swallowed by touch suppression.
assert(!dispatch(cards[0].cover,'click',ev(0,0,{detail:0})).prevented);
console.log('PASS: tap, vertical/diagonal cover-origin swipes, momentum and stop, busy covers, reversals, click suppression, cancellation, hold options, reorder, keyboard clicks.');
