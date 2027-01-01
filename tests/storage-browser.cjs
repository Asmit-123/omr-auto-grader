const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'}),dir=fs.mkdtempSync(path.join(os.tmpdir(),'omr-transfer-'));
 try{
  async function device(){const ctx=await browser.newContext({acceptDownloads:true});await require('./returning-user.cjs')(ctx);const page=await ctx.newPage();page.on('dialog',d=>d.accept());await page.goto('http://127.0.0.1:8594');await page.waitForFunction(()=>storageReady&&exam&&!storageSaving);await page.waitForFunction(()=>navigator.serviceWorker.controller,null,{timeout:60000});await ctx.setOffline(true);return {ctx,page};}
  const A=await device(),B=await device(),a=A.page,b=B.page;
  const fixture=await a.evaluate(()=>structuredClone(db));
  const immutable=await a.evaluate(async()=>{const candidate=structuredClone(db),before=candidate.exams[0].name;const saved=persist(candidate);candidate.exams[0].name='Changed during save';await saved;return db.exams[0].name===before&&JSON.parse((await studioStore.load()).json).exams[0].name===before;});assert.ok(immutable);
  // Transactional storage is tested independently of preferences and the old 5 MB limit.
  const transactions=await a.evaluate(async()=>{
    const store=new StudioStore('omr.storage.test'),large=JSON.stringify({text:'x'.repeat(7*1048576)});
    const rev=await store.commit(large,0);let stale=false;try{await store.commit('bad',0)}catch{stale=true;}
    const unchanged=(await store.load()).json===large;
    await store.saveScan({examId:'test',updated:1,raw:new Blob(['photo'])},rev,0);let scanConflict=false;
    try{await store.saveScan({examId:'test',updated:2,raw:new Blob(['other'])},rev,0);}catch{scanConflict=true;}
    if(!scanConflict||(await store.scan('test')).updated!==1)throw Error('Concurrent scan overwrote saved work');
    let fenced=false;try{await store.commit('must not commit',rev,{scanExpected:{test:0},clearScans:['test']});}catch{fenced=true;}
    if(!fenced||!(await store.scan('test')))throw Error('Stale result cleared a newer scan');
    for(let i=0;i<5;i++)await store.commit(JSON.stringify({i}),rev+i);
    return {stale,unchanged,size:large.length,versions:(await store.versions('list')).length};
  });assert.ok(transactions.stale&&transactions.unchanged&&transactions.size>6e6);assert.equal(transactions.versions,3);
  const rollback=await a.evaluate(async()=>{
    const saved=await studioStore.load(),history=await studioStore.versions('list'),original=IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put=function(value,key){if(this.name==='state'&&key==='library')throw new DOMException('Quota reached','QuotaExceededError');return original.call(this,value,key);};
    let rejected=false;try{await persist({...db,exams:db.exams.map(x=>({...x,name:'Must not save'}))});}catch{rejected=true;}finally{IDBObjectStore.prototype.put=original;}
    return {rejected,same:JSON.stringify(await studioStore.load())===JSON.stringify(saved),history:JSON.stringify(await studioStore.versions('list'))===JSON.stringify(history),message:document.querySelector('#saveState').textContent};
  });assert.ok(rollback.rejected&&rollback.same&&rollback.history);assert.match(rollback.message,/Save failed/);
  // A real pre-v0.40 library migrates only after its first IDB commit.
  const migration=await browser.newContext();await require('./returning-user.cjs')(migration);await migration.addInitScript(data=>{if(!localStorage.getItem('omr.studio.1'))localStorage.setItem('omr.studio.1',JSON.stringify(data));},fixture);
  const old=await migration.newPage();await old.goto('http://127.0.0.1:8594');await old.waitForFunction(()=>storageReady&&exam&&!storageSaving);
  assert.deepEqual(await old.evaluate(async()=>JSON.parse((await studioStore.load()).json)),fixture);await migration.close();
  await a.locator('[data-view=setup]').click();await a.fill('#keyA','ABCDACCCAA');await a.fill('#counts','2,3,4,5,2,3,4,5,2,3');await a.locator('#save').click();await a.waitForFunction(()=>!storageSaving&&!dirty);
  await a.locator('[data-view=scan]').click();await a.locator('#photos').setInputFiles('tests/fixtures/workspace/key.png');await a.locator('#review').waitFor();
  await a.fill('#student','Asha Rao');await a.fill('#roll','001');await a.waitForFunction(()=>scanState==='saved');
  const review=await a.evaluate(()=>({picks:readout.picks,detected:readout.rows.map(q=>q.picks)}));
  await a.reload();await a.waitForFunction(()=>storageReady&&exam&&!storageSaving);await a.locator('[data-resume]').click();await a.locator('#review').waitFor();
  assert.equal(await a.inputValue('#roll'),'001');assert.equal(await a.isChecked('#verified'),false);
  assert.deepEqual(await a.evaluate(()=>({picks:readout.picks,detected:readout.rows.map(q=>q.picks)})),review);
  await a.check('#verified');await a.locator('#record').click();await a.waitForFunction(()=>!storageSaving&&!raw);
  assert.equal(await a.evaluate(async()=>(await studioStore.scanIndex()).length),0);
  const source=await a.evaluate(async()=>({json:(await studioStore.load()).json,score:grade(exam,exam.results[0]).score}));
  await a.locator('[data-view=data]').click();
  async function save(page,button,name){const [file]=await Promise.all([page.waitForEvent('download'),page.locator(button).click()]);const target=path.join(dir,name);await file.saveAs(target);return target;}
  const file=await save(a,'#transferExport','transfer.json');await b.locator('[data-view=data]').click();
  const before=await b.evaluate(async()=>(await studioStore.load()).json);
  await b.locator('#transferFile').setInputFiles(file);await b.locator('#transferPreview').waitFor();assert.equal(await b.evaluate(async()=>(await studioStore.load()).json),before);
  await b.locator('#transferApply').click();await b.getByText(/Imported without changing/).waitFor();
  const imported=await b.evaluate(id=>{const x=db.exams.find(x=>x.id===id);return {exam:x,score:grade(x,x.results[0]).score};},JSON.parse(source.json).active);
  assert.deepEqual(imported.exam,JSON.parse(source.json).exams[0]);assert.equal(imported.score,source.score);
  const receipt=await save(b,'#receiptDownload','receipt.json');await a.locator('#receiptFile').setInputFiles(receipt);await a.getByText(/Matching receipt recorded/).waitFor();
  await b.locator('#transferFile').setInputFiles(file);await b.getByText(/Already imported/).waitFor();
  // A different response cannot silently replace an accepted local grade.
  const envelope=JSON.parse(fs.readFileSync(file,'utf8'));envelope.id+='-conflict';envelope.payload.exams[0].results[0].picks[0]=[1];
  envelope.checksum=await a.evaluate(value=>StudioTransfer.hash(value),envelope.payload);
  const conflict={name:'conflict.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(envelope))};
  const unchanged=await b.evaluate(async()=>(await studioStore.load()).json);await b.locator('#transferFile').setInputFiles(conflict);await b.locator('#transferPreview').waitFor();await b.locator('#transferApply').click();await b.getByText(/Resolve every conflict/).waitFor();
  assert.equal(await b.evaluate(async()=>(await studioStore.load()).json),unchanged);
  await b.locator('[data-conflict]').selectOption('copy');await b.locator('#transferApply').click();await b.getByText(/Imported without changing/).waitFor();
  assert.deepEqual(await b.evaluate(id=>db.exams.find(x=>x.id===id),imported.exam.id),imported.exam);
  const damaged=JSON.parse(fs.readFileSync(file,'utf8'));damaged.payload.exams[0].keys.A='BBBBBBBBBB';
  await b.locator('#transferFile').setInputFiles({name:'damaged.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(damaged))});await b.getByText(/incomplete or damaged/).waitFor();
  // Optional photos and queued sheets travel atomically, but the receiver must rescan them.
  await a.locator('[data-view=scan]').click();await a.locator('#photos').setInputFiles(['tests/fixtures/workspace/key.png','tests/fixtures/workspace/key.png']);try{await a.locator('#review').waitFor({timeout:60000});}catch(error){console.error('Photo queue state',await a.evaluate(()=>({status:document.querySelector('#status').textContent,busy,raw:!!raw,queue:queue.length,requestId})));throw error;}
  await a.fill('#roll','002');await a.evaluate(()=>toggle(0,1));await a.waitForFunction(()=>scanState==='saved');
  const localDraft=await a.evaluate(()=>({picks:readout.picks,pending:[...readout.pending],queue:queue.length}));
  await a.reload();await a.waitForFunction(()=>storageReady&&exam&&!storageSaving);await a.locator('[data-resume]').click();await a.locator('#review').waitFor();
  assert.deepEqual(await a.evaluate(()=>({picks:readout.picks,pending:[...readout.pending],queue:queue.length})),localDraft);
  await a.waitForFunction(()=>scanState==='saved');await a.locator('[data-view=data]').click();await a.check('#transferPhotos');
  const photos=await save(a,'#transferExport','photos.json'),C=await device(),c=C.page;
  await c.locator('[data-view=data]').click();await c.locator('#transferFile').setInputFiles(photos);await c.locator('#transferPreview').waitFor();await c.locator('#transferApply').click();await c.getByText(/Imported without changing/).waitFor();
  await c.locator('[data-view=home]').click();await c.locator('[data-resume]').click();await c.waitForFunction(()=>raw&&!document.querySelector('#scan').hidden);
  assert.equal(await c.evaluate(()=>readout),null);assert.equal(await c.isChecked('#verified'),false);assert.equal(await c.evaluate(()=>queue.length),1);
  await c.locator('#read').click();await c.locator('#review').waitFor();assert.match(await c.innerText('#score'),/10 \/ 10/);
  await c.waitForFunction(()=>scanState==='saved');await c.locator('[data-view=data]').click();await c.locator('#remove').click();await c.waitForFunction(()=>!storageSaving);assert.equal(await c.evaluate(async()=>(await studioStore.scanIndex()).length),0);assert.equal(await c.evaluate(async()=>(await studioStore.versions('list')).length),0);
  await C.ctx.close();
  // Cross-tab compare-and-swap prevents lost key changes even with idle refresh off.
  const tab=await A.ctx.newPage();tab.on('dialog',d=>d.accept());await tab.goto(a.url());await tab.waitForFunction(()=>storageReady&&exam&&!storageSaving);await tab.locator('[data-view=setup]').click();await tab.fill('#name','Other tab');
  await a.locator('[data-view=setup]').click();await a.fill('#name','Saved first');await a.locator('#save').click();await a.waitForFunction(()=>!storageSaving&&!dirty);
  await tab.locator('#save').click();await tab.getByText(/changed in another tab/).first().waitFor();assert.equal(await a.evaluate(async()=>JSON.parse((await studioStore.load()).json).exams[0].name),'Saved first');
  await tab.close();
  console.log('Large transactional storage, migration, scan restart, exact transfer, receipt, conflict, damage and concurrent-tab checks passed offline.');
 }finally{await browser.close();for(const name of fs.readdirSync(dir))fs.unlinkSync(path.join(dir,name));fs.rmdirSync(dir);}
})().catch(e=>{console.error(e);process.exitCode=1});
