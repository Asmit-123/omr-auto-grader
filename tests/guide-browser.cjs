// First-use guide regression against the actual packaged shared workspace.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {steps}=require('../omr_grader/camera/studio/guide.js');
(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'});
 try{
  for(const width of [320,1280]){
   const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});
   const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto('http://127.0.0.1:8594/');
   await page.locator('#studioGuide').waitFor({timeout:60000});
   const before=await page.evaluate(async()=>({db:JSON.stringify(db),saved:(await studioStore.load()).json}));
   for(const step of steps){
    await page.locator('#guideTitle').filter({hasText:step.title}).waitFor();
    await page.waitForFunction(()=>!document.querySelector('.guide-next').disabled);
    assert.equal(await page.locator('#'+step.view).isVisible(),true,step.title);
    const bounds=await page.locator('.guide-card').boundingBox();
    assert.ok(bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=width+1&&bounds.y+bounds.height<=901,step.title);
    await page.locator('.guide-next').click();
   }
   await page.locator('#studioGuide').waitFor({state:'detached'});
   assert.deepEqual(await page.evaluate(async()=>({db:JSON.stringify(db),saved:(await studioStore.load()).json})),before);
   await page.reload();await page.waitForFunction(()=>storageReady&&exam&&!storageSaving);
   assert.equal(await page.locator('#studioGuide').count(),0);
   await page.locator('#appGuide').click();await page.locator('#studioGuide').waitFor();
   await page.locator('.guide-next').click();await page.locator('.guide-back').click();
   assert.equal(await page.locator('#guideTitle').textContent(),steps[0].title);
   await page.keyboard.press('Tab');assert.equal(await page.evaluate(()=>document.activeElement.className),'guide-skip');
   await page.keyboard.press('Escape');await page.locator('#studioGuide').waitFor({state:'detached'});
   await page.locator('[data-view=setup]').click();await page.locator('#name').fill('Unfinished exam edit');
   await page.locator('#appGuide').click();assert.equal(await page.locator('#studioGuide').count(),0);
   assert.equal(await page.locator('#name').inputValue(),'Unfinished exam edit');
   assert.ok((await page.locator('#status').textContent()).includes('finish the current scan'));
   assert.deepEqual(errors,[]);await context.close();
  }
 }finally{await browser.close();}
 console.log('First-use guide: both viewports, all tabs, completion, replay, keyboard and saved-data preservation passed.');
})().catch(e=>{console.error(e);process.exit(1);});
