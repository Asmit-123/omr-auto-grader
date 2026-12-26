const test=require('node:test'),assert=require('node:assert/strict');
const {setTimeout:wait}=require('node:timers/promises');
async function setup(t,options={}){
 const original=global.Worker,workers=[];
 class FakeWorker{constructor(){workers.push(this)}postMessage(data){this.job=data}terminate(){this.stopped=true}reply(){this.onmessage({data:{id:this.job.id,result:{name:'Example'},stats:{model:'printed',loads:1,inferences:1}}})}}
 global.Worker=FakeWorker;
 const {NameReaderClient}=await import('../omr_grader/camera/studio/name-client.js');
 const client=new NameReaderClient(options);t.after(()=>{client.cancel();global.Worker=original});
 return {client,workers};
}
test('warm name reads reuse one worker and idle workers are released',async t=>{
 const {client,workers}=await setup(t,{idleMs:20});
 const a=client.read('image','printed');await wait(0);workers[0].reply();assert.equal((await a).name,'Example');
 const b=client.read('image','printed');await wait(0);workers[0].reply();await b;
 assert.equal(client.stats().created,1);await wait(40);assert.equal(client.stats().active,false);assert.equal(client.stats().terminated,1);
});
test('cancelling rejects the read and ignores late responses',async t=>{
 const {client,workers}=await setup(t);const a=client.read('image','printed');const rejected=assert.rejects(a,{name:'AbortError'});
 await wait(0);const old=workers[0];client.cancel();await rejected;assert.ok(old.stopped);
 const b=client.read('image2','printed');await wait(0);old.reply();assert.ok(client.stats().pending);workers[1].reply();assert.equal((await b).name,'Example');
});
test('enhanced model workers are released immediately',async t=>{
 const {client,workers}=await setup(t);const a=client.read('image','handwritten');await wait(0);
 workers[0].onmessage({data:{id:workers[0].job.id,result:{name:'Example'},stats:{model:'enhanced',loads:2,inferences:6}}});await a;assert.equal(client.stats().active,false);
});
test('a timed out name read frees the worker',async t=>{
 const {client,workers}=await setup(t,{timeoutMs:20});await assert.rejects(client.read('image','printed'),/timed out/);assert.ok(workers[0].stopped);assert.equal(client.stats().pending,false);
});


test('cancelling while waiting for offline setup removes listeners without starting a worker',async t=>{
 const descriptor=Object.getOwnPropertyDescriptor(global,'navigator'),listeners=new Set();
 global.studioPWA=true;
 Object.defineProperty(global,'navigator',{configurable:true,value:{serviceWorker:{controller:null,addEventListener:(_,f)=>listeners.add(f),removeEventListener:(_,f)=>listeners.delete(f)}}});
 t.after(()=>{delete global.studioPWA;if(descriptor)Object.defineProperty(global,'navigator',descriptor);else delete global.navigator});
 const {client,workers}=await setup(t);const a=client.read('image','printed');
 const rejected=assert.rejects(a,{name:'AbortError'});assert.equal(listeners.size,1);client.cancel();await rejected;await wait(0);
 assert.equal(listeners.size,0);assert.equal(workers.length,0);
});
