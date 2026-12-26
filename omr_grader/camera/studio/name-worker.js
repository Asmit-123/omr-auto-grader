import "./names.js";
import {recognizeName,recognizeHandwrittenName,readerStats} from "./name-ocr.js";

self.onmessage=async({data})=>{
  const {id,image,mode}=data;
  try {
    if(!["printed","handwritten"].includes(mode))throw Error("Choose a name style.");
    const result=mode==="handwritten"
      ?await recognizeHandwrittenName(image,globalThis.OMRNameRules.handwritingConsensus)
      :{name:globalThis.OMRNameRules.ocrName(await recognizeName(image,mode))};
    self.postMessage({id,result,stats:readerStats()});
  }catch(error){self.postMessage({id,error:error.message||String(error)});}
};
