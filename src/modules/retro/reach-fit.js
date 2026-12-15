import { bodyFit } from './body-fit.js';
import { poseFrame } from './limb-ik.js';
import { targetPath } from './assembly.js';
import { actorTargets } from './targets.js';

const hands=['rightHand','leftHand'];
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));

// Work in actor space so a turn about the hips cannot displace the feet,
// the support, the requested contact point, or another member of the cast.
function reach(items,a,fit,keys){
  const {goals,grips,rests}=actorTargets(items,a);
  const frame=poseFrame(a,fit);
  const span=.658*(a.armScale??1);
  return keys.map(key=>{
    const side=key==='rightHand'?-1:1;
    const shoulder=frame.upperPoint([side*.228*fit.shoulders,1.357,0]);
    const goal=goals[key];
    const support=!!grips[key]||(typeof a.targets[key]==='string'&&!!rests?.[key]);
    return {key,side,goal,support,gap:distance(shoulder,goal)-span};
  });
}

// Use modest turns for a cross-body grip and a lean for forward reach.
// Only assist small misses of a handle or named worktop. Respect an authored
// torso pose. Never use a moving pivot as a rest pose or reach into air.
export function fitReach(plan){
  const changes=[];
  if(plan.snap===false||plan.swing||plan.slide||!plan.items?.length)return changes;
  for(const [index,actor] of (plan.actors??[]).entries()){
    const keys=hands.filter(k=>actor.targets?.[k]);
    if(!keys.length||actor.repeat>1||actor.lean!=null||actor.twist!=null||
      !['stand','push','offer','carry'].includes(actor.pose??'stand'))continue;
    const frozen=keys.some(k=>typeof actor.targets[k]==='string'&&
      targetPath(plan.items,actor.targets[k])?.some(row=>row.fit===false));
    if(frozen)continue;
    const fit=bodyFit(actor),options={...actor,era:plan.era};
    const before=reach(plan.items,options,fit,keys);
    const missed=before.filter(o=>o.gap>.002);
    if(!missed.length||missed.some(o=>!o.support||o.gap>.088||o.goal[2]<.12))continue;
    const worst=missed.reduce((a,b)=>b.gap>a.gap?b:a);
    const [x,,z]=worst.goal;
    const facing=missed.length===1&&x*worst.side<-.06?
      Math.sign(x)*Math.min(35,Math.round(Math.atan2(Math.abs(x),z)*180/Math.PI)):0;
    const turns=facing?[facing,Math.round(.7*facing),0]:[0];
    let best;
    for(const twist of turns)for(let lean=0;lean<=16;lean+=2){
      const after=reach(plan.items,{...options,lean,twist},fit,keys);
      // A tiny reserve keeps the elbow away from full extension.
      if(after.some(o=>o.gap>-.006))continue;
      const score=lean+Math.abs(twist-facing)*.45;
      if(!best||score<best.score)best={score,lean,twist};
      break;
    }
    if(!best)continue;
    if(best.lean)actor.lean=best.lean;
    if(best.twist)actor.twist=best.twist;
    changes.push({kind:'reach',actor:index,limb:worst.key,gap:+(worst.gap*(actor.scale??1)).toFixed(5),
      ...(best.lean?{lean:best.lean}:{}),...(best.twist?{twist:best.twist}:{})});
  }
  return changes;
}
