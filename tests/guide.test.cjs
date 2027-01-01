const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const {steps,create,cardPosition} = require("../omr_grader/camera/studio/guide.js");

// Small DOM adapter for lifecycle tests. Real CSS/layout still needs browser verification.
function harness({store=new Map(),blockedStorage=false,allowed=true,missingTarget=false}={}) {
  let root, current="home", active=true;
  const listeners=new Map(), frames=new Map(), visits=[];
  const doc={activeElement:null};
  function node() {
    return {isConnected:true,inert:false,style:{},disabled:false,textContent:"",offsetWidth:300,offsetHeight:260,
      getClientRects:()=>[{}],getBoundingClientRect:()=>({left:24,top:50,right:280,bottom:100}),
      scrollIntoView(){},focus(){doc.activeElement=this;}};
  }
  const heading=node(), opener=node(), main=node(), header=node(), nav=node();
  doc.activeElement=opener;
  const targets=new Map(steps.map(s=>[s.target,node()]));
  const panels=new Map(steps.map(s=>[s.view,node()]));
  doc.querySelector=selector=>selector==='nav [aria-current="page"]'?{dataset:{view:current}}:missingTarget?null:targets.get(selector);
  doc.getElementById=id=>panels.get(id);
  doc.querySelectorAll=()=>[header,nav,main];
  doc.addEventListener=(name,fn)=>listeners.set(name,fn);
  doc.removeEventListener=name=>listeners.delete(name);
  doc.createElement=()=>{
    const controls=new Map([".guide-card",".guide-ring",".guide-next",".guide-back","h2","p",".guide-counter","progress",".guide-skip"].map(s=>[s,node()]));
    const item=node();
    item.querySelector=selector=>controls.get(selector);
    controls.get(".guide-card").querySelectorAll=()=>[".guide-skip",".guide-back",".guide-next"].map(s=>controls.get(s)).filter(n=>!n.disabled);
    item.remove=()=>{item.isConnected=false;root=null;};
    return item;
  };
  doc.body={append(item){root=item;}};
  const win={document:doc,innerWidth:320,innerHeight:844,
    requestAnimationFrame(fn){const id=frames.size+1;frames.set(id,fn);return id;},cancelAnimationFrame(id){frames.delete(id);},
    addEventListener(){},removeEventListener(){},
    get localStorage(){if(blockedStorage)throw Error("Storage blocked");return {getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};}};
  const messages=[];
  const guide=create({window:win,canStart:()=>allowed&&active,navigate:view=>{current=view;visits.push(view);},notify:message=>messages.push(message)});
  return {guide,visits,messages,store,main,opener,doc,frames,
    root:()=>root,current:()=>current,active:value=>active=value,
    flush(){for(const [id,fn] of [...frames]){frames.delete(id);fn();}},
    press(selector){const button=root.querySelector(selector);assert.equal(button.disabled,false);button.onclick();this.flush();},
    key(key,shiftKey=false){listeners.get("keydown")?.({key,shiftKey,preventDefault(){},stopPropagation(){}});this.flush();}};
}

test("tour points to existing controls and covers all six v1.0.0 Studio tabs",()=>{
  assert.deepEqual([...new Set(steps.map(s=>s.view))],["home","setup","design","scan","results","data"]);
  const html=fs.readFileSync(require.resolve("../omr_grader/camera/studio/index.html"),"utf8");
  for(const step of steps){
    assert.ok(html.includes(`id="${step.view}"`));
    if(step.target.startsWith("#"))assert.ok(html.includes(`id="${step.target.slice(1)}"`),step.target);
  }
  assert.ok(html.includes('src="guide.js"'));
  assert.ok(html.includes('href="guide.css"'));
});

