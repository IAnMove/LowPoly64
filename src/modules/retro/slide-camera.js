import { Box3, Group, Raycaster, Vector3 } from 'three';

const up=new Vector3(0,1,0);
const rad=Math.PI/180;

// The carrier is always the first member. Its descendants, not the
// characters' animated joints, define the two ends of the shot.
export function slideTrack(group){
  const first=group?.children[0];
  if(!first||!group.userData.retroSlide)return;
  for(const track of group.userData.animationClips?.[0]?.tracks??[]){
    if(!track.name.endsWith('.position')||track.times.length<2||track.getValueSize()!==3)continue;
    const node=first.getObjectByProperty('uuid',track.name.split('.')[0]);
    if(node)return {node,track};
  }
}

function corners(box){
  const points=[];
  for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z])
    points.push(new Vector3(x,y,z));
  return points;
}

export function openContainer(group){
  const moving=slideTrack(group);
  let container;
  moving?.node.traverseVisible(node=>{
    if(!container&&node.userData.retroOpenFill)container=node;
  });
  return container;
}

// Look through the open side of a moving container. Fit its whole sweep
// in the current aspect ratio, without moving the carrier to inspect it.
export function contentCamera(root,group,view,fov=32){
  const container=openContainer(group);
  const {node,track}=slideTrack(group)??{};
  if(!container||!view.aspect)return;
  root.updateWorldMatrix(true,true);
  const bounds=new Box3().setFromObject(container,true);
  if(bounds.isEmpty())return;
  const rest=node.getWorldPosition(new Vector3());
  const ends=new Box3();
  for(let i=0;i<track.times.length;i++){
    const shift=new Vector3().fromArray(track.values,i*3).applyMatrix4(node.parent.matrixWorld).sub(rest);
    ends.union(bounds.clone().translate(shift));
  }
  const target=ends.getCenter(new Vector3());
  const normal=up.clone().transformDirection(container.matrixWorld);
  const toward=new Vector3(0,0,1).transformDirection(container.matrixWorld);
  const dir=normal.addScaledVector(toward,.14).normalize();
  const right=up.clone().cross(dir);
  if(right.lengthSq()<1e-8)return;
  right.normalize();
  const vertical=dir.clone().cross(right);
  let distance=.12;
  for(const p of corners(ends)){
    const offset=p.sub(target);
    const extent=Math.max(Math.abs(offset.dot(vertical)),Math.abs(offset.dot(right))/view.aspect);
    distance=Math.max(distance,offset.dot(dir)+extent*1.1/Math.tan(fov*rad/2));
  }
  const eye=target.clone().addScaledVector(dir,distance);
  if(eye.toArray().some(v=>!Number.isFinite(v)||Math.abs(v)>180))return;
  return {position:eye.toArray(),target:target.toArray(),fov};
}

// Fit the entire path, including every participating actor. Sample the
// recorded motion without mutating the mixer or changing the current pose.
export function slideCamera(root,group,view,fov=36,padding=1.16){
  const moving=slideTrack(group);
  if(!moving)return;
  const {node,track}=moving;
  root.updateWorldMatrix(true,true);
  const local=new Box3().setFromObject(node,true);
  if(local.isEmpty())return;
  const current=node.getWorldPosition(new Vector3());
  const ends=new Box3(),path=[];
  for(let i=0;i<track.times.length;i++){
    const offset=new Vector3().fromArray(track.values,i*3).applyMatrix4(node.parent.matrixWorld).sub(current);
    ends.union(local.clone().translate(offset));
    path.push(local.getCenter(new Vector3()).add(offset));
  }
  const movingAxis=path[Math.floor(path.length/2)].clone().sub(path[0]).normalize();
  const targets=[path[0],path[Math.floor(path.length/2)]];
  const points=corners(ends),actors=group.children.slice(1);
  const subjects=new Set();
  for(const branch of [node,...actors])branch.traverseVisible(o=>subjects.add(o));
  for(const actor of actors){
    const bounds=new Box3().setFromObject(actor,true);
    if(!bounds.isEmpty())points.push(...corners(bounds));
    const head=actor.children.find(c=>c.name==='Cabeza');
    if(head)targets.push(head.getWorldPosition(new Vector3()));
  }
  const bounds=new Box3().setFromPoints(points),target=bounds.getCenter(new Vector3());
  const origin=view.position.clone().sub(target).normalize();
  const forward=origin.clone().setY(0);
  if(forward.lengthSq()<1e-8)forward.set(0,0,1);
  forward.normalize();
  const tan=Math.tan(fov*rad/2);
  const ray=new Raycaster(),obstacles=[];
  root.traverseVisible(o=>{if(o.isMesh&&!subjects.has(o))obstacles.push(o);});
  function blocked(eye,to){
    const dir=to.clone().sub(eye);
    ray.far=dir.length()-.012;
    ray.set(eye,dir.normalize());
    return ray.intersectObjects(obstacles,false).length>0;
  }
  let best;
  for(const angle of [0,18,-18,36,-36,60,-60,90,-90,135,-135,180])for(const rise of [.16,.36,.67]){
    const dir=forward.clone().applyAxisAngle(up,angle*rad).addScaledVector(up,rise).normalize();
    const right=up.clone().cross(dir).normalize();
    const vertical=dir.clone().cross(right);
    let distance=.18;
    for(const p of points){
      const offset=p.clone().sub(target);
      const extent=Math.max(Math.abs(offset.dot(vertical)),Math.abs(offset.dot(right))/view.aspect);
      distance=Math.max(distance,offset.dot(dir)+extent*padding/tan);
    }
    const eye=target.clone().addScaledVector(dir,distance);
    if(eye.toArray().some(v=>!Number.isFinite(v)||Math.abs(v)>180))continue;
    const score=(1-dir.dot(origin))*.72+dir.dot(movingAxis)**2*2+rise*.19;
    if(best&&score>=best.loss)continue;
    const obscured=targets.filter(p=>blocked(eye,p)).length;
    const loss=score+4*obscured;
    if(!best||loss<best.loss)best={eye,loss,obscured};
  }
  return best&&{camera:{position:best.eye.toArray(),target:target.toArray(),fov},obscured:best.obscured};
}

// Without an authored camera, keep the full cast of a shared action in
// view. The distant backdrop must not shrink a small hand-held subject.
export function sharedActionShot(groups,aspect,fov=42){
  const rig=groups.find(g=>g.userData.retroSlide&&g.children.length>1);
  if(!rig)return;
  const cast=rig.children.slice(1);
  const a=cast[0].position,b=cast.at(-1).position;
  const along=b.clone().sub(a).setY(0);
  if(along.lengthSq()<1e-8)along.set(1,0,0);
  along.normalize();
  const normal=along.clone().cross(up);
  if(normal.z<0)normal.negate();
  const eye=a.clone().lerp(b,.5).addScaledVector(normal,5).addScaledVector(along,1.15);
  eye.y+=2.35;
  const root=new Group();
  root.add(...groups);
  try{
    return slideCamera(root,rig,{position:eye,aspect:aspect||1.15},fov,1.34)?.camera;
  }finally{root.clear();}
}
