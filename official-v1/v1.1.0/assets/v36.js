/* Fold Reader v36: selective annotation backups, library search, source refresh,
   insert-side drag markers, PDF tap-area scale, and responsive controls. */
(() => {
 'use strict';
 const $=id=>document.getElementById(id);
 const lib=$('library'), shelf=$('shelf'), read=$('read'), panel=$('panel'), shade=$('shade');
 if(!lib||!shelf||!read||!panel||!shade)return;
 const current=()=>bookId>=0?books[bookId]:null;
 const isDoc=b=>/^https:\/\/docs\.google\.com\/document\//.test(b?.u||'');
 const bookKey=b=>String(b?.u||b?.t||'');
 const enc=b=>encodeURIComponent(bookKey(b));
 const safeGet=(key,fall='')=>{try{return localStorage.getItem(key)??fall}catch(_){return fall}};
 const safePut=(key,value)=>{try{localStorage.setItem(key,String(value));return true}catch(_){return false}};
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const parseJson=(s,otherwise)=>{try{return JSON.parse(s)}catch(_){return otherwise}};
 const clamp=(v,min,max)=>Math.min(max,Math.max(min,Number(v)||0));
 function toast(message){
   let el=$('fold36Toast');if(!el){el=document.createElement('div');el.id='fold36Toast';el.setAttribute('role','status');document.body.append(el)}
   el.textContent=message;el.hidden=false;clearTimeout(toast.timeout);
   toast.timeout=setTimeout(()=>el.hidden=true,2600);
 }

 // Search is before Add. Author is optional and editable in book-cover settings.
 const header=document.querySelector('body>header'),add=header?.querySelector('button[aria-label="Add a book"]')||header?.querySelector('button[onclick*="showAdd"]');
 const search=document.createElement('button');search.type='button';search.id='fold36SearchButton';
 search.title='Search your library';search.setAttribute('aria-label','Search books by title or author');
 search.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg>';
 if(add)header.insertBefore(search,add);
 function searchLibrary(){
   modal('<h2>Search library</h2><label for="fold36SearchText">Title or author</label>'+ 
      '<input type="search" id="fold36SearchText" placeholder="Search titles and authors" autocomplete="off">'+
      '<div id="fold36SearchResults" role="list"></div><div class="actions"><button type="button" id="fold36SearchClose">Close</button></div>');
   const input=$('fold36SearchText'),results=$('fold36SearchResults');
   const render=()=>{
     const query=input.value.trim().toLocaleLowerCase();results.replaceChildren();
     const hits=books.map((b,i)=>({b,i})).filter(({b})=>!query||[b.t,b.author,b.u].some(x=>String(x||'').toLocaleLowerCase().includes(query)));
     if(!hits.length){const p=document.createElement('p');p.textContent='No matching books.';results.append(p);return}
     for(const {b,i} of hits){const item=document.createElement('button');item.type='button';item.className='fold36SearchResult';
       const name=document.createElement('span');name.textContent=b.t||'Untitled';item.append(name);
       if(b.author){const detail=document.createElement('small');detail.textContent=b.author;item.append(detail)}
       item.onclick=()=>{hidePanel();openBook(i)};results.append(item)}
   };
   input.addEventListener('input',render);render();$('fold36SearchClose').onclick=hidePanel;input.focus();
 }
 search.onclick=searchLibrary;
 const beforeCover=window.coverSettings;
 window.coverSettings=function(i){
   const result=beforeCover.apply(this,arguments),book=books[i],title=$('coverTitle');
   if(!book||!title)return result;
   const label=document.createElement('label');label.htmlFor='fold36Author';label.textContent='Author (optional)';
   const input=document.createElement('input');input.id='fold36Author';input.type='text';input.maxLength=140;
   input.placeholder='Author name';input.value=book.author||'';
   title.insertAdjacentElement('afterend',input);input.before(label);
   const saveButton=[...panel.querySelectorAll('button')].find(b=>b.getAttribute('onclick')==='saveCover()');
   saveButton?.addEventListener('click',()=>{book.author=input.value.trim()},true);
   return result;
 };

 // Requesting a refresh is always explicit. Pull down from the top of the
 // library, then open the desired Google Doc to download its newest HTML.
 let refreshNextDoc=false,pull=null;
 const main=document.querySelector('body>main');
 main?.addEventListener('pointerdown',e=>{
   if(bookId>=0||main.scrollTop>8||e.target.closest('button,input,select'))return;
   pull={id:e.pointerId,x:e.clientX,y:e.clientY,ready:false};
 },{passive:true});
 main?.addEventListener('pointermove',e=>{
   if(!pull||e.pointerId!==pull.id)return;
   const dx=e.clientX-pull.x,dy=e.clientY-pull.y;
   if(dy>85&&Math.abs(dx)<45){pull.ready=true;lib.classList.add('fold36PullReady')}
 },{passive:true});
 function endPull(){if(pull?.ready){refreshNextDoc=true;toast('Refresh armed. Open a Google Doc to download the latest version.')}
   pull=null;lib.classList.remove('fold36PullReady')}
 main?.addEventListener('pointerup',endPull,{passive:true});
 main?.addEventListener('pointercancel',()=>{pull=null;lib.classList.remove('fold36PullReady')},{passive:true});

 // A book can own one loading operation at a time. Keep other covers locked
 // until the selected book finishes pagination or its import returns an error.
 let busy=null,deadline=null;
 const previousOpen=window.openBook,previousEnter=window.enter;
 const allCards=()=>[...shelf.querySelectorAll(':scope > .book')];
 const cardBook=(el,i)=>el._foldBook||books[i];
 function showBusy(){
   shelf.classList.toggle('fold36LoadingBook',!!busy);
   allCards().forEach((el,i)=>{
     const selected=!!busy&&cardBook(el,i)===busy, cover=el.querySelector('.cover');
     el.classList.toggle('fold36BusyCover',selected);if(!cover)return;
     let spinner=cover.querySelector('.fold36CenterSpinner');
     if(selected){
       cover.setAttribute('aria-busy','true');
       if(!spinner){spinner=document.createElement('span');spinner.className='fold36CenterSpinner';spinner.setAttribute('aria-label','Loading book');cover.append(spinner)}
     }else{
       spinner?.remove();
       if(!cover.querySelector('.loadingSpinner')&&!cover.classList.contains('fold37FastLoad'))cover.removeAttribute('aria-busy');
     }
   });
 }
 function setBusy(book){busy=book;showBusy();clearTimeout(deadline);deadline=setTimeout(releaseBusy,120000)}
 function releaseBusy(){clearTimeout(deadline);busy=null;showBusy()}
 window.enter=function(...args){
   const result=previousEnter.apply(this,args);
   Promise.resolve(result).then(releaseBusy,releaseBusy);
   return result;
 };
 window.openBook=function(index){
   const b=books[index];if(!b)return;
   if(busy&&busy!==b){toast('Finish opening the current book first.');return}
   if(!busy)setBusy(b);
   if(refreshNextDoc&&isDoc(b)){
     refreshNextDoc=false;
     // Force a fresh download while retaining the existing cached text until
     // the new Google Docs HTML is successfully imported.
     bookId=index;
     return importDoc();
   }
   return previousOpen.call(this,index);
 };
 // A failed refresh must not erase the last readable Google Docs snapshot.
 const previousDocImport=window.importDoc;
 window.importDoc=function(...args){
   const b=current(),cached=b?{h:b.h,c:b.c}:null;
   const task=previousDocImport.apply(this,args);
   Promise.resolve(task).then(()=>{
     if(b && cached && !b.h && !b.c && (cached.h||cached.c)){
       b.h=cached.h;b.c=cached.c;
     }
     releaseBusy();
   },()=>{
     if(b&&cached){b.h=cached.h;b.c=cached.c;}
     releaseBusy();
   });
   return task;
 };

 // Reconcile by book identity after sorting; shelf headings are never covers.
 const beforeShelf=window.shelf;
 window.shelf=function(...args){const result=beforeShelf.apply(this,args);if(busy&&!books.includes(busy))releaseBusy();else if(busy)showBusy();return result};
 new MutationObserver(()=>{if(!busy)return;const el=allCards().find((c,i)=>cardBook(c,i)===busy);if(el?.querySelector('.errorBadge'))releaseBusy()}).observe(shelf,{childList:true,subtree:true});
 shelf.addEventListener('click',e=>{if(!busy)return;const card=e.target.closest('.book');if(!card)return;const i=allCards().indexOf(card);if(cardBook(card,i)!==busy){e.preventDefault();e.stopImmediatePropagation()}},true);
 // Show an insertion line at the book edge instead of highlighting the hovered
 // cover. Match v35's final insertion index exactly to the visual placement.
 document.addEventListener('pointermove',e=>{
   const moving=shelf.querySelector('.fold35DragSource');
   shelf.querySelectorAll('.fold36InsertBefore,.fold36InsertAfter').forEach(el=>el.classList.remove('fold36InsertBefore','fold36InsertAfter'));
   if(!moving)return;
   const src=Number(moving.dataset.fold35BookIndex),target=e.target.closest?.('#shelf .book')||document.elementFromPoint(e.clientX,e.clientY)?.closest?.('#shelf .book');
   shelf.querySelectorAll('.fold35DropTarget').forEach(el=>el.classList.remove('fold35DropTarget'));
   if(!target||target===moving||!Number.isInteger(src))return;
   const j=[...shelf.querySelectorAll(':scope > .book')].indexOf(target);
   const left=e.clientX<target.getBoundingClientRect().left+target.getBoundingClientRect().width/2;
   target.classList.add(left?'fold36InsertBefore':'fold36InsertAfter');
   const at=left?(src<j?j-1:j):(src>j?j+1:j);
   // Do not alter stable book indexes while showing an insertion marker.
   target.dataset.fold36Insertion=String(at);
 },true);
 document.addEventListener('pointerup',()=>{
   queueMicrotask(()=>{shelf.querySelectorAll('.fold36InsertBefore,.fold36InsertAfter').forEach(el=>el.classList.remove('fold36InsertBefore','fold36InsertAfter'));[...shelf.querySelectorAll(':scope > .book')].forEach((el,i)=>{el.dataset.fold35BookIndex=String(i)})});
 },true);

 // Source menu is for Google Docs only. Refresh explicitly while preserving
 // the book's current reading progress. Library pull-to-refresh uses the same
 // fetch path but performs it on the next open.
 const bubble=$('foldReaderBubble'),edit=bubble?.querySelector('[data-action="edit"]');
 if(edit){edit.textContent='Source';edit.setAttribute('aria-label','Document source');
   edit.addEventListener('click',e=>{
     e.preventDefault();e.stopImmediatePropagation();bubble.hidden=true;
     $('foldReaderMenuButton')?.setAttribute('aria-expanded','false');
     if(!isDoc(current()))return;
     modal('<h2>Source</h2><p class="muted">Open the Google Doc or download its latest version. Reading position is retained.</p>'+ 
       '<div class="actions"><button id="fold36SourceOpen">Open source</button><button id="fold36SourceRefresh">Refresh now</button><button id="fold36SourceCancel">Cancel</button></div>');
     $('fold36SourceOpen').onclick=()=>{hidePanel();window.FoldBridge?.openEditor?.(current().u)};
     $('fold36SourceRefresh').onclick=()=>{
       const b=current();if(!b)return;
       hidePanel();bookId=books.indexOf(b);importDoc();
     };
     $('fold36SourceCancel').onclick=hidePanel;
   },true);
 }
 // Remove the slider-color action from the bubble and move it to the very end
 // of Page Settings, just before Done.
 bubble?.querySelector('[data-action="sliderColor"]')?.remove();
 const beforeShowAdd=window.showAdd;
 window.showAdd=function(...args){const result=beforeShowAdd.apply(this,args);
   const help=$('fold35LinkHelp');if(help)help.textContent='Google Docs: set General access to Anyone with the link before importing.';
   return result;
 };

 // PDF images have no text layer. v34 stores normalized area coordinates;
 // resize only future tap-created marks, never previously saved regions.
 let sampleArea=null;
 function hideAreaPreview(){sampleArea?.remove();sampleArea=null}
 function showAreaPreview(){
   hideAreaPreview();if(!/^local:pdf:/.test(current()?.u||''))return;
   const box=$('view')?.querySelector('.leaf .pdfPage'),img=box?.querySelector('.pdfImage');if(!box||!img)return;
   sampleArea=document.createElement('div');sampleArea.className='fold36AreaSample';
   const scale=clamp(safeGet('fold36PdfTapScale','100'),50,110)/100;
   sampleArea.style.left=(50-Math.min(.96,.86*scale)*50)+'%';sampleArea.style.width=(Math.min(.96,.86*scale)*100)+'%';
   sampleArea.style.top=(40-.03*scale*50)+'%';sampleArea.style.height=(Math.max(.012,.03*scale)*100)+'%';
   box.append(sampleArea);
 }
 const manager=$('fold34HighlightManager');
 if(manager){
   const inject=()=>{
     if(manager.hidden){hideAreaPreview();return}
     if(!$('fold36HighlightBackup')){
       const exportBtn=document.createElement('button');exportBtn.id='fold36HighlightBackup';exportBtn.type='button';
       exportBtn.textContent='Backup / Export';exportBtn.onclick=()=>openBackup(current());
       const section=document.createElement('div');section.className='fold36HighlightBackup';section.append(exportBtn);manager.append(section);
     }
     if(/^local:pdf:/.test(current()?.u||'')&&!$('fold36PdfScale')){
       const row=document.createElement('div');row.id='fold36PdfScale';
       row.innerHTML='<label for="fold36PdfScaleRange">Tap highlight size <output id="fold36PdfScaleOutput"></output></label>'+ 
         '<input type="range" id="fold36PdfScaleRange" min="50" max="110" step="5">'+
         '<p class="fold34Hint">Drag for an exact region. This slider changes future tap-created highlights only.</p>';
       const actions=manager.querySelector('.fold34Actions');
       if(actions)actions.insertAdjacentElement('afterend',row);else manager.prepend(row);
       const slider=$('fold36PdfScaleRange'),out=$('fold36PdfScaleOutput');
       slider.value=safeGet('fold36PdfTapScale','100');
       const paint=()=>{out.textContent=slider.value+'%';safePut('fold36PdfTapScale',slider.value);showAreaPreview()};
       slider.addEventListener('input',paint);slider.addEventListener('change',paint);paint();
     }
   };
   new MutationObserver(inject).observe(manager,{childList:true,attributes:true,attributeFilter:['hidden']});
 }
 const oldBack=window.back;
 window.back=function(...args){hideAreaPreview();releaseBusy();return oldBack.apply(this,args)};

 // Selective backups use JSON, never embed source document content or the
 // original PDF/EPUB binary. The built-in Android file picker accepts images
 // only; provide reliable copy/paste restore plus best-effort Share/Save.
 const globalExcluded=/^(foldV5$|foldDocsV3$|foldLastOpenUrl$|fold34Highlights:|foldManualChaptersV25:|foldSettings:|foldPageMargin(?:Top|Bottom)V35:|foldPos:|foldBookCompletionV30:)/;
 const keyAllowed=(k)=>/^fold[A-Za-z0-9:_+.%\-]+$/.test(k)&&!/^foldV5$/.test(k);
 const bookFields=['t','author','cover','img','originalImg','originalColor','pos'];
 function bookStoredKey(book){return enc(book)}
 function categoryForKey(key){
   if(/^(fold34Highlights:|foldManualChaptersV25:)/.test(key))return'annotations';
   if(/^(foldSettings:|foldPageMargin(?:Top|Bottom)V35:|foldBookCompletionV30:|foldPos:)/.test(key))return'bookSettings';
   if(key.startsWith('fold')&&!globalExcluded.test(key))return'allSettings';
   return null;
 }
 function scopedToBook(key,book){
   if(!book)return true;
   return key.endsWith(':'+bookStoredKey(book))||key.endsWith(':'+bookKey(book));
 }
 function makeBackup(options){
   const backup={format:'fold-reader-backup',version:1,exportedAt:new Date().toISOString(),categories:{},books:[]};
   const selected=options.scope==='book'?books.filter(b=>bookKey(b)===options.book):books;
   for(const cat of ['allSettings','bookSettings','annotations'])if(options[cat])backup.categories[cat]={};
   for(let i=0;i<localStorage.length;i++){
     const key=localStorage.key(i),cat=categoryForKey(key);
     if(!cat||!backup.categories[cat])continue;
     if(cat!=='allSettings'&&options.scope==='book'&&!selected.some(b=>scopedToBook(key,b)))continue;
     const value=safeGet(key);if(value.length<2500000)backup.categories[cat][key]=value;
   }
   if(options.bookSettings)backup.books=selected.map(b=>({key:bookKey(b),metadata:Object.fromEntries(bookFields.map(f=>[f,b[f]]).filter(x=>x[1]!==undefined))}));
   return backup;
 }
 function importBackup(data,options){
   if(!data||data.format!=='fold-reader-backup'||data.version!==1||!data.categories||typeof data.categories!=='object')throw Error('This is not a supported Fold Reader backup.');
   let count=0,missing=0;
   for(const cat of ['allSettings','bookSettings','annotations']){
     if(!options[cat])continue;
     const map=data.categories[cat]||{};if(!map||typeof map!=='object'||Array.isArray(map))throw Error('Invalid backup category');
     for(const [key,value] of Object.entries(map)){
       if(categoryForKey(key)!==cat||!keyAllowed(key)||typeof value!=='string'||value.length>2500000)continue;
       if(cat!=='allSettings'&&!books.some(b=>scopedToBook(key,b))){missing++;continue}
       if(options.scope==='book'&&cat!=='allSettings'&&!books.some(b=>bookKey(b)===options.book&&scopedToBook(key,b)))continue;
       if(!safePut(key,value))throw Error('Not enough storage to restore backup.');count++;
     }
   }
   if(options.bookSettings&&Array.isArray(data.books)){
     for(const item of data.books){if(!item||typeof item.key!=='string'||!item.metadata)continue;
       if(options.scope==='book'&&item.key!==options.book)continue;
       const book=books.find(b=>bookKey(b)===item.key);if(!book){missing++;continue}
       for(const prop of bookFields){const val=item.metadata[prop];if(typeof val==='string'&&val.length<=2600000||typeof val==='number'&&Number.isFinite(val))book[prop]=val}
     }
     save();shelf && window.shelf?.();
   }
   return {count,missing};
 }
 function backupOptions(){return {
   allSettings:$('fold36GlobalCheck')?.checked||false,
   bookSettings:$('fold36BookCheck')?.checked||false,
   annotations:$('fold36NotesCheck')?.checked||false,
   scope:$('fold36ScopeSelect')?.value==='book'?'book':'all',
   book:$('fold36BookSelect')?.value||''
 }}
 function openBackup(specific=null){
   const book=specific?bookKey(specific):'',single=!!specific;
   const choices=books.map(b=>'<option value="'+esc(bookKey(b))+'">'+esc(b.t)+'</option>').join('');
   modal('<h2>Backup / Export</h2><p class="fold36BackupNote">Save preferences and annotations as JSON. Original EPUB/PDF files and Google Docs content are not included.</p>'+ 
     '<label><input type="checkbox" id="fold36GlobalCheck" '+(single?'':'checked')+'> All settings</label>'+ 
     '<label><input type="checkbox" id="fold36BookCheck" '+(single?'':'checked')+'> Individual book settings and covers</label>'+ 
     '<label><input type="checkbox" id="fold36NotesCheck" checked> Book highlights and bookmarks</label>'+ 
     '<label for="fold36ScopeSelect">Books to include</label><select id="fold36ScopeSelect"><option value="all">All books</option><option value="book">One book</option></select>'+ 
     '<select id="fold36BookSelect" aria-label="Select book">'+choices+'</select>'+ 
     '<div class="actions"><button id="fold36Export" type="button">Export</button><button id="fold36Import" type="button">Import</button><button id="fold36BackupClose" type="button">Close</button></div>'+ 
     '<div id="fold36BackupOutput" role="status"></div>');
   $('fold36ScopeSelect').value=single?'book':'all';if(book)$('fold36BookSelect').value=book;
   const update=()=>{$('fold36BookSelect').hidden=$('fold36ScopeSelect').value!=='book'};
   $('fold36ScopeSelect').onchange=update;update();
   $('fold36BackupClose').onclick=hidePanel;
   $('fold36Export').onclick=()=>{
     const opts=backupOptions();if(!opts.allSettings&&!opts.bookSettings&&!opts.annotations){toast('Choose at least one category.');return}
     const serialized=JSON.stringify(makeBackup(opts),null,2);
     if(serialized.length>7*1024*1024){toast('Backup is too large. Try selecting one book.');return}
     const out=$('fold36BackupOutput');out.replaceChildren();
     const label=document.createElement('label');label.textContent='Backup JSON';const field=document.createElement('textarea');
     field.id='fold36BackupText';field.value=serialized;field.readOnly=true;field.rows=5;
     const actions=document.createElement('div');actions.className='actions';
     const copy=document.createElement('button');copy.textContent='Copy backup';copy.onclick=async()=>{
       field.select();try{await navigator.clipboard.writeText(serialized);toast('Backup copied. Save it outside the app.')}
       catch(_){document.execCommand('copy');toast('Backup selected. Copy and save it outside the app.')}
     };
     const share=document.createElement('button');share.textContent='Save / Share JSON';share.onclick=async()=>{
       const file=new File([serialized],'fold-reader-backup.json',{type:'application/json'});
       if(navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file],title:'Fold Reader backup'});return}catch(_){}}
       const url=URL.createObjectURL(file);const a=document.createElement('a');a.href=url;a.download=file.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
       toast('If saving is unavailable here, use Copy backup instead.');
     };
     actions.append(copy,share);out.append(label,field,actions);
   };
   $('fold36Import').onclick=()=>{
     const out=$('fold36BackupOutput');out.replaceChildren();
     const intro=document.createElement('p');intro.className='fold36BackupNote';intro.textContent='Paste a saved Fold Reader backup JSON. Only selected categories will be restored to matching books.';
     const field=document.createElement('textarea');field.id='fold36ImportText';field.placeholder='Paste backup JSON here';field.rows=6;
     const check=document.createElement('button');check.type='button';check.textContent='Review import';
     check.onclick=()=>{
       if(field.value.length>7*1024*1024){toast('Backup is too large.');return}
       const obj=parseJson(field.value,null);
       if(!obj||obj.format!=='fold-reader-backup'||obj.version!==1){toast('Invalid or unsupported backup.');return}
       const message=document.createElement('p');message.textContent='Restore the selected categories? Existing matching preferences and annotations will be replaced. Imported books and source files will not be deleted.';
       const yes=document.createElement('button');yes.textContent='Confirm restore';yes.onclick=()=>{
         try{const result=importBackup(obj,backupOptions());toast('Restored '+result.count+' saved records.'+(result.missing?' '+result.missing+' entries did not match a book.':''));hidePanel()}
         catch(e){toast('Restore failed: '+e.message)}
       };
       out.querySelector('#fold36ConfirmImport')?.remove();const box=document.createElement('div');box.id='fold36ConfirmImport';box.append(message,yes);out.append(box);
     };
     out.append(intro,field,check);
   };
 }
 window.fold36OpenBackup=openBackup;

 // Library View Settings is the storage/backup control center. Reader
 // highlighting also opens the same form with current book selected.
 const previousModal=window.modal;
 window.modal=function(source,...args){
   const html=String(source||'');const isView=/<h2>Library view<\/h2>/.test(html),isPage=/<h2>Page settings<\/h2>/.test(html);
   const result=previousModal.call(this,source,...args);
   if(isView){
     const group=document.createElement('fieldset');group.id='fold36BackupLauncher';
     group.innerHTML='<legend>Backup and restore</legend><button type="button" id="fold36LibraryBackup">Export / Import</button>'+ 
       '<p class="muted">Choose all settings, individual book settings, or bookmarks and highlights.</p>';
     const anchor=$('fold35MemoryAction')||$('foldLibraryPersonalization');
     if(anchor)anchor.insertAdjacentElement('afterend',group);else panel.append(group);
     $('fold36LibraryBackup').onclick=()=>openBackup();
   }
   if(isPage){
     const form=$('pageDone')?.closest('.pageSettingsInner');
     if(form&&!$('fold36SliderColorSettings')){
       const section=document.createElement('fieldset');section.id='fold36SliderColorSettings';
       section.className='fold31SettingsGroup';section.innerHTML='<legend>Progress slider</legend><button type="button" id="fold36ColorChange">Change slider color</button>';
       const done=$('pageDone')?.closest('.actions');(done||form.lastElementChild).before(section);
       $('fold36ColorChange').onclick=()=>window.foldOpenSliderColorWheel?.();
     }
     if(form&&!$('fold36PageFlip')){
       const field=document.createElement('fieldset');field.id='fold36PageFlip';field.className='fold31SettingsGroup';
       field.innerHTML='<legend>Page flip</legend><label for="fold36FlipStyle">Animation</label>'+ 
         '<select id="fold36FlipStyle"><option value="classic">Classic curl</option><option value="apple">Apple-style curl (experimental)</option></select>';
       const anchor=$('fold36SliderColorSettings');if(anchor)anchor.before(field);else form.append(field);
       const select=$('fold36FlipStyle');select.value=safeGet('fold36FlipStyle','classic');
       select.onchange=()=>safePut('fold36FlipStyle',select.value);
     }
   }
   return result;
 };

 // Optional new curl style: an original, independently implemented visual
 // approximation with corner following, curved page-edge, and softer shadows.
 // Default remains Classic to avoid disturbing the user's working page flip.
 const previousVisual=window.visual;
 window.visual=function(d,progress){
   const original=previousVisual.apply(this,arguments);
   if(safeGet('fold36FlipStyle','classic')!=='apple')return original;
   const sheet=$('view')?.querySelector('.turnSheet');if(!sheet)return original;
   const p=clamp(progress,0,1),wave=Math.sin(Math.PI*p),forward=d.dir>0;
   const corner=clamp(d.touchY??72,0,100),cornerTop=corner<50;
   const curve=20+29*Math.pow(wave,.68),points=[];
   for(let i=0;i<=32;i++){
     const y=100*i/32,v=cornerTop?1-y/100:y/100;
     const x=forward?100-curve*Math.pow(v,2.1):curve*Math.pow(v,2.1);
     points.push(x.toFixed(2)+'% '+y.toFixed(2)+'%');
   }
   sheet.style.setProperty('--curlOutline',forward?'polygon(0 0,'+points.join(',')+',0 100%)':'polygon(100% 0,'+points.join(',')+',100% 100%)');
   sheet.style.setProperty('--sheetShade',String(.18+.60*wave));
   sheet.style.setProperty('--fold36AppleCurl',String(wave));
   sheet.classList.add('fold36AppleSheet');
   return original;
 };
})();