test("first visit walks every step, supports Back and remembers Finish",()=>{
  const h=harness();assert.equal(h.guide.maybeStart(),true);h.flush();
  assert.equal(h.main.inert,true);
  assert.equal(h.root().querySelector(".guide-back").disabled,true);
  h.press(".guide-next");h.press(".guide-back");
  assert.equal(h.root().querySelector("h2").textContent,steps[0].title);
  for(let i=0;i<steps.length;i++){
    assert.equal(h.root().querySelector("h2").textContent,steps[i].title);
    assert.equal(h.root().querySelector("progress").value,i+1);
    h.press(".guide-next");
  }
  assert.equal(h.root(),null);assert.equal(h.main.inert,false);
  assert.equal(h.doc.activeElement,h.opener);assert.equal(h.current(),"home");
  assert.equal(h.guide.maybeStart(),false);
  assert.equal(harness({store:h.store}).guide.maybeStart(),false);
});

test("Skip and Escape remember dismissal, while explicit replay still starts",()=>{
  for(const exit of [h=>h.press(".guide-skip"),h=>h.key("Escape")]){
    const h=harness();h.guide.start();h.flush();exit(h);
    assert.equal(h.root(),null);assert.equal(h.guide.remembered(),true);
    assert.equal(h.guide.start(),true);h.flush();
    assert.equal(h.root().querySelector("h2").textContent,steps[0].title);
    assert.equal(h.guide.maybeStart(),false);
  }
});

test("blocked browser storage still permits the tour and session dismissal",()=>{
  const h=harness({blockedStorage:true});assert.equal(h.guide.maybeStart(),true);h.flush();
  h.press(".guide-skip");assert.equal(h.guide.remembered(),true);assert.equal(h.guide.maybeStart(),false);
});

test("unfinished work blocks automatic and explicit starts without navigating",()=>{
  const h=harness({allowed:false});
  assert.equal(h.guide.maybeStart(),false);assert.equal(h.messages.length,0);
  assert.equal(h.guide.start(),false);assert.equal(h.visits.length,0);assert.equal(h.root(),undefined);
  assert.match(h.messages[0],/finish the current scan/);
});

test("inactive workspaces suspend without marking the guide complete",()=>{
  const h=harness();h.guide.start();h.flush();h.active(false);h.guide.dismiss(false,false);
  assert.equal(h.guide.remembered(),false);assert.equal(h.guide.maybeStart(),false);
  h.active(true);assert.equal(h.guide.maybeStart(),true);h.flush();
});

test("keyboard focus stays in the guide and dismissal cancels pending steps",()=>{
  const h=harness();h.guide.start();h.flush();
  h.key("Tab");assert.equal(h.doc.activeElement,h.root().querySelector(".guide-skip"));
  h.key("Tab",true);assert.equal(h.doc.activeElement,h.root().querySelector(".guide-next"));
  h.guide.start();h.guide.dismiss();h.flush();assert.equal(h.root(),null);
  assert.equal(h.main.inert,false);
});

test("unavailable targets fall back to their tab without stopping navigation",()=>{
  const h=harness({missingTarget:true});h.guide.start();h.flush();
  for(let i=0;i<steps.length;i++)h.press(".guide-next");
  assert.equal(h.root(),null);assert.equal(h.guide.remembered(),true);
});

test("coachmark stays inside narrow, short, scrolled-frame and desktop viewports",()=>{
  for(const viewport of [{width:320,height:844},{width:320,height:240},{width:1280,height:900},{left:0,top:400,width:640,height:400}]){
    const size={width:Math.min(370,viewport.width-24),height:Math.min(300,viewport.height-24)};
    for(const rect of [{left:5,top:5,right:90,bottom:50},{left:900,top:1600,right:1300,bottom:1900},{left:-30,top:-400,right:100,bottom:20}]){
      const p=cardPosition(rect,size,viewport),x=viewport.left||0,y=viewport.top||0;
      assert.ok(p.left>=x+12 && p.top>=y+12);
      assert.ok(p.left+size.width<=x+viewport.width-12);
      assert.ok(p.top+size.height<=y+viewport.height-12);
    }
  }
});
