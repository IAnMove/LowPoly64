// How a character is written in a scene file: its own GLB, packed, its plan and its
// place. The general snapshot of a GLB would take ten times as much.
import { isValidAgentId, setRestoredAgentId } from '../agent/agent-object-ids.js';
import { validVoices } from './voices.js';
import { MAX_GLB_BYTES, parseGlbGroup } from '../viewport/native-gltf.js';

export const numbers = (list, n) => Array.isArray(list) && list.length === n && list.every(v => Number.isFinite(v) && Math.abs(v) <= 10000);
// What the editor can change on it. If anything did, the GLB is not enough.
export const surface = group => {
  const seen = [];
  group.traverse(node => {
    seen.push(node.visible ? 1 : 0);
    for (const m of [].concat(node.material ?? [])) seen.push(m.type, m.color?.getHex(), m.opacity, m.roughness, m.metalness, m.map ? 1 : 0, node.userData.texture ? 1 : 0);
  });
  return seen.join();
};
const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
export async function pack(bytes) {
  const small = await through(bytes, new CompressionStream('gzip'));
  let text = '';
  for (let i = 0; i < small.length; i += 32768) text += String.fromCharCode(...small.subarray(i, i + 32768));
  return btoa(text);
}
export const unpack = text => through(Uint8Array.from(atob(text), c => c.charCodeAt(0)), new DecompressionStream('gzip'));

/** From the bytes of a character, or from their packed text, to the group that the editor uses. */
export async function characterGroup(data, { plan, style, voices = [], name }) {
  const packed = typeof data === 'string' ? data : await pack(data), bytes = typeof data === 'string' ? await unpack(data) : data;
  const group = await parseGlbGroup(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), name + '.glb');
  group.name = group.userData.name = name;
  group.userData.character = { plan, style, ...(voices.length && { voices }) };
  group.userData.characterGlb = { packed, surface: surface(group) };
  return group;
}

export const keepsItsGlb = object => !!object.userData?.characterGlb && !!object.userData.character && object.userData.characterGlb.surface === surface(object);

export const serializeCharacter = group => ({
  type: 'character',
  agentId: group.userData.agentId,
  name: group.userData.name || group.name,
  position: group.position.toArray(),
  quaternion: group.quaternion.toArray(),
  scale: group.scale.toArray(),
  character: structuredClone(group.userData.character),
  glb: group.userData.characterGlb.packed,
});

export const validateCharacterData = data => typeof data.name === 'string'
  && numbers(data.position, 3) && numbers(data.quaternion, 4) && numbers(data.scale, 3)
  && (data.agentId === undefined || isValidAgentId(data.agentId))
  && !!data.character?.plan && typeof data.character.plan === 'object' && typeof data.character.style === 'string'
  && (data.character.voices === undefined || validVoices(data.character.voices))
  && typeof data.glb === 'string' && data.glb.length < MAX_GLB_BYTES * 1.4 && /^[A-Za-z0-9+/]+={0,2}$/.test(data.glb);

export async function deserializeCharacter(data) {
  const group = await characterGroup(data.glb, { ...structuredClone(data.character), name: data.name });
  group.position.fromArray(data.position);
  group.quaternion.fromArray(data.quaternion);
  group.scale.fromArray(data.scale);
  setRestoredAgentId(group, data.agentId);
  return group;
}
