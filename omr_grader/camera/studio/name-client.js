async function offlineReady(signal){
  if(!globalThis.studioPWA)return;
  if(navigator.serviceWorker.controller)return;
  await new Promise((resolve,reject)=>{
    const cleanup=()=>{navigator.serviceWorker.removeEventListener("controllerchange",check);signal.removeEventListener("abort",abort);};
    const check=()=>{if(navigator.serviceWorker.controller){
      cleanup();resolve();}};
    const abort=()=>{cleanup();reject(new DOMException("Name reading cancelled.","AbortError"));};
    navigator.serviceWorker.addEventListener("controllerchange",check);
    signal.addEventListener("abort",abort,{once:true});
    if(signal.aborted)abort();else check();
  });
}
export class NameReaderClient {
  constructor({idleMs=15000,timeoutMs=120000}={}){
    this.idleMs=idleMs;this.timeoutMs=timeoutMs;this.sequence=0;
    this.worker=null;this.pending=null;this.created=0;this.terminated=0;
  }
  stats(){return {active:!!this.worker,pending:!!this.pending,created:this.created,terminated:this.terminated,last:this.last||null};}
  release(){
    clearTimeout(this.idleTimer);
    if(this.worker){this.worker.terminate();this.worker=null;this.terminated++;}
  }
  cancel(){
    const ticket=this.pending;this.pending=null;
    if(ticket){clearTimeout(ticket.timer);ticket.controller.abort();ticket.reject(new DOMException("Name reading cancelled.","AbortError"));}
    this.release();
  }
  read(image,mode){
    if(this.pending)return Promise.reject(Error("A name is already being read."));
    clearTimeout(this.idleTimer);
    return new Promise((resolve,reject)=>{
      const ticket={id:++this.sequence,resolve,reject,controller:new AbortController()};this.pending=ticket;
      ticket.timer=setTimeout(()=>this.fail(ticket,Error("Name reading timed out. Try again or enter it manually.")),this.timeoutMs);
      this.begin(ticket,image,mode).catch(error=>this.fail(ticket,error));
    });
  }
  fail(ticket,error){
    if(this.pending!==ticket)return;
    clearTimeout(ticket.timer);this.pending=null;ticket.controller.abort();this.release();ticket.reject(error);
  }
  async begin(ticket,image,mode){
    await offlineReady(ticket.controller.signal);
    if(this.pending!==ticket)return;
    if(!this.worker){
      this.worker=new Worker(new URL("./name-worker.js",import.meta.url),{type:"module"});this.created++;
      const worker=this.worker;
      worker.onerror=()=>{if(this.worker===worker&&this.pending)this.fail(this.pending,Error("Name reader could not start. Enter the name manually."));};
      worker.onmessage=({data})=>{
        const pending=this.pending;
        if(this.worker!==worker||!pending||pending.id!==data.id)return;
        if(data.error){this.fail(pending,Error(data.error));return;}
        clearTimeout(pending.timer);this.pending=null;this.last=data.stats;
        if(data.stats.model==="enhanced")this.release();
        else this.idleTimer=setTimeout(()=>this.release(),this.idleMs);
        pending.resolve(data.result);
      };
    }
    this.worker.postMessage({id:ticket.id,image,mode});
  }
}
const client=new NameReaderClient();
export const readName=(image,mode)=>client.read(image,mode);
export const cancelNameReading=()=>client.cancel();
export const nameReaderStats=()=>client.stats();
