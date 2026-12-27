// Presentation and explicit input alternatives only. No mark detection or scoring.
const FrontendGeometry=(()=>{
  function points(values){
    if(!Array.isArray(values)||!values.length||values.length%2||values.some(v=>String(v).trim()===""||!Number.isFinite(Number(v))||Number(v)<0||Number(v)>100))throw Error("Enter every coordinate as a percentage from 0 to 100.");
    const result=[];for(let i=0;i<values.length;i+=2)result.push([Number(values[i])/100,Number(values[i+1])/100]);return result;
  }
  function rectangle(values){const p=points(values);if(p.length!==2||p[0][0]>=p[1][0]||p[0][1]>=p[1][1])throw Error("The left/top point must be above and left of the right/bottom point.");return p;}
  return {points,rectangle};
})();
let frontendViewOpened=false;
function frontendView(id){
  const section=$(id),heading=section.querySelector("h2");
  if(heading){heading.id=heading.id||id+"Heading";heading.tabIndex=-1;section.setAttribute("aria-labelledby",heading.id);if(frontendViewOpened)heading.focus({preventScroll:true});}
  const wasOpen=frontendViewOpened;frontendViewOpened=true;
  const current=document.querySelector('nav [aria-current="page"]');current?.scrollIntoView({block:"nearest",inline:"nearest"});
  if(wasOpen)heading?.scrollIntoView({block:"nearest"});
}
function frontendRegion(id,name){const box=$(id);box.tabIndex=0;box.setAttribute("role","region");box.setAttribute("aria-label",name);}
function frontendFormError(error){
  const message=error.message||String(error),match=message.match(/set ([A-D])/i);
  const id=match?"key"+match[1].toUpperCase():/Name the exam/.test(message)?(!val("name")?"name":"keyA"):/section/i.test(message)?"sections":/roster/i.test(message)?"roster":/bonus|cancel/i.test(message)?"bonus":/option count|layout|key and layout/i.test(message)?"counts":null;
  if(!id)return;
  const field=$(id);field.setAttribute("aria-invalid","true");field.setAttribute("aria-describedby","examError");
  $("examError").hidden=false;$("examError").textContent="Exam could not be saved. "+message;field.focus();
}
function frontendRestoreReview(key){
  if(!key||storageSaving||recording)return;
  const target=Array.from($("answers").querySelectorAll("[data-review-key]")).find(n=>n.dataset.reviewKey===key);
  const row=key.split(":")[1];(target||$("questionTitle"+row))?.focus({preventScroll:true});
}
function frontendTheme(on){$("theme").setAttribute("aria-label",on?"Switch to light theme":"Switch to dark theme");document.documentElement.style.colorScheme=on?"dark":"light";}
function initFrontend(){
  if(android&&window.LocalExport?.ocrStatus){
    $("ocrPackPanel").hidden=false;
    const refreshPack=()=>{const state=JSON.parse(LocalExport.ocrStatus()),text=(state.bundled?"Full offline edition. OCR is bundled.":state.ready?"Core edition. OCR pack installed.":"Core edition. OCR pack not installed.")+" "+state.message;if($("ocrPackStatus").textContent!==text)$("ocrPackStatus").textContent=text;$("importOcrPack").hidden=state.bundled;$("importOcrPack").disabled=state.importing;};
    click("importOcrPack",()=>{LocalExport.importOcrPack();refreshPack();});refreshPack();setInterval(refreshPack,1500);
  }
  if(window.frameElement)window.frameElement.title="OMR workspace";
  $("skipContent").onclick=e=>{e.preventDefault();$("workspaceContent").focus();};
  $("setup").addEventListener("input",e=>{if(e.target.getAttribute("aria-invalid")==="true"){e.target.removeAttribute("aria-invalid");e.target.removeAttribute("aria-describedby");$("examError").hidden=true;}});
  click("applyNameCoordinates",()=>{
    requireThat(raw&&!busy&&!readingName,"Choose a photo and finish reading first.");
    const points=FrontendGeometry.rectangle(["nameLeft","nameTop","nameRight","nameBottom"].map(val));
    resetNameRead();namePoints=points;$("nameStatus").textContent="Name area set. Read the selected name, then verify its spelling.";$("nameRead").focus();
  });
  click("applyCornerCoordinates",()=>{
    requireThat(raw&&!busy&&!readingName,"Choose a photo and finish reading first.");
    const points=FrontendGeometry.points(Array.from({length:4},(_,i)=>["cornerX"+i,"cornerY"+i]).flat().map(val));
    resetNameRead();manual=points;calibrating=false;showRaw();drawCorners();saveScanSoon();$("tip").textContent="Four corners set from percentages. Inspect the original and read the answers again.";$("read").focus();
  });
  const system=matchMedia("(prefers-color-scheme: dark)");
  system.addEventListener("change",()=>{if(localStorage.getItem("studio.dark")===null)applyTheme(system.matches);});
  click("themeSystem",()=>{localStorage.removeItem("studio.dark");applyTheme(system.matches);say("Using the device’s light/dark preference.");});
}
if(typeof module!=="undefined")module.exports=FrontendGeometry;
