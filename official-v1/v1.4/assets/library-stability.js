/* Freeze the bookshelf before the Android bar/inset transition. */
(()=>{
 const main=document.querySelector('body>main'),shelfNode=document.getElementById('shelf'),panel=document.getElementById('panel'),read=document.getElementById('read');
 if(!main||!shelfNode||!read)return;
 let libraryTop=main.scrollTop,shield=null,coverLeaf=null,coverImage=null,coverURL=null,coverPromise=null,loadingPane=null,opening=0,openingBook=null,phase='idle',skipClosePersistence=false,readyPage=false,scrollEpoch=0;
 const body=document.body,frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
 const get=id=>document.getElementById(id);
 window.foldLocalOpeningInProgress=()=>phase==='opening'||skipClosePersistence;
 window.foldLocalOpeningToken=()=>opening;
 function clearOpening(token){
   if(token!==opening)return;
   shield?.remove();shield=null;coverLeaf=null;coverImage=null;loadingPane=null;if(coverURL)URL.revokeObjectURL(coverURL);coverURL=null;coverPromise=null;body.classList.remove('foldLocalOpening');
 }
 function startShield(book){
   const token=++opening;openingBook=book;phase='opening';readyPage=false;shield?.remove();if(coverURL)URL.revokeObjectURL(coverURL);coverURL=null;coverPromise=null;
   shield=document.createElement('div');shield.id='foldLocalOpeningShield';
   shield.setAttribute('role','dialog');shield.setAttribute('aria-label','Opening book');
   shield.setAttribute('aria-modal','true');
   loadingPane=document.createElement('div');loadingPane.className='fold12OpeningLeft';
   const content=document.createElement('div');content.className='foldLocalOpeningContent';
   const spinner=document.createElement('span');spinner.className='foldLocalOpeningSpinner';spinner.setAttribute('aria-hidden','true');
   const label=document.createElement('strong');label.textContent='Opening book…';label.setAttribute('role','status');
   const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Cancel';
   cancel.onclick=()=>{if(token===opening&&phase==='opening')window.back()};
   content.append(spinner,label,cancel);loadingPane.append(content);
   // The actual cover is the entire opening surface, no progress UI over
   // it. Show loading information on the facing left page in wide layouts.
   coverLeaf=document.createElement('div');coverLeaf.className='fold12OpeningLeaf';
   const front=document.createElement('div');front.className='fold12CoverFront';
   const reverse=document.createElement('div');reverse.className='fold12CoverReverse';
   const title=document.createElement('strong');title.className='fold12CoverTitle';title.textContent=book?.t||'Untitled';
   try{front.style.backgroundImage=cover(book)}catch(_){} // same cover gradient as library
   front.append(title);
   if(book?.img){
     front.style.backgroundImage='none';
     coverImage=document.createElement('img');coverImage.alt=book.t||'Book cover';coverImage.src=book.img;
     coverImage.onload=()=>{if(token===opening)title.hidden=true};
     coverImage.onerror=()=>{if(token===opening){coverImage?.remove();title.hidden=false}};
     front.append(coverImage);
     // Existing EPUB/PDF source URLs remain full quality. Custom photo
     // thumbnails have a separate high-res copy when newly selected.
     const image=coverImage;
     if(window.foldCoverHD?.lookup){
       let timer;coverPromise=Promise.race([window.foldCoverHD.lookup(book.img),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),900)})])
         .then(blob=>{if(blob&&token===opening&&coverImage===image){coverURL=URL.createObjectURL(blob);image.src=coverURL}})
         .catch(()=>{}).finally(()=>clearTimeout(timer));
     }
   }else coverImage=null;
   coverLeaf.append(front,reverse);shield.append(loadingPane,coverLeaf);
   body.append(shield);body.classList.add('foldLocalOpening');
   // Start native immersive mode at the tap instead of after the download.
   // The already-mounted cover is the only visible WebView surface.
   try{window.FoldBridge?.setReaderMode(true)}catch(error){console.warn('Reader insets',error)}
   return token;
 }
 // Begin at the tap, before cached/network source fetch or pagination.
 window.fold14BeginOpening=function(book){libraryTop=main.scrollTop;const token=startShield(book);pages=[];titles=[];get('view')?.replaceChildren();return token};
 window.fold14OpeningIsCurrent=token=>token===opening&&phase==='opening';
 function viewport(){return [window.innerWidth,window.innerHeight,window.visualViewport?.width,window.visualViewport?.height].join(':')}
 async function quietViewport(token){
   const start=performance.now();let last=viewport(),changed=start;
   while(token===opening){
     await frame();const now=performance.now(),v=viewport();
     if(v!==last){last=v;changed=now}
     if(now-start>=320&&now-changed>=150||now-start>=900)return;
   }
 }
 const oldShelf=window.shelf;
 if(typeof oldShelf==='function')window.shelf=function(...args){
   const y=main.scrollTop,result=oldShelf.apply(this,args);
   if(!body.classList.contains('foldReading')&&phase!=='opening')main.scrollTop=Math.min(y,Math.max(0,main.scrollHeight-main.clientHeight));
   return result;
 };
 const oldHide=window.hidePanel;
 if(typeof oldHide==='function')window.hidePanel=function(...args){
   const a=document.activeElement;if(a&&panel?.contains(a)&&a.matches('input,textarea,select,[contenteditable]'))a.blur();
   return oldHide.apply(this,args);
 };
 shelfNode.addEventListener('click',e=>{
   const cover=e.target.closest?.('.cover');if(!cover||e.detail===0)return;
   if(document.activeElement===cover)cover.blur();
 },true);
 for(const event of ['pointerdown','touchstart','wheel','keydown'])main.addEventListener(event,()=>{scrollEpoch++},{passive:true});
 // Keep the proven entry insets sequence, but hold the loading overlay
 // until pagination AND draw finish for this particular book.
 window.foldLocalEnterImmersive=async function(){
   const token=opening;await frame();await frame();
   if(token!==opening||phase!=='opening')return false;
   try{window.FoldBridge?.setReaderMode(true)}catch(error){console.warn('Reader insets',error)}
   await quietViewport(token);return token===opening&&phase==='opening';
 };
 async function waitVisibleAssets(token){
   // Decode images already present on the visible spread, plus any pending
   // fonts. Bound the wait so a broken remote image cannot trap the reader.
   const assets=[];
   if(coverPromise)await coverPromise;
   if(token!==opening)return;
   if(document.fonts?.ready)assets.push(document.fonts.ready);
   if(coverImage?.decode)assets.push(coverImage.decode());
   for(const img of get('view')?.querySelectorAll(':scope > .leaf .pageBody img')||[]){
     if(typeof img.decode==='function')assets.push(img.decode());
     else if(!img.complete)assets.push(new Promise(resolve=>{img.addEventListener('load',resolve,{once:true});img.addEventListener('error',resolve,{once:true})}));
   }
   if(assets.length){
     let timeout;
     try{await Promise.race([Promise.allSettled(assets),new Promise(resolve=>{timeout=setTimeout(resolve,2500)})])}finally{clearTimeout(timeout)}
   }
   if(token===opening){await frame();await frame()}
 }
 // The underlying spread has already been painted. Reveal it through a
 // hinged cover (right page across the spine on wide screens).
 async function flapOpen(token){
   const layer=shield,leaf=coverLeaf,left=loadingPane;
   if(token!==opening||!layer||!leaf)return false;
   const wide=typeof cols==='number'?cols===2:window.innerWidth>650&&window.innerWidth>window.innerHeight;
   layer.dataset.wide=wide?'1':'0';
   // Let the final geometry and decoded cover paint before the first turn.
   await frame();await frame();if(token!==opening)return false;
   window.fold14PlayCover?.();
   if(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)return true;
   const size=viewport(),start=performance.now(),duration=wide?780:660;
   layer.classList.add('fold12Flapping');
   while(token===opening){
     await frame();if(token!==opening)return false;
     const t=Math.min(1,(performance.now()-start)/duration);
     // With zero first- and last-frame velocity, and no font/layout transforms.
     const turn=t*t*(3-2*t),angle=(wide?180:158)*turn;
     leaf.style.transform='rotateY('+(-angle).toFixed(3)+'deg)';
     const fade=Math.max(0,Math.min(1,(t-(wide?.82:.69))/(wide?.18:.31)));
     leaf.style.opacity=String(1-fade*fade*(3-2*fade));
     if(left){
       // Keep the facing page fully masked until the cover has crossed the
       // spine. Only the loading label fades at the start of the flap.
       if(left.firstElementChild)left.firstElementChild.style.opacity=String(Math.max(0,1-t*5));
       const progress=wide?Math.max(0,-Math.cos(angle*Math.PI/180)):0;
       // Match the swept area of the hinged leaf. No left page appears
       // before the cover reaches that part of the spread.
       left.style.clipPath='inset(0 '+(progress*100).toFixed(3)+'% 0 0)';
     }
     // A fold/rotation interrupts a cover animation rather than freezing an
     // incorrectly sized sheet. Normal reader reflow resumes after reveal.
     if(t>=1||viewport()!==size)return true;
   }
   return false;
 }
 const oldEnter=window.enter;
 if(typeof oldEnter==='function')window.enter=function(...args){
   libraryTop=main.scrollTop;
   const book=typeof bookId==='number'&&bookId>=0?books[bookId]:null;
   const token=phase==='opening'&&openingBook===book?opening:startShield(book);
   // No stale pages from a previously opened book can be displayed or
   // accidentally persisted as the new book's reading progress.
   pages=[];titles=[];get('view')?.replaceChildren();
   async function failed(){
     if(token!==opening||phase!=='opening')return false;
     window.back();
     window.modal?.('<h2>Unable to open book</h2><p>The book could not be formatted. Please try opening it again.</p><div class="actions"><button onclick="hidePanel()">Done</button></div>');
     return false;
   }
   let result;try{result=oldEnter.apply(this,args)}catch(error){console.warn('Book opening',error);return failed()}
   return Promise.resolve(result).then(async ok=>{
     if(token!==opening||phase!=='opening')return false;
     if(ok!==true||read.style.display!=='block'||!pages.length)return failed();
     readyPage=true;
     const renderedViewport=viewport();
     await waitVisibleAssets(token);
     if(token!==opening||phase!=='opening')return false;
     if(!await flapOpen(token)||token!==opening)return false;
     phase='reading';openingBook=null;clearOpening(token);if(renderedViewport!==viewport())beforeReflow?.();return true;
   },error=>{console.warn('Book opening',error);return failed()});
 };
 let returnInsets=null;
 window.foldLocalExitImmersive=function(){
   const token=opening;
   // Do not paint an intermediate empty paper screen. Native inset changes
   // now follow the synchronous library restore, not a second opening shield.
   try{window.FoldBridge?.setReaderMode(false)}catch(error){console.warn('Library insets',error)}
   returnInsets=quietViewport(token);return returnInsets;
 };
 // Older preference restoration can schedule a reflow before the read
 // surface has dimensions. The opening paginator performs its own reflow.
 const beforeReflow=window.scheduleReflow;
 window.scheduleReflow=function(...args){
   if(phase==='opening')return;
   return beforeReflow?.apply(this,args);
 };
 const beforeViewportChanged=window.foldViewportChanged;
 window.foldViewportChanged=function(...args){
   if(phase==='opening')return;
   return beforeViewportChanged?.apply(this,args);
 };
 const oldBack=window.back;
 if(typeof oldBack==='function')window.back=function(...args){
   const wasLoading=phase==='opening',token=++opening,epoch=scrollEpoch;
   // Remove loading surface and restore the actual menu in the same task.
   // When canceling initial pagination, preserve the saved position.
   skipClosePersistence=wasLoading&&!readyPage;
   if(skipClosePersistence){pages=[];titles=[]}
   phase='idle';openingBook=null;clearOpening(token);returnInsets=null;
   let result;try{result=oldBack.apply(this,args)}finally{skipClosePersistence=false;readyPage=false}
   const restore=()=>{if(token===opening&&scrollEpoch===epoch&&!body.classList.contains('foldReading')){
     main.scrollTop=Math.min(libraryTop,Math.max(0,main.scrollHeight-main.clientHeight));
   }};
   restore();
   void (async()=>{await (returnInsets||quietViewport(token));restore()})();
   return result;
 };
 const oldNativeBack=window.foldBackPressed;
 window.foldBackPressed=function(...args){if(phase==='opening'){window.back();return}return oldNativeBack?.apply(this,args)};
 // Explicit superscript runs may have source inline !important declarations.
 // Lower their baseline before pagination; never rewrite them during a turn.
 const oldHtmlOf=window.htmlOf;
 if(typeof oldHtmlOf==='function')window.htmlOf=function(book,...args){
   const html=oldHtmlOf.apply(this,[book,...args]);
   if(typeof html!=='string'||/^local:pdf:/.test(book?.u||'')||!/(?:<sup\b|vertical-align\s*:\s*super)/i.test(html))return html;
   const t=document.createElement('template');t.innerHTML=html;
   for(const el of t.content.querySelectorAll('sup,[style]')){
     if(el.tagName!=='SUP'&&el.style.getPropertyValue('vertical-align').trim().toLowerCase()!=='super')continue;
     el.style.setProperty('vertical-align','.5em','important');el.style.setProperty('line-height','0','important');
   }
   return t.innerHTML;
 };
})();
