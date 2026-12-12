import * as THREE from 'three';

// The lightweight animation list contains stubs for GLB clips. Keep the
// original tracks as the source of truth, including morph and scale channels.
export function nativeClipAt(group, index) {
  const data = group?.userData;
  if (!data?.nativeGltf || data.animations?.[index]?.tracks?.length) return null;
  return data.animationClips?.[index] || null;
}

export function nativeFrameTimes(clip) {
  const times = new Set([0, clip.duration]);
  for (const track of clip.tracks) for (const time of track.times) times.add(time);
  return Array.from(times).sort((a, b) => a - b);
}

function binding(clip, node, channel) {
  const property = channel === 'rotation' ? 'quaternion' : channel;
  const name = (node.name || node.uuid) + '.' + property;
  const track = clip.tracks.find(item => item.name === name || item.name === node.uuid + '.' + property);
  return { name, track, property };
}

export function readNativeFrame(clip, node, channel, time, rest) {
  const { track, property } = binding(clip, node, channel);
  const value = track ? track.createInterpolant().evaluate(time) : (rest?.[property] || node[property]).toArray();
  if (channel !== 'rotation') return Array.from(value).slice(0, 3);
  const rotation = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().fromArray(value).normalize(), node.rotation.order);
  return [rotation.x, rotation.y, rotation.z];
}

export function writeNativeFrame(clip, node, channel, time, value, rest) {
  const { name, track, property } = binding(clip, node, channel);
  if (!Number.isFinite(time) || time < 0 || time > clip.duration || value.length !== 3 || !value.every(Number.isFinite))
    throw new Error('Fotograma no válido');
  const quaternion = channel === 'rotation';
  const next = quaternion
    ? new THREE.Quaternion().setFromEuler(new THREE.Euler(...value, node.rotation.order)).normalize().toArray()
    : value;
  const initial = (rest?.[property] || node[property]).toArray();
  if (track && (track.getValueSize() !== next.length || track.createInterpolant.isInterpolantFactoryMethodGLTFCubicSpline))
    throw new Error('Esta pista usa tangentes cúbicas. Se conserva sin cambios.');
  const times = track ? Array.from(track.times) : clip.duration ? [0, clip.duration] : [0];
  const values = track ? Array.from(track.values) : times.flatMap(() => initial);
  let index = times.findIndex(t => Math.abs(t - time) < 1e-6);
  if (index < 0) {
    index = times.findIndex(t => t > time);
    if (index < 0) index = times.length;
    times.splice(index, 0, time);
    values.splice(index * next.length, 0, ...next);
  } else {
    values.splice(index * next.length, next.length, ...next);
  }
  const Track = quaternion ? THREE.QuaternionKeyframeTrack : THREE.VectorKeyframeTrack;
  const replacement = new Track(track?.name || name, times, values, track?.getInterpolation());
  if (track) clip.tracks[clip.tracks.indexOf(track)] = replacement;
  else clip.tracks.push(replacement);
}
