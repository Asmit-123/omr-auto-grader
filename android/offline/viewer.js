"use strict";
// Both layers use the same pixel dimensions and scroll container.
const port=$("photoPort"), plane=$("photoPlane");
let magnification=1;
function positionPhoto(scale, x=.5, y=.5) {
    magnification=Math.max(1,Math.min(16,scale));
    const fit=Math.min(port.clientWidth/current.width,port.clientHeight/current.height);
    const width=current.width*fit*magnification;
    const height=current.height*fit*magnification;
    plane.style.width=width+"px";
    plane.style.height=height+"px";
    plane.style.marginTop=Math.max(0,(port.clientHeight-height)/2)+"px";
    port.scrollLeft=x*width-port.clientWidth/2;
    port.scrollTop=y*height-port.clientHeight/2;
    $("zoomOut").disabled=magnification<=1;
    $("zoomIn").disabled=magnification>=16;
}
function zoomBy(factor) {
    const center=(scroll,size,extent)=>size>=extent ? .5 : (scroll+size/2)/extent;
    positionPhoto(magnification*factor,
        center(port.scrollLeft,port.clientWidth,plane.offsetWidth),
        center(port.scrollTop,port.clientHeight,plane.offsetHeight));
}
function showLayer(graded) {
    $("gradedLayer").hidden=!graded;
    $("togglePhoto").textContent=graded?"Show original":"Show graded";
}
function inspectPhoto(question) {
    if (!current || !feedback || $("viewer").open) return;
    const outline=question?.outline;
    const marked=Array.isArray(outline) && outline.length===4 &&
        outline.every(p=>Array.isArray(p) && p.length===2 &&
            p.every(v=>Number.isFinite(v) && v>=0 && v<=1));
    $("viewLabel").textContent="Sheet "+result.id+(marked?" | Q"+question.number:"");
    $("rowMarker").hidden=!marked;
    $("rowMarker").style.display=marked?"block":"none";
    $("gradedLayer").src=feedback;
    current.setAttribute("aria-label","Original student photo");
    plane.prepend(current);
    showLayer(false);
    $("viewer").showModal();
    if (!marked) return positionPhoto(1);
    $("rowBorder").setAttribute("points",outline.map(p=>p.join(",")).join(" "));
    const xs=outline.map(p=>p[0]), ys=outline.map(p=>p[1]);
    const width=Math.max(...xs)-Math.min(...xs);
    const height=Math.max(...ys)-Math.min(...ys);
    const fit=Math.min(port.clientWidth/current.width,port.clientHeight/current.height);
    const focus=Math.min(.88*port.clientWidth/(current.width*width),
        .55*port.clientHeight/(current.height*height));
    positionPhoto(focus/fit,Math.min(...xs)+width/2,Math.min(...ys)+height/2);
}
$("compare").onclick=()=>inspectPhoto();
$("togglePhoto").onclick=()=>showLayer($("gradedLayer").hidden);
$("zoomIn").onclick=()=>zoomBy(1.6);
$("zoomOut").onclick=()=>zoomBy(1/1.6);
$("fitPhoto").onclick=()=>positionPhoto(1);
$("closeViewer").onclick=()=>$("viewer").close();
$("viewer").onclose=()=>{
    plane.querySelector("canvas")?.remove();
    $("gradedLayer").removeAttribute("src");
};
