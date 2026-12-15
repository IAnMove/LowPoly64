import { dressArt } from './illustration.js';
import { Vector3 } from 'three';
import { bodyFit,packOrigin } from './body-fit.js';
import { poseFrame } from './limb-ik.js';
import { resolveSet } from './layout.js';

const rad=Math.PI/180;
const up=new Vector3(0,1,0);

// Camera edits are independent of the plan's authoring coordinates. Frame
// the selected character in their own basis, after seat and posture fitting.
export function actorCamera(args,index,shot){
  const actor=resolveSet(args).plan.actors?.[index];
  if(!actor)throw Error('Selecciona un personaje del plano.');
  dressArt(actor,args.world);
  const fit=bodyFit(actor),frame=poseFrame(actor,fit);
  const height=actor.headScale??1,s=actor.scale??1,yaw=(actor.yaw??0)*rad;
  const rear=shot==='back';
  const face=shot==='face';
  const pos=new Vector3(actor.x,actor.y??0,actor.z);
  const aim=face?[0,1.507+.116*height,.034]:rear?packOrigin(fit):[0,1.315,.026];
  if(rear)aim[1]-=.097;
  const target=new Vector3(...frame.upperPoint(aim)).multiplyScalar(s).applyAxisAngle(up,yaw).add(pos);
  const angle=yaw+(actor.twist??0)*rad+(face?(actor.look??0)*rad:rear?Math.PI-.52:.52);
  const eye=new Vector3(0,face?-.014:rear?.48:.19,face?.96*height:rear?1.82:2.21)
    .applyAxisAngle(up,angle).multiplyScalar(s).add(target);
  return {camera:[...eye.toArray(),...target.toArray()],fov:36};
}
