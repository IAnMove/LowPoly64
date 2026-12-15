import { Quaternion, Raycaster, Vector3 } from 'three';

const up=new Vector3(0,1,0);
const rad=Math.PI/180;

// The first child holds the assembly. Actor tracks elsewhere in the
// native group must not be used as if they were the pivot of the machine.
export function pivotTrack(group){
  const first=group?.children[0];
  if(!first)return;
  for(const track of group.userData.animationClips?.[0]?.tracks??[]){
    if(!track.name.endsWith('.quaternion')||track.times.length<2)continue;
    const node=first.getObjectByProperty('uuid',track.name.split('.')[0]);
    if(node)return {node,track};
  }
}

// Frame the swept volume, not the instantaneous silhouette. A two-blade
// assembly at rest can be much wider than it is tall, or vice versa.
export function pivotCamera(root,group,view){
  const pivot=pivotTrack(group);
  if(!pivot)return;
  const {node,track}=pivot;
  root.updateWorldMatrix(true,true);
  const inverse=new Quaternion().fromArray(track.values).invert();
  const turn=new Quaternion().fromArray(track.values,4).multiply(inverse);
  const axis=new Vector3(turn.x,turn.y,turn.z).transformDirection(node.parent.matrixWorld);
  if(axis.lengthSq()<.5)return;
  const center=node.getWorldPosition(new Vector3());
  const original=view.position.clone().sub(center).normalize();
  if(axis.dot(original)<0)axis.negate();
  let radius=0,lo=Infinity,hi=-Infinity;
  const point=new Vector3(),inside=new Set();
  node.traverseVisible(obj=>{
    const a=obj.geometry?.attributes.position;
    if(!obj.isMesh||!a)return;
    inside.add(obj);
    for(let i=0;i<a.count;i++){
      point.fromBufferAttribute(a,i).applyMatrix4(obj.matrixWorld).sub(center);
      const h=point.dot(axis);
      radius=Math.max(radius,point.addScaledVector(axis,-h).length());
      lo=Math.min(lo,h);hi=Math.max(hi,h);
    }
  });
  if(!Number.isFinite(hi)||!(radius>.00001))return;
  const depth=(hi-lo)/2,target=center.clone().addScaledVector(axis,(hi+lo)/2);
  const vertical=Math.abs(axis.dot(up))>.85;
  const side=vertical?original.clone().projectOnPlane(axis):new Vector3().crossVectors(up,axis);
  if(side.lengthSq()<1e-6)side.set(0,0,1).projectOnPlane(axis);
  side.normalize();
  const other=new Vector3().crossVectors(axis,side).normalize();
  const radius3=Math.hypot(radius,depth);
  const fov=40,aspect=Math.max(.25,view.aspect||1);
  const half=Math.atan(Math.min(1,aspect)*Math.tan(fov*rad/2)*.86);
  const distance=radius3/Math.sin(half);
  const blockers=[];
  root.traverseVisible(obj=>{
    if(obj.isMesh&&!inside.has(obj)&&!obj.userData.isTerrain)blockers.push(obj);
  });
  // Sparse rays can miss a narrow post even when it crosses a blade.
  // Project representative foreground mesh points onto the swept disc.
  // Use world-space samples so this also works with nested copies.
  const posts=[];
  for(const obj of blockers){
    if(posts.length>=4000)break;
    const geo=obj.geometry;
    if(!geo.boundingBox)geo.computeBoundingBox();
    const box=geo.boundingBox,span=box.getSize(new Vector3());
    const key=span.x>=span.y&&span.x>=span.z?'x':span.y>=span.z?'y':'z';
    const middle=box.getCenter(new Vector3());
    if(!Number.isFinite(span[key]))continue;
    for(const step of [0,.38,-.38]){
      const p=middle.clone();
      p[key]+=span[key]*step;
      p.applyMatrix4(obj.matrixWorld).sub(target);
      const z=axis.dot(p);
      if(z>depth+radius*.02)posts.push({p,z});
    }
  }
  function inFront(eye){
    const from=eye.clone().sub(target),z0=axis.dot(from);
    if(z0<=.01*radius)return 0;
    let score=0;
    for(const {p,z} of posts){
      if(z>=z0)continue;
      const d=point.copy(from).lerp(p,z0/(z0-z)).length()/radius;
      if(d<1.035)score+=.4+Math.min(.6,1.035-d);
    }
    return score;
  }
  const targets=[];
  for(const r of [.29,.50,.72,.92])for(let i=0;i<32;i++){
    const t=i*Math.PI/16;
    targets.push(target.clone().addScaledVector(side,r*radius*Math.cos(t))
      .addScaledVector(other,r*radius*Math.sin(t)));
  }
  const ray=new Raycaster(),toward=new Vector3(),hits=[];
  function blocked(eye,p){
    const len=toward.subVectors(p,eye).length();
    ray.set(eye,toward.normalize());
    ray.near=.004;
    ray.far=len-Math.max(.002,radius*.035);
    hits.length=0;
    ray.intersectObjects(blockers,false,hits);
    return hits.length>0;
  }
  let best;
  // Look across tall assemblies from a three-quarter view. For a
  // horizontal axle favour the front face and sample both sides.
  for(const degrees of [0,22,-22,38,-38,55,-55,78,-78])for(const rise of [.13,.36]){
    const dir=vertical?side.clone().applyAxisAngle(axis,degrees*rad).addScaledVector(up,rise+.3):
      axis.clone().applyAxisAngle(up,degrees*rad).addScaledVector(up,rise);
    dir.normalize();
    const eye=target.clone().addScaledVector(dir,distance);
    if(eye.toArray().some(n=>!Number.isFinite(n)||Math.abs(n)>180))continue;
    const score=(1-dir.dot(original))*.55+Math.abs(Math.abs(degrees)-22)/115+rise*.33;
    const middle=blocked(eye,target);
    const overlap=inFront(eye);
    let loss=score+(middle?8:0)+overlap,count=0;
    for(const p of targets){
      if(best&&loss>=best.loss)break;
      if(blocked(eye,p)){loss++;count++;}
    }
    if(!best||loss<best.loss)best={eye,loss,obscured:count+Number(middle)+Number(overlap>0)};
  }
  return best&&{camera:{position:best.eye.toArray(),target:target.toArray(),fov},obscured:best.obscured};
}
