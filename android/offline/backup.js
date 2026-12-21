"use strict";
// Version 1 stores a JSON exam, then JSON result and PNG pairs.
// Frame header is a big-endian length followed by a SHA-256 checksum.
const encoder=new TextEncoder();
const decoder=new TextDecoder("utf-8",{fatal:true});
const maxFrame=32*1024*1024;
let pendingStream=null;
function requireValid(ok) {
    if (!ok) throw Error("Incomplete or invalid exam");
}
async function writeFrame(bytes) {
    requireValid(bytes.length && bytes.length<=maxFrame);
    const header=new Uint8Array(36);
    new DataView(header.buffer).setUint32(0,bytes.length);
    header.set(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),4);
    appendBytes(header);
    appendBytes(bytes);
}
function appendBytes(part) {
    for (let pos=0;pos<part.length;pos+=262144) {
        let text="";
        const end=Math.min(pos+262144,part.length);
        for (let i=pos;i<end;i+=8192)
            text+=String.fromCharCode(...part.subarray(i,Math.min(i+8192,end)));
        requireValid(LocalExport.appendStream(btoa(text)));
    }
}
function frameReader(file) {
    let offset=0;
    return {
        async read() {
            const header=await file.slice(offset,offset+36).arrayBuffer();
            requireValid(header.byteLength===36);
            const size=new DataView(header).getUint32(0);
            offset+=36;
            requireValid(size>0 && size<=maxFrame && offset+size<=file.size);
            const bytes=await file.slice(offset,offset+size).arrayBuffer();
            offset+=size;
            const hash=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
            const expected=new Uint8Array(header,4);
            requireValid(hash.every((v,i)=>expected[i]===v));
            return bytes;
        },
        done:()=>offset===file.size
    };
}
function chooseStream(kind) {
    resetAudit();
    busy(true);
    pendingStream=kind;
    try { LocalExport.chooseStream(kind==="answers"); }
    catch { streamDestination(false); }
}
async function streamDestination(opened) {
    const kind=pendingStream;
    pendingStream=null;
    if (!kind) {
        if (opened) LocalExport.closeStream();
        return;
    }
    const csv=kind==="answers";
    const label=csv?"Answer export":"Backup";
    let count=0;
    try {
        if (!opened) return message(label+" cancelled or destination unavailable.");
        const exam=library.get(active);
        if (csv) appendBytes(encoder.encode(csvText([["Sheet",...answerColumns]])));
        else await writeFrame(encoder.encode(JSON.stringify({format:"OMR-1",exam})));
        for (const record of exam.records) {
            const id=record[0];
            message((csv?"Exporting":"Backing up")+" sheet "+id+" of "+exam.records.length);
            const sheet=await vault.read("sheets",[active,id]);
            if (csv) {
                requireValid(sheet?.result?.id===id && sheet.result.rows?.length);
                const rows=answerRows(sheet.result,record).map(row=>[id,...row]);
                appendBytes(encoder.encode("\r\n"+csvText(rows)));
                count+=rows.length;
            } else {
                validateSheet(sheet,record);
                await writeFrame(encoder.encode(JSON.stringify({result:sheet.result,feedback:sheet.feedback})));
                await writeFrame(new Uint8Array(await sheet.image.arrayBuffer()));
            }
        }
        requireValid(LocalExport.closeStream());
        message(csv?"Saved "+count+" answers across "+exam.records.length+" sheets.":
            "Exam backup saved with "+exam.records.length+" sheets.");
    } catch {
        LocalExport.closeStream();
        message(label+" incomplete. Discard the partial file. Check saved sheets and available space.");
    } finally { busy(false); }
}
function validateExam(data) {
    const exam=data.exam;
    requireValid(data.format==="OMR-1" && fields.every(key=>typeof exam[key]==="string"));
    requireValid(Array.isArray(exam.records) && exam.records.length<=50000);
    const positive=n=>Number.isSafeInteger(n) && n>0;
    if (exam.layout) {
        const {counts,grids}=exam.layout;
        requireValid(Array.isArray(counts) && counts.every(positive) && Array.isArray(grids) &&
            grids.every(positive) && grids.reduce((a,b)=>a+b,0)===counts.length);
    }
    const seen=new Set();
    exam.records.forEach((row,i)=>{
        requireValid(Array.isArray(row) && [11,13].includes(row.length) && row[0]===i+1 &&
            identity(row).every(v=>typeof v==="string") && row.slice(1,4).every(Number.isFinite));
        const roll=normalizeRoll(identity(row)[1]);
        if (roll) { requireValid(!seen.has(roll)); seen.add(roll); }
    });
    return {...exam,title:uniqueExamTitle(exam.title," (restored)"),id:crypto.randomUUID(),updated:Date.now()};
}
function validateSheet(sheet,row) {
    const {result:r,feedback}=sheet;
    requireValid(r.id===row[0] && r.score===row[1] && r.total===row[2] &&
        Array.isArray(r.grids) && Array.isArray(r.rows) && r.rows.length>0 &&
        r.rows.every((q,i)=>q.number===i+1 && Number.isInteger(q.count) && q.count>0 &&
            q.count<=1000 && Array.isArray(q.selected) && Array.isArray(q.detected)) &&
        typeof feedback==="string" && feedback.startsWith("data:image/jpeg;base64,"));
}
// Verify the detailed rows against the class index before publishing the import.
// Legacy OMR-1 records may lack photo outlines, student labels and fingerprints.
function verifyRestoredRows(r,record,layout) {
    const totals={correct:0,wrong:0,skipped:0,multiple:0};
    const flags=[];
    const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    requireValid(r.grids.every(n=>Number.isInteger(n) && n>0) &&
        r.grids.reduce((a,b)=>a+b,0)===r.rows.length);
    if (layout) requireValid(same(layout.grids,r.grids) && same(layout.counts,r.rows.map(q=>q.count)));
    const saved=r.saved??{};
    requireValid(Object.keys(saved).every(key=>r.rows[Number(key)-1]?.confirmed && String(Number(key))===key));
    for (const q of r.rows) {
        const valid=i=>Number.isInteger(i) && i>=0 && i<q.count;
        const validPicks=p=>p.every(valid) && new Set(p).size===p.length;
        requireValid(valid(q.answer) && validPicks(q.selected) && validPicks(q.detected) &&
            Number.isFinite(q.marks) && typeof q.confirmed==="boolean" && typeof q.review==="string");
        requireValid(same(q.selected,q.confirmed?saved[q.number]:q.detected));
        const status=!q.selected.length?"skipped":q.selected.length>1?"multiple":
            q.selected[0]===q.answer?"correct":"wrong";
        requireValid(q.status===status);
        totals[status]++;
        if (q.review) flags.push(q.number);
    }
    requireValid(same(record.slice(3,11),[r.percent,r.grade,r.correct,r.wrong,r.blank,r.multiple,
        flags.length,flags.join(" ")]) && totals.correct===r.correct && totals.wrong===r.wrong &&
        totals.skipped===r.blank && totals.multiple===r.multiple);
}
async function verifyRestoredPhoto(sheet,png) {
    const header=new DataView(png);
    requireValid(header.getUint32(0)===0x89504e47 && header.getUint32(4)===0x0d0a1a0a);
    const w=header.getUint32(16), h=header.getUint32(20);
    requireValid(w>0 && h>0 && Math.max(w,h)<=2200);
    sheet.image=new Blob([png],{type:"image/png"});
    const image=await createImageBitmap(sheet.image);
    const canvas=document.createElement("canvas");
    try {
        requireValid(image.width===w && image.height===h);
        canvas.width=w;
        canvas.height=h;
        canvas.getContext("2d").drawImage(image,0,0);
        const overlay=new Image();
        overlay.src=sheet.feedback;
        await overlay.decode();
        requireValid(overlay.naturalWidth===w && overlay.naturalHeight===h);
        return await fingerprint(canvas);
    } finally {
        image.close();
        canvas.width=canvas.height=0;
    }
}
async function restoreCopy(file) {
    if (!canLeaveStudent()) return;
    busy(true);
    resetAudit();
    let staged=false;
    try {
        const stream=frameReader(file);
        const exam=validateExam(JSON.parse(decoder.decode(await stream.read())));
        exam.photoIds={};
        await vault.stage(exam.id);
        staged=true;
        for (const row of exam.records) {
            message("Restoring sheet "+row[0]+" of "+exam.records.length);
            const sheet=JSON.parse(decoder.decode(await stream.read()));
            validateSheet(sheet,row);
            verifyRestoredRows(sheet.result,row,exam.layout);
            exam.photoIds[row[0]]=await verifyRestoredPhoto(sheet,await stream.read());
            await vault.addSheet(exam.id,sheet);
        }
        requireValid(stream.done());
        await vault.publish(exam);
        staged=false;
        library.set(exam.id,exam);
        await showExam(exam);
        message("Restored a separate copy with "+exam.records.length+" sheets.");
    } catch {
        if (staged) await vault.discard().catch(()=>{});
        message("Restore failed. Check the backup file and free space. Existing exams are unchanged.");
    } finally { busy(false); }
}
function setupBackups() {
    $("backup").onclick=()=>chooseStream("backup");
    $("restore").onclick=()=>{
        $("backupFile").value="";
        $("backupFile").click();
    };
    $("backupFile").onchange=()=>{
        const file=$("backupFile").files[0];
        if (file) restoreCopy(file);
    };
}
