const test=require('node:test'),assert=require('node:assert/strict');
const geometry=require('../omr_grader/camera/studio/frontend.js');
test('keyboard coordinates preserve the operator’s normalized points without guessing',()=>{
 assert.deepEqual(geometry.points(['9','25','91','25','91','94','9','94']),[[.09,.25],[.91,.25],[.91,.94],[.09,.94]]);
 assert.deepEqual(geometry.rectangle(['0','0','100','100']),[[0,0],[1,1]]);
});
test('empty, non-finite, out-of-range and incomplete coordinates are rejected',()=>{
 for(const values of [['','20','80','90'],['NaN','20','80','90'],['Infinity','20','80','90'],['-1','20','80','90'],['0','20','101','90'],['1','2','3']])assert.throws(()=>geometry.points(values),/coordinate/);
});
test('a name or classic answer rectangle must have positive width and height',()=>{
 for(const values of [[90,10,10,90],[10,90,90,10],[10,10,10,90],[10,10,90,10]])assert.throws(()=>geometry.rectangle(values),/left\/top/);
});
