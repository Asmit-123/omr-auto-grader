"use strict";
// Identity suggestions never change answer marks or choose a student roll.
function englishName(text) {
  const value = String(text).normalize("NFKC").replace(/[’‘]/g,"'").trim().replace(/\s+/g, " ");
  if (!value || value.length > 80 || !value.split(" ").every(part => /^[A-Za-z]+(?:['-][A-Za-z]+)*\.?$/.test(part)))
    throw Error("No clear English name was read. Check the crop or enter the name.");
  return value;
}
function ocrName(text) {
  const name=englishName(String(text).trim().replace(/^["“”]+|["“”,;:!?\.]+$/g,""));
  const words=name.toUpperCase().split(" ").map(word=>word.replace(/\.$/,""));
  const adjacent=words.some((word,index)=>index>0 && word.length>1 && word===words[index-1]);
  let repeated=false;
  for(let size=1;size<=words.length/2;size++) {
    if(words.length%size===0 && words.slice(0,size).some(word=>word.length>1)
        && words.every((word,index)=>word===words[index%size])) repeated=true;
  }
  if(adjacent || repeated) throw Error("The name reading repeats itself. Verify the name manually.");
  return name;
}
function nameConsensus(texts) {
  const groups=new Map();
  for(const text of texts) {
    try {
      const name=ocrName(text),key=name.toUpperCase();
      const item=groups.get(key)||{name,votes:0};item.votes++;groups.set(key,item);
    } catch (_) { /* Unreadable text is retained as a failed view. */ }
  }
  const ordered=[...groups.values()].sort((a,b)=>b.votes-a.votes);
  const winner=ordered[0];
  return {name:winner && winner.votes>=2 && winner.votes>(ordered[1]?.votes||0)?winner.name:"",
    candidates:ordered.map(item=>item.name)};
}
function handwritingConsensus(texts,enhancedText="") {
  const neutral=nameConsensus(texts.slice(0,3));
  const slanted=nameConsensus(texts.slice(3,5));
  const candidates=[...new Set([...neutral.candidates,...slanted.candidates])];
  let name=neutral.name && slanted.candidates.some(name=>name.toUpperCase()===neutral.name.toUpperCase())
    ? neutral.name : "";
  // After rejecting decoder loops, two unopposed readings in different
  // geometry groups can still corroborate the same spelling.
  if(!name && neutral.candidates.length===1 && slanted.candidates.length===1
      && neutral.candidates[0].toUpperCase()===slanted.candidates[0].toUpperCase())
    name=neutral.candidates[0];
  if(!name && enhancedText) {
    try {
      const enhanced=ocrName(enhancedText);
      if(candidates.some(candidate=>candidate.toUpperCase()===enhanced.toUpperCase())) name=enhanced;
    } catch (_) { /* A larger model must agree with an existing visual reading. */ }
  }
  return {name,candidates};
}
function bubbleName(pixels, width, height, bounds, positions) {
  if (!Array.isArray(bounds) || bounds.length !== 4 || !bounds.every(Number.isFinite)
      || bounds[2] < bounds[0] || bounds[3] <= bounds[1]
      || pixels.length !== width*height*4)
    throw Error("Check the name grid area.");
  if (!Number.isInteger(positions) || positions < 1 || positions > 40)
    throw Error("Use 1 to 40 name positions.");
  const [x0, y0, x1, y1] = bounds;
  const dx = (x1-x0)/(positions-1 || 1), dy = (y1-y0)/25;
  const radius = Math.floor(Math.min(positions > 1 ? dx : dy, dy)*.18);
  if (radius < 2 || x0 < radius || y0 < radius || x1+radius >= width || y1+radius >= height)
    throw Error("Choose a larger, fully visible name grid.");
  let name = "", ended = false;
  for (let col=0; col<positions; col++) {
    const levels=[];
    for(let row=0;row<26;row++) {
      const x=Math.round(x0+col*dx), y=Math.round(y0+row*dy);
      let sum=0, n=0;
      for(let b=-radius;b<=radius;b++) for(let a=-radius;a<=radius;a++) {
        if(a*a+b*b>radius*radius) continue;
        const k=4*((y+b)*width+x+a);
        sum+=(pixels[k]+pixels[k+1]+pixels[k+2])/3; n++;
      }
      levels.push(sum/n);
    }
    const background=[...levels].sort((a,b)=>a-b)[23];
    if(background<150) throw Error("Name grid is too dark. Retake in even light.");
    const ink=levels.map(v=>1-v/background);
    const picks=ink.flatMap((v,i)=>v>.55?[i]:[]);
    if(picks.length>1 || ink.some(v=>v>.2 && v<=.55))
      throw Error("Unclear or multiple name bubbles. Verify the name manually.");
    if(!picks.length) { ended=true; continue; }
    if(ended && name) name+=" ";
    ended=false;
    name+=String.fromCharCode(65+picks[0]);
  }
  return englishName(name);
}
const nameRules={englishName,bubbleName,ocrName,nameConsensus,handwritingConsensus};

if(typeof module!=="undefined") module.exports=nameRules;
else globalThis.OMRNameRules=nameRules;
