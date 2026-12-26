"use strict";
// Keep the class index small. Only fetch a full-resolution sheet on review.
const vault = (() => {
    let db;
    function open() {
        return new Promise((resolve,reject)=>{
            const req=indexedDB.open("omr-grader",1);
            req.onupgradeneeded=()=>{
                for (const name of ["exams","sheets","settings"]) req.result.createObjectStore(name);
            };
            req.onerror=()=>reject(req.error);
            req.onblocked=()=>reject(Error("Database busy"));
            req.onsuccess=()=>{
                db=req.result;
                db.onversionchange=()=>db.close();
                resolve();
            };
        });
    }
    function transaction(names,mode,run) {
        return new Promise((resolve,reject)=>{
            const tx=db.transaction(names,mode,{durability:"strict"});
            let request;
            tx.oncomplete=()=>resolve(request?.result);
            tx.onabort=()=>reject(tx.error || Error("Save interrupted"));
            try { request=run(...names.map(n=>tx.objectStore(n))); }
            catch(e) { tx.abort(); reject(e); }
        });
    }
    const read=(store,key)=>transaction([store],"readonly",s=>key===undefined?s.getAll():s.get(key));
    // Draft keys are separate from all exported exam and result objects.
    const draftRange=id=>IDBKeyRange.bound(["draft",id,0],["draft",id,Infinity]);
    function putDraft(settings,id,number,edits) {
        const key=["draft",id,number];
        if (edits.size) settings.put(edits,key);
        else settings.delete(key);
    }
    const saveDraft=(id,number,edits)=>transaction(["settings"],"readwrite",
        settings=>putDraft(settings,id,number,edits));
    // Fetch keys only. Listing unfinished exams must not load their photos.
    const workKeys=()=>transaction(["settings"],"readonly",settings=>settings.getAllKeys());
    function clearQueue(store,id) {
        store.delete(["queuedPhoto",id]);
        store.delete(["queuedStudent",id]);
    }
    const saveQueue=(id,student,image)=>transaction(["settings"],"readwrite",store=>{
        if (!student) return clearQueue(store,id);
        if (image) store.put(image,["queuedPhoto",id]);
        store.put(student,["queuedStudent",id]);
    });
    function write(exam,sheet,remove,remaining,finishQueue=false) {
        return transaction(["exams","sheets","settings"],"readwrite",(exams,sheets,settings)=>{
            if (remove) {
                exams.delete(remove);
                clearQueue(settings,remove);
                settings.delete(draftRange(remove));
                sheets.delete(IDBKeyRange.bound([remove,0],[remove,Infinity]));
            }
            exams.put(exam,exam.id);
            settings.put(exam.id,"active");
            if (sheet) {
                sheets.put(sheet,[exam.id,sheet.result.id]);
                if (finishQueue) clearQueue(settings,exam.id);
                if (remaining) putDraft(settings,exam.id,sheet.result.id,remaining);
            }
        });
    }
    // Staged sheets are invisible until the exam and active pointer commit together.
    const stage=id=>transaction(["settings"],"readwrite",s=>s.add(id,"importing"));
    const addSheet=(id,sheet)=>transaction(["sheets"],"readwrite",s=>s.add(sheet,[id,sheet.result.id]));
    const publish=exam=>transaction(["exams","settings"],"readwrite",(exams,settings)=>{
        exams.add(exam,exam.id);
        settings.put(exam.id,"active");
        settings.delete("importing");
    });
    async function discard() {
        const id=await read("settings","importing");
        if (!id) return;
        await transaction(["sheets","settings"],"readwrite",(sheets,settings)=>{
            sheets.delete(IDBKeyRange.bound([id,0],[id,Infinity]));
            settings.delete("importing");
        });
    }
    return {open,read,write,saveQueue,saveDraft,workKeys,stage,addSheet,publish,discard};
})();

