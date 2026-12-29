/* Full-resolution opening covers live in IndexedDB; the bookshelf and its
   localStorage backup still use lightweight thumbnails. Never upscale a
   source or substitute the unrelated original cover for a custom image. */
(()=>{
 'use strict';
 const DB='FoldReaderCoverArtwork',STORE='artwork';
 let dbPromise;
 function db(){
   if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
     if(!window.indexedDB){reject(Error('Cover storage unavailable'));return}
     const req=indexedDB.open(DB,1);
     req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(STORE))req.result.createObjectStore(STORE,{keyPath:'id'})};
     req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error||Error('Cover storage failed'));req.onblocked=()=>reject(Error('Cover storage busy'));
   }).catch(error=>{dbPromise=null;throw error});
   return dbPromise;
 }
 function key(thumb){
   let a=2166136261,b=5381;
   for(let i=0;i<thumb.length;i++){const c=thumb.charCodeAt(i);a=Math.imul(a^c,16777619);b=Math.imul(b,33)^c}
   return thumb.length+':'+(a>>>0).toString(16)+':'+(b>>>0).toString(16);
 }
 async function put(thumb,blob){
   const d=await db();
   return new Promise((resolve,reject)=>{
     const t=d.transaction(STORE,'readwrite');
     t.oncomplete=()=>resolve();t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error||Error('Cover save aborted'));
     t.objectStore(STORE).put({id:key(thumb),thumb,blob});
   });
 }
 async function lookup(thumb){
   if(typeof thumb!=='string'||!thumb.startsWith('data:image/'))return null;
   try{
     const d=await db();return await new Promise((resolve,reject)=>{
       const r=d.transaction(STORE,'readonly').objectStore(STORE).get(key(thumb));
       r.onsuccess=()=>resolve(r.result?.thumb===thumb?r.result.blob:null);r.onerror=()=>reject(r.error)
     });
   }catch(_){return null}
 }
 function drawCrop(img,w,h){
   const c=document.createElement('canvas');c.width=w;c.height=h;
   const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,w,h);
   g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
   const scale=Math.max(w/img.naturalWidth,h/img.naturalHeight),iw=img.naturalWidth*scale,ih=img.naturalHeight*scale;
   g.drawImage(img,(w-iw)/2,(h-ih)/2,iw,ih);
   return c
 }
 async function prepare(file){
   const url=URL.createObjectURL(file);
   try{
     const img=new Image();img.src=url;await img.decode();
     if(!img.naturalWidth||!img.naturalHeight)throw Error('Invalid cover image');
     // Identical centered 2:3 crop to the original bookshelf design.
     // At most 1800 x 2700, never artificially enlarge the input.
     const w=Math.max(1,Math.floor(Math.min(1800,img.naturalWidth,img.naturalHeight/1.5))),h=Math.max(1,Math.floor(w*1.5));
     const thumb=drawCrop(img,230,345).toDataURL('image/jpeg',.70);
     const canvas=drawCrop(img,w,h);
     const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Cover encoding failed')),'image/jpeg',.95));
     return {thumb,blob,width:w,height:h};
   }finally{URL.revokeObjectURL(url)}
 }
 window.foldCoverHD={lookup,prepare,put};
 const old=window.coverSettings;
 if(typeof old!=='function')return;
 window.coverSettings=function(...args){
   const result=old.apply(this,args),input=document.getElementById('pic');
   if(!input)return result;
   const panel=document.getElementById('panel'),save=[...panel.querySelectorAll('button')].find(b=>b.getAttribute('onclick')==='saveCover()');
   let generation=0;
   input.onchange=async()=>{
     const file=input.files?.[0];if(!file)return;
     const gen=++generation;
     if(save)save.disabled=true;
     let status=panel.querySelector('.foldCoverHDStatus');
     if(!status){status=document.createElement('p');status.className='muted foldCoverHDStatus';status.setAttribute('role','status');input.after(status)}
     status.textContent='Preparing cover…';
     try{
       const {thumb,blob,width,height}=await prepare(file);
       if(gen!==generation||!input.isConnected)return;
       let full=true;
       try{await put(thumb,blob)}catch(error){full=false;console.warn('High resolution cover storage unavailable',error)}
       if(gen!==generation||!input.isConnected)return;
       window.newImage=thumb;
       status.textContent=full?'Cover ready ('+width+' × '+height+')':'Cover ready. High-resolution storage was unavailable.';
     }catch(error){if(gen===generation&&input.isConnected)status.textContent='Could not read this cover. Select another image.'}
     finally{if(gen===generation&&input.isConnected&&save)save.disabled=false}
   };
   return result;
 };
})();
