"""Build the installable browser edition with the same offline runtime as Android."""
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "dist" / "studio-web"


def build():
    camera = ROOT / "omr_grader/camera"
    android = ROOT / "android/offline"
    OUT.mkdir(parents=True, exist_ok=True)
    files = {}
    for source in (camera / "studio").rglob("*"):
        if source.is_file():
            files[source.relative_to(camera / "studio").as_posix()] = source.read_bytes()
    for source in (android / "runtime").iterdir():
        files["runtime/" + source.name] = source.read_bytes()
    for source in [camera / "studio_engine.py", ROOT / "omr_grader/engine.py",
                   android / "worker.js", android / "grade_bridge.py", android / "NOTICE.txt",
                   android / "pyodide-license.txt", android / "python-license.txt"]:
        files[source.name] = source.read_bytes()
    files["index.html"] = files["index.html"].replace(b"</head>", b"""
<link rel="manifest" href="./manifest.webmanifest">
<meta name="theme-color" content="#5141ca">
<script>window.studioOffline=true;
if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js");</script></head>""")
    files["icon.svg"] = b"""<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
<rect width="512" height="512" rx="108" fill="#5141ca"/>
<path d="M114 120h284v272H114z" stroke="white" stroke-width="28" fill="none"/>
<path d="M174 246l65 64 107-117" stroke="white" stroke-width="38" fill="none"/></svg>"""
    files["manifest.webmanifest"] = json.dumps(dict(
        name="OMR Exam Studio", short_name="OMR Studio", start_url="./index.html",
        display="standalone", background_color="#f1f4fa", theme_color="#5141ca",
        icons=[dict(src="icon.svg", sizes="any", type="image/svg+xml")])).encode()
    fingerprint = hashlib.sha256(b"".join(files[k] for k in sorted(files))).hexdigest()[:16]
    worker = """const cacheName="omr-studio-@ID@", paths=@FILES@;
self.addEventListener("install",e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(paths))));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(keys=>Promise.all(
 keys.filter(k=>k.startsWith("omr-studio-")&&k!==cacheName).map(k=>caches.delete(k))))));
self.addEventListener("fetch",e=>{
 if(e.request.method!=="GET"||!e.request.url.startsWith(self.registration.scope))return;
 const url=new URL(e.request.url);
 if(url.pathname.endsWith("/"))url.pathname+="index.html";
 e.respondWith(caches.open(cacheName).then(c=>c.match(url.href,{ignoreSearch:true})).then(r=>r||fetch(e.request)));
});"""
    files["sw.js"] = worker.replace("@ID@", fingerprint).replace("@FILES@", json.dumps(sorted(files))).encode()
    for name, data in files.items():
        path = OUT / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    # Archive only the enumerated files, never incidental local data.
    import zipfile
    with zipfile.ZipFile(OUT.with_suffix(".zip"), "w", zipfile.ZIP_DEFLATED) as archive:
        for name, data in files.items():
            archive.writestr(name, data)


if __name__ == "__main__":
    build()
