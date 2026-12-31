/* Fold Reader v37: faster cached Google Docs, responsive library spacing,
   precise drag insertion, cache visibility, and smoother margin/flip controls. */
(() => {
  'use strict';
  const get=id=>document.getElementById(id),read=get('read'),shelf=get('shelf');
  if(!read||!shelf)return;
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const active=()=>typeof bookId==='number'&&bookId>=0?books[bookId]:null;
  const isDoc=b=>/^https:\/\/docs\.google\.com\/document\//.test(b?.u||'');
  const safeGet=(k,d='')=>{try{return localStorage.getItem(k)??d}catch(_){return d}};
  const safeSet=(k,v)=>{try{localStorage.setItem(k,String(v))}catch(_){}};
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,Number(v)||0));
  const human=n=>n<1024?Math.round(n)+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(2)+' MB';

  // Save a small in-memory page cache for unchanged Google Docs during this
  // app session. Cache is not written into localStorage or bundled with backups.
  const pageCache=new Map();
  const cacheKey=b=>{
    const u=b?.u||b?.t||'',h=b?.h||b?.c||'',w=read.clientWidth,hgt=read.clientHeight;
    const pref=safeGet('foldSettings:'+encodeURIComponent(u));
    return JSON.stringify([u,h.length,h.slice(0,60),h.slice(-60),w,hgt,document.body.classList.contains('portrait'),
      safeGet('foldPageMarginTopV35:'+encodeURIComponent(u)),safeGet('foldPageMarginBottomV35:'+encodeURIComponent(u)),
      pref,safeGet('fold45DocumentColumns:'+encodeURIComponent(u)),document.documentElement.style.getPropertyValue('--fold32TopOffset'),document.documentElement.style.getPropertyValue('--fold32BottomOffset')]);
  };
  const actualPaginate=window.paginate;
  window.paginate=async function(...args){
    const b=active(),isCachedDoc=isDoc(b)&&!!b.h;
    const key=isCachedDoc?cacheKey(b):'';
    const saved=key?pageCache.get(key):null;
    if(saved && saved.pages.length){
      pages=saved.pages;cols=saved.cols;titles=saved.titles.map(x=>({...x}));
      document.body.classList.toggle('portrait',cols===1);
      get('measure')?.replaceChildren();
      buildContents();
      return true;
    }
    const answer=await actualPaginate.apply(this,args);
    if(answer&&key && active()===b&&pages.length&&pages.length<1500){
      if(pageCache.size>=3)pageCache.delete(pageCache.keys().next().value);
      pageCache.set(key,{pages:[...pages],titles:titles.map(x=>({...x})),cols});
    }
    return answer;
  };
  // Native importer caches the HTML file in /docs/<id>.html. On reopening a
  // Google Doc, read that cached snapshot first instead of requesting Google
  // over the network. Explicit Source > Refresh still uses network import.
  let cachedOpening=null;
  const cachedCards=()=>[...shelf.querySelectorAll(':scope > .book')];
  function syncFastLoad(){cachedCards().forEach((card,i)=>{const cover=card.querySelector('.cover');if(cover)cover.classList.toggle('fold37FastLoad',!!cachedOpening&&(card._foldBook||books[i])===cachedOpening)})}
  const oldOpen=window.openBook;
  window.openBook=function(j){
    const b=books[j];if(!b||(cachedOpening&&cachedOpening!==b))return;
    const match=isDoc(b)&&!b.h&&!b.c?(b.u||'').match(/\/d\/([A-Za-z0-9_-]{20,100})/):null;
    if(!match||!window.FoldBridge)return oldOpen.call(this,j);
    if(cachedOpening===b)return;
    cachedOpening=b;syncFastLoad();
    const endpoint='https://appassets.androidplatform.net/docs/'+match[1]+'.html';
    const finish=()=>{cachedOpening=null;syncFastLoad()};
    const timeout=new AbortController();const stop=setTimeout(()=>timeout.abort(),1250);
    fetch(endpoint,{signal:timeout.signal,cache:'no-store'})
      .then(async r=>{
        if(!r.ok)throw Error('No local snapshot');
        const html=await r.text();
        if(!/<(?:html|body|p|div)\b/i.test(html))throw Error('Invalid snapshot');
        const content=sanitize(html);
        if(content.replace(/<[^>]+>/g,'').trim().length<30)throw Error('Empty snapshot');
        b.h=content;b.c='';
      }).catch(()=>{}).finally(()=>{
        clearTimeout(stop);finish();
        const idx=books.indexOf(b);if(idx>=0 && bookId<0)oldOpen.call(window,idx);
      });
  };
  // Clearing the temporary cache cannot delete books or annotations.
  const nativeBack=window.back;
  window.back=function(...args){return nativeBack.apply(this,args)};
  const oldImport=window.importDoc;
  window.importDoc=function(...args){
    const b=active();if(b){for(const key of [...pageCache.keys()])if(key.includes(JSON.stringify(b.u||b.t||'')))pageCache.delete(key)}
    return oldImport.apply(this,args);
  };

  // Suppress Android's WebView image long-press context menu and browser zoom
  // during deliberate book reordering. Standard taps still open books.
  shelf.addEventListener('contextmenu',e=>{if(e.target.closest('.cover,.book'))e.preventDefault()},true);
  shelf.addEventListener('dragstart',e=>{if(e.target.closest('.cover,.book'))e.preventDefault()},true);
  shelf.addEventListener('selectstart',e=>{if(e.target.closest('.cover,.book'))e.preventDefault()},true);
  shelf.addEventListener('gesturestart',e=>{if(e.target.closest('.cover,.book'))e.preventDefault()}, {passive:false});
  // The book grid is laid out in uniform tracks. Keep a clear vertical gap
  // between every cover and the next shelf regardless of font/display size.
  function fitShelfHeight(){
    const root=getComputedStyle(shelf);
    const height=parseFloat(root.getPropertyValue('--bookHeight'));
    if(Number.isFinite(height)&&height>40)shelf.style.setProperty('--fold37MeasuredBook',height+'px');
  }
  window.addEventListener('resize',()=>requestAnimationFrame(fitShelfHeight));
  // Re-measure only on actual shelf render or viewport change, not every DOM mutation.
  const priorRender=window.shelf;
  if(typeof priorRender==='function')window.shelf=function(...args){const result=priorRender.apply(this,args);syncFastLoad();requestAnimationFrame(fitShelfHeight);return result};
  fitShelfHeight();

  // Clear, consistent insertion slot while dragging. The slot is located
  // between book covers, not drawn over the neighboring book.
  const slot=document.createElement('div');slot.id='fold37DropSlot';slot.hidden=true;document.body.append(slot);
  function clearSlot(){if(slot.hidden&&!shelf.querySelector('.fold37Shift'))return;slot.hidden=true;shelf.querySelectorAll('.fold37Shift').forEach(el=>el.classList.remove('fold37Shift'))}
  document.addEventListener('pointermove',event=>{
    if(!document.body.classList.contains('fold35BookDragging'))return;
    const dragging=shelf.querySelector('.fold35DragSource');if(!dragging){clearSlot();return}
    const candidate=document.elementFromPoint(event.clientX,event.clientY)?.closest?.('#shelf .book');
    const source=[...shelf.querySelectorAll(':scope > .book')].indexOf(dragging);const target=candidate?[...shelf.querySelectorAll(':scope > .book')].indexOf(candidate):-1;
    if(target<0||target===source){clearSlot();return}
    const r=candidate.querySelector('.cover')?.getBoundingClientRect()||candidate.getBoundingClientRect();
    const left=event.clientX<r.left+r.width/2;
    // v35 uses this dataset on pointerup to compute the final splice index.
    let to=target+(left?0:1);if(source<to)to--;
    candidate.dataset.fold37Insertion=String(to); // presentation only: stable book references handle drops
    const x=left?r.left-9:r.right+9;
    slot.hidden=false;slot.style.left=x-7+'px';slot.style.top=r.top+5+'px';
    slot.style.height=Math.max(44,r.height-10)+'px';
    candidate.classList.add('fold37Shift');
  },true);
  document.addEventListener('pointerup',()=>requestAnimationFrame(clearSlot),true);
  document.addEventListener('pointercancel',clearSlot,true);

  // Show *measurable* formatted-page memory, not a fabricated count of the
  // native HTTP/document cache, which JavaScript cannot enumerate.
  function formattedBytes(){let total=0;
    for(const p of (pages||[]))total+=String(p).length*2;
    for(const entry of pageCache.values())for(const p of entry.pages)total+=String(p).length*2;
    return total;
  }
  async function updateCacheStatus(){
    const el=get('fold35CacheStatus'),size=get('fold37CacheSize');if(!el||!size)return;
    const pageCount=(pages||[]).length;
    size.textContent='Formatted page memory: approximately '+human(formattedBytes())+' ('+pageCount+' active pages, '+pageCache.size+' cached documents).';
    const storage=get('fold37CacheStorage');
    if(storage){
      try{const d=await navigator.storage?.estimate?.();
        storage.textContent=d&&Number.isFinite(d.usage)?'Browser storage used (includes library data): about '+human(d.usage)+'. Native document and HTTP cache size is not available here.':'Native document and HTTP cache size is not available in this version.';
      }catch(_){storage.textContent='Native document and HTTP cache size is not available in this version.'}
    }
  }

  // Reflow page text only after completing a slider movement. While sliding,
  // the CSS top/bottom padding moves live and the visible guide follows it.
  const marginTimers={Top:null,Bottom:null};
  const pendingMargins=new Map();
  function installFastMargins(){
    for(const which of ['Top','Bottom']){
      const slider=get('fold32'+which+'Range');if(!slider||slider.dataset.fold37Optimized)return;
      slider.dataset.fold37Optimized='true';
      const original=slider.oninput;
      if(typeof original!=='function')continue;
      const css='--fold32'+which+'Offset',book=active();
      const key='foldPageMargin'+which+'V35:'+encodeURIComponent(book?.u||book?.t||'sample');
      const out=get('fold32'+which+'Value');
      const commit=()=>{if(!pendingMargins.has(which))return;
        pendingMargins.delete(which);original.call(slider,new Event('input'));
      };
      slider.oninput=()=>{
        const value=String(clamp(slider.value,-30,100));
        document.documentElement.style.setProperty(css,value+'px');
        if(out)out.textContent=(+value>0?'+':'')+value+'px';
        safeSet(key,value);pendingMargins.set(which,value);
        clearTimeout(marginTimers[which]);marginTimers[which]=setTimeout(commit,650);
        const page=read.querySelector('#view .pageBody');
        if(page){read.style.setProperty('--fold35ActiveTop',getComputedStyle(page).paddingTop);
                 read.style.setProperty('--fold35ActiveBottom',getComputedStyle(page).paddingBottom)}
      };
      slider.addEventListener('pointerup',()=>{clearTimeout(marginTimers[which]);commit()});
      slider.addEventListener('pointercancel',()=>{clearTimeout(marginTimers[which]);commit()});
      slider.addEventListener('change',()=>{clearTimeout(marginTimers[which]);commit()});
    }
  }

  // Paper appearance is independent of the library and reader chrome.
  function relabelAppearance(){
    const field=get('foldChromeThemes');if(!field)return;
    const legend=field.querySelector('legend');if(legend)legend.textContent='Appearance';
    const helper=document.createElement('p');helper.className='fold37AppearanceHint';
    helper.textContent='Light and Dark apply to both library and reader controls.';
    if(!field.querySelector('.fold37AppearanceHint'))field.append(helper);
  }

  // Substantially different page-turn profile. The default classic animation
  // remains untouched; Apple-style adds a bowed edge and convex mid-turn lift.
  const priorVisual=window.visual;
  window.visual=function(d,p){
    const result=priorVisual.apply(this,arguments);
    const sheet=get('view')?.querySelector('.turnSheet');if(!sheet)return result;
    const apple=safeGet('fold36FlipStyle','classic')==='apple';
    sheet.classList.toggle('fold37AppleSheet',apple);
    if(!apple){sheet.classList.remove('fold36AppleSheet');return result}
    const q=clamp(p,0,1),b=Math.sin(Math.PI*q),right=d.dir>0,top=(d.touchY??55)<48;
    const points=[];
    for(let i=0;i<=32;i++){
      const y=i*100/32,t=top?(1-y/100):(y/100),bulge=b*(10+26*t*t);
      points.push((right?100-bulge:bulge).toFixed(2)+'% '+y.toFixed(2)+'%');
    }
    sheet.style.transform='rotateY('+((right?-180:180)*q)+'deg) translateZ('+(b*28).toFixed(1)+'px)';
    sheet.style.setProperty('--fold37FrontClip',right?'polygon(0 0,'+points.join(',')+',0 100%)':'polygon(100% 0,'+points.join(',')+',100% 100%)');
    sheet.style.setProperty('--fold37BackClip',right?'polygon(100% 0,'+points.join(',')+',100% 100%)':'polygon(0 0,'+points.join(',')+',0 100%)');
    sheet.style.setProperty('--fold37Curve',b.toFixed(3));
    sheet.style.setProperty('--sheetShade',(.32+.50*b).toFixed(3));
    return result;
  };

  // Enhance existing View and Page Settings after all inherited handlers run.
  const priorModal=window.modal;
  window.modal=function(markup,...args){
    const html=String(markup||''),isView=/<h2>Library view<\/h2>/.test(html),isPage=/<h2>Page settings<\/h2>/.test(html);
    const result=priorModal.apply(this,[markup,...args]);
    if(isView){
      relabelAppearance();
      const section=get('fold35MemoryAction');
      if(section&&!get('fold37CacheSize')){
        const info=document.createElement('div');info.id='fold37CacheInfo';
        info.innerHTML='<p id="fold37CacheSize"></p><p id="fold37CacheStorage" class="muted"></p>';
        section.querySelector('button')?.before(info);
      }
      const clear=get('fold35ClearCache');
      if(clear&&!clear.dataset.fold37CacheBound){
        clear.dataset.fold37CacheBound='true';
        clear.addEventListener('click',()=>{pageCache.clear();queueMicrotask(updateCacheStatus) });
      }
      updateCacheStatus();
    }
    if(isPage){installFastMargins();}
    return result;
  };
})();
