"use strict";
const $ = id => document.getElementById(id);
const records = [];
// Drafts belong to the open sheet. Keep them separate from confirmed scores.
const drafts=new Map();
let submittedEdits=[];
let worker, current, layout, mode, stopCamera, result, feedback, corrections = {};
let engineReady=false;
let photoId=null, pickerMode;
let working = false, editedQuestion=0, reviewPosition=0;
const nameOf = n => n < 26 ? String.fromCharCode(n+65) : String(n+1);
const labels = picks => picks.map(nameOf).join("+") || "–";
const element = (tag, text) => {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
};
function message(text="") {
    $("message").textContent = text;
    $("message").hidden = !text;
}
function busy(active) {
    working = active;
    $("controls").disabled = active || failedSave;
}
function startup() {
    engineReady=false;worker?.terminate();
    $("studioFrame").contentWindow.postMessage({engineState:"starting"},location.origin);
    busy(true);
    $("retry").hidden = true;
    $("health").textContent = "Starting engine…";
    function failed() {
        worker?.terminate();engineReady=false;busy(false);$("controls").disabled=true;
        $("studioFrame").contentWindow.postMessage({engineState:"failed"},location.origin);
        rollbackEdits();
        $("health").textContent = "Engine unavailable";
        $("retry").hidden = false;
        message("The local engine could not start. Restart it or update Android System WebView.");
    }
    try {
        worker = new Worker("worker.js");
        worker.onerror = failed;
        worker.onmessage = event => {
            const data = event.data;
            if (data.studioId) {
                $("studioFrame").contentWindow.postMessage({...data,id:data.studioId}, location.origin);
                return;
            }
            if (data.failed) return failed();
            busy(false);
            message();
            if (data.ready) {
                engineReady=true;$("studioFrame").contentWindow.postMessage({engineState:"ready"},location.origin);
                $("health").textContent = "● Offline ready";
                if(!workspaceStarted && !new URLSearchParams(location.search).has("classic")){workspaceStarted=true;openWorkspace(true);}
                return;
            }
            if (data.error) {
                if (mode === "teacher") returnToStudent();
                rollbackEdits();
                if(mode==="student" && !result && data.markers){
                    showIssue(data);
                    return;
                }
                message(data.error);
                return;
            }
            if (mode === "teacher") {
                layout = {counts:data.counts, grids:data.grids};
                $("key").value = data.answers.map(n=>n===null?"?":nameOf(n)).join(" ");
                showLayout();
                persist();
                $("exam").open = true;
                const unresolved = data.answers.flatMap((v,i)=>v===null?[i+1]:[]);
                message(unresolved.length ? "Replace ? at questions " + unresolved.join(", ") :
                    "Check the detected key and question count before grading.");
                returnToStudent();
                keyCount();
                return;
            }
            $("diagnosis").hidden=true;
            $("areaPreview").width=0;
            finishQueue=!result;
            const id = result ? result.id : records.length + 1;
            result = {...data, id, saved:{...corrections}};
            const canvas = document.createElement("canvas");
            canvas.width = current.width;
            canvas.height = current.height;
            const ctx = canvas.getContext("2d");
            ctx.putImageData(new ImageData(new Uint8ClampedArray(data.feedback),canvas.width,canvas.height),0,0);
            feedback = canvas.toDataURL("image/jpeg",.94);
            canvas.width = canvas.height = 0;
            delete result.feedback;
            for (const number of submittedEdits) drafts.delete(number);
            submittedEdits=[];
            if (photoId) photoIds[id]=photoId;
            render(id);
            persist(true);
        };
    } catch (e) { failed(); }
}
function keyCount() {
    const text = $("key").value.trim();
    $("keyCount").textContent = !text ? "" :
        (/^[a-z]+$/i.test(text) ? text.length : text.split(/[\s,;]+/).filter(Boolean).length) + " answers";
    $("keyHint").textContent=$("keyCount").textContent || "Add correct answers";
}
function invalidate() {
    $("diagnosis").hidden=true;
    $("areaPreview").width=0;
    selection=anchor=null;
    markers=[];
    current = result = feedback = photoId = null;
    resetQueueStatus();
    editedQuestion=reviewPosition=0;
    drafts.clear();
    draftState="saved";
    showDraftStatus();
    submittedEdits=[];
    refreshDrafts();
    $("jumpNumber").value="";
    corrections = {};
    $("queued").hidden = $("report").hidden = true;
    $("questions").replaceChildren();
    $("thumb").removeAttribute("src");
    $("annotated").removeAttribute("src");
    $("original").removeAttribute("src");
    $("student").hidden = false;
    $("quickGrade").querySelector("b").textContent="Grade a sheet";
    $("quickGrade").querySelector("small").textContent="Scan or open a photo";
    $("flagOnly").checked = false;
    message();
}
function capture(type) {
    if (working) return;
    message();
    $("captureTitle").textContent = type==="teacher" ? "Teacher sheet" : "Student sheet";
    $("workflow").hidden = true;
    $("capturePanel").hidden = false;
    stopCamera = mountCamera($("lens"), data => {
        closeCamera();
        choosePhoto("data:image/jpeg;base64,"+data,type);
    }, true);
    $("lens").querySelector("small").textContent = "Only confirmed photos are processed, entirely on this device.";
    $("lens").querySelector(".accept").textContent = type==="teacher" ? "Read key" : "Use photo";
    $("lens").querySelector(".start").click();
    window.scrollTo(0,0);
}
function closeCamera() {
    stopCamera?.();
    stopCamera = null;
    $("lens").innerHTML = cameraHTML;
    $("workflow").hidden = false;
    $("capturePanel").hidden = true;
}
function pick(type) {
    pickerMode=type;
    $("picker").value="";
    $("picker").click();
}
function canLeaveStudent() {
    if (result) {
        if (draftState!=="saved") {
            message("Wait for edits to finish saving or retry the draft save before leaving.");
            return false;
        }
        return !drafts.size || confirm("Leave unconfirmed edits saved as a draft? They will not affect the score.");
    }
    if (current) {
        if (queueState!=="saved") {
            message("Wait for the photo save to finish, retry it or discard the photo before leaving.");
            return false;
        }
        return confirm("Leave the ungraded photo saved in this exam for later?");
    }
    return !studentInputs(false).some(Boolean) || confirm("Leave this student? Details without a photo will be lost.");
}
async function fingerprint(canvas) {
    const {width,height}=canvas;
    const pixels=canvas.getContext("2d").getImageData(0,0,width,height).data;
    const hash=await crypto.subtle.digest("SHA-256",pixels);
    return width+"x"+height+":"+Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,"0")).join("");
}
async function choosePhoto(src,type) {
    busy(true);
    let submitted=false;
    const image = new Image();
    try {
        await new Promise((ok,no)=>{ image.onload=ok; image.onerror=no; image.src=src; });
        const scale = Math.min(1, 2200/Math.max(image.naturalWidth,image.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1,Math.round(image.naturalWidth*scale));
        canvas.height = Math.max(1,Math.round(image.naturalHeight*scale));
        const ctx = canvas.getContext("2d",{willReadFrequently:true});
        ctx.fillStyle = "white";
        ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.drawImage(image,0,0,canvas.width,canvas.height);
        const id=type==="student"?await fingerprint(canvas):null;
        if (id) {
            const duplicate=records.find(row=>photoIds[row[0]]===id);
            if (duplicate && !confirm("This exact photo was already graded as "+studentLabel(duplicate)+
                    ". Grade the same photo again as a separate student?")) {
                message("Duplicate skipped. Open "+studentLabel(duplicate)+" in Class results to review it.");
                return;
            }
        }
        if (current && type==="student" && !confirm("Replace the ungraded photo?")) return;
        if (current && type==="teacher") {
            if (queueState!=="saved") return message("Save the student photo before scanning a key.");
            heldStudent={canvas:current,id:photoId};
        }
        invalidate();
        mode=type;
        photoId=id;
        current=canvas;
        if (mode==="teacher") {
            busy(false);
            submit();
            submitted=true;
        } else {
            $("thumb").src=canvas.toDataURL("image/jpeg",.86);
            $("queued").hidden=false;
            await storeQueue(true);
            $("grade").scrollIntoView({block:"center"});
        }
    } catch (e) {
        busy(false);
        message("Could not open this image. Try a smaller JPEG or PNG.");
    } finally {
        if (!submitted) busy(false);
        if (src.startsWith("blob:")) URL.revokeObjectURL(src);
    }
}
function submit(region=null) {
    if (!current || working) return;
    if (mode==="student" && !result && !checkStudent()) return;
    const key=$("key").value.trim();
    if (mode==="student" && (!key || key.includes("?"))) {
        navigate("Key");
        $("key").focus();
        message("Enter a complete key before grading.");
        return;
    }
    if (mode==="student" && (!$("points").value || !$("penalty").value)) {
        navigate("Key");
        message("Enter both marking values. Use zero for no penalty.");
        return;
    }
    const {width,height}=current;
    const pixels=current.getContext("2d").getImageData(0,0,width,height).data.buffer;
    busy(true);
    message(mode==="teacher"?"Reading the key…":"Grading on device…");
    worker.postMessage({mode,width,height,pixels,key,layout,reviews:corrections,region:result?.region ?? region,
        points:$("points").value,penalty:$("penalty").value,ink:$("ink").value},[pixels]);
}
function lockExam(locked) {
    $("keyHint").textContent=locked ? "Locked for grading" : $("keyCount").textContent || "Add correct answers";
    $("exam").querySelectorAll("button,textarea,input").forEach(node=>node.disabled=locked);
}
function render(id) {
    const flags = result.rows.filter(q=>q.review);
    const student=records[id-1]?identity(records[id-1]):studentInputs(false);
    records[id-1] = [id,result.score,result.total,result.percent,result.grade,result.correct,
        result.wrong,result.blank,result.multiple,flags.length,flags.map(q=>q.number).join(" "),...student];
    if ($("controls").dataset.page!=="Grade") navigate("Grade");
    $("exam").open=false;
    lockExam(true);
    $("report").hidden=$("records").hidden=false;
    $("student").hidden=$("queued").hidden=true;
    $("quickGrade").querySelector("b").textContent="Open current report";
    $("quickGrade").querySelector("small").textContent="Review or grade the next student";
    $("studentName").textContent=studentLabel(records[id-1]);
    $("recordCount").textContent=records.length + " graded";
    $("score").textContent=result.score+" / "+result.total;
    $("gradeBand").textContent=result.percent+"% · "+result.grade;
    $("outcomes").replaceChildren(...["correct","wrong","blank","multiple"].map(key=>{
        const cell=document.createElement("div");
        const count=document.createElement("b");
        count.textContent=result[key];
        cell.append(count,key[0].toUpperCase()+key.slice(1));
        return cell;
    }));
    $("breakdown").textContent="Grids: "+result.grids.join(" + ")+".";
    $("flags").hidden=!flags.length;
    $("flags").textContent=flags.length+(flags.length===1?" answer":" answers")+" to check before using this score.";
    $("jumpNumber").max=result.rows.length;
    $("jumpNumber").placeholder="1 to "+result.rows.length;
    $("jumpFlag").disabled=!flags.length;
    $("reviewStatus").textContent=flags.length?flags.length+" of "+result.rows.length+" flagged":"No outstanding flags.";
    $("annotated").src=feedback;
    $("original").src=$("thumb").src;
    questions();
    if (!editedQuestion) {
        window.scrollTo(0,0);
        return;
    }
    const previous=editedQuestion;
    editedQuestion=0;
    if ($("flagOnly").checked) {
        if (flags.length) nextFlag(previous);
        else $("reviewTitle").scrollIntoView({block:"start"});
    } else openQuestion(previous);
}
function openQuestion(n) {
    if (!Number.isInteger(n) || n<1 || n>result.rows.length) {
        $("reviewStatus").textContent="Enter a question from 1 to "+result.rows.length+".";
        return;
    }
    if (!$("row"+n)) {
        $("flagOnly").checked=false;
        questions();
    }
    const row=$("row"+n);
    row.open=true;
    reviewPosition=n;
    $("jumpNumber").value=n;
    const q=result.rows[n-1];
    $("reviewStatus").textContent="Question "+n+" of "+result.rows.length+(q.review?" | "+q.review:"");
    row.scrollIntoView({block:"start"});
}
function nextFlag(after) {
    const flags=result.rows.filter(q=>q.review);
    if (flags.length) openQuestion((flags.find(q=>q.number>after)||flags[0]).number);
}
function rollbackEdits() {
    if (result) corrections={...result.saved};
    editedQuestion=0;
    submittedEdits=[];
}
function refreshDrafts() {
    $("drafts").hidden=!drafts.size;
    const numbers=Array.from(drafts.keys());
    $("draftCount").textContent=numbers.length+" unconfirmed | "+
        numbers.slice(0,8).map(n=>"Q"+n).join(", ")+(numbers.length>8?" ...":"");
}
function updateDraftRow(q,detail,summary) {
    const pending=drafts.has(q.number);
    detail.classList.toggle("pending",pending);
    if (pending) summary.textContent="Q"+q.number+" | "+labels(drafts.get(q.number))+" | Unconfirmed";
    else summary.textContent=summary.dataset.saved;
}
function commitEdits(numbers,restore=false) {
    if (!numbers.length || working) return;
    editedQuestion=numbers[0];
    submittedEdits=numbers;
    corrections={...result.saved};
    for (const number of numbers) {
        if (restore) delete corrections[number];
        else corrections[number]=drafts.get(number)??result.rows[number-1].selected;
    }
    submit();
}
$("reviewDraft").onclick=()=>{
    const numbers=Array.from(drafts.keys());
    openQuestion(numbers[(numbers.indexOf(reviewPosition)+1)%numbers.length]);
};
$("applyDrafts").onclick=()=>commitEdits(Array.from(drafts.keys()));
$("discardDrafts").onclick=()=>{
    if (!confirm("Discard all unconfirmed edits on this sheet? Saved answers stay unchanged.")) return;
    drafts.clear();
    saveEdits();
    questions();
};
function questions() {
    refreshDrafts();
    if (!result) return;
    const container=$("questions");
    container.replaceChildren();
    for (const q of result.rows) {
        if ($("flagOnly").checked && !q.review) continue;
        const detail=document.createElement("details");
        detail.id="row"+q.number;
        const summary=element("summary","Q"+q.number+"  ·  "+labels(q.selected)+"  ·  "+
            (q.review || q.status)+(q.confirmed?" ✓":"")+"  ·  "+q.marks+" pts");
        if (q.review) summary.className="flagged";
        if(q.confidence) summary.textContent+=" | "+q.confidence;
        summary.dataset.saved=summary.textContent;
        updateDraftRow(q,detail,summary);
        detail.appendChild(summary);
        detail.ontoggle=()=>{
            if (!detail.open) return;
            reviewPosition=q.number;
            if (detail.childElementCount>1) return;
            detail.appendChild(element("p","Detected "+labels(q.detected)+" · Key "+nameOf(q.answer)+
                ". Select marked options or clear all for a blank."));
            const choices=[];
            for (let i=0;i<q.count;i++) {
                const label=document.createElement("label");
                label.className="choice";
                const check=document.createElement("input");
                check.type="checkbox";check.defaultChecked=q.selected.includes(i);
                check.checked=(drafts.get(q.number)??q.selected).includes(i);
                check.onchange=()=>{
                    if (choices.some(c=>c.checked!==c.defaultChecked))
                        drafts.set(q.number,choices.flatMap((c,j)=>c.checked?[j]:[]));
                    else drafts.delete(q.number);
                    updateDraftRow(q,detail,summary);
                    refreshDrafts();
                    saveEdits();
                };
                choices.push(check);
                label.append(check,document.createTextNode(nameOf(i)));
                detail.appendChild(label);
            }
            const controls=document.createElement("div");
            controls.className="buttons";
            const confirm=element("button","Confirm");
            const restore=element("button","Restore");
            restore.className="secondary";restore.disabled=!q.confirmed;
            confirm.onclick=()=>commitEdits([q.number]);
            restore.onclick=()=>commitEdits([q.number],true);
            const inspect=element("button","Inspect photo");
            inspect.className="secondary";
            inspect.onclick=()=>inspectPhoto(q);
            controls.append(confirm,restore,inspect);
            detail.appendChild(controls);
        };
        container.appendChild(detail);
    }
    if (!container.children.length) container.textContent="No flagged rows.";
}
function csvText(rows) {
    return rows.map(row=>row.map(value=>'"'+String(value).replaceAll('"','""')+'"').join(",")).join("\r\n");
}
function saveCSV(name,rows) {
    LocalExport.saveCsv(name,csvText(rows));
}
function clearLayout() {
    layout=null;
    $("layout").hidden=true;
}
$("clearLayout").onclick=()=>{clearLayout();persist();};
$("key").oninput=keyCount;
$("ink").oninput=()=>{$("level").textContent=$("ink").value;};
$("scanStudent").onclick=()=>capture("student");
$("scanKey").onclick=()=>capture("teacher");
$("openStudent").onclick=()=>pick("student");
$("openKey").onclick=()=>pick("teacher");
$("picker").onchange=()=>{
    const file=$("picker").files[0];
    if (!file) return;
    if (file.size>25*1024**2) return message("Choose an image under 25 MB.");
    choosePhoto(URL.createObjectURL(file),pickerMode);
};
$("cancel").onclick=closeCamera;
$("grade").onclick=()=>submit();
$("jump").onclick=()=>openQuestion($("jumpNumber").valueAsNumber);
$("jumpNumber").onkeydown=e=>{if (e.key==="Enter") $("jump").click();};
$("jumpFlag").onclick=()=>nextFlag(reviewPosition);
$("flagOnly").onchange=()=>{
    questions();
    if ($("flagOnly").checked) nextFlag(0);
    else if (reviewPosition) openQuestion(reviewPosition);
};
$("saveImage").onclick=()=>LocalExport.saveImage(feedback.split(",")[1],true);
$("saveRaw").onclick=()=>LocalExport.saveImage(current.toDataURL("image/jpeg",.96).split(",")[1],false);
const answerColumns=["Question","Options","Detected","Confirmed","Final","Key","Result","Marks","Review","Student name","Roll number"];
function answerRows(sheet,record) {
    const student=csvIdentity(record);
    return sheet.rows.map(q=>[q.number,q.count,labels(q.detected),q.confirmed,labels(q.selected),
        nameOf(q.answer),q.status,q.marks,q.review,...student]);
}
$("saveDetails").onclick=()=>saveCSV("questions-"+result.id,
    [answerColumns,...answerRows(result,records[result.id-1])]);
$("exportAnswers").onclick=()=>chooseStream("answers");
$("export").onclick=()=>saveCSV("class-results",
    [["Sheet","Marks","Total","Percent","Grade","Correct","Wrong","Blank","Multiple","Flag count","Flagged rows","Student name","Roll number"],
    ...records.map(row=>[...row.slice(0,11),...csvIdentity(row)])]);
$("next").onclick=async()=>{
    if (!canLeaveStudent()) return;
    busy(true);
    invalidate();
    resetStudent();
    showStudents();
    await resumeQueue();
    busy(false);
    $("student").scrollIntoView({block:"start"});
};
$("retry").onclick=startup;
let cameraHTML="";
fetch("view.html").then(response=>response.text()).then(html=>{
    cameraHTML=html;
    $("lens").innerHTML=html;
    loadLibrary().then(startup).catch(()=>message("Cannot open local records. Restart the app and check free space. Do not clear app data."));
}).catch(()=>message("Camera assets could not be loaded."));


// Only the visible screen changes. Keep the active photo, report and edits mounted.
const screens={goExams:"Home",goKey:"Key",goGrade:"Grade",goResults:"Results"};
function navigate(screen) {
    if (!failedSave && screen!==$("controls").dataset.page) message();
    $("controls").dataset.page=screen;
    $("examName").textContent=$("title").value || "Untitled exam";
    $("pageName").textContent={Key:"Answer key",Grade:"Grading",Results:"Results"}[screen] || "";
    if(screen==="Key") $("exam").open=true;
    for (const [id,name] of Object.entries(screens)) {
        if (screen===name) $(id).setAttribute("aria-current","page");
        else $(id).removeAttribute("aria-current");
    }
    const heading=screen==="Home"?$("overview"):$("context");
    heading.tabIndex=-1;
    heading.focus({preventScroll:true});
    window.scrollTo(0,0);
}
for(const [id,name] of Object.entries(screens)) $(id).onclick=()=>navigate(name);
$("quickGrade").onclick=$("continueGrade").onclick=$("startGrading").onclick=()=>navigate("Grade");
$("quickKey").onclick=()=>navigate("Key");
$("quickResults").onclick=()=>navigate("Results");
navigate("Home");

// Area selection is transient until grading succeeds. Keep the original
// canvas unchanged for retries, export, duplicate checks and later reviews.
let selection=null, anchor=null, markers=[];
function drawArea(){
    const canvas=$("areaPreview");
    canvas.width=current.width;
    canvas.height=current.height;
    const ctx=canvas.getContext("2d");
    ctx.drawImage(current,0,0);
    const size=Math.max(9,canvas.width/32);
    ctx.font="bold "+size+"px sans-serif";
    ctx.lineWidth=Math.max(2,size/8);
    ctx.strokeStyle="#5546d9";
    ctx.fillStyle="#5546d9";
    markers.forEach((row,i)=>{
        for(const [x,y] of row){
            ctx.beginPath();
            ctx.arc(x,y,size/4,0,2*Math.PI);
            ctx.stroke();
        }
        ctx.fillText(String(i+1),Math.max(0,row[0][0]-size*1.8),row[0][1]);
    });
    if(anchor) ctx.fillRect(anchor[0]-size/4,anchor[1]-size/4,size/2,size/2);
    if(selection){
        const [x,y,r,b]=selection;
        ctx.fillStyle="#18204480";
        ctx.beginPath();
        ctx.rect(0,0,canvas.width,canvas.height);
        ctx.rect(x,y,r-x,b-y);
        ctx.fill("evenodd");
        ctx.strokeRect(x,y,r-x,b-y);
    }
    $("retryArea").disabled=!selection;
    $("selectionStatus").textContent=selection?"Check that every answer is inside the box.":anchor?
        "Tap the opposite corner.":"Tap one corner of the answer area.";
}
function showIssue(data){
    markers=data.markers;
    anchor=selection=null;
    $("readIssue").textContent=data.error;
    $("gridSummary").textContent=markers.length?
        "Rows per grid: "+data.grids.join(" + ")+". Check the numbered rows against the sheet and the key.":
        "No score saved. Use a printed sheet. Keep the page upright and include every answer bubble.";
    $("diagnosis").hidden=false;
    drawArea();
    $("diagnosis").scrollIntoView({block:"start"});
}
$("areaPreview").onclick=event=>{
    if(working || !current) return;
    const rect=$("areaPreview").getBoundingClientRect();
    const point=[Math.round((event.clientX-rect.left)*current.width/rect.width),
                 Math.round((event.clientY-rect.top)*current.height/rect.height)];
    if(anchor){
        const [x,y]=anchor,[u,v]=point;
        if(Math.min(Math.abs(x-u),Math.abs(y-v))<64){
            $("selectionStatus").textContent="Select a larger area or reset the first corner.";
            return;
        }
        selection=[Math.min(x,u),Math.min(y,v),Math.max(x,u),Math.max(y,v)];
        anchor=null;
    }else{
        selection=null;
        anchor=point;
    }
    drawArea();
};
$("checkKey").onclick=()=>navigate("Key");
$("resetArea").onclick=()=>{anchor=selection=null;drawArea()};
$("retryArea").onclick=()=>{if(selection) submit(selection)};

let workspaceStarted=false;
function publishWorkspace(){
    const frame=$("studioFrame");if(!frame.getAttribute("src"))return;
    const exams=Array.from(library.values()).filter(x=>x.key.trim() || x.records.length || queuedExams.has(x.id)).map(x=>({
        id:x.id,name:x.title || "Untitled exam",questions:(/^[a-z]+$/i.test(x.key.trim())?x.key.trim().length:x.key.trim().split(/[\s,;]+/).filter(Boolean).length),
        updated:x.updated,queued:queuedExams.has(x.id),drafts:examDrafts.get(x.id)?.size || 0,
        records:x.records.map(r=>({id:r[0],score:r[1],total:r[2],percent:r[3],review:r[9],name:r[11] || "",roll:r[12] || ""}))
    }));
    frame.contentWindow.postMessage({workspaceCatalog:{exams,classicTools:true}},location.origin);
    frame.contentWindow.postMessage({engineState:engineReady?"ready":"failed"},location.origin);
    frame.contentWindow.postMessage({classic:{key:$("key").value,points:$("points").value,penalty:$("penalty").value,counts:layout?.counts,grids:layout?.grids}},location.origin);
}
function openWorkspace(initial=false){
    if(working || failedSave || (initial!==true && !canLeaveStudent()))return;
    if($("storage").textContent==="Saving on device..."){message("Wait for local changes to finish saving before opening the library.");return;}
    if(stopCamera)closeCamera();
    const frame=$("studioFrame");
    if(!frame.getAttribute("src")){frame.onload=publishWorkspace;frame.src="studio/index.html?android=1";}
    publishWorkspace();
    if(!$("studioDialog").open)$("studioDialog").showModal();
}
$("workspaceHome").onclick=$("openStudio").onclick=openWorkspace;
$("studioDialog").oncancel=event=>event.preventDefault();
$("studioDialog").onclose=()=>$("studioFrame").contentWindow.postMessage({pause:true},location.origin);
window.addEventListener("message",async event=>{
    if(event.origin!==location.origin || event.source!==$("studioFrame").contentWindow) return;
    const job=event.data;
    if(job.workspace){
        const request=job.workspace;
        if(request.action==="ready")return publishWorkspace();
        if(request.action==="restartEngine"){if(!working && !failedSave)startup();return;}
        if(request.action!=="openClassic" || !["setup","scan","results","data"].includes(request.target))return;
        if(working || failedSave)return;
        if(request.examId){
            const target=library.get(request.examId);if(!target)return;
            if(target.id!==active){await switchExam(target);if(active!==target.id)return;}
        }
        $("studioDialog").close();
        navigate({setup:"Key",scan:"Grade",results:"Results",data:"Home"}[request.target]);
        if(request.target==="data")$("space").open=true;
        if(request.recordId!==undefined){
            const id=Number(request.recordId);if(!records.some(r=>r[0]===id))return;
            $("pendingOnly").checked=false;$("findStudent").value="";scoreBand=null;showStudents();$("history").value=String(id);await reopen();
        }
        return;
    }
    if(job.closeStudio) return $("studioDialog").close();
    if((job.mode==="studio" || (job.mode==="teacher" && job.workspaceKey)) && typeof job.id==="string" && job.pixels instanceof ArrayBuffer)
        worker.postMessage(job,[job.pixels]);
});

window.studioStreamDestination=(token,opened)=>$("studioFrame").contentWindow.postMessage({studioDestination:{token,opened}},location.origin);

$("applyAreaCoordinates").onclick=()=>{
    try{
        if(working||!current)throw Error("Open a photo and finish reading first.");
        const points=FrontendGeometry.rectangle(["areaLeft","areaTop","areaRight","areaBottom"].map(id=>$(id).value));
        const [a,b]=points,box=[Math.round(a[0]*current.width),Math.round(a[1]*current.height),Math.round(b[0]*current.width),Math.round(b[1]*current.height)];
        if(Math.min(box[2]-box[0],box[3]-box[1])<64)throw Error("Select a larger answer area.");
        selection=box;anchor=null;drawArea();$("retryArea").focus();
    }catch(error){message(error.message);}
};
