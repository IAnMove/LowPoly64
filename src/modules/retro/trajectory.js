import { followsPivot, targetPath } from './assembly.js';

// The companion and the clip baker share the pivot space, phase and set
// of bound limbs. A repeated copy must never drag a sibling or actor.
export function trajectory(plan){
  const {axis='yaw',degrees=25}=plan.swing??{};
  const pivot=plan.slide?.part??plan.swing.pivot;
  const path=targetPath(plan.items,pivot);
  const part=path.at(-1),spin=Math.abs(degrees)===360;
  // A solid stores its static tilt on the child, a copy on the parent.
  const base=part.kind==='copy'?part:{yaw:part.yaw??0};
  const start=base[axis]??0;
  function poseAt(t){
    // Never re-project a moving contact onto the surface. The exact point
    // selected in the rest pose travels by the same world delta as its owner.
    if(plan.slide){
      const phase=(1-Math.cos(2*Math.PI*t))*.5;
      return {translation:plan.slide.by.map(v=>v*phase)};
    }
    const delta=degrees*(spin?t:Math.sin(2*Math.PI*t));
    return {...base,[axis]:start+delta};
  }
  function limbs(actor){
    const keys=[];
    for(const [key,goal] of Object.entries(actor.targets??{})){
      if(typeof goal!=='string')continue;
      const link=targetPath(plan.items,goal);
      if(!link||!plan.slide&&link.length===path.length&&link.at(-1).kind==='copy')continue;
      if(followsPivot(path,link))keys.push(key);
    }
    return keys;
  }
  return {path,pivot,spin,poseAt,limbs};
}

export const turnSteps=96;
