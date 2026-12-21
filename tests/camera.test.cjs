// Run with node --test tests/camera.test.cjs
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const source = fs.readFileSync(path.resolve(__dirname, "../omr_grader/camera/capture.js"), "utf8");
const frameQuality = vm.runInNewContext(source + "\nframeQuality");

function frame({x=48, y=54, w=264, h=372, white=235, printed=true} = {}, previous) {
    const pixels = new Uint8Array(360 * 480 * 4);
    for (let i=0; i<360*480; i++) {
        const a = i%360-x, b = Math.floor(i/360)-y;
        let tone = 38;
        if (a>=0 && a<w && b>=0 && b<h) {
            tone = white;
            if (printed && a>24 && a<w-24 && b>50 && b<h-50 &&
                Math.abs(Math.hypot(a%28-14,b%25-12)-6)<1.5) tone = 28;
        }
        pixels.fill(tone, 4*i, 4*i+3);
    }
    return frameQuality(pixels,360,480,previous);
}
test("steady portrait needs more than one observation",()=>{
    const first=frame();
    assert.equal(first.ready,false);
    assert.equal(frame({},first.gray).ready,true);
    assert.equal(frame({x:64},first.gray).ready,false);
});
for (const [condition, options] of Object.entries({
    dim:{white:96}, edge:{x:0}, small:{x:105,y:130,w:150,h:220},
    blank:{printed:false}, offset:{x:12}, wrongAspect:{y:90,h:295,w:282}
})) test("no automatic capture for "+condition,()=>{
    assert.equal(frame(options,frame(options).gray).ready,false);
});
