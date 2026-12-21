"use strict";
// Read one student at a time. Never persist aggregates alongside editable grades.
let analysisRun=0, analyzing=false, itemStats=[];
function resetAnalysis() {
    ++analysisRun;
    analyzing=false;
    itemStats=[];
    $("items").replaceChildren();
    $("itemReport").hidden=true;
    $("analysisStatus").textContent="";
    $("analyze").textContent="Analyze class";
}
function aggregateSheet(items,rows) {
    if (!Array.isArray(rows) || !rows.length || (items.length && items.length!==rows.length))
        throw Error("Inconsistent question count");
    for (const [i,q] of rows.entries()) {
        if (!Number.isInteger(q.count) || q.count<2 || q.count>1000 ||
            q.number!==i+1 || !Number.isInteger(q.answer) || q.answer<0 || q.answer>=q.count ||
            !Array.isArray(q.selected) || q.selected.some(v=>!Number.isInteger(v)||v<0||v>=q.count))
            throw Error("Invalid row");
        const item=items[i]??={number:i+1,answer:q.answer,options:Array(q.count).fill(0),
            correct:0,wrong:0,blank:0,multiple:0,flags:0,confirmed:0};
        if (item.answer!==q.answer || item.options.length!==q.count)
            throw Error("Inconsistent layout or key");
        if (q.review) item.flags++;
        if (q.confirmed) item.confirmed++;
        if (!q.selected.length) item.blank++;
        else if (q.selected.length>1) item.multiple++;
        else {
            const pick=q.selected[0];
            item.options[pick]++;
            if (pick===q.answer) item.correct++;
            else item.wrong++;
        }
    }
}
async function analyzeClass() {
    const cancel=analyzing;
    resetAnalysis();
    if (cancel) return;
    const run=analysisRun, exam=active, items=[];
    analyzing=true;
    $("analyze").textContent="Cancel analysis";
    let sheetNumber;
    try {
        for (const [id] of records) {
            sheetNumber=id;
            $("analysisStatus").textContent="Reading sheet "+id+" of "+records.length;
            const sheet=await vault.read("sheets",[exam,id]);
            if (run!==analysisRun) return;
            if (sheet?.result?.id!==id) throw Error("Missing record");
            aggregateSheet(items,sheet.result.rows);
        }
        itemStats=items;
        $("analysisStatus").textContent=items.length+" questions across "+records.length+" sheets.";
        $("itemReport").hidden=false;
        renderAnalysis();
    } catch {
        if (run===analysisRun) {
            resetAnalysis();
            $("analysisStatus").textContent="Cannot combine sheet "+sheetNumber+". Check its saved answers, key and layout.";
        }
    } finally {
        if (run===analysisRun) {
            analyzing=false;
            $("analyze").textContent="Refresh analysis";
        }
    }
}
const rate=item=>Number((100*item.correct/records.length).toFixed(1));
function renderAnalysis() {
    const order=$("itemOrder").value;
    const sorted=itemStats.slice();
    if (order==="difficulty") sorted.sort((a,b)=>a.correct-b.correct);
    if (order==="flags") sorted.sort((a,b)=>b.flags-a.flags);
    const list=$("items");
    list.replaceChildren();
    for (const item of sorted) {
        const detail=document.createElement("details");
        const title=element("summary","Q"+item.number+" | "+rate(item)+"% correct"+
            (item.flags?" | "+item.flags+" flagged":""));
        const bar=document.createElement("progress");
        bar.max=records.length;
        bar.value=item.correct;
        bar.setAttribute("aria-label","Correct answers");
        title.appendChild(bar);
        detail.append(title,element("p","Key "+nameOf(item.answer)+" | "+item.correct+" correct, "+
            item.wrong+" wrong, "+item.blank+" blank, "+item.multiple+" multiple, "+item.confirmed+" confirmed."),
            element("p",item.options.map((v,i)=>nameOf(i)+" "+v).join(" | ")));
        list.append(detail);
    }
    list.scrollTop=0;
}
document.getElementById("analyze").onclick=analyzeClass;
document.getElementById("itemOrder").onchange=renderAnalysis;
document.getElementById("saveAnalysis").onclick=()=>{
    const width=Math.max(...itemStats.map(item=>item.options.length));
    const options=Array.from({length:width},(_,i)=>"Option "+nameOf(i));
    saveCSV("question-analysis",[
        ["Question","Key","Sheets","Correct %","Correct","Wrong","Blank","Multiple","Flagged","Confirmed",...options],
        ...itemStats.map(item=>[item.number,nameOf(item.answer),records.length,rate(item),item.correct,item.wrong,
            item.blank,item.multiple,item.flags,item.confirmed,...options.map((_,i)=>item.options[i]??"")])
    ]);
};
