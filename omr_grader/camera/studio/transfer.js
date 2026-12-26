// No grading or guessing: preserve complete records and resolve conflicts explicitly.
const StudioTransfer=(()=>{
  const canonical=value=>JSON.stringify(sort(value));
  function sort(value){if(Array.isArray(value))return value.map(sort);if(value&&typeof value==="object")return Object.fromEntries(Object.keys(value).sort().map(k=>[k,sort(value[k])]));return value;}
  const same=(a,b)=>canonical(a)===canonical(b);
  const fingerprint=exam=>canonical(Object.fromEntries(Object.entries(exam).filter(([k])=>!["updated","results","roster","name"].includes(k))));
  async function hash(value){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(canonical(value)))),n=>n.toString(16).padStart(2,"0")).join("");}
  async function pack(library,source){return {format:"OMR-TRANSFER",version:1,id:crypto.randomUUID(),created:Date.now(),source,payload:library,checksum:await hash(library)};}
  async function unpack(value){
    if(value?.format!=="OMR-TRANSFER"||value.version!==1||typeof value.id!=="string"||!value.id||value.checksum!==await hash(value.payload))throw Error("Transfer is incomplete or damaged. No data changed.");
    return value.payload;
  }
  function plan(local,incoming,validate,norm){
    if(incoming?.version!==1||!Array.isArray(incoming.exams)||!incoming.exams.length||new Set(incoming.exams.map(x=>x.id)).size!==incoming.exams.length)throw Error("Choose a library with distinct exam IDs.");
    return incoming.exams.map(source=>{
      validate(source);const existing=local.exams.find(x=>x.id===source.id),conflicts=[];
      if(!existing)return {id:source.id,source,merged:structuredClone(source),added:source.results.length,status:"new",conflicts};
      const merged=structuredClone(existing);let added=0;
      if(fingerprint(existing)!==fingerprint(source))conflicts.push("Keys, scoring, layout or design differ");
      for(const field of ["roster","results"]){
        for(const row of source[field]){
          const previous=merged[field].find(x=>norm(x.roll)===norm(row.roll));
          if(previous&&!same(previous,row))conflicts.push(field+" conflict for roll "+row.roll);
          else if(!previous){merged[field].push(structuredClone(row));if(field==="results")added++;}
        }
      }
      if(!conflicts.length){try{validate(merged);}catch(error){conflicts.push(error.message);}}
      return {id:source.id,source,merged,added,status:conflicts.length?"conflict":added?"merge":"unchanged",conflicts};
    });
  }
  function apply(local,plans,choices,validate,newId){
    const exams=structuredClone(local.exams),outcomes=[];
    for(const p of plans){
      let next=p.merged,status=p.status;
      if(p.conflicts.length){
        const choice=choices[p.id];
        if(choice==="skip"){outcomes.push({examId:p.id,status:"skipped",results:0});continue;}
        if(choice!=="copy")throw Error("Resolve every conflict before importing.");
        next={...structuredClone(p.source),id:newId(),name:p.source.name+" (transfer copy)"};if(exams.some(x=>x.id===next.id))throw Error("New exam ID collided. Preview the transfer again.");status="copy";
      }
      validate(next);const i=exams.findIndex(x=>x.id===next.id);
      if(i<0)exams.push(next);else exams[i]=next;
      outcomes.push({examId:p.id,importedId:next.id,status,results:next.results.length});
    }
    return {library:{...local,exams},outcomes};
  }
  async function receipt(transfer,outcomes){const payload={transferId:transfer.id,transferChecksum:transfer.checksum,outcomes,received:Date.now()};return {format:"OMR-RECEIPT",version:1,payload,checksum:await hash(payload)};}
  async function checkReceipt(receipt,log){
    if(receipt?.format!=="OMR-RECEIPT"||receipt.version!==1||receipt.checksum!==await hash(receipt.payload)||!log||receipt.payload.transferId!==log.id||receipt.payload.transferChecksum!==log.checksum)throw Error("Receipt does not match a transfer prepared on this device.");
    const outcomes=receipt.payload.outcomes;
    if(!Array.isArray(outcomes)||!Array.isArray(log.examIds)||outcomes.length!==log.examIds.length||new Set(outcomes.map(x=>x.examId)).size!==outcomes.length||outcomes.some(x=>!log.examIds.includes(x.examId)||!["new","merge","unchanged","skipped","copy"].includes(x.status)||!Number.isSafeInteger(x.results)||x.results<0||(x.status!=="skipped"&&!/^[0-9a-f]{16}$/.test(x.importedId))))throw Error("Receipt contains unexpected exam outcomes.");
    return receipt.payload;
  }
  return {canonical,hash,fingerprint,pack,unpack,plan,apply,receipt,checkReceipt};
})();
if(typeof module!=="undefined")module.exports=StudioTransfer;
