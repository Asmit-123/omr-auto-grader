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
  await require('./returning-user.cjs')(browser);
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
  await page.click("[data-view=setup]");
  await page.click('#save');
  const output=await page.evaluate(async ({fixtures,reference})=>{
   const c=canvas(700,100),ctx=c.getContext('2d');
   const samples=await Promise.all(fixtures.map(async image=>({...image,bitmap:await bitmap(image.source)})));
   function name(text){ctx.fillStyle='white';ctx.fillRect(0,0,700,100);ctx.drawImage(samples.find(image=>image.label===text).bitmap,0,0);}
   const {recognizeName}=await import('./name-ocr.js');const results=[];
   const {prepareNameLine,prepareNameViews}=await import('./name-image.js');
   const previous=await import('data:text/javascript;base64,'+reference);
   const workerCode=`import {prepareNameViews} from ${JSON.stringify(new URL('./name-image.js',location.href).href)};self.onmessage=async e=>{try{self.postMessage({views:await prepareNameViews(e.data)})}catch(error){self.postMessage({error:error.message})}}`;
   const workerUrl=URL.createObjectURL(new Blob([workerCode],{type:'text/javascript'}));
   const prepWorker=new Worker(workerUrl,{type:'module'});
   const hash=async source=>{const b=await bitmap(source),c=canvas(b.width,b.height);c.getContext('2d').drawImage(b,0,0);b.close?.();return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',c.getContext('2d').getImageData(0,0,c.width,c.height).data))).join(',')};
   try{for(const image of fixtures){
    const current=await prepareNameViews(image.source);
    const threaded=await new Promise((resolve,reject)=>{prepWorker.onmessage=e=>e.data.error?reject(Error(e.data.error)):resolve(e.data.views);prepWorker.onerror=reject;prepWorker.postMessage(image.source)});
    let i=1;for(const options of [{padding:.6},{padding:1},{padding:1,shear:-.2},{padding:2,shear:-.2}]){
     const expected=await hash(await previous.prepareNameLine(image.source,options));
     if(expected!==await hash(current[i])||expected!==await hash(threaded[i]))throw Error('Name preprocessing pixels changed');i++;
    }
   }}finally{prepWorker.terminate();URL.revokeObjectURL(workerUrl)}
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
   const staleName=val('student');
   namePoints=[[0,0],[1,1]];const cancelledRead=readCandidateName();
   await new Promise(r=>setTimeout(r,0));$('nameCancel').click();$('student').value='Manual Student';await cancelledRead;
   const cancelled={name:val('student'),reading:readingName,cancelHidden:$('nameCancel').hidden,readDisabled:$('nameRead').disabled};
   return {results,conflict,matched,staleName,cancelled,blankRejected,darkRejected,handwritingRuntimeLoaded,enhancedRuntimeLoaded};
  },{fixtures,reference:fs.readFileSync(path.join(__dirname,'fixtures/name-image-v037.mjs')).toString('base64')});
  for(const [expected,actual] of output.results)assert.equal(actual.toUpperCase(),expected.toUpperCase());
  assert.equal(output.conflict.name,'Different Person');assert.match(output.conflict.status,/differs/);
  assert.equal(output.conflict.verified,false);assert.equal(output.matched.name,'ASMIT KUMAR');
  assert.equal(output.matched.verified,false);assert.equal(output.staleName,'New Student');
  assert.deepEqual(output.cancelled,{name:'Manual Student',reading:false,cancelHidden:true,readDisabled:false});
  assert.equal(output.blankRejected,true);assert.equal(output.darkRejected,true);
  assert.equal(output.handwritingRuntimeLoaded,true);assert.equal(output.enhancedRuntimeLoaded,true);
  assert.deepEqual(virtualEncoderRequests,[]);
  assert.deepEqual(external,[]);
  console.log('English OCR and identity checks passed with external requests blocked.');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
