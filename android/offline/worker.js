// Load the Python runtime, wheels, and engine exclusively from the APK.
async function boot() {
    const indexURL = new URL("runtime/", self.location.href).href;
    importScripts(indexURL + "pyodide.js");
    const py = await loadPyodide({indexURL});
    await py.loadPackage(["numpy","opencv-python"]);
    for (const file of ["engine.py","studio_engine.py","grade_bridge.py"]) {
        const response = await fetch(file);
        if (!response.ok) throw new Error("Missing asset: " + file);
        py.FS.writeFile(file, await response.text());
    }
    py.runPython("from grade_bridge import response");
    let lastJob=null;
    self.onmessage = ({data}) => {
        if(data.mode==="runtime-stats"){
            self.postMessage({runtimeStats:{heapCapacityBytes:py._module.HEAPU8.byteLength,
                temporaryFiles:["/tmp/feedback.rgba","/tmp/sheet.rgba"].filter(name=>py.FS.analyzePath(name).exists),lastJob},id:data.id});
            return;
        }
        const {pixels, ...job} = data;
        const started=performance.now();
        try {
            py.FS.writeFile("/tmp/sheet.rgba", new Uint8Array(pixels),{canOwn:true});
            const inputOwned=py.FS.lookupPath("/tmp/sheet.rgba").node.contents.buffer===pixels;
            lastJob={inputBytes:pixels.byteLength,inputOwned};
            py.globals.set("request_json",JSON.stringify(job));
            const result = JSON.parse(py.runPython("response(request_json)"));
            if (job.mode === "studio" || (job.mode === "teacher" && job.workspaceKey)) result.studioId = job.id;
            if (!result.error && job.mode === "student") {
                const bytes = py.FS.readFile("/tmp/feedback.rgba");
                result.feedback = bytes.buffer;
                self.postMessage(result,[bytes.buffer]);
            } else {
                self.postMessage(result);
            }
        } catch (error) {
            console.error(error);
            self.postMessage({studioId:job.id,error:"Reading failed. Try another image or restart the app."});
        } finally {
            for (const name of ["/tmp/feedback.rgba","/tmp/sheet.rgba"]) {
                if (py.FS.analyzePath(name).exists) py.FS.unlink(name);
            }
            if(lastJob)lastJob.milliseconds=performance.now()-started;
        }
    };
    self.postMessage({ready:true});
}
boot().catch(error => {
    console.error(error);
    self.postMessage({failed:true});
});
