/* Fold Reader v35: reader usability, document-specific settings, stable library order. */
(() => {
 'use strict';
 const $=id=>document.getElementById(id);
 const read=$('read'),shelfNode=$('shelf'),bottom=$('glassBottom');
 if(!read||!shelfNode||!bottom)return;
 const active=()=>typeof bookId==='number'&&bookId>=0?books[bookId]:null;
 const kind=()=>/^local:pdf:/.test(active()?.u||'')?'pdf':/^local:epub:/.test(active()?.u||'')?'epub':'doc';

 // Only Google Docs open in the Google Docs editor. Other sources do not have
 // a compatible editor and must not display a dead menu option.
 const menu=$('foldReaderBubble'),menuButton=$('foldReaderMenuButton');
 const edit=menu?.querySelector('[data-action="edit"]');
 function refreshMenu(){
   if(edit)edit.style.display=/^https:\/\/docs\.google\.com\/document\//.test(active()?.u||'')?'':'none';
 }
 menuButton?.addEventListener('click',refreshMenu);
 if(menu){
   const option=document.createElement('button');option.type='button';
   option.dataset.action='sliderColor';option.textContent='Progress slider color';
   option.setAttribute('role','menuitem');menu.append(option);
   option.addEventListener('click',e=>{
     e.preventDefault();e.stopImmediatePropagation();
     menu.hidden=true;menuButton?.setAttribute('aria-expanded','false');
     window.foldOpenSliderColorWheel?.();
   },true);
 }

 // Add the source-sharing reminder only to Google Docs link import; PDF/EPUB
 // imports remain local and do not need public access.
 const oldShowAdd=window.showAdd;
 if(typeof oldShowAdd==='function')window.showAdd=function(...args){
   const out=oldShowAdd.apply(this,args);
   const input=$('newUrl');
   if(input&&!$('fold35LinkHelp')){
     const help=document.createElement('p');help.id='fold35LinkHelp';help.className='fold34Hint';
     help.textContent='Google Docs: set General access to Anyone with the link (Viewer) before importing. This app cannot open a restricted document.';
     input.insertAdjacentElement('afterend',help);
   }
   return out;
 };

 // Short tap reads; stationary long press opens the existing book options;
 // long press followed by movement retains the original reorder gesture.
 const HOLD_MS=520,MOVE_PX=9,SWIPE_PX=5;
 const main=document.querySelector('body>main');
 let drag=null,holdTimer=null,down=null,suppressClickUntil=0,holdTouchBlock=null;
 const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
 const clock=()=>performance.now();
 const inLibrary=()=>read.style.display!=='block'&&!document.body.classList.contains('foldReading');
 function stopFling(){} // Native scroll owns momentum and interrupts it on touch.
 function unblockTouch(){
   if(holdTouchBlock){document.removeEventListener('touchmove',holdTouchBlock,true);holdTouchBlock=null}
 }
 function blockHeldTouch(){
   if(holdTouchBlock||!down?.touch)return;
   holdTouchBlock=e=>{
     if(!down||!down.held&&!drag||e.touches.length!==1)return;
     if(e.cancelable)e.preventDefault();
     const t=e.touches[0];
     if(down.pointerCancelled)follow({pointerId:down.pointer,clientX:t.clientX,clientY:t.clientY,cancelable:false});
   };
   document.addEventListener('touchmove',holdTouchBlock,{capture:true,passive:false});
 }
 function stopHold(){clearTimeout(holdTimer);holdTimer=null}
 function clearHeld(){
   down?.card?.classList.remove('fold55BookHeld');
   document.body.classList.remove('fold55BookHolding');
 }
 function cancelHold(){unblockTouch();stopHold();clearHeld();down=null}
 function finishDrag(commit,event){
   unblockTouch();stopHold();clearHeld();if(!drag){down=null;return}
   const current=drag;drag=null;down=null;
   document.body.classList.remove('fold35BookDragging');
   current.ghost.remove();current.card.classList.remove('fold35DragSource');
   [...shelfNode.querySelectorAll('.book')].forEach(b=>b.classList.remove('fold35DropTarget'));
   const node=commit?document.elementFromPoint(event.clientX,event.clientY)?.closest?.('#shelf .book'):null;
   const moving=current.book||current.card._foldBook||null;
   const source=books.indexOf(moving),destination=node?books.indexOf(node._foldBook):-1;
   suppressClickUntil=Date.now()+600;
   if(commit&&source>=0&&destination>=0&&destination!==source){
     const rect=node.getBoundingClientRect();
     const before=event.clientX<rect.left+rect.width/2;
     const [picked]=books.splice(source,1);
     const insert=Math.max(0,Math.min(books.length,destination-(source<destination?1:0)+(before?0:1)));
     books.splice(insert,0,picked);
     save();
   }
   // Cross-section drops are saved by v41's pointerup capture handler.
   if(commit&&moving)window.shelf?.();
 }
 function openOptions(book){
   const index=books.indexOf(book);
   if(index<0||bookId>=0)return;
   suppressClickUntil=Date.now()+600;
   // Always resolve by object identity, not the current filtered/grid index.
   window.coverSettings(index);
 }
 function follow(event){
   if(!down||event.pointerId!==down.pointer)return;
   down.x=event.clientX;down.y=event.clientY;
   if(!drag){
     const distance=Math.hypot(down.x-down.startX,down.y-down.startY);
     if(!down.held){
       const dy=Math.abs(down.y-down.startY),dx=Math.abs(down.x-down.startX);
       // Let the WebView compositor own the pan, including velocity and
       // fling. No pointer capture, scrollTop writes or cancelable move
       // listeners in the ordinary scrolling path.
       if(down.touch&&main&&(down.scrolling||dy>=SWIPE_PX&&dy>=dx*.35)){
         stopHold();clearHeld();down.moved=true;down.scrolling=true;return;
       }
       if(distance>MOVE_PX||shelfNode.dataset.fold46Scrolling==='1'){stopHold();down.moved=true}
       return;
     }
     if(distance<=MOVE_PX)return;
     startDrag();
     if(!drag)return;
   }
   drag.ghost.style.left=(event.clientX-drag.offsetX)+'px';
   drag.ghost.style.top=(event.clientY-drag.offsetY)+'px';
   shelfNode.querySelectorAll('.fold35DropTarget').forEach(b=>b.classList.remove('fold35DropTarget'));
   document.elementFromPoint(event.clientX,event.clientY)?.closest?.('#shelf .book')?.classList.add('fold35DropTarget');
 }
 function armHold(){
   if(!down||down.moved||down.scrolling||!down.canHold||bookId>=0||!down.card.isConnected)return;
   if(shelfNode.dataset.fold46Scrolling==='1'){cancelHold();return}
   down.held=true;blockHeldTouch();
   down.card.classList.add('fold55BookHeld');
   document.body.classList.add('fold55BookHolding');
   try{down.cover.setPointerCapture(down.pointer)}catch(_){}
   try{navigator.vibrate?.(25)}catch(_){}
 }
 function startDrag(){
   if(!down||!down.held||bookId>=0)return;
   const card=down.card,r=card.getBoundingClientRect();
   const ghost=card.querySelector('.cover')?.cloneNode(true);
   if(!ghost)return;
   clearHeld();
   ghost.classList.add('fold35BookGhost');
   ghost.removeAttribute('onclick');
   ghost.style.width=r.width+'px';ghost.style.height=card.querySelector('.cover').getBoundingClientRect().height+'px';
   document.body.append(ghost);
   drag={from:down.index,book:down.book||card._foldBook,card,ghost,offsetX:down.startX-r.left,offsetY:down.startY-r.top};
   card.classList.add('fold35DragSource');document.body.classList.add('fold35BookDragging');
   ghost.style.left=r.left+'px';ghost.style.top=r.top+'px';
 }
 function attachDrag(){
   for(const [idx,item] of [...shelfNode.querySelectorAll('.book')].entries()){
     item.dataset.fold35BookIndex=String(idx);
     const cover=item.querySelector('.cover');
     if(!cover||cover.dataset.fold35DragReady==='1')continue;
     cover.dataset.fold35DragReady='1';
     cover.setAttribute('aria-label',(item._foldBook||books[idx])?.t+'; hold for book options');
     cover.setAttribute('aria-haspopup','dialog');
     cover.addEventListener('click',e=>{
       if(e.detail!==0&&Date.now()<suppressClickUntil){e.preventDefault();e.stopImmediatePropagation()}
     },true);
     cover.addEventListener('keydown',e=>{
       if(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10')){
         e.preventDefault();e.stopPropagation();openOptions(item._foldBook||books[idx]);
       }
     });
     cover.addEventListener('pointerdown',e=>{
       if(e.button!==0||!e.isPrimary||!inLibrary())return;
       stopFling();cancelHold();suppressClickUntil=0;
       const touch=e.pointerType==='touch'||e.pointerType==='pen';
       const canHold=cover.getAttribute('aria-busy')!=='true'&&bookId<0;
       down={pointer:e.pointerId,index:idx,book:item._foldBook||books[idx],card:item,cover,startX:e.clientX,startY:e.clientY,x:e.clientX,y:e.clientY,held:false,touch,canHold,moved:false,scrolling:false,pressedAt:clock(),velocity:0};
       if(canHold)holdTimer=setTimeout(()=>{holdTimer=null;if(down?.pointer===e.pointerId)armHold()},HOLD_MS);
     },true);
   }
 }
 // Any new contact (even on the gap between books) stops cover momentum.
 document.addEventListener('pointerdown',e=>{
   stopFling();
   if(!e.isPrimary&&down?.touch){if(drag)finishDrag(false,e);else {suppressClickUntil=Date.now()+400;cancelHold()}}
 },true);
 main?.addEventListener('wheel',stopFling,{passive:true});
 document.addEventListener('keydown',stopFling,true);
 document.addEventListener('pointermove',follow,{capture:true,passive:true});
 document.addEventListener('pointerup',e=>{
   if(down?.pointer!==e.pointerId)return;
   if(drag){finishDrag(true,e);return}
   const book=down.book,wasHeld=down.held,swiped=down.scrolling,moved=down.moved;
   cancelHold();
   if(swiped||moved){
     suppressClickUntil=Date.now()+450;
     if(e.cancelable)e.preventDefault();
     return;
   }
   if(wasHeld){
     if(e.cancelable)e.preventDefault();
     e.stopPropagation();
     openOptions(book);
   }
 },true);
 document.addEventListener('pointercancel',e=>{
   if(down?.pointer!==e.pointerId)return;
   if(down.touch&&(down.held||drag)){down.pointerCancelled=true;return}
   suppressClickUntil=Date.now()+400;cancelHold();
 },true);
 // An intentional held drag may continue through touch events if the device
 // cancels its pointer stream. Ordinary native swipes never use this path.
 document.addEventListener('touchend',e=>{
   if(!down?.pointerCancelled)return;
   const t=e.changedTouches[0];if(!t){cancelHold();return}
   if(drag){
     // The cross-section handler normally receives window pointerup first.
     try{window.dispatchEvent(new PointerEvent('pointerup',{pointerId:down.pointer,clientX:t.clientX,clientY:t.clientY,pointerType:'touch'}))}catch(_){}
     finishDrag(true,t);
   }else{const book=down.book,held=down.held;cancelHold();if(held)openOptions(book)}
 },{capture:true,passive:true});
 document.addEventListener('touchcancel',()=>{if(down?.pointerCancelled){if(drag)finishDrag(false,{});else cancelHold()}},{capture:true,passive:true});
 window.addEventListener('blur',()=>{stopFling();if(drag)finishDrag(false,{});else cancelHold()});
 window.addEventListener('resize',()=>{stopFling();if(drag)finishDrag(false,{});else cancelHold()},{passive:true});
 const oldShelf=window.shelf;
 if(typeof oldShelf==='function')window.shelf=function(...args){const val=oldShelf.apply(this,args);attachDrag();return val};
 attachDrag();

 // User requested a safe cache action. This only releases transient paginated
 // HTML in RAM when the library is open; book files/storage are untouched.
 function installMemoryAction(){
   if(!$('shelfViewButton')||$('fold35MemoryAction'))return;
   const section=document.createElement('fieldset');section.id='fold35MemoryAction';
   section.innerHTML='<legend>Storage and memory</legend><button type="button" id="fold35ClearCache">Clear temporary page cache</button>'+
    '<p id="fold35CacheStatus" class="muted">Releases formatted pages from memory. Does not delete books, PDFs, EPUBs, Docs, reading positions, bookmarks, or highlights.</p>'+
    '<p class="muted">Hold a book cover to open its options. Hold and drag to rearrange your library.</p>';
   const anchor=$('foldLibraryPersonalization')||$('foldWallpaperSettings')||$('foldShelfThemes');
   if(anchor)anchor.insertAdjacentElement('afterend',section);else $('panel')?.append(section);
   $('fold35ClearCache').onclick=()=>{
     if(bookId>=0){$('fold35CacheStatus').textContent='Return to your library before clearing temporary pages.';return}
     const oldCount=pages.length;
     pages=[];titles=[];window.textCache=null;
     $('view')?.replaceChildren();$('measure')?.replaceChildren();
     $('fold35CacheStatus').textContent='Temporary page cache cleared ('+oldCount+' pages released). Your saved library and annotations were not deleted.';
   };
 }

 // Use separate local settings per book. Version 17 already saves text-size
 // in foldSettings:<URI>; preserve that implementation rather than duplicate it.
 function placeLabels(){
   const form=$('pageDone')?.closest('.pageSettingsInner');if(!form)return;
   const labels=$('pageTitleControls'),sounds=$('fold31Sound'),position=$('fold26CutoutConfig');
   if(sounds&&labels)sounds.insertAdjacentElement('afterend',labels);
   if(labels&&position)labels.insertAdjacentElement('afterend',position);
   position?.querySelector('legend')?.replaceChildren(document.createTextNode('Label text position'));
   const margin=$('fold32MarginControls');
   if(margin){
     const note=margin.querySelector('p');
     if(note && read.dataset.bookType!=='pdf')note.textContent='These top/bottom margins are saved only for this book. Drag either slider for a full-page preview.';
     // v52 uses the common slider preview; v41 keeps local page reflow.
   }
 }
 let marginTimer=null;
 function endMarginPreview(delay=450){
   clearTimeout(marginTimer);
   marginTimer=setTimeout(()=>{
     $('shade')?.classList.remove('fold35MarginPreview');read.classList.remove('fold35MarginTopLive','fold35MarginBottomLive');
     document.querySelectorAll('.fold35ActiveMarginRow').forEach(x=>x.classList.remove('fold35ActiveMarginRow'));
   },delay);
 }
 function startMarginPreview(row,which){
   clearTimeout(marginTimer);
   document.querySelectorAll('.fold35ActiveMarginRow').forEach(x=>x.classList.remove('fold35ActiveMarginRow'));
   row.classList.add('fold35ActiveMarginRow');$('shade')?.classList.add('fold35MarginPreview');
   read.classList.toggle('fold35MarginTopLive',which==='Top');read.classList.toggle('fold35MarginBottomLive',which==='Bottom');
 }
 function updateMarginGuides(){
   const body=read.querySelector('#view .pageBody');if(!body)return;
   const computed=getComputedStyle(body);
   read.style.setProperty('--fold35ActiveTop',computed.paddingTop);
   read.style.setProperty('--fold35ActiveBottom',computed.paddingBottom);
 }
 function installMarginPreview(panel){
   for(const which of ['Top','Bottom']){
     const input=$('fold32'+which+'Range');if(!input||input.dataset.fold35Preview==='1')continue;
     input.dataset.fold35Preview='1';
     const row=input.closest('.fold32MarginRow');
     input.addEventListener('pointerdown',()=>startMarginPreview(row,which));
     input.addEventListener('input',()=>{if(!$('shade')?.classList.contains('fold35MarginPreview'))startMarginPreview(row,which);updateMarginGuides()});
     input.addEventListener('pointerup',()=>endMarginPreview());
     input.addEventListener('pointercancel',()=>endMarginPreview(0));
     input.addEventListener('change',()=>endMarginPreview());
   }
 }
 const previousModal=window.modal;
 window.modal=function(source,...rest){
   const txt=String(source||'');const v=/<h2>Library view<\/h2>/.test(txt),p=/<h2>Page settings<\/h2>/.test(txt);
   const result=previousModal.call(this,source,...rest);
   if(v)installMemoryAction();
   if(p)placeLabels();
   return result;
 };
 const previousHide=window.hidePanel;
 window.hidePanel=function(...args){endMarginPreview(0);return previousHide.apply(this,args)};
})();
