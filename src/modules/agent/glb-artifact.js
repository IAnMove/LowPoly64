import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { prepareObjectForGlbExport } from '../viewport/export.js';

export async function exportGroupBuffer(group) {
  const prepared = prepareObjectForGlbExport(group);
  try {
    return await new GLTFExporter().parseAsync(prepared.object, { binary: true, animations: prepared.clips });
  } finally {
    const originals = new Set();
    group.traverse((node) => {
      if (node.geometry) originals.add(node.geometry);
      for (const material of [node.material].flat()) originals.add(material);
    });
    prepared.object.traverse((node) => {
      if (node.geometry && !originals.has(node.geometry)) node.geometry.dispose();
      for (const material of [node.material].flat())
        if (material && !originals.has(material)) material.dispose();
    });
  }
}

export async function glbArtifact(group, label) {
  const bytes = new Uint8Array(await exportGroupBuffer(group));
  const parts = [];
  for (let i = 0; i < bytes.length; i += 8192)
    parts.push(String.fromCharCode(...bytes.subarray(i, i + 8192)));
  return {
    format: 'glb',
    filename: label + '.glb',
    mimeType: 'model/gltf-binary',
    data: btoa(parts.join('')),
  };
}
