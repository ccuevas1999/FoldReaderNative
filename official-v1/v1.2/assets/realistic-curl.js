/* FoldReader 1.2: realistic page curl. */
(()=>{
'use strict';
const get=id=>document.getElementById(id),view=get('view'),read=get('read');
if(!view||!read)return;
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
// Retire all alternate animation choices, including previously saved values.
const mode=()=> 'realistic';
function selectMode(){try{localStorage.setItem('foldLocalCurlModeV1','realistic');localStorage.setItem('fold36FlipStyle','classic');localStorage.setItem('foldFx','Curl')}catch(_){}}
selectMode();try{anim='Curl'}catch(_){}
function cornerAt(rect,x,y,dir){
 const w=rect.width,h=rect.height;
 const edge=dir>0?rect.right-x:x-rect.left;
 const yLocal=y-rect.top;
 // Both near the outside edge AND an actual corner. Never reclassify
 // the gesture once the finger moves. A center pull stays horizontal.
 if(edge<0||edge>Math.min(48,w*.12))return 0;
 const zone=Math.min(48,h*.09);
 return yLocal>=0&&yLocal<=zone?1:yLocal>=h-zone&&yLocal<=h?-1:0;
}
const oldVisual=window.visual,oldSettle=window.settle,oldDraw=window.draw,oldBack=window.back;
let current=null,gesture=null,pendingFrame=0,pendingPose=null;
function discardFrame(){if(pendingFrame)cancelAnimationFrame(pendingFrame);pendingFrame=0;pendingPose=null}
function clear(){discardFrame();if(current){
 const c=current;current=null;c.layer.remove();c.reveal.remove();c.front.shade.remove();
 c.front.el.classList.remove('foldLocalCurlLive');
 // Restore only the two properties that the turn owned.
 c.front.el.style.clipPath=c.priorClip;c.front.el.style.zIndex=c.priorZ;
 read.classList.remove('foldLocalCurlActive');
}}
function cancelForViewport(){if(current&&drag){drag=null;working=false;down=null;clear();if(bookId>=0)draw(spread)}else clear();gesture=null}
view.addEventListener('pointerdown',e=>{
 if(mode()!=='realistic'||!e.isPrimary||e.button!==0||working||bookId<0)return;
 const r=view.getBoundingClientRect(),x=(e.clientX-r.left)/r.width;
 if(x>.76||x<.24){
  const dir=x>.76?1:-1,leaves=[...view.children].filter(el=>el.classList.contains('leaf'));
  const leaf=leaves[dir>0?cols-1:0],lr=leaf?.getBoundingClientRect()||r;
  const y0=clamp((e.clientY-lr.top)/lr.height,0,1);
  gesture={id:e.pointerId,dir,corner:cornerAt({left:lr.left,right:lr.left+lr.width,top:lr.top,width:lr.width,height:lr.height},e.clientX,e.clientY,dir),y0,y:y0,x:e.clientX,t:performance.now(),v:0,released:false,cancel:false};
 }
 else gesture=null;
},true);
view.addEventListener('pointermove',e=>{
 if(!gesture||e.pointerId!==gesture.id||gesture.released)return;
 const t=performance.now(),dt=t-gesture.t,r=view.getBoundingClientRect();
 if(dt>0){const v=-gesture.dir*(e.clientX-gesture.x)/dt;const weight=1-Math.exp(-dt/32);gesture.v+=(v-gesture.v)*weight;gesture.t=t;gesture.x=e.clientX;
  const y=clamp((e.clientY-r.top)/r.height,0,1);gesture.y+=(y-gesture.y)*(1-Math.exp(-dt/20));
 }
},true);
for(const name of ['pointerup','pointercancel'])view.addEventListener(name,e=>{
 if(gesture&&gesture.id===e.pointerId){gesture.released=true;gesture.cancel=name==='pointercancel';if(performance.now()-gesture.t>100)gesture.v=0}
},true);
// Cut an original, unwarped rectangular leaf into two complementary polygons.
// One continuous face remains stationary; the reverse face is reflected about
// the same crease. The actual touched corner is reflected to the finger.
function clipHalf(poly,mid,n,keepPositive){
 const result=[],distance=p=>(p.x-mid.x)*n.x+(p.y-mid.y)*n.y;
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],da=distance(a),db=distance(b),insideA=keepPositive?da>=-1e-7:da<=1e-7,insideB=keepPositive?db>=-1e-7:db<=1e-7;
  if(insideA)result.push(a);
  if(insideA!==insideB){const t=da/(da-db);result.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t})}
 }
 return result;
}
// Both endpoints of the inner edge must stay in the stationary half-plane.
 // Limit extreme vertical drags to the physically valid crease range, then
 // progressively straighten the crease as it approaches the spine.
