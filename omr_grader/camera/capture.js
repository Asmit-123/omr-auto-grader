// Shared by the Android capture screen and Streamlit. No frames leave this module
// until the user confirms a still image.
function frameQuality(pixels, width, height, previous) {
    const gray = new Uint8Array(width * height);
    const histogram = new Uint32Array(256);
    let motion = 0;
    for (let i = 0; i < gray.length; i++) {
        const value = (pixels[4*i] + 2*pixels[4*i+1] + pixels[4*i+2]) >> 2;
        gray[i] = value;
        histogram[value]++;
        if (previous && previous.length === gray.length) motion += Math.abs(value-previous[i]);
    }
    const fail = message => ({gray, message, ready:false});
    if (width > height) return fail("Turn the phone upright.");
    let bright = 255, count = 0;
    while (bright && count < gray.length * .15) count += histogram[bright--];
    if (bright < 125) return fail("Add more light without casting a shadow.");
    const threshold = bright * .72;
    // Trace the first sustained bright run on several horizontal and vertical lines.
    function extent(start, step, size) {
        let run = 0;
        for (let i=0; i<size; i++) {
            run = gray[start + i*step] > threshold ? run+1 : 0;
            if (run === 5) return i-4;
        }
        return size;
    }
    const edges = [[],[],[],[]];
    for (const f of [.34,.42,.5,.58,.66]) {
        const x = Math.floor(f * width), y = Math.floor(f * height);
        edges[0].push(extent(y*width, 1, width));
        edges[1].push(extent(y*width+width-1, -1, width));
        edges[2].push(extent(x, width, height));
        edges[3].push(extent((height-1)*width+x, -width, height));
    }
    const [l,r,t,b] = edges.map(line => line.sort((a,b)=>a-b)[2]);
    if (Math.min(l,r,t,b) < 3) return fail("Show all four edges against a darker surface.");
    const w = width-l-r, h = height-t-b;
    if (h < .58*height || w < .5*width) return fail("Move closer and fill the frame.");
    if (Math.abs(l-r) > .15*width || Math.abs(t-b) > .15*height) return fail("Centre the page.");
    if (w/h < .54 || w/h > .87 || edges.some(line => line[3]-line[1] > .035*width))
        return fail("Keep the phone parallel to the page.");
    let detail = 0, dark = 0;
    for (let y=t+6; y<t+h-6; y++) {
        for (let x=l+6; x<l+w-6; x++) {
            const i = y*width + x;
            if (gray[i] < threshold) dark++;
            if (Math.abs(4*gray[i]-gray[i-1]-gray[i+1]-gray[i-width]-gray[i+width]) > 55) detail++;
        }
    }
    if (dark > w*h*.38) return fail("Reduce heavy shadows on the page.");
    if (detail < w*h*.005 || dark < w*h*.004) return fail("Focus on the printed bubbles.");
    if (!previous || previous.length !== gray.length || motion / gray.length > 4)
        return fail("Hold still.");
    return {gray, message:"Page aligned", ready:true, box:[l/width,t/height,w/width,h/height]};
}

