const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),os=require('node:os');
const {chromium}=require('playwright');
(async()=>{
const context=await chromium.launchPersistentContext('',{channel:process.env.BROWSER_CHANNEL||'chrome',headless:true});
await require('./returning-user.cjs')(context);
try{
 const page=await context.newPage();await page.goto('http://127.0.0.1:8594/');await page.waitForFunction(()=>navigator.serviceWorker.controller,null,{timeout:60000});await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('ready'));await context.setOffline(true);
 const reference='data:text/javascript;base64,'+fs.readFileSync('tests/fixtures/name-image-v037.mjs').toString('base64');
 const items=JSON.parse(fs.readFileSync('private/name-evaluation/manifest.json')).map(item=>({id:item.id,source:'data:image/jpeg;base64,'+fs.readFileSync(path.join('private/name-evaluation',item.path)).toString('base64')}));
 const preparation=await page.evaluate(async({reference,items})=>{
  const old=await import(reference),current=await import('./name-image.js');
  const source=`import {prepareNameViews} from ${JSON.stringify(new URL('./name-image.js',location.href).href)};self.onmessage=async e=>{try{self.postMessage({views:await prepareNameViews(e.data)})}catch(error){self.postMessage({error:error.message})}}`;
  const blob=URL.createObjectURL(new Blob([source],{type:'text/javascript'})),worker=new Worker(blob,{type:'module'});
  const call=source=>new Promise((resolve,reject)=>{worker.onmessage=e=>e.data.error?reject(Error(e.data.error)):resolve(e.data.views);worker.onerror=reject;worker.postMessage(source)});
  const hash=async source=>{const b=await createImageBitmap(await(await fetch(source)).blob());try{const c=document.createElement('canvas');c.width=b.width;c.height=b.height;const x=c.getContext('2d');x.drawImage(b,0,0);const data=x.getImageData(0,0,c.width,c.height).data;return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data))).join(',')}finally{b.close()}};
  const records=[];
  try{for(const item of items){
   let start=performance.now();const before=[];for(const options of [{padding:.6},{padding:1},{padding:1,shear:-.2},{padding:2,shear:-.2}])before.push(await old.prepareNameLine(item.source,options));const oldMs=performance.now()-start;
   start=performance.now();const after=await current.prepareNameViews(item.source);const newMs=performance.now()-start;
   const threaded=await call(item.source);
   for(let i=0;i<4;i++){const expected=await hash(before[i]);if(expected!==await hash(after[i+1])||expected!==await hash(threaded[i+1]))throw Error('Pixel mismatch '+item.id+' view '+i);}
   records.push({id:item.id,oldMs,newMs});
  }}finally{worker.terminate();URL.revokeObjectURL(blob)}return records;
 },{reference,items});
 console.log('Pixel parity',preparation.length*4,'views on main and worker');
 const source='data:image/png;base64,'+fs.readFileSync('tests/fixtures/names/printed-asmit.png').toString('base64');
 const george='data:image/jpeg;base64,'+fs.readFileSync('private/name-evaluation/iam-1004.jpg').toString('base64');
 const reader=await page.evaluate(async({source,george})=>{
  const {NameReaderClient}=await import('./name-client.js');const client=new NameReaderClient({idleMs:1000});
  let previous=performance.now(),gap=0,ticks=0;const timer=setInterval(()=>{const now=performance.now();gap=Math.max(gap,now-previous);previous=now;ticks++},20);
  try{const milliseconds=[];for(let i=0;i<3;i++){const start=performance.now(),result=await client.read(source,'printed');if(result.name!=='ASMIT KUMAR')throw Error('Printed response changed');milliseconds.push(performance.now()-start)}
   const warm=client.stats();await new Promise(r=>setTimeout(r,1100));const idle=client.stats();
   const start=performance.now(),result=await client.read(george,'handwritten');const enhancedMs=performance.now()-start;
   if(result.name.toUpperCase()!=='GEORGE')throw Error('George regression');const enhanced=client.stats();
   const pending=client.read(source,'printed');client.cancel();let cancelled=false;try{await pending}catch(e){cancelled=e.name==='AbortError'}
   return {milliseconds,warm,idle,enhanced,enhancedMs,cancelled,ticks,maxUiGapMs:gap};
  }finally{clearInterval(timer);client.cancel()}
 },{source,george});
 assert.equal(reader.warm.created,1);assert.equal(reader.warm.last.loads,1);assert.equal(reader.idle.active,false);assert.equal(reader.enhanced.active,false);assert.ok(reader.cancelled&&reader.ticks>0);
 const fixtures=JSON.parse(fs.readFileSync('private/performance/grading.json')).map(item=>({...item,source:'data:image/png;base64,'+fs.readFileSync(path.join('private/performance',item.file)).toString('base64')}));
 const grading=await page.evaluate(async fixtures=>{
  const start=performance.now(),worker=new Worker('worker.js');await new Promise((resolve,reject)=>{worker.onmessage=e=>e.data.ready?resolve():e.data.failed?reject(Error('Engine failed')):null;worker.onerror=reject});const bootMs=performance.now()-start;let id=0;
  const request=(job,transfer=[])=>new Promise((resolve,reject)=>{worker.onmessage=e=>resolve(e.data);worker.onerror=reject;worker.postMessage(job,transfer)});
  const records=[];
  try{for(let i=0;i<24;i++){
   const f=fixtures[i%fixtures.length],image=await createImageBitmap(await(await fetch(f.source)).blob());const c=document.createElement('canvas');c.width=image.width;c.height=image.height;const ctx=c.getContext('2d');ctx.drawImage(image,0,0);image.close();const pixels=ctx.getImageData(0,0,c.width,c.height).data.buffer;
   const start=performance.now(),result=await request({id:String(++id),mode:'studio',width:c.width,height:c.height,count:f.count,digits:0,paper:'A4',pixels},[pixels]);
   if(result.error||JSON.stringify(result.rows.map(r=>r.picks))!==JSON.stringify(f.answers)||JSON.stringify(result.rows.map(r=>r.count))!==JSON.stringify(f.counts))throw Error('Batch recognition changed at '+i+': '+result.error);
   const rules={keys:{A:'A'.repeat(f.count)},sections:[{label:'All',last:f.count,points:1,penalty:.25}],bonus:[],cancel:[]};
   const score=grade(rules,{counts:f.counts,picks:result.rows.map(r=>r.picks),set:'A'}).score;if(score!==f.score)throw Error('Score changed');
   const stats=(await request({mode:'runtime-stats',id:String(++id)})).runtimeStats;
   if(stats.temporaryFiles.length||!stats.lastJob.inputOwned)throw Error('Input ownership or temporary-file cleanup failed');
   records.push({count:f.count,milliseconds:performance.now()-start,heapCapacityBytes:stats.heapCapacityBytes,inputBytes:stats.lastJob.inputBytes,score});
  }}finally{worker.terminate()}return {bootMs,records};
 },fixtures);
 const result={platform:process.platform,architecture:process.arch,cpu:os.cpus()[0].model,browser:context.browser().version(),preparation,reader,grading};
 fs.writeFileSync('private/performance/results.json',JSON.stringify(result,null,2));console.log(JSON.stringify({reader,gradingJobs:grading.records.length,lastHeap:grading.records.at(-1).heapCapacityBytes}));
}finally{await context.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
