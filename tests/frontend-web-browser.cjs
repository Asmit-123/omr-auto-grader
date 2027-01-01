const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'});
 try{
  const page=await browser.newPage();await require('./returning-user.cjs')(page.context());await page.goto('http://127.0.0.1:8501');
  const studio=page.frameLocator('iframe[title="OMR workspace"]');await studio.locator('#home').waitFor();
  await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
  const frame=page.frames().find(f=>f.url().includes('/component/omr_grader.studio.exam_studio/'));await frame.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
  for(const width of [320,390,1280]){
    await page.setViewportSize({width,height:844});
    for(const view of ['home','setup','design','scan','results','data']){
      await studio.locator('[data-view='+view+']').press('Enter');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Hosted page overflow '+width);
      const result=await studio.locator('body').evaluate(async()=>({overflow:document.documentElement.scrollWidth>innerWidth,errors:(await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}})).violations.map(v=>v.id)}));
      assert.equal(result.overflow,false);assert.deepEqual(result.errors,[]);
    }
    const errors=await page.evaluate(async()=>(await axe.run(document,{iframes:false,runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}})).violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})));assert.deepEqual(errors,[],'Hosted wrapper '+width);
  }
  await page.getByText('Classic tools',{exact:true}).click();await page.getByTestId('stFileUploader').filter({hasText:'Photo or scan of the OMR sheet'}).locator('input[type=file]').setInputFiles('samples/sheet2.jpg');await page.getByTestId('stMetricValue').filter({hasText:'3 / 5'}).waitFor();
  const errors=await page.evaluate(async()=>(await axe.run(document,{iframes:false,runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}})).violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})));assert.deepEqual(errors,[],'Classic hosted result');
  console.log('Hosted frontend: 18 screen/width states, wrapper accessibility and original classic 3/5 score passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
