// Compile real workshop inputs for the self-contained comparison viewer.
// Run from the repository root. No provider, API credentials or server.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import JSZip from 'jszip';
import { buildObjectGLB } from '../../src/modules/objects/object-glb.js';
import { editableWorkshop } from '../../src/modules/agent/direct-appearance.js';
import { assetExamples } from '../../src/modules/objects/game-examples.js';
import { prepareDirect } from '../../src/modules/agent/deepseek-plan.js';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = join(here, '../..');
const output = join(root, 'artifacts/asset-lab');
await mkdir(output, {recursive:true});
const read = file => readFile(join(root, file), 'utf8');
const { fox } = JSON.parse(await read('src/data/psx/flash-finishes.json'));
const models = {
  kestrel: { title:'Kestrel K7', label:'Dron de rescate', view:[-.43,.31] },
  mareas: { title:'Aguja de mareas', label:'Brújula alada', view:[.28,.17] },
  lucerna: { title:'Lucerna', label:'Farol de cristal', view:[-.39,.18] },
  fox: { title:'Félix', label:'Zorro cartero', view:[.4,.15] },
};
const zip = new JSZip();
const distances = new JSZip(), levels = [];
const hash = data => createHash('sha256').update(data).digest('hex');
const rows = [];

for (const [id, model] of Object.entries(models)) {
  const trial = id === 'fox';
  const {name, program, brief} = trial ? {...fox.reply, brief:fox.brief} : assetExamples[id];
  model.brief = brief;
  model.source = trial ? 'DeepSeek Flash · ajuste local' : 'Taller · programa escrito a mano';
  model.looks = {};
  const fixes = [];
  const plan = prepareDirect(trial ? fox.profile : 'object', {name, program}, fixes);
  if (trial) zip.file('fuentes/fox-ajustes.json', JSON.stringify(fixes,null,2));
  else assert.deepEqual(fixes, []);
  if (trial) zip.file('fuentes/fox-flash.json', JSON.stringify(fox, null, 2));
  for (const finish of ['ps2', 'ps2plus', 'ps3']) {
    const source = editableWorkshop(plan.program, {...plan.design, finish});
    const game = finish !== 'ps2';
    const result = buildObjectGLB({ name, program:source }, {game});
    assert.ok(result.ok, JSON.stringify(result.issues));
    const { stats } = result;
    const glb = Buffer.from(result.glb);
    assert.deepEqual(result.design, {...plan.design, finish}, id+' must reproduce the plan');
    assert.equal(glb.readUInt32LE(0), 0x46546c67);
    assert.equal(glb.readUInt32LE(8), glb.length);
    const doc = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));
    assert.ok(doc.images.length && [...doc.buffers, ...doc.images].every(p => !p.uri));
    assert.equal(stats.materials, game ? 1 : doc.materials.length);
    model.looks[finish] = {
      program:source, glb:glb.toString('base64'), ...stats, meshes:doc.meshes.length,
    };
    const file = finish + '/' + id;
    zip.file(file + '.glb', glb);
    zip.file(file + '.txt', source + '\n');
    zip.file(file + '.json', JSON.stringify(result.design, null, 2) + '\n');
    rows.push({file:file+'.glb',sha256:hash(glb),...stats,meshes:doc.meshes.length});
    if (finish === 'ps3') {
      const joints = scene => scene.nodes.filter(n=>n.extras?.retrovisor_role);
      distances.file(id+'/programa.txt',source+'\n');
      for (const lod of [0,1,2]) {
        const version = lod ? buildObjectGLB(result.design,{game:true,lod}) : result;
        assert.ok(version.ok, JSON.stringify(version.issues));
        const data = Buffer.from(version.glb);
        const info = JSON.parse(data.toString('utf8',20,20+data.readUInt32LE(12)));
        assert.deepEqual(joints(info),joints(doc));
        assert.deepEqual(info.animations,doc.animations);
        const path = id+'/'+id+'_LOD'+lod+'.glb';
        distances.file(path,data);
        levels.push({file:path,sha256:hash(data),...version.stats,lod});
      }
    }
    console.log(file, stats.pieces, 'parts,', doc.meshes.length, 'meshes,', stats.triangles, 'triangles');
  }
}

