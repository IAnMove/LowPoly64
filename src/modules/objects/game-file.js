import { strToU8, zipSync } from 'three/addons/libs/fflate.module.js';
import { buildObjectGLB } from './object-glb.js';
import { godotId, godotScene } from './godot-scene.js';
import controller from '../../../scripts/game-demo/godot/game_asset.gd?raw';

function pack(master) {
  const recipe = strToU8(JSON.stringify(master.design, null, 2) + '\n');
  const id = godotId(master.design.name, recipe);
  const [width,height,depth] = master.bounds.size;
  const scale = Math.max(.1, width * .68, height, depth);
  const path = id + '/';
  const files = {
    [path + id + '.tscn']: strToU8(godotScene(id, scale)),
    [path + 'game_asset.gd']: strToU8(controller),
    [path + 'retrovisor.json']: recipe,
    [path + 'LEEME.txt']: strToU8([
      'Retrovisor  /  Godot 4', '',
      'Copia la carpeta completa a tu proyecto. Espera la importación y arrastra',
      id + '.tscn a tu escena. Ajusta las distancias en el inspector.',
      'Los tres GLB comparten el origen. Las colisiones se añaden por separado.',
      'Conserva retrovisor.json para editar el diseño en el taller.', '',
      'Copy the whole folder into your project. After import, drag the .tscn',
      'into your scene. Set distances in the inspector. Add collisions separately.',
      'Keep retrovisor.json to edit the assembly in Retrovisor.', '',
    ].join('\n')),
  };
  for (const lod of [0,1,2]) {
    const result = lod ? buildObjectGLB(master.design, {game:true, lod}) : master;
    if (!result.ok) return result;
    files[path + id + '_LOD' + lod + '.glb'] = result.glb;
  }
  const bytes = zipSync(files, {level: 4, mtime: new Date(2020,0,1)});
  return { ok:true, bytes, stats:{...master.stats, bytes:bytes.length, godot:id} };
}

// The UI decides on the file format. The model supplies only the recipe.
// The sole executable in a ZIP is the fixed controller shipped with the app.
export function buildObjectFile(recipe, options) {
  const godot = options?.archive === 'godot';
  const result = buildObjectGLB(recipe, godot ? {game:true} : options);
  if (!result.ok) return result;
  return godot ? pack(result) : {ok:true, bytes:result.glb, stats:result.stats};
}
