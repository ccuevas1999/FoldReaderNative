const {chromium}=require('playwright'),assert=require('assert'),http=require('http'),fs=require('fs'),path=require('path');
const root=path.resolve(process.env.FOLD_ASSETS);
const fixtureId='SyntheticTestDocument01234567';
const fixture='<html><head><style>.bodyText{margin:0;padding:0;line-height:1.15;color:#000;font-size:11pt;font-family:Arial;text-align:justify}.special{line-height:1;text-align:center;padding-top:12pt;padding-bottom:6pt}.gold{font-weight:700;font-family:"EB Garamond";font-size:14pt;color:#7d4b12}</style></head><body class="doc-content"><h2 class="bodyText special"><span class="gold">Synthetic heading</span></h2><p class="bodyText"><span style="font-family:EB Garamond;font-size:11pt">First source paragraph with an original justified line.</span></p><p class="bodyText special"><span style="font-family:Roboto;font-size:11pt;color:#2453a0">Centered blue text</span></p><p class="bodyText" style="line-height:1; text-indent:18pt"><span style="font-family:EB Garamond;font-size:10pt">Indented, compact text.</span></p><p class="bodyText special"><span style="overflow:hidden;display:inline-block;width:336px;height:100.69px"><img src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+T2ioAAAAASUVORK5CYII=" style="width:336px;height:224.1px;margin-top:-43.79px"></span></p><hr style="page-break-before:always;display:none"><p class="bodyText">Second page starts here.</p>'+Array(60).fill('<p class="bodyText" style="line-height:1.15"><span style="font-family:EB Garamond;font-size:11pt">This original synthetic fixture exercises the page renderer with many paragraphs and matching font sizes, line spacing and alignment. It is not copied from a book.</span></p>').join('')+'</body></html>';
const server=http.createServer((req,res)=>{
 if(req.url.startsWith('/docs/'+fixtureId+'.html')){setTimeout(()=>{res.writeHead(200,{'Content-Type':'text/html'});res.end(fixture)},550);return}
 const f=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404).end();return}
 res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.woff':'font/woff'})[path.extname(f)]||'application/octet-stream');res.end(fs.readFileSync(f))
});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.FOLD_CHROME||undefined,headless:true,args:['--no-sandbox']});
try{for(const [width,height] of [[412,820],[1000,700]]){
 const context=await browser.newContext({viewport:{width,height},hasTouch:true,deviceScaleFactor:1});
 await context.route('**/*',route=>route.request().url().startsWith('http://127.0.0.1:')||route.request().url().startsWith('data:')?route.continue():route.abort());
 await context.addInitScript(id=>{
  localStorage.foldV5=JSON.stringify([{t:'Format test',u:'https://docs.google.com/document/d/'+id+'/edit',cover:0,pos:0,c:'',h:''}]);
  localStorage.foldFontChoice='Original';localStorage.foldPaper='white';window.sounds=[];
  window.FoldBridge={getLegacyDocs:()=> '[]',openEditor:cmd=>window.sounds.push(cmd),setPageSoundVolume:n=>window.soundPct=n,setReaderMode:()=>{},finishReader:()=>{}};
 },fixtureId);
 const p=await context.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto('http://127.0.0.1:'+server.address().port+'/fold_reader.html');
 await p.waitForSelector('#shelf .cover');
 const settings=p.locator('#shelfViewButton');await settings.click();await p.waitForSelector('#fold14SoundSettings');
 const order=await p.evaluate(()=>{const v=document.getElementById('fold14SoundSettings');return [v.previousElementSibling.id,v.nextElementSibling.id]});
 assert.equal(order[1],'foldLibraryPersonalization');assert.equal(order[0],'foldWallpaperSettings');
 await p.locator('#fold14SoundSettings button').filter({hasText:/^50%$/}).click();
 assert.equal(await p.evaluate(()=>window.soundPct),50);await p.evaluate(()=>hidePanel());
 const radius=await p.locator('.foldShelfProgress').first().boundingBox();assert(radius.width<=25.5);
 const opening=await p.evaluate(()=>{window.shieldCount=0;const obs=new MutationObserver(records=>{for(const r of records)for(const n of r.addedNodes)if(n.id==='foldLocalOpeningShield')window.shieldCount++});obs.observe(document.body,{childList:true});window.openBook(0);return !!document.getElementById('foldLocalOpeningShield')});
 assert(opening,'cover should already be attached in the same task as tap');
 await p.waitForTimeout(150);assert(await p.locator('#foldLocalOpeningShield').isVisible());
 assert.equal(await p.locator('#library .loadingSpinner:visible,#library .fold36CenterSpinner:visible').count(),0);
 await p.locator('#foldLocalOpeningShield').waitFor({state:'detached',timeout:25000});
 assert.equal(await p.evaluate(()=>window.shieldCount),1);
 assert.equal(await p.evaluate(()=>window.sounds.filter(s=>s==='playBookCoverSound').length),1);
 assert.equal(await p.evaluate(()=>window.soundPct),50);
 const format=await p.evaluate(()=>{
 const b=document.querySelector('#view .pageBody');const find=t=>[...b.querySelectorAll('p,h2,span')].find(n=>n.textContent.trim()===t&&(n.tagName==='P'||n.tagName==='H2'));
 const h=find('Synthetic heading'),blue=find('Centered blue text'),indent=find('Indented, compact text.'),img=b.querySelector('img'),crop=img?.parentElement;
 const style=e=>e?{align:getComputedStyle(e).textAlign,lh:getComputedStyle(e).lineHeight,size:getComputedStyle(e).fontSize,padding:getComputedStyle(e).paddingTop,indent:getComputedStyle(e).textIndent,color:getComputedStyle(e).color}:null;
 return {h:style(h),headingRun:style(h?.querySelector('span')),blue:style(blue),blueRun:style(blue?.querySelector('span')),indent:style(indent),crop:crop?{w:crop.clientWidth,h:crop.clientHeight,overflow:getComputedStyle(crop).overflow}:null,pages:pages.length,cols,font:document.fonts.check('14px "EB Garamond"'),next:pages.some(x=>x.includes('Second page starts here.'))}
 });
 console.log(width,format);assert(format.pages>1&&format.next&&format.font);
 assert.equal(format.h.align,'center');assert.equal(format.headingRun.size,'18.6667px');
 assert.equal(format.blue.align,'center');assert.equal(format.blueRun.color,'rgb(36, 83, 160)');assert.equal(format.indent.indent,'24px');
 assert(format.crop.w>0&&format.crop.h>0&&format.crop.h<format.crop.w*.32&&format.crop.overflow==='hidden');
 await p.evaluate(()=>document.getElementById('pageSettingsButton').click());await p.waitForSelector('.fold52AppearancePair #fold36SliderColorSettings');assert.equal(await p.locator('#fold31Sound').count(),0);await p.evaluate(()=>hidePanel());
 const view=await p.locator('#view').boundingBox();
 for(const y of [.08,.5,.92]){
   await p.evaluate(()=>setSpread(0));
   const before=await p.evaluate(()=>{const e=[...document.querySelectorAll('#view > .leaf .pageBody')].at(-1);return {html:e.innerHTML,size:getComputedStyle(e).fontSize,w:e.clientWidth}});
   await p.mouse.move(view.x+view.width-10,view.y+view.height*y);await p.mouse.down();
   await p.mouse.move(view.x+view.width-(view.width/(width>650?2:1))*.36,view.y+view.height*y+3,{steps:12});
   await p.waitForTimeout(70);
   const during=await p.evaluate(()=>{const e=document.querySelector('#view .foldLocalCurlLive .pageBody');return e?{html:e.innerHTML,size:getComputedStyle(e).fontSize,w:e.clientWidth}:null});
   assert.deepEqual(during,before);
   assert(await p.locator('#view .foldLocalCurlLayer').count()===1);
   await p.mouse.up();await p.waitForTimeout(750);assert.equal(await p.locator('.foldLocalCurlLayer').count(),0);assert.equal(await p.evaluate(()=>spread),1);
 }
 await p.evaluate(()=>back());assert.equal(await p.locator('#foldLocalOpeningShield').count(),0);
 await p.locator('#shelfViewButton').click();await p.locator('#fold14SoundSettings button').filter({hasText:/^0%$/}).click();assert.equal(await p.evaluate(()=>sound),false);assert.equal(await p.evaluate(()=>localStorage.foldPageSoundVolumeV14),'0');
 assert.deepEqual(errors,[]);await context.close();
}}finally{await browser.close();server.close()}})().catch(e=>{console.error(e);server.close();process.exitCode=1});
