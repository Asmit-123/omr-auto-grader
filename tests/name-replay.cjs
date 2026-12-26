// Replay the final identity decision on recorded model readings. Models and
// image normalization are unchanged. This does not invent new OCR outputs.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {handwritingConsensus,ocrName}=require('../omr_grader/camera/studio/names.js');
const root=process.argv[2]||'private/name-final';
const rows=JSON.parse(fs.readFileSync(path.join(root,'results-fixed.json')));
const totals={exact:0,review:0,wrong:0},needed=[];
const canonical=s=>String(s).normalize('NFKC').trim().replace(/\s+/g,' ').replace(/[.,;!?]+$/g,'').toUpperCase();
for(const row of rows){
 const image=fs.readFileSync(path.join(root,row.id));
 assert.equal(crypto.createHash('sha256').update(image).digest('hex'),row.sha256);
 const light=handwritingConsensus(row.views);
 if(!light.name&&light.candidates.length&&!row.enhancedText)needed.push([row.id,row.variation]);
 const vote=handwritingConsensus(row.views,row.enhancedText);
 row.inferenceName=row.name;row.inferenceStatus=row.status;
 row.name=vote.name;row.candidates=vote.candidates;
 row.status=!vote.name?'review':canonical(vote.name)===canonical(row.expected)?'exact':'wrong';
 totals[row.status]++;
}
assert.deepEqual(needed,[],'Some cases need new enhanced inference');
fs.writeFileSync(path.join(root,'results-reviewed.json'),JSON.stringify(rows,null,2));
assert.equal(rows.length,130);
assert.equal(totals.wrong,0);
assert.equal(rows.filter(row=>row.previousStatus==='wrong'&&row.status==='exact').length,5);
console.log('Final decisions',JSON.stringify(totals));
for(const row of rows.filter(row=>row.previousStatus==='wrong'))console.log(row.id,row.variation,row.name);
