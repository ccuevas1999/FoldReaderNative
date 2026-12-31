const {chromium}=require('playwright'),assert=require('assert'),http=require('http'),fs=require('fs'),path=require('path');
const root=path.resolve(process.env.FOLD_ASSETS),id='SyntheticDocumentColumns01234567';
const first='Opening title page in one column.';
const repeat=Array.from({length:70},(_,i)=>'<p>Two column source paragraph number '+i+' includes enough text for repeated lines and balanced reading.</p>').join('');
const meta=Buffer.from(JSON.stringify([{count:1,gap:24,ordinal:1,end:[first]},{count:2,gap:24,ordinal:71,end:['unused']}])).toString('base64');
const sample='<meta name="fold14-columns" content="'+meta+'"><html><body class="doc-content"><p>'+first+'</p>'+repeat+'</body></html>';
const server=http.createServer((req,res)=>{
 if(req.url.startsWith('/docs/'+id+'.html')){res.setHeader('Content-Type','text/html');res.end(sample);return}
 const f=path.join(root,decodeURIComponent(req.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404).end();return}
 res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.woff':'font/woff'})[path.extname(f)]||'application/octet-stream');res.end(fs.readFileSync(f));
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({executablePath:process.env.FOLD_CHROME||undefined,headless:true,args:['--no-sandbox']});
 try{
 for(const [width,height] of [[412,820],[1000,700],[740,1000]]){
  const ctx=await browser.newContext({viewport:{width,height}});await ctx.route('**/*',route=>route.request().url().startsWith('http://127.0.0.1:')||route.request().url().startsWith('data:')?route.continue():route.abort());
  await ctx.addInitScript(id=>{
   localStorage.foldV5=JSON.stringify([{t:'Column fixture',u:'https://docs.google.com/document/d/'+id+'/edit',cover:0,pos:0,c:'',h:''}]);
   window.FoldBridge={getLegacyDocs:()=> '[]',openEditor:()=>{},setPageSoundVolume:()=>{},setReaderMode:()=>{},finishReader:()=>{}};
  },id);
  const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+server.address().port+'/fold_reader.html');
  await page.waitForSelector('#shelf .cover');await page.evaluate(()=>{window.openBook(0)});
  await page.waitForSelector('#foldLocalOpeningShield',{state:'detached',timeout:30000});
  const report=await page.evaluate(()=>{
   const body=[...document.querySelectorAll('#view>.leaf .pageBody')];
   return {markers:books[0].h.match(/<fold-columns[^>]+>/g),pageCount:pages.length,counts:pages.map(p=>/^<!--fold14-page:(\d)/.exec(p)?.[1]),visible:body.map(b=>getComputedStyle(b).columnCount),first:pages[0]};
  });
  console.log(width,{markers:report.markers,counts:report.counts,visible:report.visible});
  assert.equal(report.counts[0],'1'); assert(report.counts.slice(1).every(x=>x==='2'));assert(report.counts.length>2);
  assert(!report.first.includes('Two column source'));
  if(width>height)assert.deepEqual(report.visible,['auto','2']);
  await page.evaluate(()=>setSpread(1));
  assert.equal(await page.locator('#view>.leaf .pageBody').first().evaluate(x=>getComputedStyle(x).columnCount),'2');
  if(process.env.PRIVATE_HTML){
   const raw=fs.readFileSync(process.env.PRIVATE_HTML,'utf8');
   const markers=await page.evaluate(raw=>{const html=sanitize(raw);return [...html.matchAll(/<fold-columns[^>]*data-count="(\d)"[^>]*>/g)].map(x=>x[1])},raw);
   console.log('private source section counts',markers);
   assert.equal(markers[0],'1');assert(markers.includes('2'));
  }
  assert.deepEqual(errors,[]);await ctx.close();
 }
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
