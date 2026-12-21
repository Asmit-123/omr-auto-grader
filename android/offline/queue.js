"use strict";
// One ungraded student per exam. No preview data goes into reports or backups.
let queueState="empty", queueRevision=0, finishQueue=false, heldStudent=null;
function queueStatus(state,text) {
    queueState=state;
    $("queueState").textContent=text;
    $("queueState").hidden=!text;
    $("discardQueue").hidden=state==="empty";
    $("retryQueue").hidden=state!=="error";
}
function resetQueueStatus() {
    ++queueRevision;
    queueStatus("empty","");
}
async function storeQueue(withImage) {
    if (result || !current || mode!=="student") return;
    const revision=++queueRevision, exam=active;
    queueStatus("saving","Saving ungraded photo and student details...");
    try {
        const image=withImage?await new Promise(done=>current.toBlob(done,"image/png")):null;
        if (withImage && !image) throw Error("Photo encoding failed");
        if (revision!==queueRevision) return;
        await vault.saveQueue(exam,studentInputs(false),image);
        if (withImage) markQueued(exam,true);
        if (revision===queueRevision) queueStatus("saved","Ungraded photo and details saved on this device.");
    } catch {
        if (revision===queueRevision)
            queueStatus("error","Save failed. Free space and retry. An older preview may still be saved.");
    }
}
function showQueuedPhoto(canvas,id) {
    mode="student";
    current=canvas;
    photoId=id;
    $("thumb").src=canvas.toDataURL("image/jpeg",.86);
    $("queued").hidden=false;
    checkStudent();
    queueStatus("saved","Resumed the ungraded photo. Check the student details before grading.");
}
function returnToStudent() {
    current=null;
    if (heldStudent) {
        showQueuedPhoto(heldStudent.canvas,heldStudent.id);
        heldStudent=null;
    }
}
async function resumeQueue() {
    try {
        const [photo,student]=await Promise.all(["queuedPhoto","queuedStudent"].map(
            key=>vault.read("settings",[key,active])));
        if (!photo) return;
        const bitmap=await createImageBitmap(photo);
        const canvas=document.createElement("canvas");
        canvas.width=bitmap.width;
        canvas.height=bitmap.height;
        canvas.getContext("2d").drawImage(bitmap,0,0);
        bitmap.close();
        const id=await fingerprint(canvas);
        [$("name").value,$("roll").value]=student||["",""];
        showQueuedPhoto(canvas,id);
    } catch {
        queueStatus("unreadable","Could not reopen the ungraded photo. Retry by reopening the exam or discard it.");
    }
}
function setupQueue() {
    for (const id of ["name","roll"]) $(id).addEventListener("input",()=>{
        if (queueState==="saved" || queueState==="saving") storeQueue(false);
    });
    $("retryQueue").onclick=async()=>{
        busy(true);
        await storeQueue(true);
        busy(false);
    };
    $("discardQueue").onclick=async()=>{
        if (!confirm("Discard this ungraded photo and the entered student details? Graded sheets stay unchanged.")) return;
        busy(true);
        try {
            await vault.saveQueue(active,null);
            markQueued(active,false);
            invalidate();
            resetStudent();
            showStudents();
        } catch {
            message("The ungraded photo could not be removed. Try again.");
        } finally { busy(false); }
    };
}
