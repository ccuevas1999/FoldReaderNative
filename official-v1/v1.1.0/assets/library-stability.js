/* Freeze the bookshelf before the Android bar/inset transition. */
(()=>{
 const main=document.querySelector('body>main'),shelfNode=document.getElementById('shelf'),panel=document.getElementById('panel'),read=document.getElementById('read');
 if(!main||!shelfNode||!read)return;
 let libraryTop=main.scrollTop,shield=null,opening=0,phase='idle',skipClosePersistence=false,readyPage=false,scrollEpoch=0;
 const body=document.body,frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
 const get=id=>document.getElementById(id);
 window.foldLocalOpeningInProgress=()=>phase==='opening'||skipClosePersistence;
 window.foldLocalOpeningToken=()=>opening;
 function clearOpening(token){
   if(token!==opening)return;
   shield?.remove();shield=null;body.classList.remove('foldLocalOpening');
 }
 function startShield(book){
   const token=++opening;phase='opening';readyPage=false;shield?.remove();
   shield=document.createElement('div');shield.id='foldLocalOpeningShield';
   shield.setAttribute('role','dialog');shield.setAttribute('aria-label','Opening book');
   const content=document.createElement('div');content.className='foldLocalOpeningContent';
   const spinner=document.createElement('span');spinner.className='foldLocalOpeningSpinner';spinner.setAttribute('aria-hidden','true');
   const label=document.createElement('strong');label.textContent='Opening book…';label.setAttribute('role','status');
   const title=document.createElement('span');title.className='foldLocalOpeningTitle';title.textContent=book?.t||'';
   const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Cancel';
   cancel.onclick=()=>{if(token===opening&&phase==='opening')window.back()};
   content.append(spinner,label,title,cancel);shield.append(content);
   // Show a real loading state, never an empty reading page.
   body.append(shield);body.classList.add('foldLocalOpening');return token;
 }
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
   if(document.fonts?.ready)assets.push(document.fonts.ready);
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
 const oldEnter=window.enter;
 if(typeof oldEnter==='function')window.enter=function(...args){
   libraryTop=main.scrollTop;
   const book=typeof bookId==='number'&&bookId>=0?books[bookId]:null;
   const token=startShield(book);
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
     await waitVisibleAssets(token);
     if(token!==opening||phase!=='opening')return false;
     phase='reading';clearOpening(token);return true;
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
   phase='idle';clearOpening(token);returnInsets=null;
   let result;try{result=oldBack.apply(this,args)}finally{skipClosePersistence=false;readyPage=false}
   const restore=()=>{if(token===opening&&scrollEpoch===epoch&&!body.classList.contains('foldReading')){
     main.scrollTop=Math.min(libraryTop,Math.max(0,main.scrollHeight-main.clientHeight));
   }};
   restore();
   void (async()=>{await (returnInsets||quietViewport(token));restore()})();
   return result;
 };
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
