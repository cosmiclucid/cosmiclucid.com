import {env, pipeline} from './runtime/transformers.min.js';

// Vendored Transformers.js 3.8.1. Model and runtime both load from this origin.
env.allowLocalModels = true;
env.allowRemoteModels = false;
env.localModelPath = '/dictation/';
env.backends.onnx.wasm.wasmPaths = new URL('./runtime/',self.location.href).href;
env.backends.onnx.wasm.numThreads = 1;
let recognizer;
self.onmessage = async ({data}) => {
  try {
    recognizer ??= pipeline('automatic-speech-recognition','whisper-base',{device:'wasm',dtype:'q8'});
    const transcribe=await recognizer;
    if (!data.samples) { self.postMessage({ready:true}); return; }
    const result = await transcribe(data.samples,{language:data.language,task:'transcribe',chunk_length_s:25,stride_length_s:4});
    self.postMessage({text:result.text.trim()});
  } catch { self.postMessage({error:true}); }
};
