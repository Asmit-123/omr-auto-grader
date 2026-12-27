// Physical-phone validation. Synthetic imports are explicitly labelled in evidence.
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict');
const serial=process.env.OMR_ADB_SERIAL;if(!serial)throw Error('Set OMR_ADB_SERIAL for the connected reference phone');
const adb=path.join(process.env.LOCALAPPDATA,'Android/Sdk/platform-tools/adb.exe');
const shell=(...args)=>cp.execFileSync(adb,['-s',serial,'shell',...args],{encoding:'utf8'}).trim();
assert.notEqual(shell('getprop','ro.kernel.qemu'),'1','Use physical hardware');
const output='private/physical-device';fs.mkdirSync(output,{recursive:true});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const socket=shell('cat','/proc/net/unix').match(/@(webview_devtools_remote_\d+)/)?.[1];
 assert.ok(socket,'Open the QA app on the unlocked phone first');
 cp.execFileSync(adb,['-s',serial,'forward','tcp:9224','localabstract:'+socket]);
 const browser=await chromium.connectOverCDP('http://127.0.0.1:9224');
 try{
  const page=browser.contexts().flatMap(c=>c.pages()).find(p=>p.url().endsWith('/index.html'));assert.ok(page);page.on('dialog',d=>d.accept());
  const frame=page.frames().find(f=>f.url().includes('/studio/index.html'));assert.ok(frame);
  await frame.waitForFunction(()=>storageReady&&engineAvailable&&!storageSaving);
  const model=shell('getprop','ro.product.model');
  const report={model,android:shell('getprop','ro.build.version.release'),webview:browser.version(),physicalHardware:true,qaInspection:true,inputSource:'imported synthetic fixtures',checks:[]};
  if(process.argv.includes('--batch')){
   const fixtures=JSON.parse(fs.readFileSync(output+'/fixtures.json','utf8'));
   const rows=[];let maxTemperature=0;
   if(process.argv.includes('--resume')&&fs.existsSync(output+'/imported-timings.csv')){
    const lines=fs.readFileSync(output+'/imported-timings.csv','utf8').trim().split(/\r?\n/),heads=lines.shift().split(',');
    for(const line of lines){const values=line.split(','),r=Object.fromEntries(heads.map((h,i)=>[h,values[i]]));r.seconds=Number(r.seconds);r.thermal=Number(r.thermal);r.batteryC=Number(r.batteryC);assert.equal(r.device,model);rows.push(r);maxTemperature=Math.max(maxTemperature,r.batteryC);}
   }
   await frame.locator('[data-view=setup]').press('Enter');await frame.locator('#new').press('Enter');
   for(const fixture of fixtures){
    if(rows.some(r=>r.fixture===fixture.id))continue;
    const thermal=shell('dumpsys','thermalservice').match(/Thermal Status:\s*(\d+)/);const severity=Number(thermal?.[1]||0);
    const temperature=Number(shell('dumpsys','battery').match(/temperature:\s*(\d+)/)?.[1])/10;maxTemperature=Math.max(maxTemperature,temperature);
    if(severity>=4)throw Error('Phone reached critical thermal status; pause the workload');
    await frame.locator('[data-view=setup]').press('Enter');
    await frame.fill('#name','Physical validation processing');await frame.fill('#keyA',fixture.key);await frame.fill('#counts',fixture.counts.join(','));await frame.fill('#sections','All,'+fixture.counts.length+',1,0.25');await frame.locator('#save').press('Enter');await frame.waitForFunction(()=>!dirty&&!storageSaving);
    await frame.locator('[data-view=scan]').press('Enter');await frame.evaluate(()=>globalThis.__physicalPreviousReadout=readout);await frame.locator('#photos').setInputFiles({name:fixture.file,mimeType:'image/png',buffer:fs.readFileSync(output+'/'+fixture.file)});
    await frame.waitForFunction(()=>!busy&&((readout&&readout!==globalThis.__physicalPreviousReadout)||document.getElementById('status').classList.contains('error')),null,{timeout:120000});
    const actual=await frame.evaluate(()=>({counts:readout?.counts,answers:readout?.rows.map(q=>q.picks),score:readout?grade(exam,currentRecord()).score:null,duration:document.getElementById('duration').textContent,error:readout?null:document.getElementById('status').textContent,elapsed:(performance.now()-started)/1000}));
    let status='exact',recovery='';
    if(actual.error)status='rejected';else try{assert.deepEqual(actual.counts,fixture.counts);assert.deepEqual(actual.answers,fixture.answers);assert.equal(actual.score,fixture.score);}catch(e){status='misread';}
    const seconds=actual.error?Number(actual.elapsed.toFixed(2)):Number(actual.duration.match(/([0-9.]+) s/)[1]);
    if(status==='rejected'&&fixture.id.startsWith('1-')){
     for(let turn=0;turn<3;turn++)await frame.locator('#rotate').press('Enter');
     await frame.locator('#read').press('Enter');await frame.waitForFunction(()=>!busy&&(readout||document.getElementById('status').classList.contains('error')),null,{timeout:120000});
     const corrected=await frame.evaluate(()=>readout?{counts:readout.counts,answers:readout.rows.map(q=>q.picks),score:grade(exam,currentRecord()).score}:null);
     if(corrected){assert.deepEqual(corrected.counts,fixture.counts);assert.deepEqual(corrected.answers,fixture.answers);assert.equal(corrected.score,fixture.score);recovery='manual_rotation_exact';}
    }
    rows.push({device:model,seconds,status,fixture:fixture.id,source:'imported_synthetic_fixture',thermal:severity,batteryC:temperature,recovery});
    console.log(fixture.id,seconds,'s',status,recovery,'thermal',severity,'battery',temperature);
    fs.writeFileSync(output+'/imported-timings.csv','device,seconds,status,fixture,source,thermal,batteryC,recovery\n'+rows.map(r=>[r.device,r.seconds,r.status,r.fixture,r.source,r.thermal,r.batteryC,r.recovery||''].join(',')).join('\n')+'\n');
    if(actual.error)fs.appendFileSync(output+'/rejections.jsonl',JSON.stringify({fixture:fixture.id,error:actual.error,recovery})+'\n');
    assert.notEqual(status,'misread','Accepted responses or score differed from labels');
    await frame.waitForFunction(()=>scanState==='saved'&&!storageSaving,null,{timeout:120000});
    await pause(5000);
   }
   const ordered=rows.map(r=>r.seconds).sort((a,b)=>a-b);report.timings={scans:rows.length,p95Seconds:ordered[Math.ceil(.95*rows.length)-1],allExact:rows.every(r=>r.status==='exact'),exact:rows.filter(r=>r.status==='exact').length,rejected:rows.filter(r=>r.status==='rejected').length,maxBatteryC:maxTemperature,thermalStates:[...new Set(rows.map(r=>r.thermal))]};
  }else{
   await frame.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
   for(const dark of [false,true]){await frame.evaluate(on=>applyTheme(on),dark);for(const view of ['home','setup','design','scan','results','data']){
    await frame.locator('[data-view='+view+']').press('Enter');const state=await frame.evaluate(async()=>({width:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth,violations:(await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}})).violations.map(v=>v.id)}));assert.equal(state.overflow,false);assert.deepEqual(state.violations,[]);report.checks.push({view,dark,width:state.width});
   }}
   await frame.locator('[data-view=setup]').press('Enter');await frame.locator('#new').press('Enter');await frame.fill('#name','Physical validation workflow');await frame.fill('#keyA','ABCDACCCAA');await frame.fill('#counts','2,3,4,5,2,3,4,5,2,3');await frame.locator('#save').press('Enter');await frame.waitForFunction(()=>!dirty&&!storageSaving);
   await frame.locator('[data-view=scan]').press('Enter');await frame.locator('#photos').setInputFiles({name:'validation.png',mimeType:'image/png',buffer:fs.readFileSync('tests/fixtures/workspace/key.png')});await frame.waitForFunction(()=>!busy&&readout);
   assert.equal(await frame.evaluate(()=>grade(exam,currentRecord()).score),10);report.mixedScore='10/10';report.readSeconds=await frame.locator('#duration').innerText();
   await frame.fill('#student','DEVICE VALIDATION');await frame.fill('#roll','900001');await frame.locator('#verified').check();await frame.locator('#record').press('Enter');await frame.waitForFunction(()=>!recording&&!storageSaving&&exam.results.length===1);report.savedRecord=true;
   await frame.locator('#photos').setInputFiles({name:'validation.png',mimeType:'image/png',buffer:fs.readFileSync('tests/fixtures/workspace/key.png')});await frame.waitForFunction(()=>!busy&&readout);await frame.fill('#student','DEVICE VALIDATION');await frame.fill('#roll','900001');await frame.locator('#verified').check();await frame.locator('#record').press('Enter');await pause(500);assert.equal(await frame.evaluate(()=>exam.results.length),1);report.duplicateRejected=true;
   report.engineReady=true;report.pack=await frame.evaluate(()=>JSON.parse(LocalExport.ocrStatus()));
  }
  report.memory=shell('dumpsys','meminfo','com.omrgrader.capture');report.thermalAfter=shell('dumpsys','thermalservice');report.batteryAfter=shell('dumpsys','battery');
  fs.writeFileSync(output+(process.argv.includes('--batch')?'/processing-results.json':'/workflow-results.json'),JSON.stringify(report,null,2));console.log('Physical-device phase passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
