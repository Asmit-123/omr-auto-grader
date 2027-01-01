const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const axePath=require.resolve('axe-core/axe.min.js');
(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'}),report={screens:[],keyboard:[],rawPixelsPreserved:false};
 try{
  const context=await browser.newContext({viewport:{width:1280,height:900},reducedMotion:'reduce'}),page=await context.newPage();
  await require('./returning-user.cjs')(context);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.goto('http://127.0.0.1:8594');await page.waitForFunction(()=>storageReady&&exam&&!storageSaving&&engineAvailable);await page.waitForFunction(()=>navigator.serviceWorker.controller,null,{timeout:60000});await context.setOffline(true);
  await page.addScriptTag({path:axePath});
  async function audit(label){const violations=await page.evaluate(async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}});return r.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}));});assert.deepEqual(violations,[],label);report.screens.push(label);}
  await page.evaluate(()=>document.activeElement?.blur());await page.keyboard.press('Control+Home');await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'skipContent');await page.keyboard.press('Enter');assert.equal(await page.evaluate(()=>document.activeElement.id),'workspaceContent');report.keyboard.push('Skip link reaches main content');
  for(const dark of [false,true]){
   await page.evaluate(on=>applyTheme(on),dark);
   for(const width of [320,390,768,1280]){
    await page.setViewportSize({width,height:844});
    for(const view of ['home','setup','design','scan','results','data']){
     await page.locator('[data-view='+view+']').press('Enter');
     assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${view} overflows ${width}`);
     assert.equal(await page.evaluate(()=>document.activeElement.tagName),'H2');
     assert.equal(await page.locator('[data-view='+view+']').getAttribute('aria-current'),'page');
     await audit(`${dark?'dark':'light'} / ${width}px / ${view}`);
    }
   }
  }
  await page.setViewportSize({width:320,height:844});await page.evaluate(()=>document.documentElement.style.fontSize='200%');
  for(const view of ['home','setup','design','scan','results','data']){await page.locator('[data-view='+view+']').press('Enter');const overflow=await page.evaluate(()=>({page:document.documentElement.scrollWidth,viewport:innerWidth,items:[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect();return getComputedStyle(e).display!=='none'&&r.right>innerWidth+1}).slice(0,12).map(e=>({tag:e.tagName,id:e.id,className:typeof e.className==='string'?e.className:'',right:Math.round(e.getBoundingClientRect().right)}))}));assert.ok(overflow.page<=overflow.viewport+2,'200% '+view+' '+JSON.stringify(overflow));await audit('200% text / '+view);}
  await page.evaluate(()=>document.documentElement.style.fontSize='');await page.setViewportSize({width:1280,height:900});
  await page.locator('[data-view=setup]').press('Enter');await page.fill('#keyA','?');const saved=await page.evaluate(async()=>(await studioStore.load()).json);await page.locator('#save').press('Enter');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'keyA');assert.equal(await page.locator('#keyA').getAttribute('aria-invalid'),'true');assert.equal(await page.evaluate(async()=>(await studioStore.load()).json),saved);await audit('Invalid key feedback');
  await page.fill('#keyA','ABCDACCCAA');await page.fill('#counts','2,3,4,5,2,3,4,5,2,3');await page.locator('#save').press('Enter');await page.waitForFunction(()=>!dirty&&!storageSaving);
  await page.locator('[data-view=scan]').press('Enter');await page.locator('#photos').setInputFiles('tests/fixtures/workspace/key.png');await page.locator('#review').waitFor({timeout:60000});
  assert.match(await page.innerText('#score'),/10 \/ 10/);
  const original=await page.evaluate(async()=>({hash:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw.getContext('2d').getImageData(0,0,raw.width,raw.height).data))).join(','),detected:readout.rows.map(q=>q.picks)}));
  const choice=page.locator('[data-review-key="pick:0:1"]');await choice.press('Space');assert.equal(await choice.getAttribute('aria-pressed'),'true');assert.equal(await page.evaluate(()=>document.activeElement.dataset.reviewKey),'pick:0:1');
  await audit('Edited question with explicit pressed state');await choice.press('Space');assert.equal(await choice.getAttribute('aria-pressed'),'false');
  await page.locator('[data-review-key="confirm:0"]').press('Enter');assert.equal(await page.evaluate(()=>document.activeElement.id),'questionTitle0');assert.match(await page.innerText('#score'),/10 \/ 10/);
  const snapshot=await page.locator('#answers').ariaSnapshot();assert.match(snapshot,/Question 1 option A.*pressed/);
  report.keyboard.push('Space toggles choices without losing focus; Enter confirms the intended question');
  for(const dark of [false,true]){await page.evaluate(on=>applyTheme(on),dark);await page.check('#contrast');await page.check('#light');await audit('Populated review / '+(dark?'dark':'light'));assert.match(await page.innerText('#score'),/10 \/ 10/);}
  await page.getByText('Read an English candidate name',{exact:true}).press('Enter');await page.locator('#nameCoordinates > summary').press('Enter');await page.locator('#applyNameCoordinates').press('Enter');
  assert.deepEqual(await page.evaluate(()=>namePoints),[[.1,.1],[.9,.25]]);assert.equal(await page.evaluate(()=>document.activeElement.id),'nameRead');
  await page.locator('#cornerCoordinates > summary').press('Enter');await page.locator('#applyCornerCoordinates').press('Enter');assert.deepEqual(await page.evaluate(()=>manual),[[.08,.25],[.92,.25],[.92,.95],[.08,.95]]);assert.equal(await page.evaluate(()=>document.activeElement.id),'read');
  await page.locator('#reset').press('Enter');await page.locator('#read').press('Enter');await page.locator('#review').waitFor();assert.match(await page.innerText('#score'),/10 \/ 10/);
  const after=await page.evaluate(async()=>({hash:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw.getContext('2d').getImageData(0,0,raw.width,raw.height).data))).join(','),detected:readout.rows.map(q=>q.picks)}));assert.deepEqual(after,original);report.rawPixelsPreserved=true;
  report.keyboard.push('Percentage name and corner selection uses the same normalized coordinates as pointing');
  await page.emulateMedia({forcedColors:'active',reducedMotion:'reduce'});await audit('Forced-colour review');await page.emulateMedia({forcedColors:'none'});
  await page.waitForFunction(()=>scanState==='saved');await page.locator('[data-view=data]').press('Enter');await page.locator('#themeSystem').press('Enter');await page.emulateMedia({colorScheme:'dark'});await page.waitForFunction(()=>document.body.classList.contains('dark'));
  await page.locator('#theme').press('Enter');await page.emulateMedia({colorScheme:'light'});await page.emulateMedia({colorScheme:'dark'});assert.equal(await page.evaluate(()=>document.body.classList.contains('dark')),false);
  assert.deepEqual(errors,[]);fs.mkdirSync('private/frontend',{recursive:true});fs.writeFileSync('private/frontend/results.json',JSON.stringify(report,null,2));
  console.log(report.screens.length+' accessibility states passed; keyboard controls, 200% text, forced colours, theme preferences and unchanged scan pixels/scores passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
