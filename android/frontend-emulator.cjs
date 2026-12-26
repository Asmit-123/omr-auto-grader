// Attach only to a local, explicitly prepared QA WebView. Production APKs keep debugging off.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const browser=await chromium.connectOverCDP(process.argv[2]||'http://127.0.0.1:9223');
 try{
  const page=browser.contexts().flatMap(c=>c.pages()).find(p=>p.url()==='https://appassets.androidplatform.net/index.html');
  assert.ok(page,'Open the QA app in the emulator first');page.on('dialog',d=>d.accept());
  const studio=page.frameLocator('#studioFrame');await studio.locator('#home').waitFor({timeout:120000});
  await studio.locator('body').evaluate(async()=>{const started=performance.now();while(!storageReady||!engineAvailable||storageSaving){if(performance.now()-started>120000)throw Error('App did not become ready');await new Promise(r=>setTimeout(r,100));}});
  const frame=page.frames().find(f=>f.url().includes('/studio/index.html'));await frame.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
  const screens=[];
  for(const dark of [false,true]){await studio.locator('body').evaluate(on=>applyTheme(on),dark);for(const view of ['home','setup','design','scan','results','data']){
    await studio.locator('[data-view='+view+']').press('Enter');
    const result=await studio.locator('body').evaluate(async()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,violations:(await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}})).violations.map(x=>x.id)}));
    assert.deepEqual(result.violations,[]);assert.ok(result.scroll<=result.width);screens.push({view,dark,width:result.width});
  }}
  await studio.locator('[data-view=setup]').press('Enter');await studio.locator('#name').fill('Frontend emulator QA');await studio.locator('#keyA').fill('ABCDACCCAA');await studio.locator('#counts').fill('2,3,4,5,2,3,4,5,2,3');await studio.locator('#save').press('Enter');
  await studio.locator('body').evaluate(async()=>{while(dirty||storageSaving)await new Promise(r=>setTimeout(r,30));});
  await studio.locator('[data-view=scan]').press('Enter');await studio.locator('#photos').setInputFiles({name:'frontend.png',mimeType:'image/png',buffer:fs.readFileSync('tests/fixtures/workspace/key.png')});await studio.locator('#review').waitFor({timeout:120000});assert.match(await studio.locator('#score').innerText(),/10 \/ 10/);
  const before=await studio.locator('body').evaluate(()=>({pixels:Array.from(raw.getContext('2d').getImageData(0,0,raw.width,raw.height).data).reduce((s,n)=>(s*31+n)>>>0,0),answers:readout.rows.map(q=>q.picks)}));
  await studio.locator('[data-review-key="pick:0:1"]').press('Space');assert.equal(await studio.locator('[data-review-key="pick:0:1"]').getAttribute('aria-pressed'),'true');
  await studio.locator('[data-review-key="pick:0:1"]').press('Space');await studio.locator('[data-review-key="confirm:0"]').press('Enter');assert.equal(await studio.locator('body').evaluate(()=>document.activeElement.id),'questionTitle0');assert.match(await studio.locator('#score').innerText(),/10 \/ 10/);
  await studio.locator('body').evaluate(()=>document.documentElement.style.fontSize='200%');assert.ok(await studio.locator('body').evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const after=await studio.locator('body').evaluate(()=>({pixels:Array.from(raw.getContext('2d').getImageData(0,0,raw.width,raw.height).data).reduce((s,n)=>(s*31+n)>>>0,0),answers:readout.rows.map(q=>q.picks)}));assert.deepEqual(after,before);
  await studio.locator('body').evaluate(()=>document.documentElement.style.fontSize='');
  const report={browser:browser.version(),screens,keyboardEditing:true,focusRestored:true,mixedQuestionScore:'10/10',originalResponsesAndPixelsPreserved:true};
  fs.mkdirSync('private/frontend',{recursive:true});fs.writeFileSync('private/frontend/android-webview-results.json',JSON.stringify(report,null,2));console.log('Actual Android WebView: 12 accessibility states, keyboard review, enlarged text and exact mixed-option grading passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
