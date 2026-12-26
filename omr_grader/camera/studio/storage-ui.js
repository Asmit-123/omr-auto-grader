const studioStore=new StudioStore();
let storageReady=false,storageSaving=false,scanGeneration=0,scanSaveTimer,scanSaving=null,scanState="idle",scanChanges=0,scanIndex=[],transferPreview=null,preparedTransfer=null,lastReceipt=null;
const nativeDestinations=new Map();
const storageChannel=typeof BroadcastChannel!=="undefined"?new BroadcastChannel("omr.studio.storage"):null;
function storageStatus(text,error=false){$("saveState").textContent=text;$("saveState").className=error?"error":"";}
function notifyRevision(){
  try{localStorage.setItem(storageKey,JSON.stringify({storage:"indexeddb",revision:lastHash}));}catch{}
  storageChannel?.postMessage(lastHash);
}
async function refreshScanIndex(){const next=await studioStore.scanIndex();if(raw&&exam){const known=scanIndex.find(x=>x.examId===exam.id);scanIndex=next.filter(x=>x.examId!==exam.id);if(known)scanIndex.push(known);}else scanIndex=next;if(!$("home").hidden)renderWorkspace();}
function scanStatus(text){$("scanSaveState").textContent=text;$("retryScanSave").hidden=scanState!=="error";}
function cancelScanSave(){scanGeneration++;clearTimeout(scanSaveTimer);scanState="idle";}
function saveScanSoon(){
  if(!storageReady||!raw||!db.exams.some(x=>x.id===exam.id))return;
  scanChanges++;scanState="pending";scanStatus("Saving scan progress…");clearTimeout(scanSaveTimer);
  scanSaveTimer=setTimeout(()=>flushScan().catch(()=>{}),250);
}
async function canvasBlob(c){return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error("Photo could not be saved.")),"image/png"));}
async function flushScan(){
  clearTimeout(scanSaveTimer);
  if(scanSaving){await scanSaving;if(scanState==="pending")return flushScan();return;}
  if(!raw||!storageReady)return;
  if(busy){saveScanSoon();return;}
  const generation=scanGeneration,changes=scanChanges,id=exam.id,revision=lastHash,expectedScan=scanIndex.find(x=>x.examId===id)?.revision||0,image=raw;
  scanSaving=(async()=>{
    try{
      const rawBlob=await canvasBlob(image);let alignedBlob=null;
      if(aligned&&readout){const c=canvas(aligned.width,aligned.height);c.getContext("2d").drawImage(aligned,0,0);alignedBlob=await canvasBlob(c);c.width=0;}
      if(generation!==scanGeneration)return;
      const state=readout?JSON.parse(JSON.stringify({...readout,pending:[...readout.pending]})):null;
      const saved={examId:id,updated:Date.now(),rules:StudioTransfer.fingerprint(exam),raw:rawBlob,aligned:alignedBlob,
        readout:state,manual:manual.map(p=>p.slice()),queue:queue.slice(),student:val("student"),roll:val("roll"),set:val("set")};
      await studioStore.saveScan(saved,revision,expectedScan);
      scanIndex=[...scanIndex.filter(x=>x.examId!==id),{examId:id,updated:saved.updated,revision:expectedScan+1}];
      if(generation!==scanGeneration)return;
      if(changes!==scanChanges){scanState="pending";scanSaveTimer=setTimeout(()=>flushScan().catch(()=>{}),250);return;}
      scanState="saved";scanStatus("Scan progress saved on this device. Verify identity again after resuming.");await refreshScanIndex();
    }catch(error){if(generation===scanGeneration){scanState="error";scanStatus("Scan progress was not saved. Retry before leaving. "+error.message);}throw error;}
  })();
  try{await scanSaving;}finally{scanSaving=null;}
}
function canLeaveScan(){requireThat(!raw||scanState==="saved","Wait for scan progress to save, or use Retry scan save before leaving.");}
async function resumeScan(id){
  if(!leaveWorkspaceExam())return;
  const selected=db.exams.find(x=>x.id===id),saved=await studioStore.scan(id);
  requireThat(selected&&(saved?.raw instanceof Blob||saved?.queue?.length),"Saved scan unavailable. Import a backup or select another photo.");
  await refreshScanIndex();scanIndex=[...scanIndex.filter(x=>x.examId!==id),{examId:id,updated:saved.updated,revision:saved.revision||0}];loadExam(selected);if(!saved.raw){queue=saved.queue.slice();view("scan");await nextPhoto();return;}const image=await createImageBitmap(saved.raw);raw=canvas(image.width,image.height);raw.getContext("2d").drawImage(image,0,0);image.close();
  queue=saved.queue||[];manual=saved.manual||[];showRaw();$("student").value=saved.student||"";$("roll").value=saved.roll||"";
  if(saved.set&&exam.keys[saved.set])$("set").value=saved.set;
  view("scan");
  if(saved.rules===StudioTransfer.fingerprint(exam)&&saved.readout&&saved.aligned){
    try{
      const r=saved.readout,n=exam.keys.A.length;
      requireThat(r.rows.length===n&&r.pending.every(i=>Number.isInteger(i)&&i>=0&&i<n),"Invalid saved review.");
      validate({...exam,results:[{name:"",roll:"resume-"+uid(),set:val("set"),counts:r.counts,picks:r.picks,detected:r.rows.map(q=>q.picks)}]});
      requireThat(r.rows.every((q,i)=>q.count===r.counts[i]&&q.centres?.length===q.count),"Invalid saved geometry.");
      aligned=await createImageBitmap(saved.aligned);readout={...r,pending:new Set(r.pending)};$("review").hidden=false;$("notice").textContent="Resumed local review. Check the page, set and identity again.";renderPicks();
    }catch{readout=null;$("review").hidden=true;say("Photo restored. Read the grid again before saving.",true);}
  }else say("Photo restored. Read the grid again before saving.");
  $("verified").checked=false;scanState="saved";scanStatus("Resumed scan. Identity verification must be repeated.");
}
async function refreshStorageInfo(){
  const items=await studioStore.logs();
  $("transferHistory").replaceChildren(...items.sort((a,b)=>b.time-a.time).slice(0,30).map(x=>el("p",new Date(x.time).toLocaleString()+" · "+x.direction+" · "+x.status+" · "+x.id)));
  try{const {usage,quota}=await navigator.storage.estimate();$("quotaInfo").textContent="This origin uses about "+Math.round(usage/1048576)+" MB of "+Math.round(quota/1048576)+" MB. "+(await navigator.storage.persisted()?"Persistent storage is granted.":"Keep an exported backup; browser data can be evicted.");}catch{$("quotaInfo").textContent="Storage quota is unavailable. Keep an exported backup.";}
}
async function blobURL(blob){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error("Cannot read the saved photo."));r.readAsDataURL(blob);});}
async function transferPNG(source){
  requireThat(typeof source==="string"&&/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(source),"Transfer photo must be a PNG.");
  const text=atob(source.split(",")[1]),bytes=Uint8Array.from(text,c=>c.charCodeAt(0));
  requireThat(bytes.length>=24&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v),"Invalid transfer image.");
  const view=new DataView(bytes.buffer),w=view.getUint32(16),h=view.getUint32(20);requireThat(w>0&&h>0&&w<=2200&&h<=2200,"Transfer image dimensions exceed the working-photo limit.");
  const blob=new Blob([bytes],{type:"image/png"}),image=await createImageBitmap(blob);image.close();return blob;
}
async function decodeTransferScans(payload){
  if(payload.scans==null)return [];
  requireThat(Array.isArray(payload.scans)&&payload.scans.length<=payload.exams.length&&new Set(payload.scans.map(x=>x.examId)).size===payload.scans.length,"Invalid transferred scan list.");
  const scans=[];for(const scan of payload.scans){
    requireThat(payload.exams.some(x=>x.id===scan.examId)&&Array.isArray(scan.queue)&&Array.isArray(scan.manual)&&scan.manual.length<=4&&scan.manual.every(p=>Array.isArray(p)&&p.length===2&&p.every(n=>Number.isFinite(n)&&n>=0&&n<=1))&&typeof scan.student==="string"&&typeof scan.roll==="string"&&typeof scan.set==="string","Invalid transferred scan settings.");
    const raw=scan.raw?await transferPNG(scan.raw):null,queue=[];for(const [i,source] of scan.queue.entries())queue.push(new File([await transferPNG(source)],"queued-"+i+".png",{type:"image/png"}));
    requireThat(raw||queue.length,"Transferred scan has no photo.");scans.push({...scan,raw,queue});
  }return scans;
}
async function prepareTransfer(){
  requireThat(!dirty&&!busy&&!storageSaving,"Save edits and finish reading first.");
  const library=structuredClone($("incremental").checked?{...db,active:exam.id,exams:[exam]}:db);
  if($("transferPhotos").checked){library.scans=[];for(const x of library.exams){const scan=await studioStore.scan(x.id);if(scan){
    const queued=[];for(const file of scan.queue||[]){const image=await fileImage(file),scale=Math.min(1,2200/Math.max(image.width,image.height)),c=canvas(Math.round(image.width*scale),Math.round(image.height*scale));c.getContext("2d").drawImage(image,0,0,c.width,c.height);queued.push(await blobURL(await canvasBlob(c)));c.width=0;}
    library.scans.push({examId:x.id,raw:scan.raw?await blobURL(scan.raw):null,queue:queued,student:scan.student||"",roll:scan.roll||"",set:scan.set||"A",manual:scan.manual||[]});
  }}}
  preparedTransfer=await StudioTransfer.pack(library,"OMR workspace");
  const document=new Blob([JSON.stringify(preparedTransfer)],{type:"application/json"});requireThat(document.size<=64*1048576,"Transfer exceeds 64 MB. Select one exam or leave photos out.");
  await studioStore.log({id:preparedTransfer.id,direction:"Outgoing",status:"Prepared; awaiting receipt",checksum:preparedTransfer.checksum,examIds:preparedTransfer.payload.exams.map(x=>x.id),time:Date.now()});
  await download("OMR-transfer.json",document);
  $("transferStatus").textContent="Transfer file prepared. Import it on the other device, then bring its receipt back here to confirm what was accepted.";
  $("shareTransfer").hidden=!(navigator.canShare&&navigator.canShare({files:[new File([JSON.stringify(preparedTransfer)],"OMR-transfer.json",{type:"application/json"})]}));
  await refreshStorageInfo();
}
async function previewTransfer(file){
  requireThat(!dirty&&!raw&&!busy,"Finish or leave the open scan and save exam edits before importing.");
  requireThat(file&&file.size<=64*1048576,"Choose a transfer below 64 MB. Export one exam at a time for larger libraries.");
  const envelope=JSON.parse(await file.text()),incoming=await StudioTransfer.unpack(envelope);
  const previous=(await studioStore.logs()).find(x=>x.id==="received:"+envelope.id);
  if(previous){requireThat(previous.receipt?.payload.transferChecksum===envelope.checksum,"Transfer ID conflicts with an earlier import.");lastReceipt=previous.receipt;$("receiptDownload").hidden=false;$("transferStatus").textContent="Already imported. No data changed; the existing receipt is ready.";return;}
  const plans=StudioTransfer.plan(db,incoming,validate,norm),scans=await decodeTransferScans(incoming);
  for(const scan of scans)if(await studioStore.scan(scan.examId)){const p=plans.find(p=>p.id===scan.examId);p.conflicts.push("An unfinished local scan already exists");p.status="conflict";}
  transferPreview={envelope,plans,scans,revision:lastHash,choices:{}};
  $("transferRows").replaceChildren(...plans.map(p=>{
    const card=el("div","");card.className="exam-entry";
    card.append(el("h3",p.source.name),el("p",p.status+" · "+p.source.results.length+" incoming results · "+p.added+" additions"));
    if(p.conflicts.length){card.append(el("p",p.conflicts.join("; ")));const label=el("label","Resolve this exam"),select=el("select","");select.dataset.conflict=p.id;
      select.append(new Option("Choose a resolution",""),new Option("Keep this device; skip incoming exam","skip"),new Option("Import as a separate exam; print new QR forms","copy"));select.onchange=()=>transferPreview.choices[p.id]=select.value;label.append(select);card.append(label);}
    return card;
  }));
  $("transferPreview").hidden=false;$("receiptDownload").hidden=true;
  $("transferStatus").textContent="Preview only. No keys, responses or results have changed.";
}
async function applyTransfer(){
  requireThat(transferPreview&&transferPreview.revision===lastHash,"The library changed. Preview the file again.");
  requireThat(!dirty&&!raw&&!busy,"Finish active work before importing.");
  const {envelope,plans,choices,scans}=transferPreview,result=StudioTransfer.apply(db,plans,choices,validate,uid);
  if(!confirm("Import this preview without replacing conflicting local records? Separate copies need new QR forms."))return;
  const receipt=await StudioTransfer.receipt(envelope,result.outcomes);
  requireThat(transferPreview.revision===lastHash,"The library changed. Preview the file again.");
  const incomingScans=scans.flatMap(scan=>{const outcome=result.outcomes.find(x=>x.examId===scan.examId);if(!outcome||outcome.status==="skipped")return [];const x=result.library.exams.find(e=>e.id===outcome.importedId);return [{...scan,examId:x.id,rules:StudioTransfer.fingerprint(x),updated:Date.now(),readout:null,aligned:null}];});
  await persist(result.library,true,{scans:incomingScans,transfer:{id:"received:"+envelope.id,direction:"Incoming",status:"Imported; receipt ready",time:Date.now(),receipt}});
  lastReceipt=receipt;if(recovering){location.reload();return;}loadExam(db.exams.find(x=>x.id===exam?.id)||db.exams[0]);$("transferPreview").hidden=true;transferPreview=null;
  $("receiptDownload").hidden=false;$("transferStatus").textContent="Imported without changing conflicting local records. Export the receipt and return it to the sending device.";await refreshStorageInfo();
}
async function importReceipt(file){
  requireThat(file&&file.size<=1048576,"Choose a receipt below 1 MB.");const receipt=JSON.parse(await file.text());
  const logs=await studioStore.logs(),log=logs.find(x=>x.id===receipt?.payload?.transferId&&x.direction==="Outgoing");
  const result=await StudioTransfer.checkReceipt(receipt,log);
  await studioStore.log({...log,status:"Receipt imported: "+result.outcomes.filter(x=>x.status!=="skipped").length+" exams accepted; "+result.outcomes.filter(x=>x.status==="skipped").length+" skipped",receipt});
  $("transferStatus").textContent="Matching receipt recorded. Check accepted and skipped exams in transfer history.";await refreshStorageInfo();
}
function initStorageUI(){
  click("retryScanSave",()=>flushScan());
  click("persistStorage",async()=>{requireThat(navigator.storage?.persist,"Persistent storage is unavailable in this browser. Keep exported backups.");const granted=await navigator.storage.persist();say(granted?"Persistent local storage granted. Keep separate backups.":"Persistence was not granted. Export important work regularly.");await refreshStorageInfo();});
  click("transferExport",prepareTransfer);$("transferFile").onchange=wrap(async()=>{const input=$("transferFile"),file=input.files[0];input.value="";transferPreview=null;$("transferPreview").hidden=true;await previewTransfer(file);});
  click("transferApply",applyTransfer);click("transferCancel",()=>{transferPreview=null;$("transferPreview").hidden=true;});
  click("receiptDownload",async()=>{let receipt=lastReceipt;if(!receipt)receipt=(await studioStore.logs()).filter(x=>x.receipt&&x.direction==="Incoming").sort((a,b)=>b.time-a.time)[0]?.receipt;requireThat(receipt,"No received transfer receipt is available.");await download("OMR-receipt.json",new Blob([JSON.stringify(receipt)],{type:"application/json"}));});
  $("receiptFile").onchange=wrap(async()=>{const input=$("receiptFile"),file=input.files[0];input.value="";await importReceipt(file);});
  click("shareTransfer",async()=>{requireThat(preparedTransfer,"Prepare a transfer first.");await navigator.share({files:[new File([JSON.stringify(preparedTransfer)],"OMR-transfer.json",{type:"application/json"})]});say("Share requested. Import the receiving device’s receipt to confirm acceptance.");});
  window.addEventListener("beforeunload",e=>{if(dirty||storageSaving||scanState==="pending"||scanState==="error"){e.preventDefault();e.returnValue="";}});
}

let engineAvailable=!(new URLSearchParams(location.search).has("android")||window.studioOffline),engineWaiters=[];
function waitForEngine(){
  if(engineAvailable)return Promise.resolve();
  return new Promise((resolve,reject)=>{const ticket={resolve,reject};ticket.timer=setTimeout(()=>{engineWaiters=engineWaiters.filter(x=>x!==ticket);reject(Error("Offline engine is not ready. Restart it and try again."));},120000);engineWaiters.push(ticket);});
}
function engineReadiness(state){
  engineAvailable=state==="ready";
  if(state==="ready"||state==="failed"){const tickets=engineWaiters;engineWaiters=[];for(const ticket of tickets){clearTimeout(ticket.timer);if(engineAvailable)ticket.resolve();else ticket.reject(Error("Offline engine stopped. Restart it before reading."));}}
}
