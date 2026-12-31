/* FoldReader 1.4: one opening sequence, shared sound volume, and source-faithful Docs rendering. */
(()=>{
'use strict';
const get=id=>document.getElementById(id),read=get('read'),panel=get('panel');
const docs=b=>/^https:\/\/docs\.google\.com\/document\//i.test(b?.u||'');
const local=b=>/^local:(pdf|epub):([a-f0-9]{32})$/.exec(b?.u||'');
const volumeKey='foldPageSoundVolumeV14',levels=[0,25,50,75,100];
let level=Number(localStorage.getItem(volumeKey)??(localStorage.foldSound==='0'?0:100));
if(!levels.includes(level))level=100;
function setSound(n){
 level=levels.includes(Number(n))?Number(n):100;
 localStorage.setItem(volumeKey,String(level));localStorage.foldSound=level?'1':'0';
 sound=level>0;
 try{window.FoldBridge?.setPageSoundVolume?.(level)}catch(_){}
}
setSound(level);
rustle=function(){if(level)try{window.FoldBridge?.setPageSoundVolume?.(level);window.FoldBridge?.openEditor?.('playPageTurnSound')}catch(_){}};
window.fold14PlayCover=function(){if(level)try{window.FoldBridge?.setPageSoundVolume?.(level);window.FoldBridge?.openEditor?.('playBookCoverSound')}catch(_){}};
function organizeSound(){
 const form=get('pageDone')?.closest('.pageSettingsInner');
 if(form){
   const section=get('fold31Sound'),progress=get('fold36SliderColorSettings');
   if(section&&progress){
     // Some inherited settings wrappers reorganize the groups in microtasks.
     // Explicitly place Progress beside Appearance in the final arrangement.
     const appearance=get('fold31Appearance');
     if(appearance){
       let pair=appearance.closest('.fold52AppearancePair');
       if(!pair){pair=document.createElement('div');pair.className='fold52Pair fold52AppearancePair';appearance.before(pair);pair.append(appearance)}
       pair.append(progress);section.remove();
     }else section.replaceWith(progress);
   }else section?.remove();
 }
 const owner=get('foldLibraryPersonalization');
 if(owner&&!get('fold14SoundSettings')){
   const group=document.createElement('fieldset');group.id='fold14SoundSettings';
   group.innerHTML='<legend>Page turn sound</legend><div class="fold14VolumeOptions" role="group" aria-label="Page turn and book opening sound volume"></div>';
   const row=group.firstElementChild.nextElementSibling;
   for(const n of levels){
     const button=document.createElement('button');button.type='button';button.textContent=n+'%';button.setAttribute('aria-pressed',String(n===level));
     button.onclick=()=>{setSound(n);for(const b of row.children)b.setAttribute('aria-pressed',String(b===button));if(n)rustle()};
     row.append(button);
   }
   owner.before(group);
 }
}
const oldModal=window.modal;
window.modal=function(...args){const r=oldModal.apply(this,args);queueMicrotask(organizeSound);return r};

// The cover is mounted synchronously, before reading cache, network, or local file.
// Keep a per-document pending raw import so a canceled/reopened book cannot
// replace another book's pending native callback.
const pending=new Map(),fontReady=Promise.allSettled([
 document.fonts?.load('400 16px "EB Garamond"'),document.fonts?.load('700 16px "EB Garamond"'),
 document.fonts?.load('italic 400 16px "EB Garamond"')]);
async function checkedText(url,options={}){
 const response=await fetch(url,options);if(!response.ok)throw Error('HTTP '+response.status);
 const raw=await response.text();if(!/<(?:html|body|p|h[1-6]|div)\b/i.test(raw))throw Error('No readable document');return raw;
}
async function docRaw(id,refresh){
 if(!refresh&&window.FoldBridge){
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),1800);
   try{return await checkedText('/docs/'+id+'.html',{cache:'no-store',signal:controller.signal})}catch(_){}finally{clearTimeout(timer)}
 }
 if(pending.has(id))return pending.get(id);
 const promise=(async()=>{const url=window.FoldBridge?await nativeImport(id):'https://docs.google.com/document/d/'+id+'/export?format=html';return checkedText(url,{cache:'no-store'})})();
 pending.set(id,promise);
 try{return await promise}finally{if(pending.get(id)===promise)pending.delete(id)}
}
let request=0;
async function open(index,force=false){
 const book=books[index];if(!book||window.fold14OpeningIsCurrent?.(window.foldLocalOpeningToken?.()))return false;
 if(!force&&bookId>=0)return false;
 const refresh=force||(docs(book)&&window.fold14TakeRefresh?.());
 const serial=++request;bookId=index;hidePanel();
 const token=window.fold14BeginOpening(book);
 const current=()=>serial===request&&window.fold14OpeningIsCurrent(token)&&books[bookId]===book;
 try{
   // Let the cover paint before expensive HTML parsing or pagination.
   await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);
   if(!current())return false;
   const upgrade=docs(book)&&!book.c&&!/fold14-columns-checked|<fold-columns\b/.test(book.h||'')&&window.FoldBridge?.supportsDocumentColumns?.()&&!localStorage.getItem('fold14ColumnsAttempt:'+book.u);
   if(docs(book)&&(!book.h&&!book.c||refresh||upgrade)){
     const former=book.h;
     if(upgrade)localStorage.setItem('fold14ColumnsAttempt:'+book.u,'1');
     const id=/\/d\/([\w-]+)/.exec(book.u)?.[1];if(!id)throw Error('Invalid Google Docs link');
     let raw;
     try{raw=await docRaw(id,refresh||upgrade)}catch(error){if(!former)throw error;raw=null}
     if(!current())return false;
     const formatted=raw?sanitize(raw):former;
     if(!formatted.replace(/<[^>]+>/g,'').trim()&&!/<img\b/.test(formatted))throw Error('Document is empty');
     book.h=formatted;book.c='';save();
   }else if(local(book)&&!book.h){
     const detail=local(book),raw=await checkedText('/docs/'+detail[2]+'.html',{cache:'force-cache'});
     if(!current())return false;book.h=detail[1]==='pdf'?raw:sanitize(raw);
   }
   if(docs(book))await fontReady;
   if(!current())return false;
   localStorage.foldLastOpenUrl=book.u||'sample';
   return await window.enter();
 }catch(e){
   if(!current())return false;
   console.warn('Book source loading',e);window.back();
   modal('<h2>Unable to open book</h2><p>Could not load the document. Check the connection and document access, then try again.</p><div class="actions"><button onclick="hidePanel()">Done</button></div>');return false;
 }
}
window.openBook=function(index){return open(index)};
window.importDoc=function(){if(bookId>=0)return open(bookId,true)};
const priorBack=window.back;
window.back=function(...args){++request;return priorBack.apply(this,args)};

