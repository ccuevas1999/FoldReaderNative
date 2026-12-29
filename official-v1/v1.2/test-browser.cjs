const {chromium}=require('playwright'),assert=require('assert'),http=require('http'),fs=require('fs'),path=require('path');
const root=path.resolve(process.env.FOLD_ASSETS||'work/release-1.2/preview');
const server=http.createServer((req,res)=>{
 const f=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404).end();return}
 const ext=path.extname(f);res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'})[ext]||'application/octet-stream');res.end(fs.readFileSync(f))
});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({executablePath:process.env.FOLD_CHROME||undefined,headless:true,args:['--no-sandbox']});
try{
 for(const [width,height] of [[412,820],[1000,700]]){
  const context=await browser.newContext({viewport:{width,height},hasTouch:true,deviceScaleFactor:1});
  await context.route('**/*',route=>route.request().url().startsWith('http://127.0.0.1:')||route.request().url().startsWith('data:')?route.continue():route.abort());
  await context.addInitScript(()=>{
    const text=['# Sample chapter',...Array(140).fill('The reader holds a book, and every page preserves the original type, spacing, and paper. This sample is original test content.')].join('\n\n');
    const img='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600"><rect width="400" height="600" fill="#143c48"/><text x="200" y="260" text-anchor="middle" font-size="32" fill="white">Sample cover</text></svg>');
    localStorage.foldV5=JSON.stringify(Array.from({length:24},(_,i)=>({t:'Sample book '+i,c:text,img:i===0?img:'',cover:i%6})));
    localStorage.foldLocalCurlModeV1='apple';localStorage.fold36FlipStyle='apple';window.FoldBridge={getLegacyDocs:()=> '[]',openEditor:()=>{},setReaderMode:()=>{},finishReader:()=>{}};
  });
  const page=await context.newPage();const errors=[];page.on('pageerror',err=>errors.push(err.message));
  await page.goto('http://127.0.0.1:'+server.address().port+'/fold_reader.html');await page.waitForSelector('#shelf .book .cover');
  await page.evaluate(()=>{window.openBook(0)});
  const shield=page.locator('#foldLocalOpeningShield'),leaf=page.locator('.fold12OpeningLeaf'),left=page.locator('.fold12OpeningLeft');
  await shield.waitFor({state:'visible'});const size=await leaf.boundingBox();console.log(width,height,'cover width',size.width,'left loading visible',await left.isVisible());
  assert(Math.abs(size.width-(width>650?width/2:width))<2);assert.equal(await left.isVisible(),width>650);assert(await page.locator('.fold12CoverFront img').count()===1);
  await shield.waitFor({state:'detached',timeout:20000});
  const after=await page.evaluate(()=>({cols,pages:pages.length,spread,mode:localStorage.foldLocalCurlModeV1,text:document.querySelector('#view .pageBody')?.textContent,settings:typeof appearance}));
  console.log('Opened',after.cols,'columns',after.pages,'pages');assert.equal(after.cols,width>650?2:1);assert(after.pages>1);assert(after.mode==='realistic');assert(after.text.length>0);
  await page.evaluate(()=>{appearance()});assert.equal(await page.locator('#foldLocalCurlSettings,#fold36PageFlip').count(),0);await page.evaluate(()=>hidePanel());
  await page.evaluate(()=>{turn(1)});await page.waitForTimeout(850);assert.equal(await page.evaluate(()=>spread),1);
  await page.evaluate(()=>back());await page.waitForTimeout(450);assert(!await shield.count());assert(await page.locator('#shelf .book .cover').first().isVisible());
  assert.deepEqual(errors,[]);await context.close();
 }
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
