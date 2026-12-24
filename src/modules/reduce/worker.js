// Molde, away from the page. One GLB comes in and a lighter one goes out.
import init, { reduce } from './engine/molde.js';
import wasm from './engine/molde_bg.wasm?url';

let ready;
self.onmessage = async ({ data: { glb, ratio, limits: l } }) => {
  try {
    await (ready ??= init({ module_or_path: wasm }));
    const bytes = reduce(glb, ratio, l.error, l.motion, l.silhouette, l.normal, l.uv, l.frames).into_bytes();
    self.postMessage({ bytes }, [bytes.buffer]);
  } catch (error) {
    self.postMessage({ error: String(error?.message ?? error) });
    // After running out of memory the engine cannot be used again.
    if (error instanceof WebAssembly.RuntimeError) self.close();
  }
};
