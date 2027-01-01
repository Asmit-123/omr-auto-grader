const {chromium}=require('playwright');
const fs=require('node:fs'), assert=require("node:assert/strict");
(async()=>{
 let ctx,page,firstLaunch=true;
 const remote=[];
 const demo=process.argv[2]+'/demo';
 async function launch(){
 ctx=await chromium.launchPersistentContext(process.argv[2]+"/profile",{
   channel:process.env.BROWSER_CHANNEL || "chrome",headless:true,
   offline:true,viewport:{width:390,height:844}
 });
 page=await ctx.newPage();
 await require('../tests/returning-user.cjs')(ctx);
 page.on('pageerror',e=>console.log('ERR',e.message.slice(0,300)));
 page.on('console',m=>console.log(m.type(),m.text().slice(0,320)));

 await ctx.route('**/*',async route=>{
  let u=new URL(route.request().url());
  if(u.origin!=='https://appassets.androidplatform.net'){remote.push(u.href);return route.abort()}
  const name=u.pathname.substring(1);
  if (name==='test.html')return route.fulfill({contentType:'text/html',body:'<main>Test</main>'});
  const path=process.argv[2]+"/assets/"+name;
  if(!fs.existsSync(path)){console.log('missing',name);return route.abort()}
  const contentType=({svg:'image/svg+xml',js:'text/javascript',wasm:'application/wasm',css:'text/css',html:'text/html',json:'application/json'})[name.split('.').pop()]||'application/octet-stream';
  await route.fulfill({path,contentType});
 });
 page.setDefaultTimeout(20000);


 await page.addInitScript(()=>{
    window.exportsSaved={};
    window.LocalExport={
        chooseStream(csv){window.parts=[];window.studioStream=false;window.csvStream=csv;streamDestination(true)},
        chooseStudioStream(type,token){window.parts=[];window.studioStream=true;parent.studioStreamDestination(token,!window.cancelStudioSave)},
        appendStream(chunk){parts.push(Uint8Array.from(atob(chunk),c=>c.charCodeAt(0)));return true},
        closeStream(){if(window.studioStream){window.studioBlob=new Blob(parts);window.studioStream=false;return true}if(csvStream)window.answersCSV=new Blob(parts);else window.backupBlob=new Blob(parts);return true},
        saveCsv(name, text){exportsSaved[name]=text},
        saveImage(data){exportsSaved.image=data.length}
    };
 });
 await page.addInitScript(photo=>{
   window.stops = 0;
   const camera = async constraints=>{
     window.useRear=constraints.video.facingMode.ideal;
     const canvas = document.createElement("canvas");
     canvas.width=1200; canvas.height=1600;
     const ctx=canvas.getContext("2d");
     const img=new Image(); img.src=photo; await img.decode();
     const stream=canvas.captureStream(12);
     const timer=setInterval(()=>{
       ctx.fillStyle="#282828";ctx.fillRect(0,0,1200,1600);
       ctx.drawImage(img,108,110,984,1380);
     },80);
     const track=stream.getTracks()[0], stop=track.stop.bind(track);
     track.stop=()=>{clearInterval(timer);window.stops++;stop()};
     return stream;
   };
   Object.defineProperty(navigator.mediaDevices,"getUserMedia",{value:camera});
 },'data:image/jpeg;base64,'+fs.readFileSync("samples/sheet2.jpg").toString("base64"));
 await page.goto("https://appassets.androidplatform.net/index.html"+(firstLaunch?"":"?classic=1"));
 if(firstLaunch){
   const workspace=page.frameLocator("#studioFrame");await workspace.locator("#home").waitFor();await workspace.locator(".exam-entry[data-source=studio]").waitFor();
   assert.equal(await workspace.locator(".exam-entry[data-source=studio]").count(),1);
   await workspace.locator('.exam-entry[data-source=studio] [data-target=setup]').click();
   await workspace.locator('#teacherPhoto').setInputFiles('tests/fixtures/workspace/key.png');
   await workspace.locator('#keyA').evaluate(async input=>{const start=performance.now();while(input.value!=='ABCDACCCAA'){if(performance.now()-start>30000)throw Error('Native teacher-key reply missing');await new Promise(r=>setTimeout(r,100));}});
   page.once('dialog',d=>d.accept());await workspace.locator('#discardExamEdits').click();
   await page.evaluate(()=>worker.onerror());
   await workspace.locator('#retryEngine').waitFor();await workspace.locator('#retryEngine').click();
   await page.waitForFunction(()=>engineReady);
   await workspace.locator('[data-view=data]').click();
   await workspace.locator('#transferExport').click();
   await workspace.locator('body').evaluate(async()=>{const start=performance.now();while(!window.studioBlob){if(performance.now()-start>10000)throw Error('Native streamed export missing');await new Promise(r=>setTimeout(r,50));}});
   const transfer=await workspace.locator('body').evaluate(async()=>JSON.parse(await window.studioBlob.text()));
   assert.equal(transfer.format,'OMR-TRANSFER');assert.equal(transfer.payload.exams.length,1);
   await workspace.locator('body').evaluate(()=>{window.cancelStudioSave=true;});
   await workspace.locator('#backup').click();await workspace.getByText(/Save cancelled/).waitFor();
   assert.equal(await workspace.locator('body').evaluate(()=>localStorage.getItem('omr.studio.backup')),null);
   await workspace.locator('body').evaluate(()=>{window.cancelStudioSave=false;});
   await workspace.locator('[data-view=home]').click();
   await workspace.locator("#classicTools").click();firstLaunch=false;
   console.log('Android startup library and shared teacher-key draft passed offline');

 }
 await page.waitForFunction(()=>!document.getElementById('controls').disabled);
 }
 try {
 await launch();
 const visit=async id=>{
    const tab=await page.locator("#"+id).evaluate(node=>{
       if(node.closest("#library,#overview"))return "goExams";
       if(node.closest("#exam"))return "goKey";
       if(node.closest("#student,#report"))return "goGrade";
       if(node.closest("#records"))return "goResults";
    });
    if(tab && !await page.locator("#"+tab).getAttribute("aria-current"))await page.locator("#"+tab).click();
    if(id==="clear" && !await page.locator("#space").evaluate(el=>el.open))await page.locator("#space summary").click();
 };
 const click=async id=>{
    await visit(id);
    await page.locator('#'+id).click();
 };
 await page.setViewportSize({width:320,height:650});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.setViewportSize({width:390,height:844});
 for(const id of ["goKey","goGrade","goResults","goExams"]){
    await click(id);
    assert.equal(await page.locator("#dock [aria-current]").getAttribute("id"),id);
 }
 await click("openStudio");
 const studio=page.frameLocator("#studioFrame");
 await studio.locator('[data-view=design]').click();
 assert.ok(await studio.locator("body").evaluate(dom=>dom.scrollWidth<=innerWidth));
 const photo=await studio.locator("#sheet").evaluate(sheet=>{
   const ctx=sheet.getContext("2d");
   function mark(x,y,r){ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill()}
   sheet.positions.forEach((row,i)=>mark(...row[i%4]));
   [0,1,2,3].forEach((v,i)=>mark(740+v*42,180+i*48,12));
   const copy=document.createElement("canvas");
   copy.width=sheet.height;copy.height=sheet.width;
   const rotated=copy.getContext("2d");
   rotated.translate(copy.width,0);rotated.rotate(Math.PI/2);rotated.drawImage(sheet,0,0);
   return copy.toDataURL().split(",")[1]
 });
 await studio.locator('[data-view=scan]').click();
 await studio.locator("#photos").setInputFiles({name:"studio.png",mimeType:"image/png",buffer:Buffer.from(photo,"base64")});
 await studio.locator("#review").waitFor({timeout:60000});
 assert.match(await studio.locator("#score").innerText(),/10 \/ 10/);
 assert.equal(await studio.locator("#roll").inputValue(),"0123");
 await studio.locator("#verified").check();
 await studio.locator("#record").click();
 await studio.locator("body").evaluate(async()=>{const start=performance.now();while(recording||storageSaving||raw){if(performance.now()-start>10000)throw Error(document.querySelector("#status").textContent);await new Promise(r=>setTimeout(r,30));}});
 await studio.locator('[data-view=results]').click();
 assert.match(await studio.locator("#ranking").innerText(),/0123/);
 await studio.locator("[data-view=home]").click();
 await studio.locator("#classicTools").click();
 console.log("Studio rotated form, roll, scoring and class results passed");
 await click("goExams");
 await click("quickKey");
 assert.ok(await page.isVisible("#key") && await page.isHidden("#overview"));
 await click("continueGrade");
 assert.ok(await page.isVisible("#student") && await page.isHidden("#key"));
 await click("goExams");
 assert.equal(await page.locator("#doneCount").innerText(),"0");
 const file=async(id,path)=>{
    let [picker]=await Promise.all([page.waitForEvent("filechooser"),click(id)]);
    await picker.setFiles(path);
    await page.waitForTimeout(150);
    await page.waitForFunction(()=>!document.getElementById("controls").disabled);
 };
 // Large multi-panel photos may take longer than UI interactions in software-only Chromium.
 const finish=async()=>{await page.waitForFunction(()=>!document.getElementById("controls").disabled,null,{timeout:60000})};
 const text=id=>page.locator('#'+id).innerText();
 const checkScore=async expected=>{
    await finish();
    if(await page.locator('#message').isVisible())console.log("Message:",await text('message'));
    assert.equal(await text("score"),expected);
    assert.equal(await page.locator("#outcomes b").count(),4);
    assert.ok(Number(await text("doneCount"))>0);
    assert.match(await text("meanScore"),/%$/);
    console.log(expected,await text("gradeBand"));
 };
const analyze=async()=>{
 await visit("analysis");
 if(!await page.locator("#analysis").evaluate(el=>el.open))await page.locator("#analysis > summary").click();
 await click("analyze");
 await page.waitForFunction(()=>!analyzing);
};
const audit=async()=>{
 await visit("space");
 if(!await page.locator("#space").evaluate(el=>el.open))await page.locator("#space summary").click();
 await click("audit");
 await page.waitForFunction(()=>!auditRunning);
 const report=await text("auditResult");
 await page.locator("#space summary").click();
 return report;
};
assert.match(await audit(),/No graded sheets/);
await page.evaluate(async()=>{
 const api=navigator.storage;
 api.estimate=async()=>({usage:99*2**20,quota:100*2**20});
 await refreshUsage();
});
assert.ok(await page.isVisible("#spaceWarning"));
await page.evaluate(async()=>{
 navigator.storage.estimate=async()=>{throw Error("Quota unavailable")};
 await refreshUsage();
 delete navigator.storage.estimate;
});
assert.equal(await page.isVisible("#spaceWarning"),false);
assert.match(await page.textContent("#usage"),/unavailable/);
await visit("title");await page.locator("#title").fill("Biology");
await file("openKey",demo+"/teacher.png");
console.log(await text("layoutText"));
await visit("name");await page.fill("#name","Asha Rao");
await visit("roll");await page.fill("#roll","B 001");
await file("openStudent",demo+"/students/B.png");
const decline=async(action,pattern)=>{
 let prompt;
 page.once("dialog",async d=>{prompt=d.message();await d.dismiss()});
 await action();
 assert.match(prompt,pattern);
};
await visit("roll");await page.fill("#roll","B 001 revised");
await page.waitForFunction(()=>queueState==="saved");
await ctx.close();await launch();
assert.match(await text("queueState"),/Resumed/);
assert.equal(await page.inputValue("#roll"),"B 001 revised");
assert.equal(await page.inputValue("#name"),"Asha Rao");
assert.ok(await page.locator("#records").evaluate(el=>el.hidden));
await visit("roll");await page.fill("#roll","B 001");
await page.waitForFunction(()=>queueState==="saved");
await file("openKey",demo+"/teacher.png");
assert.equal(await page.evaluate(()=>mode),"student");
await decline(()=>click("newExam"),/ungraded photo/);
assert.match(await text("exams"),/Biology .*Ungraded photo/);
const firstExam=await page.inputValue("#exams");
page.once("dialog",d=>d.accept());
await click("newExam");await finish();
assert.ok(await page.isHidden("#queued"));
assert.equal(await page.inputValue("#name"),"");
await visit("name");await page.fill("#name","Second class");
await file("openStudent","samples/sheet2.jpg");
const secondExam=await page.inputValue("#exams");
await page.reload();await finish();
assert.equal(await page.locator("#exams option").filter({hasText:"Ungraded photo"}).count(),2);
assert.equal(await page.inputValue("#name"),"Second class");
page.once("dialog",d=>d.accept());
await click("clear");await finish();
assert.equal(await page.inputValue("#exams"),firstExam);
assert.equal(await page.evaluate(id=>vault.read("settings",["queuedStudent",id]),secondExam),undefined);
assert.equal(await page.evaluate(id=>vault.read("settings",["queuedPhoto",id]),secondExam),undefined);
console.log("Pending photos isolated across two exams and restart");
assert.equal(await page.inputValue("#name"),"Asha Rao");
assert.ok(await page.isVisible("#queued"));
await page.evaluate(()=>pick("teacher"));
assert.equal(await page.evaluate(()=>mode),"student");
// Interrupt a real grade after the photo delete request enters the transaction.
await page.evaluate(()=>{
 const remove=IDBObjectStore.prototype.delete;
 IDBObjectStore.prototype.delete=function(key) {
    const request=remove.call(this,key);
    if(this.name==="settings" && key[0]==="queuedStudent"){
       IDBObjectStore.prototype.delete=remove;
       this.transaction.abort();
    }
    return request;
 };
});
await click("grade");
await page.waitForSelector("#retrySave");
assert.match(await text("exams"),/Ungraded photo/);
await page.reload();await finish();
assert.equal(await page.inputValue("#roll"),"B 001");
assert.equal(await page.evaluate(()=>records.length),0);
assert.ok(await page.isVisible("#queued"));
await click("grade");await checkScore("80 / 100");
assert.doesNotMatch(await text("exams"),/Ungraded photo/);
console.log("Interrupted grade preserved pending photo and identity");
const resumedStudio=page.frameLocator("#studioFrame");
const originalRecord=await page.evaluate(()=>vault.read("exams",active));
await page.locator("#workspaceHome").click();
await resumedStudio.locator("[data-view=home]").click();
const legacyCard=resumedStudio.locator('.exam-entry[data-source=classic]').filter({hasText:'Biology'});
await legacyCard.locator('[data-target=results]').click();
assert.match(await resumedStudio.locator('#legacyRecords').innerText(),/Asha Rao/);
assert.match(await resumedStudio.locator('#legacyRecords').innerText(),/80/);
await resumedStudio.locator('#legacyRecords button').first().click();await finish();
assert.equal(await text('score'),'80 / 100');
assert.deepEqual(await page.evaluate(()=>vault.read('exams',active)),originalRecord);
console.log('Unified library reopens original classic result with saved scores and storage unchanged');

assert.equal(await page.evaluate(()=>vault.read("settings",["queuedPhoto",active])),undefined);
assert.equal(await page.evaluate(()=>vault.read("settings",["queuedStudent",active])),undefined);
console.log("Ungraded student restored after restart, key scan preserved photo, queue cleared on grade");

await page.locator("#questions summary").first().click();
await page.locator("#questions input").first().check();
await page.waitForFunction(()=>draftState==="saved");
await decline(()=>click("next"),/unconfirmed/);
assert.ok(await page.locator("#questions input").first().isChecked());
await page.locator("#questions button").first().click();await checkScore("81 / 100");
const reload=async()=>{
 await page.reload();await finish();
 assert.equal(await text("storage"),"Saved on this device");
};
await ctx.close();
await launch();
console.log("Restarted browser with the same local profile");
assert.equal(await page.inputValue("#title"),"Biology");
assert.equal(await text("recordCount"),"1 graded");
assert.ok(await page.isDisabled("#key"));
await click("reopen");await checkScore("81 / 100");
assert.match(await text("studentName"),/Asha Rao .*B 001/);
await click("compare");
assert.ok(await page.isDisabled("#zoomOut"));
await click("zoomIn");await click("zoomIn");
await page.evaluate(()=>document.getElementById("photoPort").scrollTo(80,120));
const position=()=>page.evaluate(()=>[port.scrollLeft,port.scrollTop,plane.offsetWidth]);
const beforeToggle=await position();
assert.ok(beforeToggle[1]>0);
await click("togglePhoto");
assert.ok(await page.isVisible("#gradedLayer"));
assert.deepEqual(await position(),beforeToggle);
await click("fitPhoto");await click("closeViewer");
await page.waitForSelector("#photoPlane canvas",{state:"detached"});
await click("saveImage");await click("saveDetails");
await page.locator("#questions summary").first().click();
await page.locator("#questions button").nth(1).click();await checkScore("80 / 100");
await click("next");
assert.equal(await page.inputValue("#roll"),"");
await decline(()=>file("openStudent",demo+"/students/B.png"),/already graded as Asha Rao/);
assert.ok(await page.isHidden("#queued"));
assert.match(await text("message"),/Duplicate skipped/);
assert.equal(await text("recordCount"),"1 graded");
console.log("Pending work and duplicate image protection passed");
await file("openStudent",demo+"/students/C.png");
await decline(()=>click("discardQueue"),/Discard this ungraded/);
page.once("dialog",d=>d.accept());
await click("discardQueue");await finish();
await reload();
assert.ok(await page.isHidden("#queued"));
assert.equal(await text("recordCount"),"1 graded");
await file("openStudent",demo+"/students/C.png");
await decline(()=>click("reopen"),/ungraded photo/);
await visit("roll");await page.fill("#roll"," b001 ");
assert.ok(await page.isDisabled("#grade"));
assert.match(await text("match"),/Sheet 1/);
await visit("roll");await page.fill("#roll","B002");
await visit("name");await page.fill("#name","ASHA  RAO");
assert.match(await text("match"),/Same name/);
await click("grade");await checkScore("60 / 100");
await click("goResults");
assert.match(await text("stats"),/70.0%/);
await page.locator("#bands button").last().click();
assert.equal(await page.locator("#history option").count(),1);
assert.equal(await page.inputValue("#history"),"1");
await click("resetBand");
assert.equal(await page.locator("#history option").count(),2);
await click("goGrade");
await click("editStudent");
assert.ok(await page.isEnabled("#updateStudent"));
await visit("editRoll");await page.fill("#editRoll","B001");
assert.ok(await page.isDisabled("#updateStudent"));
await visit("editRoll");await page.fill("#editRoll","002");
await visit("editName");await page.fill("#editName","=Test");
await click("updateStudent");await finish();
await visit("findStudent");await page.fill("#findStudent","b001");
assert.equal(await page.locator("#history option").count(),1);
assert.equal(await page.inputValue("#history"),"1");
await visit("findStudent");await page.fill("#findStudent","unknown");
assert.ok(await page.isDisabled("#reopen"));
const sourceId=await page.inputValue("#exams");
const readConfig=()=>page.evaluate(()=>[...["key","points","penalty","ink"].map(id=>$(id).value),layout]);
const sourceConfig=await readConfig();
await click("reuseKey");await finish();
const copiedId=await page.inputValue("#exams");
assert.notEqual(copiedId,sourceId);
assert.equal(await page.inputValue("#title"),"Biology (copy)");
assert.deepEqual(await readConfig(),sourceConfig);
assert.ok(await page.isEnabled("#key"));
assert.ok(await page.locator("#records").evaluate(el=>el.hidden));
assert.equal(await page.inputValue("#name"),"");
assert.equal(await page.inputValue("#roll"),"");
assert.deepEqual(await page.evaluate(()=>[records.length,Object.keys(photoIds).length,draftSheets.size,queueState]),[0,0,0,"empty"]);
await visit("key");await page.fill("#key","? A");
await page.waitForFunction(()=>!$("reuseKey").disabled);
assert.ok(await page.locator("#reuseKey").evaluate(el=>el.hidden));
await visit("exams");await page.selectOption("#exams",sourceId);await finish();
assert.deepEqual(await readConfig(),sourceConfig);
assert.equal(await text("recordCount"),"2 graded");
await click("reuseKey");await finish();
assert.equal(await page.inputValue("#title"),"Biology (copy) 2");
page.once("dialog",d=>d.accept());
await click("clear");await finish();
await visit("exams");await page.selectOption("#exams",copiedId);await finish();
page.once("dialog",d=>d.accept());
await click("clear");await finish();
assert.equal(await page.inputValue("#exams"),sourceId);
assert.equal(await text("recordCount"),"2 graded");
console.log("Independent key reuse, unique copy names and student isolation passed");
await click("newExam");await finish();
await visit("key");await page.fill("#key","ABCDE");
await visit("penalty");await page.fill("#penalty","0.5");
await page.waitForFunction(()=>!document.querySelector("#newExam").disabled);
await reload();
assert.equal(await page.inputValue("#key"),"ABCDE");
assert.equal(await page.inputValue("#penalty"),"0.5");
await visit("exams");await page.selectOption("#exams",{label:"Biology (2)"});await finish();
assert.match(await text("history"),/=Test .*002/);
await visit("history");await page.selectOption("#history","1");
await click("reopen");await checkScore("80 / 100");
await click("saveImage");await click("saveDetails");
await click("export");
let saved=await page.evaluate(()=>exportsSaved);
assert.equal(saved["class-results"].split("\r\n").length,3);
assert.equal(saved["questions-1"].split("\r\n").length,101);
assert.ok(saved.image>20000);
assert.ok(saved["class-results"].includes("'=Test"));
assert.ok(saved["questions-1"].includes("Asha Rao"));
assert.ok(saved["class-results"].includes("B 001"));
await visit("findStudent");await page.fill("#findStudent","Asha");
await click("exportAnswers");await finish();
assert.match(await text("message"),/Saved 200 answers across 2 sheets/);
const combined=(await page.evaluate(()=>answersCSV.text())).split("\r\n");
assert.equal(combined.length,201);
assert.equal(combined[0],'"Sheet",'+saved["questions-1"].split("\r\n")[0]);
assert.equal(combined[1],'"1",'+saved["questions-1"].split("\r\n")[1]);
assert.ok(combined[200].startsWith('"2","100",'));
assert.ok(combined[200].endsWith('"\'=Test","002"'));
await visit("findStudent");await page.fill("#findStudent","");
console.log("Class answer export passed");
// Abort after the summary and image writes have both been queued.
assert.ok(await page.evaluate(async()=>{
 const original=IDBObjectStore.prototype.put;
 const before=await vault.read("exams",active);
 const sheet=await vault.read("sheets",[active,1]);
 const old=sheet.result.score;
 sheet.result.score=-123;
 IDBObjectStore.prototype.put=function(...args){
   const request=original.apply(this,args);
   if(this.name==="sheets") this.transaction.abort();
   return request;
 };
 let aborted=false;
 try {await vault.write({...before,records:[]},sheet);}
 catch {aborted=true;}
 finally {IDBObjectStore.prototype.put=original;}
 const after=await vault.read("exams",active);
 return aborted && after.records.length===2 &&
   (await vault.read("sheets",[active,1])).result.score===old;
}));
console.log("Interrupted grade transaction rolled back");
await visit("space");
if(!await page.locator("#space").evaluate(el=>el.open))await page.locator("#space summary").click();
await click("backup");await finish();
assert.match(await text("message"),/backup saved with 2/);
const baseline=await page.evaluate(()=>active);
// Reframe with valid checksums so failures exercise record and image validation.
await page.evaluate(async()=>{
 const source=backupBlob;
 window.restoreFixture=async variant=>{
    const stream=frameReader(source);
    const metadata=JSON.parse(decoder.decode(await stream.read()));
    delete metadata.exam.photoIds;
    metadata.exam.records=metadata.exam.records.map(row=>row.slice(0,11));
    window.parts=[];
    await writeFrame(encoder.encode(JSON.stringify(metadata)));
    for (const row of metadata.exam.records) {
        const sheet=JSON.parse(decoder.decode(await stream.read()));
        for(const q of sheet.result.rows) delete q.outline;
        if(row[0]===2 && variant==="answers") sheet.result.rows[0].selected=[999];
        if(row[0]===2 && variant==="overlay") sheet.feedback="data:image/jpeg;base64,AAAA";
        await writeFrame(encoder.encode(JSON.stringify(sheet)));
        const pixels=new Uint8Array(await stream.read());
        await writeFrame(row[0]===2 && variant==="image"?pixels.slice(0,32):pixels);
    }
    await restoreCopy(new Blob(parts));
 };
});
for (const variant of ["answers","image","overlay"]) {
 await page.evaluate(v=>restoreFixture(v),variant);
 assert.match(await text("message"),/Restore failed/);
 assert.equal(await page.evaluate(()=>active),baseline);
 assert.equal(await page.evaluate(async()=>(await vault.read("sheets")).length),2);
}
await page.evaluate(()=>restoreFixture("legacy"));
assert.match(await text("message"),/Restored a separate copy/);
await decline(()=>file("openStudent",demo+"/students/B.png"),/already graded/);
await visit("history");await page.selectOption("#history","1");await click("reopen");await checkScore("80 / 100");
assert.equal(await text("studentName"),"Sheet 1");
await page.locator("#row1 summary").click();
await page.locator("#row1").getByText("Inspect photo").click();
assert.ok(await page.isHidden("#rowMarker"));
await click("closeViewer");
page.once("dialog",d=>d.accept());
await click("clear");await finish();
await visit("exams");await page.selectOption("#exams",baseline);await finish();
console.log("Legacy OMR-1 recovery and damaged content checks passed");
await page.evaluate(async()=>{
 const bytes=new Uint8Array(await backupBlob.arrayBuffer());
 bytes[bytes.length-1]^=1;
 await restoreCopy(new Blob([bytes]));
});
assert.match(await text("message"),/Restore failed/);
assert.equal(await page.evaluate(()=>active),baseline);
assert.equal(await page.evaluate(async()=>(await vault.read("sheets")).length),2);
await page.evaluate(async()=>{
 const files=new DataTransfer();
 files.items.add(new File([backupBlob],"test.omr",{type:"application/octet-stream"}));
 $("backupFile").files=files.files;
 $("backupFile").dispatchEvent(new Event("change"));
});
await finish();
assert.match(await text("message"),/Restored a separate copy/);
assert.notEqual(await page.evaluate(()=>active),baseline);
await reload();
assert.equal(await page.inputValue("#title"),"Biology (restored)");
await decline(()=>file("openStudent",demo+"/students/B.png"),/already graded/);
await visit("history");await page.selectOption("#history","1");
await click("reopen");await checkScore("80 / 100");
assert.match(await text("studentName"),/Asha Rao/);
page.once("dialog",d=>d.accept());
await click("clear");await finish();
await visit("exams");await page.selectOption("#exams",baseline);await finish();
assert.equal(await page.evaluate(async()=>(await vault.read("sheets")).length),2);
await page.evaluate(async()=>{
 const id=crypto.randomUUID();
 await vault.stage(id);
 await vault.addSheet(id,await vault.read("sheets",[active,1]));
});
await reload();
assert.equal(await page.evaluate(async()=>(await vault.read("sheets")).length),2);
assert.equal(await page.evaluate(()=>active),baseline);
await click("reopen");await checkScore("60 / 100");
console.log("Backup, corruption rollback, interrupted import and separate restore passed");
assert.match(await audit(),/2 of 2 sheet records present/);
await click("next");await file("openStudent","samples/sheet1.jpg");await click("grade");await finish();
assert.ok(await page.locator("#diagnosis").isVisible());
assert.match(await text("readIssue"), /Detected grid order or size differs/);
assert.ok(await page.evaluate(()=>markers.length>0));
assert.ok(await page.locator("#report").isHidden());
await page.locator('#applyAreaCoordinates').evaluate(b=>b.closest('details').open=true);
await page.locator('#applyAreaCoordinates').press('Enter');
assert.deepEqual(await page.evaluate(()=>selection),await page.evaluate(()=>[0,0,current.width,current.height]));
assert.equal(await page.evaluate(()=>document.activeElement.id),'retryArea');
console.log('Classic keyboard area selection preserves the exact full-page rectangle');
page.on("dialog",d=>d.accept());await click("clear");await finish();
assert.equal(await page.inputValue("#key"),"ABCDE");
assert.equal(await page.evaluate(async()=>(await vault.read("sheets")).length),0);
await page.evaluate(()=>{
 const original=vault.write;
 vault.write=()=>{vault.write=original;return Promise.reject(new Error("Disk full"))};
});
await visit("title");await page.fill("#title","Retry");
await page.waitForSelector("#retrySave");
assert.equal(await text("storage"),"Unsaved changes");
await click("retrySave");await finish();
await reload();
assert.equal(await page.inputValue("#title"),"Retry");
await visit("key");await page.locator("#key").fill("BEADC");
await visit("penalty");await page.locator("#penalty").fill("0.25");
await file("openStudent","samples/sheet2.jpg");await click("grade");await checkScore("2.5 / 5");

await click("next");
await click("scanStudent");
await page.getByText("Use photo",{exact:true}).waitFor();
assert.equal(await page.evaluate(()=>window.useRear),"environment");
assert.equal(await page.evaluate(()=>window.stops),1);
await page.getByText("Use photo",{exact:true}).click();
await click("grade");await checkScore("2.5 / 5");
for(const name of ["panels","borderless-angle","borderless-contours","faint-panels","faint-borderless","missing-first-mark","inset-panel"]){
    await click("clear");await finish();
    const panels=JSON.parse(fs.readFileSync(demo+"/"+name+".json","utf8"));
    await visit("key");await page.fill("#key",panels.key);
    await file("openStudent",demo+"/"+name+".png");
    await click("grade");await finish();
    assert.deepEqual(await page.evaluate(()=>result?.rows.map(q=>q.count)),panels.counts);
    assert.deepEqual(await page.evaluate(()=>result?.rows.map(q=>q.selected)),panels.answers);
    console.log(name+" matched every option count and answer");
}
await click("clear");await finish();
await file("openKey",demo+"/unframed-key.png");
await file("openStudent",demo+"/unframed-student.png");
await click("grade");await checkScore("58 / 60");
assert.deepEqual(await page.evaluate(()=>result.grids),[30,30]);
assert.deepEqual(await page.evaluate(()=>result.rows.map(q=>q.count)),Array.from({length:60},(_,i)=>2+i%4));
assert.deepEqual(await page.evaluate(()=>result.rows[11].detected),[]);
assert.deepEqual(await page.evaluate(()=>result.rows[36].detected),[0,1]);
console.log("Borderless teacher and student sheets matched with mixed choices");
for(const q of [5,30,60,150,200]){
 await click("clear");await finish();
 await file("openKey",demo+"/exam"+q+".png");
 await file("openStudent",demo+"/exam"+q+".png");await click("grade");
 await checkScore(q+" / "+q);
 if (q===5) {
    for (const n of [1,2,3]) {
        await page.locator("#row"+n+" summary").click();
        await page.locator("#row"+n+" input:checked").uncheck();
    }
    assert.match(await text("draftCount"),/3 unconfirmed/);
    await page.waitForFunction(()=>draftState==="saved");
    await ctx.close();await launch();
    page.on("dialog",d=>d.accept());
    assert.match(await text("draftNotice"),/unconfirmed edits: 1/);
    assert.match(await text("exams"),/1 draft/);
    await click("pendingOnly");
    assert.match(await text("history"),/Draft/);
    await click("reopen");await checkScore("5 / 5");
    assert.match(await text("draftCount"),/3 unconfirmed/);
    await click("saveDetails");
    assert.ok(!(await page.evaluate(()=>exportsSaved["questions-1"])).includes('"true"'));
    assert.equal(await page.evaluate(()=>Object.keys(result.saved).length),0);
    await click("flagOnly");
    assert.equal(await page.locator("#questions details").count(),0);
    await click("reviewDraft");
    assert.equal(await page.inputValue("#jumpNumber"),"1");
    await page.waitForSelector("#row1 input");
    assert.equal(await page.locator("#row1 input:checked").count(),0);
    await page.locator("#row1 button").first().click();await checkScore("4 / 5");
    assert.match(await text("draftCount"),/2 unconfirmed/);
    await reload();await click("reopen");await checkScore("4 / 5");
    assert.match(await text("draftCount"),/2 unconfirmed/);
    assert.match(await page.locator("#row2 summary").innerText(),/Unconfirmed/);
    await click("applyDrafts");await checkScore("2 / 5");
    assert.ok(await page.isHidden("#drafts"));
    await reload();await click("reopen");await checkScore("2 / 5");
    assert.deepEqual(await page.evaluate(()=>result.saved),{"1":[],"2":[],"3":[]});
    await page.locator("#row1 summary").click();
    await page.evaluate(()=>{
        const original=vault.saveDraft;
        vault.saveDraft=()=>{vault.saveDraft=original;return Promise.reject(Error("Disk full"))};
    });
    await page.locator("#row1 input").first().check();
    await page.waitForSelector("#retryDraft");
    await click("retryDraft");
    await page.waitForFunction(()=>draftState==="saved");
    await click("discardDrafts");
    await page.waitForFunction(()=>draftState==="saved");
    await reload();
    assert.ok(await page.isHidden("#draftNotice"));
    assert.doesNotMatch(await text("exams"),/draft/);
    await click("reopen");await checkScore("2 / 5");
    assert.ok(await page.isHidden("#drafts"));
    assert.equal(await text("score"),"2 / 5");
    console.log("Multiple drafts, filtering, partial confirmation and bulk save passed");
 }
 if (q===200) {
    await visit("jumpNumber");await page.fill("#jumpNumber","201");await click("jump");
    assert.match(await text("reviewStatus"),/1 to 200/);
    await visit("jumpNumber");await page.fill("#jumpNumber","199");await click("jump");
    await page.waitForSelector("#row199 input");
    await page.locator("#row199").getByText("Inspect photo").click();
    assert.match(await text("viewLabel"),/Q199/);
    const inside=await page.evaluate(()=>{
        const p=port.getBoundingClientRect(), r=$("rowBorder").getBoundingClientRect();
        return r.left>=p.left && r.right<=p.right && r.top>=p.top && r.bottom<=p.bottom && r.width>100;
    });
    assert.ok(inside);
    await click("togglePhoto");await click("closeViewer");
    console.log("Photo focus on Q199 and aligned comparison passed");
    await page.locator("#row199 button").first().click();await finish();
    await page.waitForSelector("#row199[open] input");
 }
 if (q===30) {
    await click("next");await file("openStudent",demo+"/flagged.png");
    await click("grade");await finish();
    await click("pendingOnly");
    assert.equal(await page.locator("#history option").count(),1);
    assert.equal(await page.inputValue("#history"),"2");
    await analyze();
    assert.equal(await text("analysisStatus"),"30 questions across 2 sheets.");
    assert.match(await page.locator("#items summary").first().innerText(),/^Q4 .*50%/);
    await visit("itemOrder");await page.selectOption("#itemOrder","number");
    assert.match(await page.locator("#items summary").first().innerText(),/^Q1 /);
    await visit("itemOrder");await page.selectOption("#itemOrder","flags");
    assert.match(await page.locator("#items summary").nth(1).innerText(),/^Q27 /);
    await click("saveAnalysis");
    const reportCSV=await page.evaluate(()=>exportsSaved["question-analysis"].split("\r\n"));
    assert.equal(reportCSV.length,31);
    assert.equal(reportCSV[4],'"4","E","2","50","1","0","1","0","1","0","0","0","0","0","1",""');
    assert.equal(reportCSV[27],'"27","C","2","50","1","0","0","1","1","0","0","0","1","","",""');
    await click("jumpFlag");
    assert.equal(await page.inputValue("#jumpNumber"),"4");
    await click("jumpFlag");
    assert.equal(await page.inputValue("#jumpNumber"),"27");
    await click("jumpFlag");
    assert.equal(await page.inputValue("#jumpNumber"),"4");
    await click("flagOnly");
    assert.equal(await page.locator("#questions details").count(),2);
    await page.locator("#row4 button").first().click();await finish();
    await page.waitForSelector("#row27[open] input");
    await page.locator("#row27 button").first().click();await finish();
    await click("exportAnswers");await finish();
    const corrected=await page.evaluate(()=>answersCSV.text());
    assert.ok(corrected.includes('"2","4","5",') && corrected.includes('"true"'));
    assert.ok(await page.isHidden("#itemReport"));
    await analyze();
    assert.equal(await page.evaluate(()=>itemStats[3].confirmed),1);
    assert.equal(await page.evaluate(()=>itemStats[26].flags),0);
    console.log("Mixed-option class analysis, CSV and recalculation passed");
    assert.ok(await page.isDisabled("#jumpFlag"));
    assert.ok(await page.isDisabled("#reopen"));
    await visit("jumpNumber");await page.fill("#jumpNumber","4");await click("jump");
    assert.equal(await page.isChecked("#flagOnly"),false);
    await page.locator("#row4 button").nth(1).click();await finish();
    assert.ok(await page.isEnabled("#reopen"));
    console.log("Review navigation and class filter passed");
 }
}
// Pre-identity rows and a large synthetic class index, without copying photos.
await page.evaluate(async()=>{
 const legacy=records[0].slice(0,11);
 const exam=library.get(active);
 const rows=Array.from({length:1000},(_,i)=>i===0?legacy:
     [i+1,...legacy.slice(1),"Student "+(i+1),"R"+(i+1)]);
 await vault.write({...exam,records:rows});
});
await reload();
assert.equal(await text("recordCount"),"1000 graded");
await page.evaluate(async()=>{
 const checking=checkSheets();
 resetAudit();
 await checking;
});
assert.ok(await page.isHidden("#auditResult"));
const report=await audit();
assert.match(report,/1 of 1000 sheet records present/);
assert.ok(report.includes("(999): 2, 3, 4"));
await click("exportAnswers");await finish();
assert.match(await text("message"),/Answer export incomplete/);
await analyze();
assert.match(await text("analysisStatus"),/Cannot combine sheet 2/);
assert.ok(await page.isHidden("#itemReport"));
console.log("Storage checks passed");
await visit("findStudent");await page.fill("#findStudent","r1000");
assert.equal(await page.inputValue("#history"),"1000");
await visit("roll");await page.fill("#roll","R 1000");
assert.match(await text("match"),/Sheet 1000/);
await visit("findStudent");await page.fill("#findStudent","");
await visit("history");await page.selectOption("#history","1");await click("reopen");await finish();
assert.equal(await text("studentName"),"Sheet 1");
await click("editStudent");await visit("editName");await page.fill("#editName","Legacy");await click("updateStudent");await finish();
await reload();
assert.match(await text("history"),/Legacy/);
console.log("Legacy result and 1000 summary rows verified");
assert.deepEqual(remote,[]);console.log("No external requests");
 } finally {await ctx?.close()}
})()
