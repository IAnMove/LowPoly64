import { buildObjectFile } from './game-file.js';

// Keep binary content off the structured-clone path. Only the normalized
// recipe and the format selected in the editor enter this one-shot worker.
self.onmessage = ({ data: { recipe, options } }) => {
  const { ok, bytes, stats, issues } = buildObjectFile(recipe, options);
  if (!ok) self.postMessage({ ok, issues });
  else self.postMessage({ ok, bytes, stats }, [bytes.buffer]);
};
