import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { state } from '../src/modules/shared/state.js';
import { compileAnimation, hasPlaybackClip, seekAnimation, stopAnimation, togglePlayPause, updateAnimationMixer } from '../src/modules/animation/animation.js';
import { nativeFrameTimes, readNativeFrame, writeNativeFrame } from '../src/modules/animation/native-clip-editor.js';
import { sampleTrackValue } from '../src/modules/animation/anim-mode-timeline-utils.js';
import { bindObjectMotion } from '../src/modules/objects/object-motion.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, a + ' ≠ ' + b);
const track = { target:'child', property:'position', keyframes:[{time:0,value:[0,0,0]},{time:1,value:[2,0,0]}] };
function model() {
  const root = new THREE.Group();
  const child = new THREE.Group();
  child.name = 'child';
  root.add(child);
  root.userData.animationClips = [compileAnimation({ name:'once', duration:1, loop:false, tracks:[track] }, root)];
  return root;
}

test('one-shot playback pauses, resumes, completes, replays and releases its group', t => {
  t.after(stopAnimation);
  const a = model(), b = model();
  const x = () => a.children[0].position.x;
  togglePlayPause(a);
  updateAnimationMixer(.25);
  togglePlayPause(a);
  updateAnimationMixer(.9);
  near(x(), .5);
  togglePlayPause(a);
  updateAnimationMixer(.9);
  near(x(), 2);
  assert.equal(state.animationPlaying, false);
  togglePlayPause(a);
  updateAnimationMixer(.1);
  near(x(), .2);
  seekAnimation(a, 0, .65);
  assert.equal(state.animationPlaying, false);
  near(x(), 1.3);
  togglePlayPause(b);
  updateAnimationMixer(.2);
  near(x(), 0);
  near(b.children[0].position.x, .4);
  assert.deepEqual(sampleTrackValue({ ...track, interpolation:'step' }, 1), [2,0,0]);
});

test('a placed animated prop keeps root and child in sync across pause, seek and replay', t => {
  t.after(stopAnimation);
  const a = model();
  a.name = 'prop';
  a.position.set(6, 2, -3);
  const rootTrack = { ...track, target: 'prop' };
  const clip = compileAnimation({ name: 'lift', duration: 1, loop: false, tracks: [rootTrack, track] }, a);
  a.userData.animationClips = [clip];
  function check(x) {
    near(a.position.x, 6 + x);
    near(a.position.y, 2);
    near(a.position.z, -3);
    near(a.children[0].position.x, x);
  }
  togglePlayPause(a);
  updateAnimationMixer(.2);
  check(.4);
  const mixer = state.animationMixer;
  assert.equal(state.animationActions.length, 2);
  assert.ok(hasPlaybackClip(a, 0));
  togglePlayPause(a);
  updateAnimationMixer(.3);
  check(.4);
  seekAnimation(a, 0, .6);
  assert.equal(state.animationMixer, mixer);
  check(1.2);
  togglePlayPause(a);
  updateAnimationMixer(.25);
  check(1.7);
  updateAnimationMixer(.3);
  check(2);
  assert.equal(state.animationPlaying, false);
  togglePlayPause(a);
  updateAnimationMixer(.1);
  check(.2);
  stopAnimation();
  check(0);
  assert.equal(hasPlaybackClip(a, 0), false);
});

test('a native quaternion edit preserves discrete sampling and unrelated tracks', () => {
  const node = new THREE.Bone();
  node.name = 'hip';
  const scale = new THREE.VectorKeyframeTrack('hip.scale', [0,2], [1,1,1,2,2,2], THREE.InterpolateDiscrete);
  const clip = new THREE.AnimationClip('test', 2, [scale]);
  writeNativeFrame(clip, node, 'rotation', 1, [0,0,1.2]);
  writeNativeFrame(clip, node, 'rotation', 1, [0,0,.8]);
  assert.deepEqual(nativeFrameTimes(clip), [0,1,2]);
  assert.equal(clip.tracks[0], scale);
  near(readNativeFrame(clip,node,'rotation',1)[2], .8);
  near(readNativeFrame(clip,node,'rotation',.5)[2], .4);
  writeNativeFrame(clip,node,'scale',.25,[3,2,1]);
  assert.equal(clip.tracks[0].getInterpolation(), THREE.InterpolateDiscrete);
  assert.deepEqual(readNativeFrame(clip,node,'scale',.5), [3,2,1]);
  assert.throws(() => writeNativeFrame(clip,node,'scale',NaN,[1,1,1]));
  clip.tracks[0].createInterpolant = Object.assign(() => {}, { isInterpolantFactoryMethodGLTFCubicSpline:true });
  const before = Array.from(clip.tracks[0].values);
  assert.throws(() => writeNativeFrame(clip,node,'scale',.5,[1,1,1]), /cúbicas/);
  assert.deepEqual(Array.from(clip.tracks[0].values), before);
});

test('a multi-part rotor orbits an external pivot as a rigid assembly', t => {
  t.after(stopAnimation);
  const group = new THREE.Group();
  for (const [name, x] of [['mast',1], ['left',0], ['right',2]]) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1,1,1));
    mesh.name = name;
    mesh.position.x = x;
    group.add(mesh);
  }
  bindObjectMotion(group, [{name:'mast',pieces:1},{name:'rotor',pieces:2}],
    { target:'rotor',pivot:'mast',kind:'spin',seconds:2 });
  const [mast,left,right] = group.children;
  seekAnimation(group,0,.5);
  near(left.position.x, 1);
  near(left.position.z, 1);
  near(right.position.z, -1);
  near(mast.position.x, 1);
  near(left.position.distanceTo(right.position), 2);
  seekAnimation(group,0,2);
  near(left.position.x, 0);
  near(right.position.x, 2);
});