const result = await build({
  configFile:false, root, publicDir:false, logLevel:'warn',
  build:{ target:'es2022', write:false, minify:true,
    lib:{entry:join(here,'viewer.js'), formats:['iife'], name:'RetrovisorAssets'} },
});
const [{code}] = (Array.isArray(result) ? result[0] : result).output;
assert.ok(code && !/<\/script/i.test(code));
const digest = createHash('sha256').update(code.replace(/\r\n?/g, '\n')).digest('base64');
const license = await read('node_modules/three/LICENSE') + '\n' + await read('public/press-start-2p-OFL.txt');
const font = await readFile(join(root,'src/assets/fonts/press-start-2p.woff2'));
const css = await readFile(join(here,'viewer.css'),'utf8');
const html = (await readFile(join(here,'index.html'),'utf8'))
  .replace('__HASH__',digest)
  .replace('/* STYLE */', () => css)
  .replace('/* FONT */', () => font.toString('base64'))
  .replace('/* DATA */', () => JSON.stringify(models).replaceAll('<','\\u003c'))
  .replace('/* JS */', () => code)
  .replace('<!-- LICENSE -->',() => '<!--\n' + license + '\n-->');
await writeFile(join(output,'Retrovisor-Assets.html'),html);
zip.file('LEEME.txt', [
  'RETROVISOR 3D  /  CUATRO OBJETOS, TRES ACABADOS',
  '',
  'Abre los GLB en Blender o en un motor compatible con glTF 2.0.',
  'Cada TXT se puede pegar en el taller de Retrovisor. El JSON es la receta editable.',
  'PS2 conserva un nodo por pieza. PS2+ y PS3 comparten un atlas y un material',
  'por objeto. Las articulaciones y sus animaciones son independientes.',
  'Los mapas de color y emisión usan sRGB. Las normales y los datos de superficie',
  'son lineales. Añade iluminación de entorno para ver los reflejos en el metal.',
  'Los nombres de las consolas indican la dirección artística del modelo.',
  '',
  'Kestrel, Aguja de mareas y Lucerna son ejemplos de taller escritos a mano.',
  'Félix se reconstruye a partir de la respuesta en fuentes/fox-flash.json.',
  'El acabado, las texturas y el montaje se resuelven localmente en Retrovisor.',
  'El archivo modelos.json recoge medidas y sumas SHA-256 de los doce GLB.',
  '',
  'https://github.com/IAnMove/LowPoly64',
].join('\r\n'));
zip.file('modelos.json', JSON.stringify(rows,null,2));
distances.file('LEEME.txt', [
  'RETROVISOR 3D  /  DISTANCIA DE CÁMARA',
  '',
  'Cada carpeta contiene un asset PS3 en tres GLB independientes.',
  'LOD0 conserva la malla completa y un atlas de hasta 2048 px.',
  'LOD1 está pensado para media distancia y limita el atlas a 1024 px.',
  'LOD2 es para el fondo. Reduce las curvas y limita el atlas a 512 px.',
  'Las tres versiones mantienen las mismas piezas, origen, pivotes y clip.',
  'Importa los niveles con la misma transformación. Configura la distancia',
  'de cambio en tu motor. El GLB no activa esas transiciones por sí mismo.',
  '',
  'El programa TXT se puede pegar en el taller. El archivo niveles.json',
  'incluye los tamaños, recuentos de triángulos y sumas SHA-256.',
  'Félix procede de una respuesta guardada de DeepSeek Flash con ajustes',
  'locales. Los otros tres programas son ejemplos de taller escritos a mano.',
].join('\r\n'));
distances.file('niveles.json', JSON.stringify(levels,null,2));
async function archive(file, pack, entries) {
  const packed = await pack.generateAsync({type:'nodebuffer',compression:'DEFLATE',compressionOptions:{level:6}});
  const reread = await JSZip.loadAsync(packed, {checkCRC32:true});
  for (const row of entries) assert.equal(hash(await reread.file(row.file).async('nodebuffer')), row.sha256);
  await writeFile(join(output,file), packed);
  console.log(file, packed.length, 'bytes');
}
await archive('Retrovisor-Assets.zip',zip,rows);
await archive('Retrovisor-LOD.zip',distances,levels);
console.log(output, html.length, 'HTML characters');
