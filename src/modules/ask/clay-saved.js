// How an object finished by clay.js lives in the scene and in a scene file: its own
// GLB, packed, and what the model drew, so that it can be made again.
import { isValidAgentId, setRestoredAgentId } from '../agent/agent-object-ids.js';
import { numbers, pack, surface, unpack } from '../characters/saved.js';
import { studioReflection } from '../shared/game-material.js';
import { MAX_GLB_BYTES, parseGlbGroup } from '../viewport/native-gltf.js';

// The floor and the walls of a place: they are not in the way, and nothing counts them as a thing.
function groundOf(group) {
  group.userData.backdrop = true;
  group.userData.clay.boxes = group.userData.clay.design.boxes ?? [];
  group.traverse(node => {
    if (!node.isMesh) return;
    const { material } = node, wet = material.name === 'water' || material.name === 'ice' || material.name === 'tile';
    node.userData.isTerrain = true;
    node.castShadow = false;
    if (node.name !== 'floor') node.raycast = () => {};
    material.envMapIntensity = material.name === 'ice' ? 0.4 : wet ? 0.8 : 0.12;
    for (const map of [material.map, material.normalMap, material.roughnessMap]) if (map) map.anisotropy = 8;
  });
}

export async function clayGroup(data, { design, name }) {
  const text = typeof data === 'string', packed = text ? data : await pack(data), bytes = text ? await unpack(data) : data;
  const group = await parseGlbGroup(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), name + '.glb');
  group.name = group.userData.name = name;
  group.userData.clay = { design };
  // Metal and glass show what surrounds them. The reflection belongs to the editor, not to the file.
  group.traverse(node => {
    if (!node.isMesh) return;
    node.castShadow = !node.material.transparent;
    node.receiveShadow = true;
    node.material.envMap = studioReflection();
    node.material.envMapIntensity = node.material.name === 'glass' ? 1.1 : 0.7;
  });
  if (design.ground) groundOf(group);
  group.userData.clayGlb = { packed, surface: surface(group) };
  return group;
}

/** An object of one's own, with its materials, that shares the pictures of `group`. */
export function sameClay(group) {
  const copy = group.clone(true), made = new Map();
  copy.traverse(node => {
    if (!node.isMesh) return;
    node.geometry = node.geometry.clone();
    if (!made.has(node.material)) made.set(node.material, node.material.clone());
    node.material = made.get(node.material);
  });
  copy.userData.animationClips = [];
  return copy;
}

// The copies of one thing in a scene file share its GLB: "=3" is the one of the fourth object.
const SAME = /^=\d{1,5}$/;
export function shareClay(objects) {
  const seen = new Map();
  return objects.map((data, i) => {
    if (data.type !== 'clay') return data;
    const first = seen.get(data.glb);
    if (first === undefined) seen.set(data.glb, i);
    return first === undefined ? data : { ...data, glb: '=' + first };
  });
}
export const withOwnClay = objects => objects.map(data => {
  if (data?.type !== 'clay' || !SAME.test(data.glb)) return data;
  const host = objects[Number(data.glb.slice(1))];
  if (host?.type !== 'clay' || SAME.test(host.glb)) throw Error('Falta el modelo de «' + String(data.name).slice(0, 40) + '».');
  return { ...data, glb: host.glb };
});

// In a scene file: its GLB, packed, and its drawing.
export const keepsItsClay = object => !!object.userData?.clay && !!object.userData.clayGlb && object.userData.clayGlb.surface === surface(object);
export const serializeClay = group => ({
  type: 'clay', agentId: group.userData.agentId, name: group.userData.name || group.name,
  position: group.position.toArray(), quaternion: group.quaternion.toArray(), scale: group.scale.toArray(),
  design: structuredClone(group.userData.clay.design), glb: group.userData.clayGlb.packed,
});
export const validateClayData = data => typeof data.name === 'string'
  && numbers(data.position, 3) && numbers(data.quaternion, 4) && numbers(data.scale, 3)
  && (data.agentId === undefined || isValidAgentId(data.agentId))
  && Array.isArray(data.design?.parts) && data.design.parts.length <= 400
  && typeof data.glb === 'string' && data.glb.length < MAX_GLB_BYTES * 1.4 && (/^[A-Za-z0-9+/]+={0,2}$/.test(data.glb) || SAME.test(data.glb));
export async function deserializeClay(data) {
  const group = await clayGroup(data.glb, { design: structuredClone(data.design), name: data.name });
  group.position.fromArray(data.position);
  group.quaternion.fromArray(data.quaternion);
  group.scale.fromArray(data.scale);
  setRestoredAgentId(group, data.agentId);
  return group;
}
