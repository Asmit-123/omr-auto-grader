const test=require('node:test'),assert=require('node:assert/strict');
const {workspaceEntries}=require('../omr_grader/camera/studio/workspace.js');

test('catalogue keeps same-named exams from different stores distinct without changing scores',()=>{
  const modern=[{id:'same',name:'Biology',keys:{A:'AB',B:'BA'},results:[{}],updated:3}];
  const original=[{id:'same',name:'Biology',questions:2,records:[{score:1.2345,review:true}],updated:2,queued:true,drafts:1}];
  const before=JSON.stringify({modern,original});
  const entries=workspaceEntries(modern,original);
  assert.deepEqual(entries.map(x=>[x.id,x.source,x.count]),[['same','studio',1],['same','classic',1]]);
  assert.equal(entries[1].queued,true);assert.equal(entries[1].drafts,1);
  assert.equal(JSON.stringify({modern,original}),before);
});

test('catalogue search normalizes English names and reports empty results without dropping stored entries',()=>{
  const original=[{id:'1',name:'Ａlgebra',records:[],session:true}];
  assert.equal(workspaceEntries([],original,'algebra').length,1);
  assert.equal(workspaceEntries([],original,'this web session').length,1);
  assert.equal(workspaceEntries([],original,'biology').length,0);
  assert.equal(original.length,1);
});
