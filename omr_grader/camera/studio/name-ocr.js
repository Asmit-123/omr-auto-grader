import {pipeline, env} from "./ocr/transformers.min.js";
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
