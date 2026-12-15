import { buildObjectGLB } from './object-glb.js';

export function downloadObjectGLB(recipe) {
  const result = buildObjectGLB(recipe);
  if (!result.ok) throw Error(result.issues[0]?.suggestion || 'GLB');
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([result.glb],{type:'model/gltf-binary'}));
  link.download='retrovisor-object.glb';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  return result.stats;
}
