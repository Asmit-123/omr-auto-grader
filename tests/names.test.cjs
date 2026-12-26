const test=require('node:test'), assert=require('node:assert/strict');
const {englishName,bubbleName}=require('../omr_grader/camera/studio/names.js');
test('English names retain spelling and reject unsupported text',()=>{
 assert.equal(englishName('  Anne-Marie  O\'Neil  '),"Anne-Marie O'Neil");
 for(const s of ['', '1234','कुमार','Name: John']) assert.throws(()=>englishName(s));
});
function grid(picks){
 const width=180,height=580,data=new Uint8ClampedArray(width*height*4).fill(255);
 for(let c=0;c<picks.length;c++) for(const row of picks[c]){
  const x=30+c*40,y=30+row*20;
  for(let dy=-7;dy<=7;dy++) for(let dx=-7;dx<=7;dx++) if(dx*dx+dy*dy<=49){
   const k=4*((y+dy)*width+x+dx);data[k]=data[k+1]=data[k+2]=0;
  }
 }
 return ()=>bubbleName(data,width,height,[30,30,150,530],4);
}
test('A–Z name grid reads letters and blank word separators',()=>{
 assert.equal(grid([[0],[],[1],[2]])(),'A BC');
 assert.equal(grid([[9],[14],[4],[]])(),'JOE');
 assert.throws(grid([[0,1],[2],[],[]]),/multiple/);
 assert.throws(grid([[],[],[],[]]),/clear English/);
});

test('OCR names support initials and punctuation without changing spelling',()=>{
 const {ocrName}=require('../omr_grader/camera/studio/names.js');
 assert.equal(englishName('A. P. J. Abdul Kalam'),'A. P. J. Abdul Kalam');
 assert.equal(englishName('Anne O’Neil'),"Anne O'Neil");
 assert.equal(ocrName('"Harry,"'),'Harry');
 assert.throws(()=>englishName('A.. Kumar'));
});
test('disagreement requires review and consensus is not fuzzy correction',()=>{
 const {nameConsensus}=require('../omr_grader/camera/studio/names.js');
 assert.deepEqual(nameConsensus(['Brown','Broom','Boom']).name,'');
 assert.equal(nameConsensus(['harry','Harry,','Harry.']).name,'harry');
 assert.equal(nameConsensus(['Robert','1234','']).name,'');
 assert.equal(nameConsensus(['Gorge','Gorge','Gorge']).name,'Gorge');
});

test('handwriting requires agreement across crop and shear checks',()=>{
 const {handwritingConsensus}=require('../omr_grader/camera/studio/names.js');
 assert.equal(handwritingConsensus(['gorge','gorge.','gorge.','going','George']).name,'');
 assert.equal(handwritingConsensus(['Dobbs','Robert','Robert','Dobbs.','Robert.']).name,'Robert');
 assert.equal(handwritingConsensus(['Robert','Robert','Robert','','']).name,'');
 assert.equal(handwritingConsensus(['Robert','Roberts','Dobbs','Robert','Robert']).name,'');
 assert.equal(handwritingConsensus(['A. P. Kumar','A. P. Kumar','123','A. P. Kumar','']).name,'A. P. Kumar');
});

test('the enhanced model must match a visual candidate exactly',()=>{
 const {handwritingConsensus}=require('../omr_grader/camera/studio/names.js');
 const views=['gorge','gorge.','gorge.','going','George'];
 assert.equal(handwritingConsensus(views,'George').name,'George');
 assert.equal(handwritingConsensus(views,'Georges').name,'');
 assert.equal(handwritingConsensus(views,'1234').name,'');
 assert.equal(handwritingConsensus(['','','','',''],'George').name,'');
});

test('decoder repetitions are withheld without rewriting actual names',()=>{
 const {ocrName,handwritingConsensus}=require('../omr_grader/camera/studio/names.js');
 for(const text of ['Brown. Brown','Robert Robert','Mary Ann Mary Ann']) assert.throws(()=>ocrName(text),/repeats/);
 assert.equal(englishName('Robert Robert'),'Robert Robert');
 assert.equal(ocrName('A. A. Kumar'),'A. A. Kumar');
 const views=['robert','Robert. Robert','Robert. Robert','Robert. Robert','Robert'];
 assert.equal(handwritingConsensus(views).name,'robert');
 assert.equal(handwritingConsensus(views,'Robert').name.toUpperCase(),'ROBERT');
});
