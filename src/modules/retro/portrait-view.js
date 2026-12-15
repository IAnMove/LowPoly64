import { Box3, Vector3 } from 'three';
import { collectSurfaces, shotMeter } from './shot-meter.js';

const rad=Math.PI/180;
const up=new Vector3(0,1,0);

// Opt-in inspection cameras only. Move the lens around the subject, never
// the subject through a stall, window, or other piece of scenery. Preserve
// the original projected size while bringing the eye inside an obstruction.
export function clearPortrait(groups,subject,original,aspect=1){
  const at=groups.indexOf(subject);
  if(at<0||!Number.isFinite(aspect)||aspect<.05||aspect>8)return;
  const target=new Vector3(...original.target);
  const delta=new Vector3(...original.position).sub(target);
  const distance=delta.length();
  if(distance<.08||!Number.isFinite(distance))return;
  const geometry=collectSurfaces(groups,140000);
  if(!geometry)return;
  const slope=Math.atan2(delta.y,Math.hypot(delta.x,delta.z));
  const planar=delta.clone().setY(0).normalize();
  if(!planar.lengthSq())return;
  let left=8500000,tried=0,best,initial;
  function check(shot,cost){
    if(left<=0)return;
    const pass=shotMeter(geometry,shot,aspect,64,left);
    if(!pass){left=0;return;}
    tried++;
    left-=pass.work;
    const subject=pass.marks[at];
    const visible=subject.fraction;
    const area=subject.coverage;
    // Turning a portrait into a sliver at the edge is not a solution.
    const score=visible*Math.min(1,area/.068)-cost;
    if(!best||score>best.score)best={score,shot,visible,area};
    initial??=best;
  }
  check(original,0);
  if(!initial)return;
  if(initial.visible<.94){
    const sample=(yaw,lift,scale)=>{
      const tilt=Math.min(1.37,slope+lift*rad);
      const dir=planar.clone().applyAxisAngle(up,yaw*rad);
      const eye=dir.multiplyScalar(Math.cos(tilt)*distance*scale)
        .addScaledVector(up,Math.sin(tilt)*distance*scale).add(target);
      if(eye.toArray().some(v=>Math.abs(v)>180))return;
      const fov=Math.min(80,2*Math.atan(Math.tan(original.fov*rad/2)/scale)/rad);
      const cost=.0018*Math.abs(yaw)+.002*lift+.15*(1-scale);
      check({position:eye.toArray(),target:original.target,fov},cost);
    };
    for(const scale of [1,.75,.53,.36]){
      for(const lift of [0,14,30]){
        for(const yaw of [0,-19,19,-42,42]){
          if(scale===1&&!lift&&!yaw)continue;
          if(left<=0||best.score>.941)break;
          sample(yaw,lift,scale);
        }
      }
    }
  }
  const changed=best.score>initial.score+.085&&best.visible>.44;
  const last=changed?best:initial;
  return {camera:last.shot,report:{changed,tried,before:initial.visible,after:last.visible}};
}

// Inspection of a specific placed part. Fit its actual vertices, with the
// rest of the set still participating in visibility and near-plane tests.
export function detailCamera(groups,subject,aspect=1){
  const at=groups.indexOf(subject);
  if(at<0||!Number.isFinite(aspect)||aspect<.05||aspect>8)return;
  const geometry=collectSurfaces(groups,140000);
  if(!geometry)return;
  const pieces=geometry[at].meshes;
  const box=new Box3(),v=new Vector3();
  for(const {positions:p} of pieces)
    for(let i=0;i<p.length;i+=3)box.expandByPoint(v.fromArray(p,i));
  if(box.isEmpty())return;
  const center=box.getCenter(new Vector3());
  const forward=subject.getWorldDirection(new Vector3()).setY(0).normalize();
  if(!forward.lengthSq())forward.set(0,0,1);
  let work=10000000,tried=0,best;
  function sample(yaw,lift,fov){
    if(work<=0)return;
    const axis=forward.clone().applyAxisAngle(up,yaw*rad);
    axis.multiplyScalar(Math.cos(lift*rad)).addScaledVector(up,Math.sin(lift*rad));
    const x=new Vector3().crossVectors(up,axis).normalize();
    const y=new Vector3().crossVectors(axis,x);
    const aperture=Math.tan(fov*rad/2)*.78;
    let distance=.08;
    for(const {positions:p} of pieces){
      for(let i=0;i<p.length;i+=3){
        v.fromArray(p,i).sub(center);
        const delta=Math.max(Math.abs(v.dot(x))/aspect,Math.abs(v.dot(y)))/aperture;
        distance=Math.max(distance,v.dot(axis)+Math.max(.05,delta));
      }
    }
    const position=center.clone().addScaledVector(axis,distance).toArray();
    if(position.some(n=>!Number.isFinite(n)||Math.abs(n)>10000))return;
    const camera={position,target:center.toArray(),fov};
    const pass=shotMeter(geometry,camera,aspect,76,work);
    if(!pass){work=0;return;}
    work-=pass.work;
    tried++;
    const row=pass.marks[at];
    // Avoid a thin side silhouette, views from the back and extreme
    // perspectives unless bringing the eye closer clears a foreground wall.
    const facing=Math.abs(yaw);
    const weight=Math.min(1,Math.sqrt(row.coverage/.085));
    const score=row.fraction*(.7+.3*weight)+Math.min(.11,row.coverage*.35)-
      .00078*facing-.0012*Math.abs(lift-9)-.0028*(fov-42);
    if(!best||score>best.score)best={score,camera,visible:row.fraction};
  }
  for(const fov of [42,65]){
    for(const lift of [9,30,51]){
      for(const yaw of [-26,26,0,-58,58,-92,92,155]){
        if(work<=0||best?.score>1.085)break;
        sample(yaw,lift,fov);
      }
    }
  }
  if(!best||!best.visible)return;
  return {camera:best.camera,report:{changed:true,tried,after:best.visible,detail:true}};
}
