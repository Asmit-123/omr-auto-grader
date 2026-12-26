import {pipeline, env} from "./ocr/transformers.min.js";
import {prepareNameLine} from "./name-image.js";
env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = new URL("./ocr/", import.meta.url).href;
env.useBrowserCache = false;
env.backends.onnx.wasm.wasmPaths = new URL("./ocr/", import.meta.url).href;
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.proxy = false;
let reader, active;
export async function recognizeName(image, mode) {
  if (!["printed", "handwritten"].includes(mode)) throw Error("Choose a name style.");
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
export async function recognizeHandwrittenName(image) {
  // Compare three fixed views. Agreement is useful evidence, not certainty.
  const views=[image,await prepareNameLine(image,{padding:.6}),
    await prepareNameLine(image,{padding:1})];
  const texts=[];
  for(const view of views) texts.push(await recognizeName(view,"handwritten"));
  return texts;
}
