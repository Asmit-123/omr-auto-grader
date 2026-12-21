"use strict";
// Keep the original 11 summary columns so existing exams work without rewriting photos.
const identity = row => [row?.[11] ?? "", row?.[12] ?? ""];
const normalizeName = value => value.normalize("NFKC").trim().replace(/\s+/gu," ").toLowerCase();
const normalizeRoll = value => normalizeName(value).replace(/\s/gu,"");
const studentInputs = editing => (editing?["editName","editRoll"]:["name","roll"])
    .map(id=>document.getElementById(id).value.trim());
function studentLabel(row) {
    const [name,roll]=identity(row);
    return [name, roll && "Roll "+roll, "Sheet "+row[0]].filter(Boolean).join(" | ");
}
function checkStudent(editing=false) {
    const [name,roll]=studentInputs(editing);
    const others=records.filter(row=>!editing || row[0]!==result.id);
    const duplicate=normalizeRoll(roll) && others.find(row=>normalizeRoll(identity(row)[1])===normalizeRoll(roll));
    const sameName=normalizeName(name) && others.find(row=>normalizeName(identity(row)[0])===normalizeName(name));
    const hint=$(editing?"editMatch":"match");
    hint.textContent=duplicate?"Roll number already used by "+studentLabel(duplicate)+". Check the number or open that result.":
        sameName?"Same name as "+studentLabel(sameName)+". Check the roll number before continuing.":"";
    hint.hidden=!hint.textContent;
    $(editing?"updateStudent":"grade").disabled=!!duplicate;
    return !duplicate;
}
function resetStudent() {
    $("pendingOnly").checked=false;
    $("name").value=$("roll").value=$("findStudent").value="";
    checkStudent();
}
let scoreBand=null;
const bandIndex=score=>score<40?0:score<60?1:score<80?2:3;
function drawBands(){
    const totals=[0,0,0,0];
    for(const row of records) totals[bandIndex(row[3])]++;
    const peak=Math.max(1,...totals);
    $("resetBand").hidden=scoreBand===null;
    $("bands").replaceChildren(...["<40%","40-59%","60-79%","80%+"].map((label,i)=>{
        const button=document.createElement("button");
        const bar=document.createElement("span");
        bar.style.height=(4+64*totals[i]/peak)+"px";
        button.append(element("b",totals[i]),bar,label);
        button.setAttribute("aria-label",totals[i]+" scored "+["below 40%","40% to below 60%","60% to below 80%","80% or higher"][i]);
        button.setAttribute("aria-pressed",String(scoreBand===i));
        button.onclick=()=>{
            scoreBand=scoreBand===i?null:i;
            showStudents();
            $("bands").children[i].focus({preventScroll:true});
        };
        return button;
    }));
}
document.getElementById("resetBand").onclick=()=>{scoreBand=null;showStudents()};
function showStudents() {
    drawBands();
    const query=normalizeName($("findStudent").value);
    const list=$("history");
    $("draftNotice").hidden=!draftSheets.size;
    $("draftNotice").textContent="Sheets with unconfirmed edits: "+Array.from(draftSheets).sort((a,b)=>a-b).join(", ")+". Open a result to resume.";
    list.replaceChildren();
    for (const row of records.slice().reverse()) {
        if (scoreBand!==null && bandIndex(row[3])!==scoreBand) continue;
        if ($("pendingOnly").checked && !row[9] && !draftSheets.has(row[0])) continue;
        const label=studentLabel(row);
        if (query && !normalizeName(label).includes(query) &&
            !normalizeRoll(identity(row)[1]).includes(normalizeRoll(query))) continue;
        list.add(new Option(label+(draftSheets.has(row[0])?" | Draft":"")+" | "+row[1]+" / "+row[2]+(row[9]?" | "+row[9]+" flagged":""),row[0]));
    }
    $("reopen").disabled=!list.length;
    if (!list.length) list.add(new Option("No matching sheets",""));
    $("emptyResults").hidden=!!records.length;
    $("doneCount").textContent=records.length;
    $("meanScore").textContent="\u2013";
    const flagged=records.filter(row=>row[9]>0 || draftSheets.has(row[0])).length;
    $("reviewCount").textContent=flagged;
    if (records.length) {
        const scores=records.map(row=>Number(row[3]));
        const mean=scores.reduce((sum,p)=>sum+p,0)/scores.length;
        $("meanScore").textContent=mean.toFixed(1)+"%";
        $("stats").replaceChildren(...[
            ["Average",mean.toFixed(1)+"%"],["Highest",Math.max(...scores)+"%"],["To review",flagged]
        ].map(([label,value])=>{
            const cell=element("span",label+" ");
            cell.append(element("b",value));
            return cell;
        }));
    }
}
function csvIdentity(row) {
    return identity(row).map(value=>/^[=+\-@]/u.test(value.normalize("NFKC").trimStart())?"'"+value:value);
}
function setupStudents() {
    for (const id of ["name","roll"]) $(id).oninput=()=>checkStudent();
    for (const id of ["editName","editRoll"]) $(id).oninput=()=>checkStudent(true);
    $("findStudent").oninput=showStudents;
    $("pendingOnly").onchange=showStudents;
    $("editStudent").onclick=()=>{
        [$("editName").value,$("editRoll").value]=identity(records[result.id-1]);
        checkStudent(true);
        $("editor").showModal();
    };
    $("cancelEdit").onclick=()=>$("editor").close();
    $("updateStudent").onclick=async()=>{
        if (!checkStudent(true)) return;
        const index=result.id-1;
        const row=records[index]=[...records[index].slice(0,11),...studentInputs(true)];
        $("studentName").textContent=studentLabel(row);
        $("editor").close();
        $("findStudent").value="";
        busy(true);
        await persist();
        busy(false);
    };
}
