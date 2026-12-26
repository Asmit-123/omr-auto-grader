const test=require('node:test'),assert=require('node:assert/strict');
const T=require('../omr_grader/camera/studio/transfer.js');
const {validate,grade,norm}=require('../omr_grader/camera/studio/rules.js');
function exam(id='0123456789abcdef'){
 return {id,name:'Algebra',keys:{A:'ABC',B:'',C:'',D:''},sections:[{label:'All',last:3,points:2,penalty:.5}],counts:[2,3,4],bonus:[],cancel:[],roster:[],paper:'A4',digits:0,school:'',columns:1,options:4,
 results:[{roll:'001',name:'Asha',set:'A',counts:[2,3,4],picks:[[0],[],[0,2]],detected:[[0],[1],[0,2]],flags:['','Blank','Multiple'],margins:[.5,.1,.2]}]};
}
test('verified transfers preserve mixed counts, detected answers, confirmations and exact scores',async()=>{
 const source={version:1,exams:[exam()]},before=JSON.stringify(source),file=await T.pack(source,'test');
 const incoming=await T.unpack(JSON.parse(JSON.stringify(file)));
 const plans=T.plan({exams:[]},incoming,validate,norm),result=T.apply({version:1,exams:[]},plans,{},validate,()=> 'fedcba9876543210');
 assert.deepEqual(result.library.exams[0],source.exams[0]);
 assert.deepEqual(grade(result.library.exams[0],result.library.exams[0].results[0]),grade(source.exams[0],source.exams[0].results[0]));
 assert.equal(JSON.stringify(source),before);
});
test('damaged, truncated and unsupported envelopes are rejected',async()=>{
 const file=await T.pack({version:1,exams:[exam()]},'test');file.payload.exams[0].keys.A='BBB';
 await assert.rejects(T.unpack(file),/damaged/);await assert.rejects(T.unpack({format:'other'}),/damaged/);
});
test('same records in different property order are idempotent; different responses require a choice',()=>{
 const local={version:1,exams:[exam()]},incoming=structuredClone(local);
 incoming.exams[0].results[0]=Object.fromEntries(Object.entries(incoming.exams[0].results[0]).reverse());
 assert.equal(T.plan(local,incoming,validate,norm)[0].status,'unchanged');
 incoming.exams[0].results[0].picks[0]=[1];const plans=T.plan(local,incoming,validate,norm);
 assert.throws(()=>T.apply(local,plans,{},validate,()=> 'fedcba9876543210'),/Resolve/);
 const skipped=T.apply(local,plans,{[exam().id]:'skip'},validate,()=> 'fedcba9876543210');assert.deepEqual(skipped.library,local);
 const copy=T.apply(local,plans,{[exam().id]:'copy'},validate,()=> 'fedcba9876543210');assert.equal(copy.library.exams.length,2);assert.deepEqual(copy.library.exams[0],local.exams[0]);
});
test('different rules never replace local grading settings; duplicate IDs and photos fail closed',()=>{
 const local={version:1,exams:[exam()]},incoming=structuredClone(local);incoming.exams[0].sections[0].points=3;
 assert.equal(T.plan(local,incoming,validate,norm)[0].status,'conflict');
 assert.throws(()=>T.plan(local,{version:1,exams:[exam(),exam()]},validate,norm),/distinct/);
 incoming.exams[0].results.push({...incoming.exams[0].results[0],roll:'002',photo:'same'});incoming.exams[0].results[0].photo='same';
 assert.throws(()=>T.plan(local,incoming,validate,norm),/Duplicate photo/);
});
test('copy resolution cannot collide with an existing exam ID',()=>{
 const local={version:1,exams:[exam()]},incoming=structuredClone(local);incoming.exams[0].keys.A='BBB';
 assert.throws(()=>T.apply(local,T.plan(local,incoming,validate,norm),{[exam().id]:'copy'},validate,()=>exam().id),/collided/);
});
test('receipts bind to the exact outgoing transfer and expected exam outcomes',async()=>{
 const file=await T.pack({version:1,exams:[exam()]},'test'),log={id:file.id,checksum:file.checksum,examIds:[exam().id]};
 const receipt=await T.receipt(file,[{examId:exam().id,importedId:exam().id,status:'new',results:1}]);
 assert.equal((await T.checkReceipt(receipt,log)).outcomes[0].results,1);
 await assert.rejects(T.checkReceipt(receipt,{...log,checksum:'other'}),/match/);
 receipt.payload.outcomes[0].results=2;await assert.rejects(T.checkReceipt(receipt,log),/match/);
});