function mountCamera(root, onUse, offline = false) {
    const get = selector => root.querySelector(selector);
    const video = get("video"), still = get("canvas"), viewport = get(".viewport");
    const guide = get(".outline"), hint = get(".hint"), automatic = get("input");
    const start = get(".start"), manual = get(".manual"), accept = get(".accept");
    const reset = get(".reset"), stop = get(".stop");
    const probe = document.createElement("canvas");
    const ctx = probe.getContext("2d", {willReadFrequently:true});
    let previous, stream, timer, epoch=0, stable=0, since=0;
    if (offline) {
        get("small").textContent = "Preview and save on this device. Upload the saved JPEG in OMR Auto-Grader.";
        accept.textContent = "Save JPEG";
    }
    function status(message) {
        if (hint.textContent !== message) hint.textContent = message;
    }
    function close() {
        epoch++;
        clearInterval(timer);
        if (stream) stream.getTracks().forEach(track => track.stop());
        stream = null;
        video.srcObject = null;
        previous = null;
        stable = 0;
    }
    function idle(message) {
        close();
        viewport.hidden = manual.hidden = accept.hidden = reset.hidden = stop.hidden = true;
        start.hidden = false;
        still.width = still.height = 0;
        status(message);
    }
    function freeze() {
        if (!stream || !video.videoWidth || video.readyState < 2) return;
        const scale = Math.min(1, 2800/Math.max(video.videoWidth, video.videoHeight));
        still.width = Math.round(video.videoWidth*scale);
        still.height = Math.round(video.videoHeight*scale);
        still.getContext("2d").drawImage(video,0,0,still.width,still.height);
        close();
        video.hidden = manual.hidden = guide.hidden = stop.hidden = true;
        still.hidden = accept.hidden = reset.hidden = false;
        status("Check the entire sheet and make sure every row is sharp.");
    }
    function inspect() {
        if (!stream || !video.videoWidth || video.readyState < 2) return;
        const ratio = Math.min(1, 480/Math.max(video.videoWidth,video.videoHeight));
        const w = Math.round(video.videoWidth*ratio), h = Math.round(video.videoHeight*ratio);
        if (w !== probe.width || h !== probe.height) {
            probe.width = w; probe.height = h;
            previous = null; stable = 0;
        }
        ctx.drawImage(video,0,0,w,h);
        const result = frameQuality(ctx.getImageData(0,0,w,h).data,w,h,previous);
        previous = result.gray;
        guide.classList.toggle("ready", result.ready);
        guide.removeAttribute("style");
        if (result.box) {
            const [x,y,width,height] = result.box;
            Object.assign(guide.style,{inset:"auto",left:x*100+"%",top:y*100+"%",width:width*100+"%",height:height*100+"%"});
        }
        if (result.ready && automatic.checked) {
            if (!stable++) since = performance.now();
            status("Page aligned. Hold still to capture.");
            if (stable >= 6 && performance.now()-since >= 900) freeze();
        } else {
            stable = 0;
            status(result.message);
        }
    }
    async function open() {
        idle("Requesting camera access…");
        if (!navigator.mediaDevices?.getUserMedia) {
            idle(offline ? "Camera unavailable. Check Android System WebView." : "Camera needs HTTPS or localhost. You can also upload a photo.");
            return;
        }
        start.hidden = true;
        stop.hidden = false;
        const token = epoch;
        try {
            const source = await navigator.mediaDevices.getUserMedia({
                video:{facingMode:{ideal:"environment"},width:{ideal:2560},height:{ideal:1920}}, audio:false
            });
            if (token !== epoch) {
                source.getTracks().forEach(track => track.stop());
                return;
            }
            stream = source;
            source.getVideoTracks()[0].onended = () => {
                if (token === epoch) idle("Camera disconnected. Start again.");
            };
            video.srcObject = source;
            viewport.hidden = video.hidden = guide.hidden = false;
            await video.play();
            if (token !== epoch) return;
            manual.hidden = false;
            timer = setInterval(inspect,160);
        } catch (err) {
            if (token === epoch) idle(err.name === "NotAllowedError" ?
                "Camera permission was denied. Allow camera access and retry." :
                "Could not start the camera. Close other camera apps and retry.");
        }
    }
    start.onclick = reset.onclick = open;
    manual.onclick = freeze;
    stop.onclick = () => idle("Camera stopped.");
    accept.onclick = () => {
        if (!still.width) return;
        const photo = still.toDataURL("image/jpeg",.95);
        if (!photo.startsWith("data:image/jpeg;base64,")) {
            status("Could not encode the photo. Retake it.");
            return;
        }
        onUse(photo.split(",")[1]);
        if (!offline) idle("Photo submitted. Start again to replace it.");
    };
    const pause = () => {
        if (document.hidden && !stop.hidden) idle("Camera paused. Tap start to resume.");
    };
    document.addEventListener("visibilitychange",pause);
    return () => {
        document.removeEventListener("visibilitychange",pause);
        close();
        start.onclick = reset.onclick = manual.onclick = accept.onclick = stop.onclick = null;
    };
}
