/* First-use tour of the shared web/Android workspace. No exam writes or network calls. */
(function (global) {
  "use strict";
  const key = "omr.studio.guide.v1";
  const steps = Object.freeze([
    {view:"home", target:".workspace-intro h2", title:"Welcome to your OMR workspace", text:"A quick tour will show you all six tabs, from creating an exam to keeping a backup. Use Next and Back, or Skip tour. Your saved exams and results stay as they are."},
    {view:"home", target:"#workspaceNew", title:"Start or resume an exam", text:"Create a new exam, start a practice draft, or open a saved exam card. The library keeps your exam keys and results together on this device."},
    {view:"home", target:"#examSearch", title:"Find your saved work", text:"Search by exam name or source. Open a card to continue its workflow. Classic records keep their original grading settings."},
    {view:"setup", target:"#library", title:"Exam · choose your exam", text:"Switch between saved exams or create a new one. Reuse design and rules copies a setup for another exam. Save any edits before moving to another tab."},
    {view:"setup", target:"#teacherPhoto", title:"Read a teacher's marked key", text:"Upload a marked teacher sheet to create a separate key draft. Verify every detected answer and replace question marks before saving."},
    {view:"setup", target:"#keys", title:"Set answer keys and scoring", text:"Enter keys for sets A–D, leaving unused sets empty. Active sets need the same question count. Sections below let you assign points and penalties; bonus and cancelled questions have their own fields."},
    {view:"setup", target:"#save", title:"Save the exam", text:"Check the name, keys, scoring and option counts, then save. Save exam is the action that commits your edits. This guide only points out controls."},
    {view:"setup", target:"#rosterFile", title:"Bring in your student roster", text:"Import a CSV or first worksheet with Roll and Name columns, or type rolls and names below. Keep rolls formatted as text to retain leading zeros, then save the roster."},
    {view:"design", target:"#school", title:"Design · personalise the sheet", text:"Add the institution, instructions and a logo. Choose the paper, question columns, option count and roll settings for the form you plan to scan."},
    {view:"design", target:"#print", title:"Preview and print your forms", text:"Refresh the preview after checking the design, then download the PDF. Print at actual size. Keep all four black squares visible; the form code contains the exam ID, set and optional roll, without the answer key."},
    {view:"scan", target:"#set", title:"Scan · confirm the student and set", text:"Choose the paper set and check the roll and student name. Name recognition can suggest English names, but verify the identity before saving a result."},
    {view:"scan", target:"#photos", title:"Open photos or use the camera", text:"Open one or several sheet photos, or start the camera below. Keep the full page upright, flat and evenly lit. Auto-capture can help with a steady page after each save."},
    {view:"scan", target:"#scan", title:"Read, review and save", text:"After opening a photo, check orientation and grid corners, then read the answers. Inspect flagged marks and correct bubbles against the original. Confirm the verification checkbox before Save and continue. No photo or result is created by this tour."},
    {view:"results", target:"#excel", title:"Reports · download class results", text:"Saved results appear in the class overview and ranking. Download the Excel workbook for the class, and use individual result actions for student reports."},
    {view:"results", target:"#group", title:"Explore question and exam performance", text:"Item analysis shows difficulty and discrimination by paper set. Compare exams using matching rolls and inspect student history below. Small classes can produce unstable estimates."},
    {view:"data", target:"#transferExport", title:"Backup · transfer between devices", text:"Export a verified transfer, inspect its preview on the receiving device, then bring back the receipt. Choose whether unfinished photos should be included. These files contain private exam and student data."},
    {view:"data", target:"#backup", title:"Keep a separate backup", text:"Export the Studio library and keep the JSON file somewhere safe. Backups contain keys, layouts, rosters and results; photos stay out. Recovery copies on this device are also available here."},
    {view:"home", target:"#appGuide", title:"You're ready to start", text:"Open an exam or try a practice draft. App guide in the header replays this tour whenever you need it. Finishing or skipping is remembered on this browser or device."},
  ].map(Object.freeze));

  function cardPosition(rect, size, viewport) {
    const gap = 16, margin = 12;
    const left = viewport.left || 0, top = viewport.top || 0;
    const right = left + viewport.width, bottom = top + viewport.height;
    let x = rect.left, y = rect.bottom + gap;
    if (rect.right + gap + size.width <= right - margin) {
      x = rect.right + gap; y = rect.top;
    } else if (y + size.height > bottom - margin) y = rect.top - size.height - gap;
    const clamp = (n, lo, hi) => Math.max(lo, Math.min(n, Math.max(lo, hi)));
    return {left:clamp(x,left+margin,right-size.width-margin), top:clamp(y,top+margin,bottom-size.height-margin)};
  }

  function create(options) {
    const win = options.window || global, doc = win.document;
    let dismissed = false, root, target, index = 0, pending = 0, frame = 0;
    let card, ring, next, back, heading, copy, progress, counter, previousFocus, previousView;
    let inertNodes = [], outerWindow;
    function remembered() {
      if (dismissed) return true;
      try { return win.localStorage.getItem(key) === "done"; } catch { return false; }
    }
    function remember() {
      dismissed = true;
      try { win.localStorage.setItem(key,"done"); } catch { /* Session fallback. */ }
    }
    function viewport() {
      let bounds = {left:0,top:0,width:win.innerWidth,height:win.innerHeight};
      // A Streamlit component expands to its content height. Keep the coachmark
      // inside the visible part of its frame instead of below the browser window.
      try {
        if (win.frameElement && win.parent !== win) {
          const rect = win.frameElement.getBoundingClientRect();
          const top = Math.max(0,64-rect.top);
          const bottom = Math.min(win.innerHeight,win.parent.innerHeight-rect.top);
          if (bottom > top) bounds = {...bounds,top,height:bottom-top};
        }
      } catch { /* Embedded across origins: use this frame's viewport. */ }
      return bounds;
    }
    function place() {
      frame = 0;
      if (!root || !target?.isConnected) return;
      const v = viewport(), rect = target.getBoundingClientRect();
      card.style.maxHeight = `${Math.max(80,v.height-24)}px`;
      card.style.width = `${Math.min(370,Math.max(0,v.width-24))}px`;
      const pos = cardPosition(rect,{width:card.offsetWidth,height:card.offsetHeight},v);
      card.style.left = `${pos.left}px`; card.style.top = `${pos.top}px`;
      const left = Math.max(v.left+5,Math.min(rect.left-5,v.left+v.width-11));
      const top = Math.max(v.top+5,Math.min(rect.top-5,v.top+v.height-11));
      const right = Math.max(left+6,Math.min(rect.right+5,v.left+v.width-5));
      const bottom = Math.max(top+6,Math.min(rect.bottom+5,v.top+v.height-5));
      Object.assign(ring.style,{left:`${left}px`,top:`${top}px`,width:`${right-left}px`,height:`${bottom-top}px`});
    }
    function schedule() { if (!frame) frame = win.requestAnimationFrame(place); }
    function show() {
      const step = steps[index], ticket = ++pending;
      next.disabled = true; back.disabled = index === 0;
      heading.textContent = step.title; copy.textContent = step.text;
      counter.textContent = `APP GUIDE · ${index+1} OF ${steps.length}`;
      progress.value = index+1;
      next.textContent = index === steps.length-1 ? "Finish" : "Next";
      try { options.navigate(step.view); }
      catch (error) { dismiss(false,false); options.notify(error.message || String(error),true); return; }
      options.resize?.();
      win.requestAnimationFrame(() => {
        if (!root || ticket !== pending) return;
        target = doc.querySelector(step.target);
        if (!target || !target.getClientRects().length) target = doc.getElementById(step.view);
        target?.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"});
        place(); next.disabled = false; next.focus({preventScroll:true});
      });
    }
    function onKey(event) {
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); dismiss(); }
      else if (event.key === "Tab" && root) {
        const controls = [...card.querySelectorAll("button:not(:disabled)")];
        const current = controls.indexOf(doc.activeElement);
        event.preventDefault(); event.stopPropagation();
        controls[(current+(event.shiftKey?-1:1)+controls.length)%controls.length].focus();
      }
    }
    function dismiss(save = true, restore = true) {
      if (!root) return;
      if (save) remember();
      pending++; root.remove(); root = null; target = null;
      for (const [node,wasInert] of inertNodes) node.inert = wasInert;
      inertNodes = [];
      doc.removeEventListener("keydown",onKey,true);
      win.removeEventListener("resize",schedule);
      doc.removeEventListener("scroll",schedule,true);
      outerWindow?.removeEventListener("scroll",schedule,true);
      outerWindow?.removeEventListener("resize",schedule);
      win.cancelAnimationFrame(frame); frame = 0;
      if (restore && options.canStart()) {
        try { options.navigate(previousView); } catch { /* Closing is always allowed. */ }
      }
      if (previousFocus?.isConnected && previousFocus.getClientRects().length) previousFocus.focus({preventScroll:true});
      options.resize?.();
    }
    function start() {
      if (root) { index=0; show(); return true; }
      if (!options.canStart()) {
        options.notify("Save or discard exam edits and finish the current scan before starting the app guide.");
        return false;
      }
      previousFocus = doc.activeElement;
      previousView = doc.querySelector('nav [aria-current="page"]')?.dataset.view || "home";
      root = doc.createElement("div"); root.id = "studioGuide";
      root.innerHTML = `<div class="guide-shield"></div><div class="guide-ring" aria-hidden="true"></div>
        <article class="guide-card" role="dialog" aria-modal="true" aria-labelledby="guideTitle" aria-describedby="guideCopy">
          <div class="guide-counter"></div><div aria-live="polite"><h2 id="guideTitle"></h2><p id="guideCopy"></p></div>
          <progress max="${steps.length}" aria-label="App guide progress"></progress>
          <div class="guide-actions"><button class="guide-skip" type="button">Skip tour</button><button class="guide-back" type="button">Back</button><button class="guide-next" type="button">Next</button></div>
        </article>`;
      doc.body.append(root);
      card=root.querySelector(".guide-card"); ring=root.querySelector(".guide-ring");
      next=root.querySelector(".guide-next"); back=root.querySelector(".guide-back");
      heading=root.querySelector("h2"); copy=root.querySelector("p");
      counter=root.querySelector(".guide-counter"); progress=root.querySelector("progress");
      root.querySelector(".guide-skip").onclick=()=>dismiss();
      back.onclick=()=>{if(index>0){index--;show();}};
      next.onclick=()=>{if(index===steps.length-1)dismiss();else{index++;show();}};
      inertNodes = [...doc.querySelectorAll("body > header, body > nav, body > main")].map(node=>[node,node.inert]);
      for (const [node] of inertNodes) node.inert=true;
      doc.addEventListener("keydown",onKey,true);
      win.addEventListener("resize",schedule);
      doc.addEventListener("scroll",schedule,true);
      try { if(win.frameElement && win.parent!==win){outerWindow=win.parent;outerWindow.addEventListener("scroll",schedule,true);outerWindow.addEventListener("resize",schedule);} } catch { outerWindow=null; }
      index=0; show(); return true;
    }
    return {start,dismiss,remembered,maybeStart:()=>{if(!root&&!remembered()&&options.canStart())return start();return false;}};
  }
  const api = {steps,create,cardPosition};
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.OMRGuide = api;
})(typeof window !== "undefined" ? window : globalThis);
