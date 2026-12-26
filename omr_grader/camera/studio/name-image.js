// Normalize only the selected identity line. Answer pixels are never touched.
const makeCanvas = (w,h) => {
  if(typeof document==="undefined")return new OffscreenCanvas(w,h);
  const c=document.createElement("canvas");c.width=w;c.height=h;return c;
};
function inkBox(c) {
  const rgba=c.getContext("2d",{willReadFrequently:true}).getImageData(0,0,c.width,c.height).data;
  const samples=[];
  for(let i=0;i<rgba.length;i+=16) samples.push((rgba[i]+rgba[i+1]+rgba[i+2])/3);
  samples.sort((a,b)=>a-b);
  const background=samples[Math.floor(samples.length*.9)];
  if(background<100) throw Error("Name area is too dark. Retake in even light.");
  const cutoff=Math.min(200,background*.72);
  let left=c.width,right=-1,top=c.height,bottom=-1,count=0;
  const rows=new Float64Array(c.height);
  for(let y=0;y<c.height;y++) for(let x=0;x<c.width;x++) {
    const k=4*(y*c.width+x),v=(rgba[k]+rgba[k+1]+rgba[k+2])/3;
    if(v<cutoff) {left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);count++;rows[y]++;}
  }
  if(count<20 || right-left<5 || bottom-top<5 || count>c.width*c.height*.65)
    throw Error("No clear name line in this area. Select the handwriting without the field label.");
  return {left,top,width:right-left+1,height:bottom-top+1,
    score:rows.reduce((sum,n)=>sum+n*n,0),background};
}
async function encodeCanvas(canvas) {
  if(canvas.toDataURL)return canvas.toDataURL("image/png");
  return new FileReaderSync().readAsDataURL(await canvas.convertToBlob({type:"image/png"}));
}
async function prepareBase(source,deskew) {
  const image=await createImageBitmap(await(await fetch(source)).blob());
  try {
    const scale=Math.min(1,1600/Math.max(image.width,image.height));
    let c=makeCanvas(Math.max(1,Math.round(image.width*scale)),Math.max(1,Math.round(image.height*scale)));
    const ctx=c.getContext("2d",{willReadFrequently:true});
    ctx.fillStyle="white";ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(image,0,0,c.width,c.height);
    let box=inkBox(c);
    if(deskew) {
      let best=c,bestBox=box;
      for(const degrees of [-6,-4,-2,2,4,6]) {
        const side=Math.ceil(Math.hypot(c.width,c.height));
        const rotated=makeCanvas(side,side),r=rotated.getContext("2d",{willReadFrequently:true});
        r.fillStyle="white";r.fillRect(0,0,side,side);r.translate(side/2,side/2);r.rotate(degrees*Math.PI/180);r.drawImage(c,-c.width/2,-c.height/2);
        const candidate=inkBox(rotated);
        if(candidate.score>bestBox.score*1.08) {
          if(best!==c)best.width=0;
          best=rotated;bestBox=candidate;
        } else rotated.width=0;
      }
      if(best!==c)c.width=0;
      c=best;box=bestBox;
    }
    return {canvas:c,box};
  } finally {image.close();}
}
function slant(base,shear) {
  if(!shear)return base;
  const c=base.canvas,extra=Math.ceil(Math.abs(shear)*c.height);
  const canvas=makeCanvas(c.width+extra*2,c.height),ctx=canvas.getContext("2d");
  ctx.fillStyle="white";ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.transform(1,0,shear,1,extra-shear*c.height/2,0);ctx.drawImage(c,0,0);
  return {canvas,box:inkBox(canvas)};
}
async function crop(base,padding) {
  const {canvas,box}=base,margin=Math.max(12,Math.round(box.height*padding));
  const out=makeCanvas(box.width+margin*2,box.height+margin*2),ctx=out.getContext("2d");
  try {
    ctx.fillStyle="white";ctx.fillRect(0,0,out.width,out.height);
    ctx.drawImage(canvas,box.left,box.top,box.width,box.height,margin,margin,box.width,box.height);
    return await encodeCanvas(out);
  } finally {out.width=0;}
}
export async function prepareNameLine(source,{padding=.6,deskew=true,shear=0}={}) {
  if(!Number.isFinite(shear)||Math.abs(shear)>.4||!Number.isFinite(padding)||padding<0||padding>2)
    throw Error("Check the name image settings.");
  const base=await prepareBase(source,deskew);let adjusted;
  try {adjusted=slant(base,shear);return await crop(adjusted,padding);}
  finally {base.canvas.width=0;if(adjusted&&adjusted!==base)adjusted.canvas.width=0;}
}
export async function prepareNameViews(source) {
  const base=await prepareBase(source,true);let adjusted;
  try {
    const neutralA=await crop(base,.6),neutralB=await crop(base,1);
    adjusted=slant(base,-.2);
    return [source,neutralA,neutralB,await crop(adjusted,1),await crop(adjusted,2)];
  } finally {base.canvas.width=0;if(adjusted)adjusted.canvas.width=0;}
}
