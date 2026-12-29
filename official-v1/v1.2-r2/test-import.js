const fs=require('fs'),vm=require('vm'),assert=require('assert');
const src=fs.readFileSync('official-v1/v1.2-r2/assets/v10.js','utf8');
const slice=src.slice(src.indexOf('  function loadingState('),src.indexOf('  const oldBack = back;'));
const share=src.slice(src.indexOf('  window.foldAddUrl = function(url)'),src.indexOf('  // The turning sheet'));
const controls={newUrl:{value:'https://docs.google.com/document/d/NewDocABCDEFGHIJKLMN/edit'},newTitle:{value:'New book'}};
function element(cls=''){
 return {className:cls,children:[],setAttribute(){},append(n){this.children.push(n)},querySelector(sel){return this.children.find(x=>x.className===sel.slice(1))}};
}
const existing={t:'First shelf',u:'https://docs.google.com/document/d/ExistingDocABCDEFGHIJ/edit',h:'first text',fold40ShelfId:'A'};
const other={t:'Other shelf',u:'https://docs.google.com/document/d/OtherDocABCDEFGHIJKLM/edit',h:'other text',fold40ShelfId:'B'};
let cards=[],requested=[],complete,opened=[];
const ctx={console,books:[existing,other],bookId:-1,localStorage:{},loadingBooks:new Set(),failedBooks:new Map(),activeImport:new Map(),docId:u=>/\/d\/([\w-]+)/.exec(u||'')?.[1],
 get(id){return id==='shelf'?{querySelectorAll:()=>cards}:controls[id]},document:{createElement:()=>element()},save(){},hidePanel(){},back(){},enter(){opened.push(ctx.books[ctx.bookId])},
 sanitize:s=>s,fetch:url=>{requested.push(url);return new Promise(r=>{complete=r})},
 shelf(){ctx.books.sort((a,b)=>(a.fold40ShelfId||'A').localeCompare(b.fold40ShelfId||'A'));cards=ctx.books.map(b=>{const card=element('book');card._foldBook=b;card.children=[element('cover')];return card})}};
ctx.window=ctx;vm.createContext(ctx);vm.runInContext(slice+share,ctx);
(async()=>{
 ctx.addDoc();const b=ctx.books.find(b=>b.t==='New book');assert.equal(ctx.books.indexOf(b),1);
 assert.equal(requested.length,1);assert(requested[0].includes('NewDocABCDEFGHIJKLMN'));
 function spinner(card){return !!card.querySelector('.cover').querySelector('.loadingSpinner')}
 assert(cards.find(c=>c._foldBook===b)&&spinner(cards.find(c=>c._foldBook===b)));
 assert(!cards.filter(c=>c._foldBook!==b).some(spinner));
 // Move the in-flight book to another shelf and re-render.
 b.fold40ShelfId='Z';ctx.shelf();assert.equal(ctx.books.indexOf(b),2);
 assert(spinner(cards.find(c=>c._foldBook===b)));
 assert(!cards.filter(c=>c._foldBook!==b).some(spinner));
 // Tapping it mid-import queues an open for that same object.
 const pending=ctx.openBook(2);
 complete({ok:true,text:async()=>'<html><p>'+('new content '.repeat(20))+'</p></html>'});
 await pending;
 assert(b.h.includes('new content'));assert.equal(existing.h,'first text');assert.equal(other.h,'other text');
 assert.equal(opened[0],b);assert(!cards.some(spinner));
 console.log('PASS: correct request, spinner moves with book between shelves, content and queued open retain book identity.');
})().catch(e=>{console.error(e);process.exit(1)});
