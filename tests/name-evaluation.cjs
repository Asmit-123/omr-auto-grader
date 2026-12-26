// Run against the locally packaged Studio. Private images are never uploaded.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const root=process.argv[2]||'private/name-evaluation';
 const manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json')));
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'});
 const results=[];let external=0;
 try {
  const page=await browser.newPage();
  await page.route('**/*',r=>{if(r.request().url().startsWith('http://127.0.0.1:8594/')||r.request().url().startsWith('data:'))return r.continue();external++;return r.abort()});
  await page.goto('http://127.0.0.1:8594/');
  for(let index=0;index<manifest.length;index++) {
   const item=manifest[index];
   const bytes=fs.readFileSync(path.join(root,item.path));
   assert.equal(require('node:crypto').createHash('sha256').update(bytes).digest('hex'),item.sha256);
   const source='data:image/jpeg;base64,'+fs.readFileSync(path.join(root,item.path)).toString('base64');
   for(const variation of item.variations||['original','tilt','blur','shadow','small','faint']) {
    const output=await page.evaluate(async({source,variation})=>{
     const {recognizeName}=await import('./name-ocr.js'),{prepareNameLine}=await import('./name-image.js');
     const image=await createImageBitmap(await(await fetch(source)).blob());
     const scale=variation==='small'?.6:1,margin=30,c=document.createElement('canvas');
     c.width=Math.ceil(image.width*scale)+margin*2;c.height=Math.ceil(image.height*scale)+margin*2;
     const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);
     ctx.save();ctx.translate(c.width/2,c.height/2);if(variation==='tilt')ctx.rotate(4*Math.PI/180);
     if(variation==='blur')ctx.filter='blur(0.6px)';if(variation==='faint')ctx.globalAlpha=.55;
     ctx.drawImage(image,-image.width*scale/2,-image.height*scale/2,image.width*scale,image.height*scale);ctx.restore();image.close();
     if(variation==='shadow'){const g=ctx.createLinearGradient(0,0,c.width,0);g.addColorStop(0,'rgba(0,0,0,.32)');g.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=g;ctx.fillRect(0,0,c.width,c.height);}
     const src=variation==='original'?source:c.toDataURL();
     const start=performance.now(),baseline=await recognizeName(src,'handwritten');
     const views=[baseline];for(const padding of [.6,1]) views.push(await recognizeName(await prepareNameLine(src,{padding}),'handwritten'));
     const vote=nameConsensus(views);return {baseline,views,...vote,seconds:(performance.now()-start)/1000};
    },{source,variation});
    const normalize=t=>{try{return require('../omr_grader/camera/studio/names.js').ocrName(t).toUpperCase()}catch(_){return ''}};
    results.push({id:item.id,row:item.row,expected:item.expected,sha256:item.sha256,split:item.split||(index<10?'development':'evaluation'),variation,
     baseline:output.baseline,baselineExact:normalize(output.baseline)===normalize(item.expected),
     name:output.name,status:!output.name?'review':normalize(output.name)===normalize(item.expected)?'exact':'wrong',views:output.views,seconds:output.seconds});
   }
   fs.writeFileSync(path.join(root,'results.json'),JSON.stringify(results,null,2));
   console.log(item.id,results.filter(r=>r.id===item.id).map(r=>r.status).join(','));
  }
  assert.equal(external,0);
  console.log('External requests',external);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
