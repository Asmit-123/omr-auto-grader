// Native core-edition test. Put matching and invalid ZIPs in emulator Downloads first.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),cp=require('node:child_process'),path=require('node:path');
const adb=path.join(process.env.LOCALAPPDATA,'Android/Sdk/platform-tools/adb.exe');
const run=(...args)=>cp.execFileSync(adb,['-s','emulator-5554',...args],{encoding:'utf8'});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
function nodes(){run('shell','uiautomator','dump','/sdcard/window.xml');return [...run('shell','cat','/sdcard/window.xml').matchAll(/<node\b[^>]*>/g)].map(m=>Object.fromEntries([...m[0].matchAll(/([\w-]+)="([^"]*)"/g)].map(x=>[x[1],x[2]])));}
function tap(node){assert.ok(node,'Native picker control missing');const n=node.bounds.match(/\d+/g).map(Number);run('shell','input','tap',String(Math.floor((n[0]+n[2])/2)),String(Math.floor((n[1]+n[3])/2)));}
(async()=>{
 const browser=await chromium.connectOverCDP('http://127.0.0.1:9223');
 try{
  const page=browser.contexts().flatMap(c=>c.pages()).find(p=>p.url().includes('appassets.androidplatform.net/index.html'));
  async function findFrame(){for(let i=0;i<120;i++){const f=page.frames().find(f=>f.url().includes('/studio/index.html'));if(f)return f;await delay(1000);}throw Error('Workspace did not reopen');}
  let frame=await findFrame();
  const status=()=>frame.evaluate(()=>JSON.parse(LocalExport.ocrStatus()));
  assert.equal((await status()).bundled,false);assert.equal((await status()).ready,false);
  const reports=[];
  async function choose(file){
   await frame.evaluate(()=>LocalExport.importOcrPack());await delay(1500);
   let list=nodes();let target=list.find(n=>(n['content-desc']||'').startsWith(file+',')||n.text===file);
   if(!target){tap(list.find(n=>n['content-desc']==='Show roots'));await delay(500);list=nodes();tap(list.find(n=>n.text==='Downloads'));await delay(500);list=nodes();target=list.find(n=>(n['content-desc']||'').startsWith(file+',')||n.text===file);}
   tap(target);
   if(process.argv.includes('--interrupt')&&file==='omr-ocr-v1.zip'){
    let staged=false;
    for(let i=0;i<50;i++){if(run('shell','run-as','com.omrgrader.capture','ls','files').includes('ocr-stage-')){staged=true;break;}await delay(100);}
    assert.ok(staged,'Import did not stage files');run('shell','am','force-stop','com.omrgrader.capture');run('shell','am','start','-n','com.omrgrader.capture/.CaptureActivity');console.log('Interrupted native import during staging; app restarted');return {interrupted:true};
   }
   const start=Date.now();let state;
   do{await delay(1000);state=await status();if(Date.now()-start>300000)throw Error('Pack import timed out');}while(state.importing);
   return state;
  }
  if(process.argv.includes('--interrupt')){assert.equal((await choose('omr-ocr-v1.zip')).interrupted,true);return;}
  let result=await choose('omr-ocr-invalid.zip');assert.equal(result.ready,false);assert.match(result.message,/failed/);reports.push('Invalid pack rejected without enabling OCR');
  result=await choose('omr-ocr-path.zip');assert.equal(result.ready,false);reports.push('Unexpected path rejected');
  result=await choose('omr-ocr-oversize.zip');assert.equal(result.ready,false);reports.push('Oversized entry rejected');
  result=await choose('omr-ocr-truncated.zip');assert.equal(result.ready,false);reports.push('Truncated pack rejected');
  result=await choose('omr-ocr-v1.zip');assert.equal(result.ready,true);assert.match(result.message,/verified/);reports.push('Matching pack verified and activated');
  await page.reload();frame=await findFrame();assert.equal(await status().then(s=>s.ready),true);reports.push('Pack survives WebView restart');
  result=await choose('omr-ocr-invalid.zip');assert.equal(result.ready,true);assert.match(result.message,/failed/);reports.push('Failed reimport preserves installed pack');
  fs.mkdirSync('private/ocr-pack',{recursive:true});fs.writeFileSync('private/ocr-pack/import-results.json',JSON.stringify({reports,ready:true},null,2));console.log(reports.join('\n'));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
