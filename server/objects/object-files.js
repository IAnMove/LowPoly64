// The controller alone grants an output directory. Model input never supplies
// a path. Each command gets a private fresh directory and fixed file names.
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { invalid } from '../../src/modules/objects/object-assembly.js';

export function outputFiles(outputDir) {
  if (outputDir === undefined) return null;
  if (typeof outputDir !== 'string' || !outputDir.trim()) throw new TypeError('Expected an output directory.');
  mkdirSync(outputDir, { recursive: true });
  const root = realpathSync(outputDir);
  return (results) => {
    const files = {};
    if (!results.length) return files;
    try {
      const dir = mkdtempSync(join(root, 'rv-'));
      for (const [key, file, bytes] of results) {
        const path = join(dir, file);
        writeFileSync(path, bytes, { flag: 'wx', mode: 0o600 });
        files[key] = path;
      }
    } catch {
      invalid('/', 'Could not save the export. Check the controller output directory.', undefined, 'OUTPUT_ERROR');
    }
    return files;
  };
}

export function artifacts(op, result) {
  if (op === 'exportGLB') return [['glb', 'object.glb', result.glb]];
  if (op === 'saveDesign') return [['design', 'design.json', JSON.stringify(result.design) + '\n']];
  if (op === 'renderCatalog') return [['catalog', 'catalog.png', Buffer.from(result.data, 'base64')]];
  if (op === 'renderViews') return result.views.flatMap(({ id, data, mask }, i) => [
    ...(data ? [[id, 'view-' + (i + 1) + '.png', Buffer.from(data, 'base64')]] : []),
    ...(mask ? [[id + '-mask', 'mask-' + (i + 1) + '.png', Buffer.from(mask, 'base64')]] : []),
  ]);
  if (op === 'sampleMotion') return [['motion', 'motion.json', JSON.stringify(result) + '\n']];
  return [];
}
