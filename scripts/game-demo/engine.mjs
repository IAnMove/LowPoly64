// Build a small, editable sample project from the same GLBs as the LOD bundle.
// No dependency on an installed game engine to generate the project.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { godotScene } from '../../src/modules/objects/godot-scene.js';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = join(here, '../../artifacts/asset-lab');
const input = await JSZip.loadAsync(await readFile(join(root,'Retrovisor-LOD.zip')), {checkCRC32:true});
const manifest = JSON.parse(await input.file('niveles.json').async('text'));
const zip = new JSZip();
const items = [
  ['kestrel', 'Kestrel K7', 4.8, 2.5, -.43, .31],
  ['mareas', 'Aguja de mareas', 4.84, 4.32, .28, .17],
  ['lucerna', 'Lucerna', 1.46, 2.82, -.39, .18],
  ['fox', 'Félix', 1.14, 1.62, .4, .15],
];
const catalog = [];
for (const [id,label,width,height,yaw,pitch] of items) {
  const scale = Math.max(width * .68, height);
  const stats = [];
  for (const lod of [0,1,2]) {
    const file = id + '/' + id + '_LOD' + lod + '.glb';
    const row = manifest.find(entry => entry.file === file);
    const data = await input.file(file).async('nodebuffer');
    assert.equal(createHash('sha256').update(data).digest('hex'), row.sha256);
    zip.file('retrovisor/' + file, data);
    stats.push({triangles:row.triangles, atlas:row.atlas, batches:row.batches, animations:row.animations});
  }
  zip.file('retrovisor/' + id + '.tscn', godotScene(id,scale,true));
  catalog.push({id, label, scale, height, yaw, pitch, stats});
}
zip.file('catalog.json', JSON.stringify(catalog, null, 2));
for (const file of ['project.godot','studio.gd','studio.tscn','game_asset.gd','check.gd','LEEME.txt']) {
  zip.file((file === 'game_asset.gd' ? 'retrovisor/' : '') + file, await readFile(join(here,'godot',file)));
}
const packed = await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE',compressionOptions:{level:6}});
const checked = await JSZip.loadAsync(packed, {checkCRC32:true});
for (const entry of Object.values(checked.files)) {
  if (entry.dir) continue;
  const path = join(root, 'Retrovisor-Godot', entry.name);
  await mkdir(dirname(path), {recursive:true});
  await writeFile(path,await entry.async('nodebuffer'));
}
await writeFile(join(root,'Retrovisor-Godot.zip'),packed);
console.log('Retrovisor-Godot.zip',packed.length,'bytes');
