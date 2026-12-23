import { prepareStyle } from './prepare.js';

self.onmessage = ({ data }) => {
  try {
    const maps = prepareStyle(data);
    self.postMessage({ ok: true, maps }, [maps.flat.buffer, maps.detail.buffer, ...(maps.colour ? [maps.colour.buffer, maps.uv.buffer] : [])]);
  } catch (error) { self.postMessage({ ok: false, error: error.message }); }
};
