"""Build the installable browser edition with the same offline runtime as Android."""
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "dist" / "studio-web"


def build(archive=True):
    from android.fetch_name_models import ensure
    ensure()
    camera = ROOT / "omr_grader/camera"
    android = ROOT / "android/offline"
    OUT.mkdir(parents=True, exist_ok=True)
    files = {}
    for source in (camera / "studio").rglob("*"):
        if source.is_file() and source.suffix != ".partial" and "__pycache__" not in source.parts:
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
<script>window.studioOffline=true;window.studioPWA=true;
if("serviceWorker" in navigator)navigator.serviceWorker.register("./sw.js");</script></head>""")
    # The first page must wait for control before requesting virtual model URLs.
    files["name-ocr.js"] = b"""await (async()=>{
if(typeof window==="undefined"||!window.studioPWA)return;
let timer;
try{await Promise.race([
 (async()=>{await navigator.serviceWorker.ready;
  if(!navigator.serviceWorker.controller)await new Promise(resolve=>{
   const check=()=>{if(navigator.serviceWorker.controller){
    navigator.serviceWorker.removeEventListener('controllerchange',check);resolve();}};
   navigator.serviceWorker.addEventListener('controllerchange',check);check();
  });
 })(),
 new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Offline name files are not ready. Reload or enter the name manually.')),60000);})
]);}finally{clearTimeout(timer);}
})();
""" + files["name-ocr.js"]
    files["icon.svg"] = b"""<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
<rect width="512" height="512" rx="108" fill="#5141ca"/>
<path d="M114 120h284v272H114z" stroke="white" stroke-width="28" fill="none"/>
<path d="M174 246l65 64 107-117" stroke="white" stroke-width="38" fill="none"/></svg>"""
    files["manifest.webmanifest"] = json.dumps(dict(
        name="OMR Exam Studio", short_name="OMR Studio", start_url="./index.html",
        display="standalone", background_color="#f1f4fa", theme_color="#5141ca",
        icons=[dict(src="icon.svg", sizes="any", type="image/svg+xml")])).encode()
    # Cache Storage rejected the 344 MB encoder in Chrome. Cache smaller parts
    # and stream their exact original bytes to the model loader.
    chunks = {}
    chunk_size = 64 * 1024 * 1024
    for name in list(files):
        if not name.endswith(".onnx") or len(files[name]) <= chunk_size:
            continue
        data = files.pop(name)
        parts = []
        for offset in range(0, len(data), chunk_size):
            part = f"{name}.part{len(parts):03d}"
            files[part] = memoryview(data)[offset:offset+chunk_size]
            parts.append(part)
        chunks[name] = dict(bytes=len(data), parts=parts)
    files["model-chunks.json"] = json.dumps(chunks, sort_keys=True).encode()
    content_hash = hashlib.sha256()
    for name in sorted(files):
        content_hash.update(files[name])
    fingerprint = content_hash.hexdigest()[:16]
    worker = """const cacheName="omr-studio-@ID@", paths=@FILES@, models=@CHUNKS@;
const basicName=cacheName+'-names',enhancedName=cacheName+'-enhanced';
const bucket=path=>path.startsWith('ocr/enhanced/')?enhancedName:path.startsWith('ocr/')?basicName:cacheName;
async function cacheTier(name,required){
 const cache=await caches.open(name);
 try{for(const path of paths.filter(path=>bucket(path)===name))await cache.add(path);return true;}
 catch(error){await caches.delete(name);if(required)throw error;return false;}
}
self.addEventListener("install",e=>e.waitUntil((async()=>{
 await cacheTier(cacheName,true);
 if(await cacheTier(basicName,false))await cacheTier(enhancedName,false);
})()));
self.addEventListener("activate",e=>e.waitUntil((async()=>{
 await Promise.all((await caches.keys()).filter(k=>k.startsWith("omr-studio-")&&![cacheName,basicName,enhancedName].includes(k)).map(k=>caches.delete(k)));
 await self.clients.claim();
})()));
self.addEventListener("fetch",e=>{
 if(e.request.method!=="GET"||!e.request.url.startsWith(self.registration.scope))return;
 const url=new URL(e.request.url);
 if(url.pathname.endsWith("/"))url.pathname+="index.html";
 e.respondWith((async()=>{
  const relative=url.pathname.slice(new URL(self.registration.scope).pathname.length);
  const cache=await caches.open(bucket(relative));
  const model=Object.prototype.hasOwnProperty.call(models,relative)?models[relative]:null;
  if(!model)return(await cache.match(url.href,{ignoreSearch:true}))||fetch(e.request);
  let part=0,reader;
  const body=new ReadableStream({
   async pull(controller){try{while(true){
    if(!reader){
     if(part===model.parts.length){controller.close();return;}
     const key=new URL(model.parts[part++],self.registration.scope).href;
     const response=(await cache.match(key))||await fetch(key);
     if(!response.ok||!response.body)throw Error('Missing offline name model part.');
     reader=response.body.getReader();
    }
    const next=await reader.read();
    if(next.done){reader.releaseLock();reader=null;continue;}
    controller.enqueue(next.value);return;
   }}catch(error){controller.error(error);}},
   async cancel(reason){if(reader)await reader.cancel(reason);}
  });
  return new Response(body,{headers:{'Content-Type':'application/octet-stream','Content-Length':String(model.bytes)}});
 })());
});"""
    files["sw.js"] = worker.replace("@ID@", fingerprint).replace("@FILES@", json.dumps(sorted(files))).replace("@CHUNKS@", json.dumps(chunks)).encode()
    for name, data in files.items():
        path = OUT / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    # Archive only the enumerated files, never incidental local data.
    if archive:
        import zipfile
        with zipfile.ZipFile(OUT.with_suffix(".zip"), "w", zipfile.ZIP_DEFLATED) as package:
            for name, data in files.items():
                package.writestr(name, data)


if __name__ == "__main__":
    build()
