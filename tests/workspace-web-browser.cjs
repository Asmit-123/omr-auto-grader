// The hosted transport must retain uploads and confirmed reviews across navigation.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:900}});
  await require('./returning-user.cjs')(page.context());
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:8501/');
  const studio=page.frameLocator('iframe[title="OMR workspace"]');
  await studio.locator('#home').waitFor({timeout:60000});
  assert.equal(await page.locator('.st-key-classic_tools').isVisible(),false);
  await page.getByText('Classic tools',{exact:true}).click();
  await page.getByTestId('stFileUploader').filter({hasText:'Photo or scan of the OMR sheet'}).locator('input[type=file]').setInputFiles('samples/sheet2.jpg');
  await page.getByTestId('stMetricValue').filter({hasText:'3 / 5'}).waitFor();
  await page.getByText('Exam library',{exact:true}).click();
  await studio.locator('#home').waitFor();
  await studio.locator('.exam-entry[data-source=classic] [data-target=results]').click();
  assert.match(await studio.locator('#legacyRecords').innerText(),/sheet2/);
  assert.equal(await studio.locator('#legacyRecords tr').nth(1).locator('td').nth(2).innerText(),'3');
  await studio.locator('#legacyRecords button').click();
  await page.getByTestId('stMetricValue').filter({hasText:'3 / 5'}).waitFor();
  await page.getByText('Review or correct an answer',{exact:true}).click();
  // Confirm a blank at Q1 (detected B). The original classic scorer deducts one point.
  const choices=page.getByTestId('stMultiSelect').first();
  await choices.getByRole('button',{name:/Remove B/}).click();
  await page.getByRole('button',{name:'Confirm answer',exact:true}).click();
  await page.getByTestId('stMetricValue').filter({hasText:'2 / 5'}).waitFor();
  await page.getByText('Exam library',{exact:true}).click();
  await studio.locator('#legacyBack').click();
  await studio.locator('.exam-entry[data-source=classic] [data-target=results]').click();
  assert.equal(await studio.locator('#legacyRecords tr').nth(1).locator('td').nth(2).innerText(),'2');
  await studio.locator('#legacyRecords button').click();
  await page.getByTestId('stMetricValue').filter({hasText:'2 / 5'}).waitFor();
  await page.getByText('Exam library',{exact:true}).click();
  await studio.locator('#legacyBack').click();
  await studio.locator('.exam-entry[data-source=studio] [data-target=setup]').first().click();
  await studio.locator('#teacherPhoto').setInputFiles('tests/fixtures/workspace/key.png');
  await studio.locator('#keyA').filter({visible:true}).waitFor();
  await page.waitForFunction(()=>!document.querySelector('[data-testid=stException]'));
  await assert.doesNotReject(()=>studio.locator('#keyA').evaluate(async input=>{
    const start=performance.now();while(input.value!=='ABCDACCCAA'){
      if(performance.now()-start>30000)throw Error('Hosted teacher-key response did not arrive');
      await new Promise(r=>setTimeout(r,100));
    }
  }));
  assert.deepEqual(errors,[]);
  console.log('Hosted unified library, retained upload, preserved confirmed review and teacher-key transport passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
