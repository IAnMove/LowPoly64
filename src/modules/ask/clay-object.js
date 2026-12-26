// A drawn object with the finish of clay.js, ready for the open scene.
import { Box3 } from 'three';
import { buildObject, disposeObject } from '../objects/object-preview.js';
import { bakeClay, kiln } from './clay-bake.js';
import { clayGroup } from './clay-saved.js';

/** Opens the kiln for a list of drawings. `make(design, options)` gives one object; `close` puts it out. */
export function openKiln() {
  let oven;
  return {
    async make(design, options = {}) {
      oven ??= kiln();
      const pieces = buildObject(design);
      pieces.updateMatrixWorld(true);
      const boxes = [], round = v => Math.round(v * 1e4) / 1e4;
      pieces.traverse(node => { if (node.isMesh) { const { min, max } = new Box3().setFromObject(node, true); boxes.push([min.toArray().map(round), max.toArray().map(round)]); } });
      try {
        const { bytes } = await bakeClay(pieces, design, { capture: oven.capture, ...options });
        const group = await clayGroup(bytes, { design: structuredClone(design), name: String(design.name || 'Objeto').slice(0, 60) });
        group.userData.clay.boxes = boxes;
        return group;
      } finally { disposeObject(pieces); }
    },
    close() { oven?.close(); oven = undefined; },
  };
}
