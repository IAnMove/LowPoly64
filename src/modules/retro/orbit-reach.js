import { bodyFit, torsoSections } from './body-fit.js';
import { poseFrame } from './limb-ik.js';
import { actorTargets } from './targets.js';
import { trajectory, turnSteps } from './trajectory.js';

// A palm can reach its target through the actor's chest. Test the grip
// centre against a conservative inner ellipse (the mesh has flat facets).
// This is an early warning, not a general mesh collision solver.
function torsoDepth(sections,[x,y,z]){
  const i=sections.findIndex(([h])=>y<=h);
  if(i<1)return 0;
  const [a,u,v]=sections[i-1],[b,w,d]=sections[i];
  const t=(y-a)/(b-a);
  const rx=u+t*(w-u),rz=v+t*(d-v);
  return Math.max(0,.92-Math.hypot(x/rx,z/rz))*Math.min(rx,rz);
}

// Inspect the whole turn before a single-use MCP command consumes the
// editor's one insertion. Use the same articulated arm as the mesh builder.
function sample(plan,motion,actor,keys){
  const fit=bodyFit(actor),s=actor.scale??1,poses=[];
  const base={...actor,era:plan.era,snap:plan.snap};
  const swept=plan.slide&&motion?motion.limbs(actor):[];
  const sections=swept.length?torsoSections(fit,actor.outfit==='overcoat'):null;
  let worst,intrusion,retreat=0;
  const steps=motion?(motion.spin?turnSteps:64):1;
  for(let i=0;i<steps;i++){
    const turn=motion&&{path:motion.path,pose:motion.poseAt(i/steps)};
    const {goals,grips}=actorTargets(plan.items,base,s,turn);
    const frame=poseFrame({...base,goals},fit);
    for(const key of keys){
      const side=key==='rightHand'?-1:1;
      const root=[side*.228*fit.shoulders,1.357,0];
      const {gap}=frame.armJoints(side,root,null,null,grips[key]);
      if(gap>.0001&&(!worst||gap*s>worst.gap))worst={key,gap:gap*s,i};
      if(sections&&swept.includes(key)){
        const local=frame.preBend(goals[key]);
        const depth=torsoDepth(sections,local);
        if(depth>0&&(!intrusion||depth>intrusion.depth))intrusion={key,depth,i};
        if(local[1]>=sections[0][0]&&local[1]<=sections.at(-1)[0])
          retreat=Math.max(retreat,.17*fit.depth+.095-local[2]);
      }
      const p=frame.upperPoint(root);
      poses.push(goals[key].map((v,j)=>v-p[j]));
    }
  }
  return {poses,worst,intrusion,retreat};
}

// Project the shoulder translation onto each horizontal reach disc.
// Re-check the proposed placement with the real IK. This is a suggestion
// to the model, never a hidden change to the actor or the moving assembly.
function suggest(plan,motion,a,index,keys){
  if(a.pose==='sit'||a.pose==='eat'||a.targets.leftFoot||a.targets.rightFoot)return;
  const {poses}=sample(plan,motion,a,keys);
  const reach=.641*(a.armScale??1);
  let u=0,v=0;
  for(let pass=0;pass<6;pass++)for(const [x,y,z] of poses){
    if(Math.abs(y)>=reach)return;
    const d=Math.hypot(x-u,z-v),radius=Math.sqrt(reach*reach-y*y);
    if(d<=radius)continue;
    u+=(x-u)*(1-radius/d);
    v+=(z-v)*(1-radius/d);
  }
  return shifted(plan,motion,a,index,keys,u,v);
}

// Validate all linked and stationary hands after any suggested move.
// Only the model can accept the resulting scalar corrections.
function shifted(plan,motion,a,index,keys,u,v){
  const theta=(a.yaw??0)*Math.PI/180,c=Math.cos(theta),s=Math.sin(theta);
  const x=+(a.x+(a.scale??1)*(u*c+v*s)).toFixed(3);
  const z=+(a.z+(a.scale??1)*(v*c-u*s)).toFixed(3);
  if(Math.abs(x)>180||Math.abs(z)>180||Math.hypot(x-a.x,z-a.z)>1.5)return;
  const {worst,intrusion}=sample(plan,motion,{...a,x,z},keys);
  if(worst||intrusion)return;
  const edits={};
  if(x!==a.x)edits['/actors/'+index+'/x']=x;
  if(z!==a.z)edits['/actors/'+index+'/z']=z;
  if(Object.keys(edits).length)return edits;
}

// Use this before changing the height or position of a planted actor.
export function handsReach(plan,a){
  const keys=['rightHand','leftHand'].filter(k=>a.targets?.[k]);
  if(!keys.length)return true;
  const motion=plan.swing||plan.slide?trajectory(plan):null;
  const linked=motion?.limbs(a).some(k=>keys.includes(k));
  return !sample(plan,linked?motion:null,a,keys).worst;
}

// Keep hand-edited, literal plans and old oscillating clips replayable.
// Repeated crowd members have individual random transforms only at render.
export function orbitProblems(plan){
  const issues=[];
  if((!plan.slide&&Math.abs(plan.swing?.degrees)!==360)||plan.snap===false||!plan.actors?.length)return issues;
  const motion=trajectory(plan);
  for(const [index,a] of plan.actors.entries()){
    if(a.repeat>1)continue;
    const linked=motion.limbs(a).filter(k=>k.endsWith('Hand'));
    if(!linked.length)continue;
    const {worst,intrusion,retreat}=sample(plan,motion,a,linked);
    if(!worst&&!intrusion)continue;
    const path='/actors/'+index+'/targets/'+(worst??intrusion).key;
    const keys=['rightHand','leftHand'].filter(k=>a.targets[k]);
    if(!worst){
      const free=!['sit','eat'].includes(a.pose)&&!a.targets.leftFoot&&!a.targets.rightFoot;
      const changes=free&&retreat<=.55?shifted(plan,motion,a,index,keys,0,-retreat):undefined;
      const progress=+(intrusion.i/64).toFixed(5);
      const message=path+' puts the moving grip inside the torso at '+Math.round(progress*100)+'% of the cycle. '+
        (changes?'Step back with changes='+JSON.stringify(changes)+'. Check other obstacles.':
          'Keep the grip in front of the chest at both ends. Adjust the placement or shorten slide.by.');
      issues.push({path,keyword:'slideClearance',message,progress,...(changes?{changes}:{})});
      if(issues.length>=4)break;
      continue;
    }
    const changes=suggest(plan,motion,a,index,keys);
    const phase=plan.slide?{progress:+(worst.i/64).toFixed(5)}:
      {angle:Math.round(plan.swing.degrees*worst.i/turnSteps)};
    const where=plan.slide?Math.round(100*phase.progress)+'% of the cycle':phase.angle+' degrees';
    const gap=+worst.gap.toFixed(5);
    const message=path+' misses its moving target by '+Math.ceil(worst.gap*1000)+' mm at '+where+'. '+
      (changes?'Reachable with changes='+JSON.stringify(changes)+'. Check clearances.':plan.slide?
        'Move the actor closer or shorten slide.by. Check shoulder to hand at both ends.':
        'Move actor nearer the axis at shoulder height or reduce the radius of the moving handle.');
    issues.push({path,keyword:plan.slide?'slideReach':'orbitReach',message,gap,...phase,...(changes?{changes}:{})});
    if(issues.length>=4)break;
  }
  return issues;
}

export function orbitProblem(plan){
  return orbitProblems(plan)[0];
}