const fields=["title","key","points","penalty","ink"];
const library=new Map();
let active, revision=0, failedSave=false, photoIds={};
function uniqueExamTitle(name,suffix="") {
    const existing=new Set(Array.from(library.values(),exam=>normalizeName(exam.title)));
    const base=name.trim() || "Exam";
    for (let n=1;;n++) {
        const tail=suffix+(n===1?"":" "+n);
        // The input limit counts UTF-16 units. Keep supplementary characters intact.
        let prefix=base.slice(0,72-tail.length);
        if (/[\uD800-\uDBFF]$/.test(prefix)) prefix=prefix.slice(0,-1);
        const candidate=prefix.trimEnd()+tail;
        if (!existing.has(normalizeName(candidate))) return candidate;
    }
}
function emptyExam() {
    return {id:crypto.randomUUID(),title:uniqueExamTitle("Exam "+(library.size+1)),key:"",points:"1",
        penalty:"0",ink:"145",layout:null,records:[],updated:Date.now()};
}
async function reuseKey() {
    const source=library.get(active);
    if (!source.key.trim() || source.key.includes("?")) return;
    // Copy only the grading configuration. Student records stay with the source exam.
    const copy=emptyExam();
    copy.title=uniqueExamTitle(source.title," (copy)");
    for (const field of ["key","points","penalty","ink"]) copy[field]=source[field];
    if (source.layout) copy.layout={counts:source.layout.counts.slice(),grids:source.layout.grids.slice()};
    await switchExam(copy);
    if (active===copy.id) {
        $("title").focus();
        $("title").select();
        message("New class created with the same answer key and settings. Enter a class name and verify the key.");
    }
}
const queuedExams=new Set(), examDrafts=new Map();
function caption(exam) {
    const count=examDrafts.get(exam.id)?.size || 0;
    return (exam.title.trim() || "Untitled")+" ("+exam.records.length+")"+
        (queuedExams.has(exam.id)?" | Ungraded photo":"")+
        (count?" | "+count+(count===1?" draft":" drafts"):"");
}
function refreshCaption(id) {
    const option=Array.from($("exams").options).find(o=>o.value===id);
    if (option && library.has(id)) option.text=caption(library.get(id));
}
function markQueued(id,present) {
    if (present) queuedExams.add(id);
    else queuedExams.delete(id);
    refreshCaption(id);
}
function savedStatus(text,error=false) {
    $("storage").textContent=text;
    $("storage").classList.toggle("error",error);
}
function refreshList() {
    $("reuseKey").hidden=!$("key").value.trim() || $("key").value.includes("?");
    resetAnalysis();
    resetAudit();
    refreshUsage();
    $("exams").replaceChildren();
    for (const exam of library.values()) $("exams").add(new Option(caption(exam),exam.id));
    $("exams").value=active;
    showStudents();
    $("records").hidden=!records.length;
    $("recordCount").textContent=records.length+" graded";
}
let draftSheets=new Set();
let draftRevision=0, draftState="saved";
function showDraftStatus() {
    $("draftState").textContent=draftState==="saving"?"Saving edits...":
        draftState==="error"?"Draft save failed. Retry before leaving.":
        drafts.size?"Draft saved on this device":"";
    $("retryDraft").hidden=draftState!=="error";
}
function markDraft(id,present) {
    if (draftSheets.has(id)===present) return;
    if (present) draftSheets.add(id);
    else draftSheets.delete(id);
    refreshCaption(active);
    const selected=$("history").value;
    showStudents();
    if (Array.from($("history").options).some(o=>o.value===selected)) $("history").value=selected;
}
async function saveEdits() {
    const revision=++draftRevision;
    const id=result.id, edits=new Map(drafts);
    draftState="saving";
    showDraftStatus();
    try {
        await vault.saveDraft(active,id,edits);
        if (revision!==draftRevision) return;
        markDraft(id,edits.size>0);
        draftState="saved";
    } catch {
        if (revision!==draftRevision) return;
        draftState="error";
    }
    showDraftStatus();
}
async function showExam(exam) {
    scoreBand=null;
    active=exam.id;
    ++draftRevision;
    if (!examDrafts.has(active)) examDrafts.set(active,new Set());
    draftSheets=examDrafts.get(active);
    photoIds={...exam.photoIds};
    resetStudent();
    invalidate();
    for (const id of fields) $(id).value=exam[id];
    $("level").textContent=exam.ink;
    layout=exam.layout;
    showLayout();
    keyCount();
    records.splice(0,records.length,...exam.records);
    lockExam(!!records.length);
    $("exam").open=!records.length;
    refreshList();
    await resumeQueue();
    navigate(current ? "Grade" : "Home");
}
function showLayout() {
    $("layout").hidden=!layout;
    if (layout) $("layoutText").textContent="Reference locked | "+layout.grids.join(" + ")+" questions. Student rows must match.";
}
async function persist(withPhoto=false) {
    const version=++revision;
    const exam={id:active,layout,photoIds:{...photoIds},records:records.slice(),updated:Date.now()};
    for (const id of fields) exam[id]=$(id).value;
    savedStatus("Saving on device...");
    if (withPhoto) busy(true);
    for (const id of ["exams","newExam","reuseKey","clear","backup","restore","exportAnswers"]) $(id).disabled=true;
    try {
        let sheet;
        if (withPhoto) {
            // Lossless working image keeps the same pixels for subsequent corrections.
            const image=await new Promise(resolve=>current.toBlob(resolve,"image/png"));
            if (!image) throw Error("Encoding failed");
            sheet={result,image,feedback};
        }
        await vault.write(exam,sheet,null,withPhoto?new Map(drafts):null,finishQueue);
        if (withPhoto) {
            if (finishQueue) markQueued(active,false);
            finishQueue=false;
            ++draftRevision;
            markDraft(result.id,drafts.size>0);
            draftState="saved";
            showDraftStatus();
        }
        library.set(active,exam);
        publishWorkspace();
        if (version===revision) {
            refreshList();
            savedStatus("Saved on this device");
            failedSave=false;
            $("retrySave").hidden=true;
        }
    } catch(e) {
        if (version===revision) {
            failedSave=true;
            $("retrySave").hidden=false;
            savedStatus("Unsaved changes",true);
            message("Could not save. Free device space and retry before leaving. Previous saved data is unchanged.");
        }
    } finally {
        if (version===revision) {
            for (const id of ["exams","newExam","reuseKey","clear","backup","restore","exportAnswers"]) $(id).disabled=false;
            if (withPhoto || failedSave) busy(false);
        }
    }
}
async function switchExam(target,remove=false) {
    if (!remove && !canLeaveStudent()) {
        $("exams").value=active;
        return;
    }
    busy(true);
    try {
        await vault.write(target,null,remove?active:null);
        if (remove) {
            library.delete(active);
            queuedExams.delete(active);
            examDrafts.delete(active);
        }
        library.set(target.id,target);
        await showExam(target);
        savedStatus("Saved on this device");
    } catch(e) {
        $("exams").value=active;
        message("Could not change exams. Check available storage.");
    } finally { busy(false); }
}
async function reopen() {
    if (!canLeaveStudent()) return;
    busy(true);
    try {
        const sheet=await vault.read("sheets",[active,Number($("history").value)]);
        const image=await createImageBitmap(sheet.image);
        const canvas=document.createElement("canvas");
        canvas.width=image.width;
        canvas.height=image.height;
        canvas.getContext("2d").drawImage(image,0,0);
        image.close();
        const id=photoIds[sheet.result.id] || await fingerprint(canvas);
        const pending=await vault.read("settings",["draft",active,sheet.result.id]);
        invalidate();
        photoId=id;
        current=canvas;
        mode="student";
        result=sheet.result;
        if (pending instanceof Map) {
            for (const [number,picks] of pending) drafts.set(number,picks);
        }
        showDraftStatus();
        corrections={...result.saved};
        feedback=sheet.feedback;
        $("thumb").src=canvas.toDataURL("image/jpeg",.86);
        render(result.id);
    } catch(e) { message("Cannot open this saved sheet. The class summary is still available."); }
    finally { busy(false); }
}
async function loadLibrary() {
    await vault.open();
    await vault.discard();
    $("retryDraft").onclick=saveEdits;
    setupBackups();
    setupStudents();
    setupQueue();
    $("audit").onclick=()=>auditRunning?resetAudit():checkSheets();
    $("space").ontoggle=()=>{if ($("space").open) refreshUsage(); else resetAudit();};
    const exams=await vault.read("exams");
    for (const exam of exams) {
        library.set(exam.id,exam);
        examDrafts.set(exam.id,new Set());
    }
    for (const key of await vault.workKeys()) {
        if (!Array.isArray(key)) continue;
        const [kind,id,number]=key;
        if (kind==="draft") examDrafts.get(id)?.add(number);
        if (kind==="queuedPhoto") queuedExams.add(id);
    }
    let exam=library.get(await vault.read("settings","active")) || exams[0];
    if (!exam) {
        exam=emptyExam();
        await vault.write(exam);
        library.set(exam.id,exam);
    }
    await showExam(exam);
    savedStatus("Saved on this device");
    for (const id of fields) $(id).addEventListener("input",()=>persist());
    $("retrySave").onclick=async()=>{message();await persist(!!result);busy(false);};
    $("reuseKey").onclick=reuseKey;
    $("newExam").onclick=()=>switchExam(emptyExam());
    $("exams").onchange=()=>switchExam(library.get($("exams").value));
    $("reopen").onclick=reopen;
    $("clear").onclick=()=>{
        if (!confirm("Delete this exam, its key, "+records.length+" results and their photos from this device? This cannot be undone.")) return;
        const other=Array.from(library.values()).find(e=>e.id!==active);
        switchExam(other || emptyExam(),true);
    };
}
let usageRequest=0, auditRequest=0, auditRunning=false;
function formatBytes(bytes) {
    const unit=bytes>=2**30?"GiB":bytes>=2**20?"MiB":"KiB";
    const divisor={GiB:2**30,MiB:2**20,KiB:1024}[unit];
    return (bytes/divisor).toFixed(1)+" "+unit;
}
async function refreshUsage() {
    const request=++usageRequest;
    try {
        const {usage,quota}=await navigator.storage.estimate();
        if (request!==usageRequest) return;
        if (!Number.isFinite(usage) || usage<0 || !Number.isFinite(quota) || quota<=0) throw Error();
        $("usage").textContent="All exams and app data use about "+formatBytes(usage)+
            " of the "+formatBytes(quota)+" WebView quota. Available device space can be lower.";
        $("spaceWarning").hidden=quota-usage>32*2**20 && usage/quota<0.95;
        $("spaceWarning").textContent="Local storage is nearly full. Export important results and free device space before grading more sheets.";
    } catch {
        if (request!==usageRequest) return;
        $("usage").textContent="Storage quota unavailable. You can still check this exam.";
        $("spaceWarning").hidden=true;
    }
}
function resetAudit() {
    ++auditRequest;
    auditRunning=false;
    $("audit").textContent="Check saved sheets";
    $("auditResult").hidden=true;
}
async function checkSheets() {
    const request=++auditRequest;
    const exam=active, ids=records.map(row=>row[0]);
    const status=$("auditResult");
    auditRunning=true;
    $("audit").textContent="Cancel check";
    status.hidden=false;
    status.classList.remove("problem");
    let bytes=0;
    const missing=[];
    try {
        // Keep only one photo pair in memory and let priority writes run between reads.
        for (const [i,id] of ids.entries()) {
            if (i%10===0) status.textContent="Checking sheet "+(i+1)+" of "+ids.length;
            const sheet=await vault.read("sheets",[exam,id]);
            if (request!==auditRequest) return;
            if (sheet?.result?.id!==id || !sheet.result.rows?.length ||
                !sheet.image?.size || !sheet.feedback?.startsWith("data:image/jpeg;base64,")) {
                missing.push(id);
                continue;
            }
            bytes+=sheet.image.size+sheet.feedback.length;
        }
        status.textContent=ids.length?(ids.length-missing.length)+" of "+ids.length+
            " sheet records present. Image data about "+formatBytes(bytes)+".":"No graded sheets in this exam.";
        if (missing.length) {
            status.classList.add("problem");
            status.textContent+=" Missing or incomplete sheets ("+missing.length+"): "+
                missing.slice(0,12).join(", ")+(missing.length>12?"...":".")+" Save the class CSV to preserve the available scores.";
        }
    } catch {
        if (request!==auditRequest) return;
        status.classList.add("problem");
        status.textContent="Check interrupted. No records were changed. Try again.";
    } finally {
        if (request===auditRequest) {
            auditRunning=false;
            $("audit").textContent="Check saved sheets";
        }
    }
}