// The original source is authoritative for each paragraph/run. The legacy
// importer removes CSS and several older modules try to restore by array index.
// Assign temporary safe numeric identities, restore the correct source style,
// then retain only inert marker IDs for the reader's final pre-pagination pass.
const blockTags=/^(P|H[1-6]|LI|BLOCKQUOTE|TD|TH|DIV|HR)$/;
const allowed=new Set('font-family font-size font-weight font-style text-decoration text-decoration-line text-decoration-color text-decoration-style color background-color line-height text-align text-align-last direction unicode-bidi vertical-align white-space letter-spacing word-spacing text-indent margin-top margin-right margin-bottom margin-left padding-top padding-right padding-bottom padding-left width height min-width min-height max-width max-height border-top-width border-right-width border-bottom-width border-left-width border-top-style border-right-style border-bottom-style border-left-style border-top-color border-right-color border-bottom-color border-left-color border-collapse table-layout overflow overflow-x overflow-y display break-before break-after page-break-before page-break-after orphans widows'.split(' '));
const geometry=[...allowed].filter(p=>!['font-family','font-size','font-weight','font-style','text-decoration','text-decoration-line','color','vertical-align'].includes(p));
const inherited=['font-family','font-size','font-weight','font-style','color','line-height','text-align','direction','letter-spacing','word-spacing','white-space'];
const safeValue=(key,v)=>v&&v.length<500&&!/[<>{};\\]/.test(v)&&!/(?:url\s*\(|expression\s*\(|@import|javascript:)/i.test(v)&&(!(key==='display')||/^(?:inline|inline-block|block|table|table-row|table-cell|list-item|none)$/.test(v));
function capture(el,style,map){for(const key of allowed){const v=style.getPropertyValue(key).trim();if(safeValue(key,v))map[key]=v}}
function sourceStyles(doc){
 const out=new Map(),rules=[];
 // Browser CSSOM parses shorthand and validates declarations; only uncomplicated
 // selectors are accepted; no imported stylesheets or resource loads.
 for(const sheet of doc.querySelectorAll('style')){
   for(const pair of sheet.textContent.matchAll(/([^{}]+)\{([^{}]+)\}/g)){
     const selectors=pair[1].split(',').map(s=>s.trim()).filter(s=>/^(?:[a-z][\w-]*)?(?:\.[\w-]+)+$|^(?:body|p|h[1-6]|div|span|li|td|th|a|img|sup|sub|hr|blockquote)$/i.test(s));
     if(!selectors.length)continue;
     const el=doc.createElement('span');el.style.cssText=pair[2];const style={};capture(el,el.style,style);
     for(const sel of selectors)rules.push({sel,style,specificity:(sel.match(/\./g)||[]).length*100+(sel[0]==='.'?0:1)});
   }
 }
 rules.sort((a,b)=>a.specificity-b.specificity);
 let i=0;for(const node of [doc.body,...doc.body.querySelectorAll('*')]){
   if(/^(SCRIPT|STYLE|IFRAME|OBJECT|FORM|INPUT|META|LINK|BUTTON|SVG)$/i.test(node.tagName))continue;
   const props={};
   for(const r of rules)if(node.matches(r.sel))Object.assign(props,r.style);
   capture(node,node.style,props);
   const parent=out.get(node.parentElement);
   // At paragraph boundaries preserve inherited source properties that would
   // otherwise be replaced by global reader defaults when wrappers are removed.
   if(blockTags.test(node.tagName))for(const k of inherited)if(!props[k]&&parent?.[k])props[k]=parent[k];
   out.set(node,props);
   if(node===doc.body)continue;
   if(blockTags.test(node.tagName)&&node.tagName!=='HR'){
     for(const k of ['margin-top','margin-bottom','padding-top','padding-bottom'])if(!props[k])props[k]='0px';
   }
   node.setAttribute('data-fold14-id',String(++i));
 }
 return out;
}
function setProps(node,props,onlyGeometry=false){
 if(!props)return;
 if(node.tagName!=='HR'){
   const block=blockTags.test(node.tagName);
   for(const k of geometry)if(!props[k]&&(block?/^(?:margin-|padding-|text-indent|line-height|text-align|direction|height|width)/.test(k):/^(?:text-align|text-indent|line-height|direction)$/.test(k)))node.style.removeProperty(k);
 }
 for(const [key,value] of Object.entries(props)){
   if(onlyGeometry&&!geometry.includes(key)&&key!=='color')continue;
   if(key==='color'&&/^(?:#000(?:000)?|black|rgb\(0,\s*0,\s*0\))$/i.test(value)){node.style.setProperty(key,'var(--fold14SourceInk)','important');continue}
   // Keep explicit author color even in dark mode; default black adapts.
   node.style.setProperty(key,value,'important');
 }
}

// Match section endings by source paragraph anchors. Column properties are
// metadata, never rendered as text, and are carried through repagination.
const sectionNorm=v=>String(v||'').normalize('NFKC').replace(/[\s\u200b\u00ad]+/gu,'').toLowerCase().slice(0,180);
function readSections(doc){
 const meta=doc.querySelector('meta[name="fold14-columns"]');
 if(!meta)return null;
 try{
   const value=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(meta.content),c=>c.charCodeAt(0))));
   return Array.isArray(value)&&value.length<=500?value.filter(s=>[1,2,3].includes(s.count)&&Array.isArray(s.end)):null;
 }catch(_){return null}
}
function applySections(t,sections){
 if(!sections?.length)return false;
 const nodes=[...t.content.children],paragraphs=[...t.content.querySelectorAll('p,h1,h2,h3,h4,h5,h6,li')];
 const norm=paragraphs.map(p=>sectionNorm(p.textContent));
 const marker=(section)=>{
   const el=document.createElement('fold-columns');
   el.setAttribute('data-count',String(section.count));
   el.setAttribute('data-gap',String(Math.max(0,Math.min(120,Number(section.gap)||0))));
   return el;
 };
 // Match preceding paragraphs in sequence; for repeated phrases prefer
 // the expected progression and reject a boundary with no matching anchor.
 let last=-1,placed=0;
 t.content.prepend(marker(sections[0]));
 for(let i=0;i<sections.length-1;i++){
   const section=sections[i],next=sections[i+1];
   if(section.count===next.count&&Math.abs(section.gap-next.gap)<1)continue;
   let best=-1,score=-Infinity;
   const end=section.end.map(sectionNorm).filter(x=>x.length>=4);
   const needle=end.at(-1);
   if(!needle)continue;
   for(let j=last+1;j<norm.length;j++){
     if(!norm[j]||!(norm[j]===needle||norm[j].startsWith(needle)||needle.startsWith(norm[j])&&norm[j].length>=40))continue;
     let prev=j-1,matches=0;
     for(let k=end.length-2;k>=0;k--){
       for(let z=prev;z>=Math.max(last+1,prev-8);z--){
         if(norm[z]&&(norm[z]===end[k]||norm[z].startsWith(end[k]))){matches++;prev=z-1;break}
       }
     }
     const confidence=matches*100-Math.abs(j-(Number(section.ordinal)||j))*.01;
     if(confidence>score){score=confidence;best=j}
   }
   if(best<0)continue;
   let anchor=paragraphs[best];while(anchor.parentNode!==t.content&&anchor.parentElement)anchor=anchor.parentElement;
   if(anchor.parentNode!==t.content)continue;
   anchor.after(marker(next));last=best;placed++;
 }
 if(sections.some((s,i)=>i>0&&s.count!==sections[i-1].count)&&!placed){
   t.content.querySelectorAll('fold-columns').forEach(e=>e.remove());return false;
 }
 return true;
}
const columnPref=()=>localStorage.getItem('fold45DocumentColumns:'+encodeURIComponent(books[bookId]?.u||books[bookId]?.t||''));
window.fold14ColumnStyle=function(body,count,gap){
 if(!body)return;
 body.classList.toggle('fold45DocumentColumns',count>1);
 body.style.setProperty('--fold45DocColumns',String(count));
 body.style.setProperty('--fold14ColumnGap',Math.max(0,Math.min(120,gap||0))+'px');
};
window.fold14OriginalColumns=()=>docs(books[bookId])&&!['1','2','3'].includes(columnPref());

const priorSanitize=window.sanitize;
window.sanitize=function(raw,...args){
 if(typeof raw!=='string'||!(docs(books[bookId])||/doc-content|lst-kix_|docs-internal-guid/i.test(raw)))return priorSanitize.apply(this,[raw,...args]);
 try{
   const doc=new DOMParser().parseFromString(raw,'text/html'),sections=readSections(doc),styleMap=sourceStyles(doc),byId=new Map();
   for(const [el,props] of styleMap){
     const id=el.getAttribute('data-fold14-id');if(!id)continue;
     byId.set(id,{tag:el.tagName,props});
     // Materialize before legacy list/footnote processing but never copy
     // unsafe CSS selectors or expressions to the live reader.
     for(const [key,v] of Object.entries(props))el.style.setProperty(key,v);
   }
   const result=priorSanitize.apply(this,[doc.documentElement.outerHTML,...args]),t=document.createElement('template');t.innerHTML=result;
   for(const el of t.content.querySelectorAll('[data-fold14-id]')){
     const source=byId.get(el.getAttribute('data-fold14-id'));if(!source||source.tag!==el.tagName){el.removeAttribute('data-fold14-id');continue}
     setProps(el,source.props);
   }
   // Preserve the visible crop of inline illustrations. Use an aspect-ratio
   // box and proportional offsets so only oversized images scale for a phone.
   for(const img of t.content.querySelectorAll('img')){
     const outer=img.parentElement,W=parseFloat(outer?.style.width),H=parseFloat(outer?.style.height),iw=parseFloat(img.style.width);
     if(outer?.tagName==='SPAN'&&outer.style.overflow==='hidden'&&W>0&&H>0&&iw>0&&/px$/.test(outer.style.width)){
       const marginX=parseFloat(img.style.marginLeft)||0,marginY=parseFloat(img.style.marginTop)||0;
       outer.style.setProperty('width','min('+W+'px, 100%)','important');outer.style.setProperty('height','auto','important');
       outer.style.setProperty('aspect-ratio',W+' / '+H,'important');outer.style.setProperty('overflow','hidden','important');
       img.style.setProperty('width',(100*iw/W)+'%','important');img.style.setProperty('height','auto','important');
       img.style.setProperty('margin-left',(100*marginX/W)+'%','important');img.style.setProperty('margin-top',(100*marginY/W)+'%','important');
       img.style.setProperty('max-width','none','important');img.style.setProperty('max-height','none','important');
       outer.setAttribute('data-fold14-crop','1');
     }
   }
   if(sections&&applySections(t,sections))t.content.prepend(document.createComment('fold14-columns-checked'));
   return t.innerHTML;
 }catch(e){console.warn('Source styles',e);return priorSanitize.apply(this,[raw,...args])}
};
const priorHtml=window.htmlOf;
window.htmlOf=function(book,...args){
 const rendered=priorHtml.apply(this,[book,...args]);
 if(!docs(book)||!book.h||typeof rendered!=='string')return rendered;
 const src=document.createElement('template'),out=document.createElement('template');src.innerHTML=book.h;out.innerHTML=rendered;
 const styles=new Map([...src.content.querySelectorAll('[data-fold14-id]')].map(e=>[e.getAttribute('data-fold14-id'),e]));
 for(const e of out.content.querySelectorAll('[data-fold14-id]')){
   const original=styles.get(e.getAttribute('data-fold14-id'));if(!original||e.tagName!==original.tagName)continue;
   const props={};capture(original,original.style,props);setProps(e,props,true);
   // Aspect ratios and min()/relative crop geometry are generated locally.
   if(original.hasAttribute('data-fold14-crop')){e.style.cssText=original.style.cssText;e.setAttribute('data-fold14-crop','1')}
 }
 return out.innerHTML;
};
const priorSegment=window.segment;
window.segment=function(block,first,last){
 const frag=priorSegment.apply(this,arguments);
 if(docs(books[bookId])&&frag?.hasAttribute('data-fold14-id')&&blockTags.test(frag.tagName)){
   if(first>0)frag.style.setProperty('text-indent','0px','important');
   if(last<(block.textContent||'').length&&block.style.textAlign==='justify')frag.style.setProperty('text-align-last','justify','important');
 }
 return frag;
};
})();
