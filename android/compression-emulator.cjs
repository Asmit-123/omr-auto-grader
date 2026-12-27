// Run against the temporary compressed QA APK, with emulator networking disabled.
const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.connectOverCDP(process.argv[2]||'http://127.0.0.1:9223');
 try{
  const page=browser.contexts().flatMap(c=>c.pages()).find(p=>p.url()==='https://appassets.androidplatform.net/index.html');assert.ok(page);
  const frame=page.frames().find(f=>f.url().includes('/studio/index.html'));assert.ok(frame);
  const image='data:image/png;base64,'+fs.readFileSync('tests/fixtures/names/printed-asmit.png').toString('base64');
  const results=[];
  for(const mode of ['printed','handwritten','enhanced']){
   const result=await frame.evaluate(async({image,mode})=>{
    const code=`import {recognizeName} from ${JSON.stringify(new URL('./name-ocr.js',location.href).href)};self.onmessage=async e=>{try{self.postMessage({text:await recognizeName(e.data.image,e.data.mode)})}catch(error){self.postMessage({error:error.message})}}`;
    const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'})),worker=new Worker(url,{type:'module'}),start=performance.now();
    try{return await new Promise((resolve,reject)=>{
     const timer=setTimeout(()=>reject(Error('Offline '+mode+' OCR timed out')),300000);
     worker.onmessage=e=>{clearTimeout(timer);e.data.error?reject(Error(e.data.error)):resolve({mode,text:e.data.text,seconds:(performance.now()-start)/1000});};
     worker.onerror=e=>{clearTimeout(timer);reject(Error(e.message));};worker.postMessage({image,mode});
    });}finally{worker.terminate();URL.revokeObjectURL(url);}
   },{image,mode});
   assert.equal(typeof result.text,'string');if(mode==='printed')assert.equal(result.text.trim(),'ASMIT KUMAR');results.push(result);console.log(JSON.stringify(result));
  }
  fs.mkdirSync('private/compression',{recursive:true});fs.writeFileSync('private/compression/native-models.json',JSON.stringify({browser:browser.version(),airplaneMode:true,qaBuild:true,results},null,2));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
