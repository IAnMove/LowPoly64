import { isGameArt } from '../shared/game-art.js';

export function gameExportMessage(stats, spanish = true) {
  const count = stats.batches;
  const meshes = spanish ? (count === 1 ? 'malla' : 'mallas') : (count === 1 ? 'mesh' : 'meshes');
  const mb = (stats.bytes / 1e6).toLocaleString(spanish ? 'es-ES' : 'en-US', { maximumFractionDigits: 2 });
  if (stats.godot) return 'Godot 4 · 3 GLB + .tscn · ' + mb + ' MB · ' +
    (spanish ? 'Copia la carpeta completa a tu proyecto.' : 'Copy the entire folder into your project.');
  return 'GLB · ' + count + ' ' + meshes + ' · 1 material · atlas ' + stats.atlas + ' × ' + stats.atlas +
    ' · ' + stats.triangles + ' △ · ' + mb + ' MB';
}

async function generate(recipe, options) {
  // Baking a 2K atlas and its companion maps can take several seconds.
  // Keep the viewport, camera and the rest of the editor responsive.
  // A small editable GLB uses the existing module graph. Starting a second
  // Three runtime and reloading the whole workshop costs more than writing
  // these few meshes, especially on the unbundled local server.
  const small=Array.isArray(recipe.parts) && recipe.parts.length<=8 &&
    recipe.parts.every(p=>!p.use&&!p.repeat&&!p.radial&&!p.detail);
  const heavy=options?.game || options?.archive==='godot' || !small;
  if (heavy && isGameArt(recipe.finish) && typeof Worker !== 'undefined') {
    let worker;
    try {
      worker = new Worker(new URL('./object-glb-worker.js', import.meta.url), { type: 'module' });
      const result = await new Promise((resolve, reject) => {
        worker.onmessage = event => resolve(event.data);
        worker.onmessageerror = reject;
        worker.onerror = event => { event.preventDefault(); reject(event); };
        worker.postMessage({recipe, options});
      });
      return result;
    } catch {
      // A standalone host can disallow module workers. Keep the same
      // local compiler as a fallback, without a network or server path.
    } finally { worker?.terminate(); }
  }
  if(!heavy){
    const { buildObjectGLB }=await import('./object-glb.js');
    const result=buildObjectGLB(recipe,options);
    return result.ok?{ok:true,bytes:result.glb,stats:result.stats}:result;
  }
  const { buildObjectFile } = await import('./game-file.js');
  return buildObjectFile(recipe, options);
}

export async function downloadObjectGLB(recipe, options) {
  const result = await generate(recipe, options);
  if (!result.ok) throw Error(result.issues[0]?.suggestion || 'GLB');
  const link=document.createElement('a');
  const id=result.stats.godot;
  link.href=URL.createObjectURL(new Blob([result.bytes],{type:id?'application/zip':'model/gltf-binary'}));
  const name=options?.game?'retrovisor-game':'retrovisor-object';
  link.download=id?id+'.zip':name+(options?.lod?'-lod'+options.lod:'')+'.glb';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  return result.stats;
}
