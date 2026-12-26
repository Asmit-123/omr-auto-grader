// Run against the locally packaged Studio. Private images are never uploaded.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const root=process.argv[2]||'private/name-evaluation';
 const manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
 const contexts=[];
 const results=[];let external=0,cursor=0;
 const previous=fs.existsSync(path.join(root,'results.json'))?JSON.parse(fs.readFileSync(path.join(root,'results.json'))):[];
 const previousById=new Map(previous.map(row=>[row.id+'|'+row.variation,row]));
 try {
  async function worker(){
  const context=await chromium.launchPersistentContext('',{channel:process.env.BROWSER_CHANNEL||'chrome',headless:true});
  contexts.push(context);
  const page=await context.newPage();
  await page.route('**/*',r=>{if(r.request().url().startsWith('http://127.0.0.1:8594/')||r.request().url().startsWith('data:'))return r.continue();external++;return r.abort()});
  await page.goto('http://127.0.0.1:8594/');
  await page.waitForFunction(()=>navigator.serviceWorker.controller,null,{timeout:60000});
  await context.setOffline(true);
  while(cursor<manifest.length) {
   const index=cursor++;
   const item=manifest[index];
   const bytes=fs.readFileSync(path.join(root,item.path));
   assert.equal(require('node:crypto').createHash('sha256').update(bytes).digest('hex'),item.sha256);
   const source='data:image/jpeg;base64,'+fs.readFileSync(path.join(root,item.path)).toString('base64');
   for(const variation of item.variations||['original','tilt','blur','shadow','small','faint']) {
    const output=await page.evaluate(async({source,variation})=>{
     const {readName,nameReaderStats}=await import('./name-client.js');
     const image=await createImageBitmap(await(await fetch(source)).blob());
     const scale=variation==='small'?.6:1,margin=30,c=document.createElement('canvas');
     c.width=Math.ceil(image.width*scale)+margin*2;c.height=Math.ceil(image.height*scale)+margin*2;
     const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);
     ctx.save();ctx.translate(c.width/2,c.height/2);if(variation==='tilt')ctx.rotate(4*Math.PI/180);
     if(variation==='blur')ctx.filter='blur(0.6px)';if(variation==='faint')ctx.globalAlpha=.55;
     ctx.drawImage(image,-image.width*scale/2,-image.height*scale/2,image.width*scale,image.height*scale);ctx.restore();image.close();
     if(variation==='shadow'){const g=ctx.createLinearGradient(0,0,c.width,0);g.addColorStop(0,'rgba(0,0,0,.32)');g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;ctx.fillRect(0,0,c.width,c.height);}
     const src=variation==='original'?source:c.toDataURL();
     const start=performance.now();
     const vote=await readName(src,"handwritten");
     return {...vote,worker:nameReaderStats(),seconds:(performance.now()-start)/1000};
    },{source,variation});
    const normalize=t=>String(t).normalize('NFKC').trim().replace(/\s+/g,' ').replace(/[.,;!?]+$/g,'').toUpperCase();
    const old=previousById.get(item.id+'|'+variation);
    results.push({id:item.id,row:item.row,expected:item.expected,sha256:item.sha256,split:item.split||(index<10?'development':'evaluation'),variation,
     baseline:old?.baseline??null,baselineExact:old?.baselineExact??null,previousName:old?.name??null,previousStatus:old?.status??null,
     name:output.name,status:!output.name?'review':normalize(output.name)===normalize(item.expected)?'exact':'wrong',views:output.readings,enhancedText:output.enhancedText,worker:output.worker,seconds:output.seconds});
   }
   fs.writeFileSync(path.join(root,'results-fixed.json'),JSON.stringify(results,null,2));
   console.log(item.id,results.filter(r=>r.id===item.id).map(r=>r.status).join(','));
  }
  await context.close();
  }
  const workers=Number(process.argv[3]||2);
  assert.ok(Number.isInteger(workers)&&workers>=1&&workers<=2);
  await Promise.all(Array.from({length:workers},()=>worker()));
  assert.equal(external,0);
  console.log('External requests',external);
 }finally{await Promise.all(contexts.map(context=>context.close()))}
})().catch(e=>{console.error(e);process.exitCode=1});
