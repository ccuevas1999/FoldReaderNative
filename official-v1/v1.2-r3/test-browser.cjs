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
    localStorage.foldLocalCurlModeV1='apple';localStorage.fold36FlipStyle='apple';window.FoldBridge={getLegacyDocs:()=> '[]',openEditor:()=>{},setReaderMode:()=>{},finishReader:()=>{},
      searchCoverImages:(query,token)=>window.testSearch={query,token},
      releaseCoverImage:name=>window.testReleasedCover=name};
  });
  const page=await context.newPage();const errors=[];page.on('pageerror',err=>errors.push(err.message));
  await page.goto('http://127.0.0.1:'+server.address().port+'/fold_reader.html');await page.waitForSelector('#shelf .book .cover');
  // Real touch input: swipe directly on a cover and let Chromium's native
  // compositor scroll main. Test same behavior from a phone and wide view.
  const cdp=await context.newCDPSession(page),first=page.locator('#shelf .book .cover').first();
  const card=await first.boundingBox(),x=Math.round(card.x+card.width/2),y=Math.round(card.y+card.height*.72);
  const scrollBefore=await page.evaluate(()=>document.querySelector('body>main').scrollTop);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  for(let i=1;i<=9;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-16*i}]});await page.waitForTimeout(18)}
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.waitForTimeout(300);
  assert(await page.evaluate(()=>document.querySelector('body>main').scrollTop)>scrollBefore+35,'cover-origin native swipe should scroll');
  assert.equal(await page.evaluate(()=>bookId),-1);
  await page.evaluate(()=>document.querySelector('body>main').scrollTop=0);await page.waitForTimeout(400);
  // High-res upload stores a thumbnail plus a separate original-quality
  // opening crop. A generated test image contains no external artwork.
  await page.evaluate(()=>coverSettings(0));
  const encoded=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=1200;c.height=1800;const g=c.getContext('2d');g.fillStyle='#143c48';g.fillRect(0,0,1200,1800);g.fillStyle='#fff';g.font='84px Georgia';g.fillText('High resolution cover',40,600);return c.toDataURL('image/png').split(',')[1]});
  await page.locator('#pic').setInputFiles({name:'cover.png',mimeType:'image/png',buffer:Buffer.from(encoded,'base64')});
  await page.waitForFunction(()=>document.querySelector('.foldCoverHDStatus')?.textContent.includes('1200 × 1800'),null,{timeout:15000});
  // Native file picking is unchanged. Search sits adjacent to the file
  // control and launches a title-based query. Returned image bytes follow
  // exactly the same high-resolution saving code, with stale tokens ignored.
  const pick=await page.locator('#pic').boundingBox(),find=await page.locator('#foldGoogleCoverSearch').boundingBox();
  assert(find.x>=pick.x+pick.width-2&&Math.abs((find.y+find.height/2)-(pick.y+pick.height/2))<12);
  await page.locator('#foldGoogleCoverSearch').click();
  const request=await page.evaluate(()=>window.testSearch);
  assert(request.query.includes('Sample book 0')&&request.query.includes('book cover'));
  await page.evaluate(({token})=>foldGoogleCoverResult(token,null,null),request);
  assert(await page.locator('#foldGoogleCoverSearch').isEnabled());
  await page.locator('#foldGoogleCoverSearch').click();
  const selection=await page.evaluate(()=>window.testSearch);
  const imageUrl='https://appassets.androidplatform.net/cover-images/0123456789abcdef0123456789abcdef.png';
  await page.route(imageUrl,route=>route.fulfill({status:200,contentType:'image/png',headers:{'Access-Control-Allow-Origin':'*'},body:Buffer.from(encoded,'base64')}));
  await page.evaluate(({token,url})=>foldGoogleCoverResult(token,url,null),{token:selection.token,url:imageUrl});
  await page.waitForFunction(()=>document.querySelector('.foldCoverHDStatus')?.textContent.includes('1200 × 1800'),null,{timeout:15000});
  assert.equal(await page.evaluate(()=>window.testReleasedCover),'0123456789abcdef0123456789abcdef.png');
  await page.evaluate(()=>saveCover());
  assert(await page.evaluate(async()=>Boolean(await foldCoverHD.lookup(books[0].img))));
  await page.evaluate(()=>{window.openBook(0)});
  const shield=page.locator('#foldLocalOpeningShield'),leaf=page.locator('.fold12OpeningLeaf'),left=page.locator('.fold12OpeningLeft');
  await shield.waitFor({state:'visible'});const size=await leaf.boundingBox();console.log(width,height,'cover width',size.width,'left loading visible',await left.isVisible());
  assert(Math.abs(size.width-(width>650?width/2:width))<2);assert.equal(await left.isVisible(),width>650);assert(await page.locator('.fold12CoverFront img').count()===1);
  await page.waitForFunction(()=>document.querySelector('.fold12CoverFront img')?.naturalWidth===1200);
  assert.equal(await page.locator('.fold12CoverFront img').evaluate(el=>getComputedStyle(el).objectFit),width>650?'contain':'cover');
  await shield.waitFor({state:'detached',timeout:20000});
  const after=await page.evaluate(()=>({cols,pages:pages.length,spread,mode:localStorage.foldLocalCurlModeV1,text:document.querySelector('#view .pageBody')?.textContent,settings:typeof appearance}));
  console.log('Opened',after.cols,'columns',after.pages,'pages');assert.equal(after.cols,width>650?2:1);assert(after.pages>1);assert(after.mode==='realistic');assert(after.text.length>0);
  await page.evaluate(()=>{appearance()});assert.equal(await page.locator('#foldLocalCurlSettings,#fold36PageFlip').count(),0);await page.evaluate(()=>hidePanel());
  // A real edge gesture beginning 15% down the leaf still grabs the
  // corner, just as 1.1 did. A pull of >22% of a single leaf commits.
  const v=await page.locator('#view').boundingBox(),fromX=v.x+v.width-12,fromY=v.y+v.height*.15;
  await page.mouse.move(fromX,fromY);await page.mouse.down();
  await page.mouse.move(fromX-(v.width/(width>650?2:1))*.42,fromY,{steps:10});
  await page.waitForTimeout(80);
  assert(await page.locator('.foldLocalCurlLive').count()===1,'restored corner pull must create curl');
  await page.mouse.up();await page.waitForTimeout(850);assert.equal(await page.evaluate(()=>spread),1);
  await page.evaluate(()=>back());await page.waitForTimeout(450);assert(!await shield.count());assert(await page.locator('#shelf .book .cover').first().isVisible());
  assert.deepEqual(errors,[]);await context.close();
 }
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
