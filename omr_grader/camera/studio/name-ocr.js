import {pipeline, env} from "./ocr/transformers.min.js";
import {prepareNameLine} from "./name-image.js";
env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = new URL("./ocr/", import.meta.url).href;
env.useBrowserCache = false;
env.backends.onnx.wasm.wasmPaths = new URL("./ocr/", import.meta.url).href;
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.proxy = false;
// Transformers.js 2 uses one filename suffix for both encoder and decoder.
// Load the FP32 handwriting encoder under its real filename while retaining
// the INT8 decoder. All other files use the ordinary local-only loader.
const encoderRequest=new URL("./ocr/handwritten/onnx/encoder_model_quantized.onnx",import.meta.url).href;
const encoderFile=new URL("./ocr/handwritten/onnx/encoder_model.onnx",import.meta.url).href;
const enhancedRequest=new URL("./ocr/enhanced/onnx/encoder_model_quantized.onnx",import.meta.url).href;
const enhancedFile=new URL("./ocr/enhanced/onnx/encoder_model.onnx",import.meta.url).href;
env.useCustomCache=true;
env.customCache={
  async match(key) {
    const target=String(key)===encoderRequest?encoderFile:String(key)===enhancedRequest?enhancedFile:null;
    if(!target) return undefined;
    const response=await fetch(target);
    if(!response.ok) throw Error("The offline handwriting model is missing.");
    return response;
  },
  async put() {},
};
let reader, active;
export async function recognizeName(image, mode) {
  if (!["printed", "handwritten", "enhanced"].includes(mode)) throw Error("Choose a name style.");
  if (active !== mode) {
    if (reader) await reader.dispose();
    reader = null;
    active = null;
    reader = await pipeline("image-to-text", mode, {quantized:true});
    active = mode;
  }
  const result = await reader(image, {max_new_tokens:64, num_beams:1});
  return result[0]?.generated_text || "";
}
export async function recognizeHandwrittenName(image,decide) {
  // Compare three fixed views. Agreement is useful evidence, not certainty.
  const views=[image,await prepareNameLine(image,{padding:.6}),
    await prepareNameLine(image,{padding:1}),
    await prepareNameLine(image,{padding:1,shear:-.2}),
    await prepareNameLine(image,{padding:2,shear:-.2})];
  const texts=[];
  for(const view of views) texts.push(await recognizeName(view,"handwritten"));
  let verdict=decide(texts),enhancedText="";
  if(!verdict.name && verdict.candidates.length) {
    enhancedText=await recognizeName(image,"enhanced");
    verdict=decide(texts,enhancedText);
  }
  return {...verdict,readings:texts,enhancedText};
}
