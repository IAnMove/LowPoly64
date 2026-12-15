import { AnimationMixer } from 'three';
import { invalid } from '../../src/modules/objects/object-assembly.js';
import { resultHeader, withObject } from '../../src/modules/objects/object-report.js';
import { checkData } from '../../src/modules/objects/template-source.js';

// Use the same sampled clip and interpolation as the viewport. One mixer per
// request also permits controllers to ask for a sequence in any time order.
export function withPose(group, read) {
  const clip = group.userData.animationClips?.[0];
  const mixer = clip && new AnimationMixer(group);
  try {
    if (mixer) mixer.clipAction(clip).play();
    return read((time) => {
      mixer?.setTime(time);
      group.updateMatrixWorld(true);
    }, clip?.duration ?? 0);
  } finally {
    mixer?.stopAllAction();
    mixer?.uncacheRoot(group);
  }
}

export function sampleMotion(input, options = {}) {
  return withObject(input,'sampleMotion',({group,joints}) => {
    checkData(options,{maxItems:256,limitCode:'INVALID_OPTION'});
    if (!options || typeof options !== 'object' || Array.isArray(options) ||
      Object.keys(options).some((key)=>key!=='times') ||
      !Array.isArray(options.times) || !options.times.length || options.times.length>256 ||
      options.times.some((t)=>!Number.isFinite(t) || t<0 || t>60))
      invalid('/options/times','Pass 1..256 times in seconds between 0 and 60.',undefined,'INVALID_OPTION');
    const moving = new Set(joints.flatMap((joint)=>joint.pieces));
    const nodes = group.children.filter((node)=>moving.has(node.name));
    return withPose(group, (seek, duration) => ({
      ...resultHeader, operation:'sampleMotion', ok:true, duration,
      pieces:nodes.map((node)=>node.name),
      frames:options.times.map((time)=>{
        seek(time);
        return { time, matrices:nodes.map((node)=>node.children[0].matrixWorld.toArray()) };
      }),
    }));
  });
}
