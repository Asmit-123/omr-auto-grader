const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const fixtureRoot=path.join(__dirname,'fixtures/names');
const fixtures=JSON.parse(fs.readFileSync(path.join(fixtureRoot,'manifest.json'))).images.map(image=>{
 const bytes=fs.readFileSync(path.join(fixtureRoot,image.file));
 assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),image.sha256);
 return {label:image.label,source:'data:image/png;base64,'+bytes.toString('base64')};
});
(async()=>{
 const browser=await chromium.launchPersistentContext('',{channel:process.env.BROWSER_CHANNEL||'chrome',headless:true});
 try {
  const page=await browser.newPage();
  const external=[],virtualEncoderRequests=[];
  await page.route('**/*',route=>{
   const url=route.request().url();
   if(/\/(handwritten|enhanced)\/onnx\/encoder_model_quantized\.onnx$/.test(url)){virtualEncoderRequests.push(url);return route.abort();}
   if(url.startsWith('http://127.0.0.1:8594/')||url.startsWith('data:')) return route.continue();
   external.push(url);return route.abort();
  });
  await page.goto('http://127.0.0.1:8594/');
  await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('ready'));
  await page.waitForFunction(()=>navigator.serviceWorker.controller,null,{timeout:60000});
  await page.context().setOffline(true);
  await page.click('#save');
  const output=await page.evaluate(async fixtures=>{
   const c=canvas(700,100),ctx=c.getContext('2d');
   const samples=await Promise.all(fixtures.map(async image=>({...image,bitmap:await bitmap(image.source)})));
   function name(text){ctx.fillStyle='white';ctx.fillRect(0,0,700,100);ctx.drawImage(samples.find(image=>image.label===text).bitmap,0,0);}
   const {recognizeName}=await import('./name-ocr.js');const results=[];
   const {prepareNameLine}=await import('./name-image.js');
   let blankRejected=false,darkRejected=false;
   ctx.fillStyle='white';ctx.fillRect(0,0,700,100);
   try {await prepareNameLine(c.toDataURL())} catch(_){blankRejected=true}
   ctx.fillStyle='black';ctx.fillRect(0,0,700,100);
   try {await prepareNameLine(c.toDataURL())} catch(_){darkRejected=true}

   for(const text of ['ASMIT KUMAR','Jane Smith','ANNE MARIE']){name(text);results.push([text,await recognizeName(c.toDataURL(),'printed')]);}
   name('ASMIT KUMAR');
   const handwritingRuntimeLoaded=typeof await recognizeName(c.toDataURL(),'handwritten')==='string';
   const enhancedRuntimeLoaded=typeof await recognizeName(c.toDataURL(),'enhanced')==='string';
   name('ASMIT KUMAR');photo(c);namePoints=[[0,0],[1,1]];
   exam.roster=[{roll:'01',name:'Different Person'}];$('roll').value='01';$('student').value='Different Person';
   await readCandidateName();
   const conflict={name:val('student'),status:$('nameStatus').textContent,verified:$('verified').checked};
   exam.roster=[];namePoints=[[0,0],[1,1]];
   await readCandidateName();
   const matched={name:val('student'),verified:$('verified').checked};
   namePoints=[[0,0],[1,1]];const pending=readCandidateName();photo(c);$('student').value='New Student';await pending;
   return {results,conflict,matched,staleName:val('student'),blankRejected,darkRejected,handwritingRuntimeLoaded,enhancedRuntimeLoaded};
  },fixtures);
  for(const [expected,actual] of output.results)assert.equal(actual.toUpperCase(),expected.toUpperCase());
  assert.equal(output.conflict.name,'Different Person');assert.match(output.conflict.status,/differs/);
  assert.equal(output.conflict.verified,false);assert.equal(output.matched.name,'ASMIT KUMAR');
  assert.equal(output.matched.verified,false);assert.equal(output.staleName,'New Student');
  assert.equal(output.blankRejected,true);assert.equal(output.darkRejected,true);
  assert.equal(output.handwritingRuntimeLoaded,true);assert.equal(output.enhancedRuntimeLoaded,true);
  assert.deepEqual(virtualEncoderRequests,[]);
  assert.deepEqual(external,[]);
  console.log('English OCR and identity checks passed with external requests blocked.');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