function spineDy(W,H,anchorY,distance,dy){
 if(distance<=.00001||distance>=2*W-.00001)return 0;
 const allowed=distance*(W-distance/2);
 const valid=v=>Math.max(v*anchorY+v*v/2,-v*(H-anchorY)+v*v/2)<=allowed+1e-8;
 if(valid(dy))return dy;
 let lo=0,hi=1;
 for(let i=0;i<28;i++){const mid=(lo+hi)/2;if(valid(dy*mid))lo=mid;else hi=mid}
 return dy*lo*.999999;
}
function geometry(W,H,dir,anchorY,distance,dy){
 dy=spineDy(W,H,anchorY,distance,dy);
 const anchor={x:dir>0?W:0,y:anchorY};
 const target={x:anchor.x-dir*distance,y:anchor.y+dy};
 const len=Math.hypot(target.x-anchor.x,target.y-anchor.y);
 const n=len>1e-6?{x:(anchor.x-target.x)/len,y:(anchor.y-target.y)/len}:{x:dir,y:0};
 const mid={x:(anchor.x+target.x)/2,y:(anchor.y+target.y)/2};
 const rect=[{x:0,y:0},{x:W,y:0},{x:W,y:H},{x:0,y:H}];
 const front=clipHalf(rect,mid,n,false),fold=clipHalf(rect,mid,n,true);
 const t=2*(mid.x*n.x+mid.y*n.y),rxx=1-2*n.x*n.x,rxy=-2*n.x*n.y,ryy=1-2*n.y*n.y;
 // Compose reflection with the reverse side's original horizontal orientation.
 const matrix=[-rxx,-rxy,rxy,ryy,rxx*W+t*n.x,rxy*W+t*n.y];
 const back=fold.map(p=>({x:W-p.x,y:p.y}));
 const cast=back.map(p=>({x:matrix[0]*p.x+matrix[2]*p.y+matrix[4],y:matrix[1]*p.x+matrix[3]*p.y+matrix[5]}));
 return {anchor,target,n,mid,front,fold,back,matrix,cast};
}
const polygon=points=>points.length>=3?'polygon('+points.map(p=>p.x.toFixed(3)+'px '+p.y.toFixed(3)+'px').join(',')+')':'polygon(0 0,0 0,0 0)';
// Keep the exact live outgoing element in its original flex slot. It is
// never cloned, removed, resized, restyled or transformed during the turn.
// Only the clip-path of that element is animated. The revealed and reverse
// leaves use the same normal makePage() pipeline and exact leaf dimensions.
function shadeFor(el){const shade=document.createElement('div');shade.className='foldLocalCurlCrease';el.append(shade);return shade}
function face(el,W,H){
 el.classList.add('foldLocalCurlFace');el.setAttribute('aria-hidden','true');
 Object.assign(el.style,{width:W+'px',height:H+'px',left:'0',top:'0',margin:'0'});
 return {el,shade:shadeFor(el)};
}
function shadowLayer(kind){
 const wrapper=document.createElement('div'),shape=document.createElement('div');
 wrapper.className='foldLocalCurlCast '+kind;shape.className='foldLocalCurlCastShape';wrapper.append(shape);return {wrapper,shape};
}
function prepare(d,source,under,reverse){
 const rect=source.getBoundingClientRect(),vr=view.getBoundingClientRect();
 const W=rect.width,H=rect.height,origin=rect.left-vr.left;
 if(!(W>0&&H>0))return null;
 const layer=document.createElement('div');layer.className='foldLocalCurlLayer';layer.setAttribute('aria-hidden','true');layer.inert=true;
 const reveal=document.createElement('div');reveal.className='foldLocalCurlReveal';reveal.setAttribute('aria-hidden','true');reveal.inert=true;
 const front={el:source,shade:shadeFor(source)},back=face(reverse,W,H),flap=document.createElement('div');flap.className='foldLocalCurlFlap';
 const farShadow=shadowLayer('foldLocalCurlFarShadow'),nearShadow=shadowLayer('foldLocalCurlNearShadow');
 reveal.append(face(under,W,H).el);flap.append(back.el);layer.append(farShadow.wrapper,nearShadow.wrapper,flap);
 Object.assign(reveal.style,{left:origin+'px',width:W+'px',height:H+'px'});
 Object.assign(flap.style,{left:origin+'px',width:W+'px',height:H+'px'});
 const dir=d.dir>0?1:-1,g=gesture?.dir===d.dir?gesture:null;
 const corner=g?.corner||0,anchorY=corner===1?0:corner===-1?H:H*.5;
 current={d,layer,reveal,front,back,flap,farShadow,nearShadow,priorClip:source.style.clipPath,priorZ:source.style.zIndex,W,H,fullWidth:view.clientWidth,viewportH:view.clientHeight,origin,dir,anchorY,corner,pose:{distance:0,dy:0}};
 source.classList.add('foldLocalCurlLive');source.style.zIndex='2';
 read.classList.add('foldLocalCurlActive','foldPageTurning');
 view.append(reveal,layer);
 return current;
}
const oldStartTurn=window.startTurn;
window.startTurn=function(dir,touchY){
 if(mode()!=='realistic')return oldStartTurn.apply(this,arguments);
 if(working||bookId<0)return false;
 const to=spread+dir,max=Math.ceil(pages.length/cols)-1;
 if(to<0||to>max)return false;
 const leaves=[...view.children].filter(el=>el.classList.contains('leaf')),side=dir>0?cols-1:0,source=leaves[side];
 if(!source)return false;
 const d={from:spread,to,dir,p:0,touchY};
 try{
   // The original outgoing page remains a direct child with its existing
   // styles, line breaks, highlights, font metrics and exact fractional width.
   const under=makePage(to*cols+side),reverse=makePage(to*cols+(dir>0?0:cols-1));
   const c=prepare(d,source,under,reverse);if(!c)throw Error('No page dimensions');
   working=true;drag=d;apply(c,gesturePose(c,0));return true;
 }catch(error){
   clear();read.classList.remove('foldPageTurning');working=false;drag=null;
   console.warn('Page curl unavailable',error);return false;
 }
};
function placeShade(shade,mid,n,width,H,W,reverse,strength){
 const local=reverse?{x:W-mid.x,y:mid.y}:mid;
 const normal=reverse?{x:-n.x,y:n.y}:n;
 Object.assign(shade.style,{left:local.x+'px',top:local.y+'px',width:width+'px',height:Math.hypot(W,H)*2.1+'px',transform:'translate(-50%,-50%) rotate('+Math.atan2(normal.y,normal.x)+'rad)',opacity:String(strength)});
}
function apply(c,pose){
 const {W,H,dir,anchorY,front,back,flap,farShadow,nearShadow}=c;
 const distance=clamp(pose.distance,0,W*2),dy=clamp(pose.dy,-H*.85,H*.85);
 const g=geometry(W,H,dir,anchorY,distance,dy);
 c.pose={distance,dy:g.target.y-anchorY};
 front.el.style.clipPath=polygon(g.front);back.el.style.clipPath=polygon(g.back);
 // No display/visibility toggles or layer replacement at the thin corner.
 // Keep the compositor surfaces alive, even for a degenerate polygon.
 flap.style.opacity=g.fold.length>=3?String(clamp(distance/3,0,1)):'0';
 back.el.style.transform='matrix('+g.matrix.map(v=>v.toFixed(8)).join(',')+')';
 const bend=Math.sin(Math.PI*distance/(2*W)),width=clamp(W*.095,24,58)*(.45+.55*bend);
 placeShade(front.shade,g.mid,g.n,width*1.38,H,W,false,1*bend);
 placeShade(back.shade,g.mid,g.n,width*1.8,H,W,true,1*bend);
 // Cast the actual folded silhouette onto the reading surface. The shadows
 // sit above both the stationary face and the revealed page, below the flap.
 // This is independent of the crease highlights and follows the corner.
 const shape=polygon(g.cast.map(p=>({x:p.x+c.origin,y:p.y})));
 const active=distance>.05&&g.fold.length>=3&&bend>.0001;
 for(const [shadow,blur,dx,dy,opacity] of [
   [farShadow,clamp(W*.046,12,27),dir*clamp(W*.066,14,37)*bend,clamp(H*.019,7,20)*bend,.48*bend],
   [nearShadow,clamp(W*.016,4,10),dir*(3+7*bend),3+4*bend,.32*bend]
 ]){
   shadow.shape.style.clipPath=shape;
   Object.assign(shadow.wrapper.style,{visibility:'visible',transform:'translate('+dx.toFixed(2)+'px,'+dy.toFixed(2)+'px)',filter:'blur('+blur.toFixed(2)+'px)',opacity:(active?opacity:0).toFixed(3)});
 }
 flap.style.filter='none';
}
function ensure(d){return current?.d===d?current:null}
function gesturePose(c,p){
 const g=gesture?.dir===c.d.dir?gesture:null;
 // Keep the first movement close to the finger, accelerate naturally,
 // and stop at exactly 80 percent of the full two-width paper travel.
 const q=clamp(p,0,1),distance=Math.min(1.6,q+.6*q*q)*c.W;
 let dy=g&&c.corner?(g.y-g.y0)*c.H:0;
 // A horizontal pull from a corner introduces an inward curl so the crease
 // starts diagonally at that corner rather than lifting the entire edge.
 if(c.corner){const bias=c.corner*Math.min(distance*.62,c.H*.20);dy+=bias*Math.max(0,1-Math.abs(dy)/(Math.abs(bias)+12))}
 const t=clamp((distance-c.W)/c.W,0,1);dy*=1-t*t*(3-2*t);
 return {distance,dy};
}
window.visual=function(d,p){
 if(mode()!=='realistic'||d._foldLocalFallback)return oldVisual.apply(this,arguments);
 const c=ensure(d);if(!c)return oldVisual.apply(this,arguments);
 if(c.fullWidth!==view.clientWidth||c.viewportH!==view.clientHeight){cancelForViewport();return}
 pendingPose=gesturePose(c,p);
 if(!pendingFrame)pendingFrame=requestAnimationFrame(()=>{
   pendingFrame=0;const pose=pendingPose;pendingPose=null;
   if(current!==c||!pose)return;
   if(c.fullWidth!==view.clientWidth||c.viewportH!==view.clientHeight){cancelForViewport();return}
   try{apply(c,pose)}catch(error){console.warn('Page curl cancelled',error);cancelForViewport()}
 });
};
window.settle=function(commit){
 if(mode()!=='realistic'||!drag||drag._foldLocalFallback)return oldSettle.apply(this,arguments);
 const d=drag,g=gesture?.dir===d.dir?gesture:null;
 if(d._localSettling)return;d._localSettling=true;
 const first=clamp(d.p||0,0,1),v=g?.released&&!g.cancel?Math.max(0,g.v):0;
 commit=!!commit||!!(g?.released&&!g.cancel&&first>.075&&v>.55);if(g?.cancel)commit=false;
 let c;try{c=ensure(d)}catch(_){}
 if(!c)return oldSettle.call(this,commit)
 // Flush the last finger pose before beginning the automatic settle.
 const last=pendingPose;discardFrame();if(last)apply(c,last);
 const origin={...c.pose},end=commit?{distance:c.W*2,dy:0}:{distance:0,dy:0};
 // A tap starts at the same physical corner geometry, then completes the
 // turn automatically. Dragging transitions smoothly from the exact pose.
 const start=performance.now(),remaining=Math.abs(end.distance-origin.distance)/(2*c.W);
 const duration=commit?clamp(225+remaining*400-v*40,180,625):clamp(180+remaining*300,180,365);
 function tick(t){
  if(bookId<0||drag!==d){clear();return}
  const f=clamp((t-start)/duration,0,1),ease=1-Math.pow(1-f,commit?2.25:3);
  const pose={distance:origin.distance+(end.distance-origin.distance)*ease,dy:origin.dy*(1-ease)};
  // For a tap from a corner, bow toward the center during the first half.
  if(commit&&origin.distance<1&&c.corner)pose.dy+=c.corner*Math.min(c.W*.40,c.H*.13)*Math.sin(Math.PI*ease);
  try{apply(c,pose)}catch(err){cancelForViewport();return}
  if(commit&&pose.distance>=c.W&&!d._soundFired){d._soundFired=true;rustle()}
  if(f<1)requestAnimationFrame(tick);else{clear();gesture=null;drag=null;working=false;setSpread(commit?d.to:d.from);if(commit&&!d._soundFired)rustle()}
 }
 requestAnimationFrame(tick);
};
window.draw=function(...args){clear();return oldDraw.apply(this,args)};
window.back=function(...args){clear();gesture=null;return oldBack.apply(this,args)};
const oldViewport=window.foldViewportChanged;
window.foldViewportChanged=function(...args){if(current&&(current.fullWidth!==view.clientWidth||current.viewportH!==view.clientHeight))cancelForViewport();return oldViewport?.apply(this,args)};
window.addEventListener('resize',()=>{if(current&&(current.fullWidth!==view.clientWidth||current.viewportH!==view.clientHeight))cancelForViewport()},{passive:true});
})();
