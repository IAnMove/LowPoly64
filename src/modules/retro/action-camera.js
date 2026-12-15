import { Box3, Matrix4, Quaternion, Raycaster, Sphere, Vector3 } from 'three';

const up=new Vector3(0,1,0);
const fov=36;
const tan=Math.tan(fov*Math.PI/360);

// Baked clips address pivots by UUID, even when two characters have the
// same name. The actor is a sibling of the moving assembly and stays put.
export function actionSubject(group){
  const tracks=group?.userData.animationClips?.[0]?.tracks;
  if(!tracks)return null;
  const byName=new Map(tracks.map(track=>[track.name,track]));
  for(const actor of group.children){
    const head=actor.children.find(node=>node.name==='Cabeza');
    if(!head)continue;
    for(const prefix of ['Palma_','Suela_'])for(const limb of actor.children){
      if(!limb.name.startsWith(prefix))continue;
      const track=byName.get(limb.uuid+'.position');
      if(track?.getValueSize()===3)return {actor,head,limb,track,tracks};
    }
  }
  return null;
}

// Map a ray at each sampled pose back to the currently rendered pivot.
// This includes a moving basket or fairing without changing the mixer or
// copying geometry. The pivot itself has one quaternion track.
function movingPivot(subject){
  const assembly=subject.actor.parent.children[0];
  for(const track of subject.tracks){
    if(!track.name.endsWith('.quaternion'))continue;
    const node=assembly.getObjectByProperty('uuid',track.name.split('.')[0]);
    if(!node)continue;
    return {node,track};
  }
}

function movingViews(subject,stops){
  const pivot=movingPivot(subject);
  if(!pivot)return;
  const {node,track}=pivot;
  const interpolant=track.createInterpolant();
  const inverse=stops.map(i=>{
    const q=new Quaternion().fromArray(interpolant.evaluate(subject.track.times[i]));
    const posed=new Matrix4().compose(node.position,q,node.scale).premultiply(node.parent.matrixWorld);
    return posed.invert().premultiply(node.matrixWorld);
  });
  return {node,inverse};
}

// The grip itself may cover the palm's centre. Ignore only the mesh
// touching that point, not the rest of the articulated assembly.
function touches(mesh,goal,tolerance){
  const geo=mesh.geometry;
  if(!geo.boundingBox)geo.computeBoundingBox();
  const p=goal.clone().applyMatrix4(new Matrix4().copy(mesh.matrixWorld).invert());
  return p.clamp(geo.boundingBox.min,geo.boundingBox.max)
    .applyMatrix4(mesh.matrixWorld).distanceTo(goal)<tolerance;
}

function visibility(root,subject,center,extent,scale,stops){
  const turn=movingViews(subject,stops);
  const fixed=[],moving=[],sphere=new Sphere();
  function visit(o,rotates=false){
    if(!o.visible||o===subject.actor||o.userData.isTerrain)return;
    const spins=rotates||o===turn?.node;
    if(o.isMesh&&o.geometry?.attributes.position&&[o.material].flat().some(m=>m?.visible&&(!m.transparent||m.opacity>.6))){
      if(spins)moving.push(o);
      else{
        if(!o.geometry.boundingSphere)o.geometry.computeBoundingSphere();
        sphere.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);
        if(sphere.distanceToPoint(center)<extent)fixed.push(o);
      }
    }
    for(const child of o.children)visit(child,spins);
  }
  visit(root);
  const ray=new Raycaster(),hits=[];
  function clear(meshes,eye,goal,contact){
    ray.ray.origin.copy(eye);
    ray.ray.direction.subVectors(goal,eye);
    ray.far=ray.ray.direction.length()-.008*scale;
    ray.ray.direction.normalize();
    ray.near=.01;
    for(const mesh of meshes){
      hits.length=0;
      mesh.raycast(ray,hits);
      if(hits.length&&!(contact&&touches(mesh,contact,.008*scale)))return false;
    }
    return true;
  }
  return (eye,goal,index,contact)=>{
    if(!clear(fixed,eye,goal,false))return false;
    if(!turn)return true;
    const map=turn.inverse[index];
    return clear(moving,eye.clone().applyMatrix4(map),goal.clone().applyMatrix4(map),contact?.clone().applyMatrix4(map));
  };
}

// Fit every key to the viewport. Only probe visibility at the central pose
// and the two extremes, without seeking, cloning or pausing the live mixer.
export function actionCamera(root,group,aspect=1){
  const subject=actionSubject(group);
  if(!subject)return null;
  const {actor,head,track}=subject;
  root.updateWorldMatrix(true,true);
  const path=[];
  for(let i=0;i<track.values.length;i+=3)
    path.push(new Vector3().fromArray(track.values,i).applyMatrix4(actor.matrixWorld));
  if(!path.length)return null;
  const face=new Vector3(0,.122,.066).applyMatrix4(head.matrixWorld);
  const scale=actor.getWorldScale(new Vector3()).length()/Math.sqrt(3);
  const points=[...path.map(p=>({p,r:.119*scale})),{p:face,r:.196*head.getWorldScale(new Vector3()).y}];
  // A close view of an isolated palm can hide the entire mechanism. Keep
  // a nearby bearing and the driving forearm in view, even at the extremes.
  // Ignore distant bearings (a carousel centre, for instance).
  const pivot=movingPivot(subject)?.node.getWorldPosition(new Vector3());
  if(pivot&&pivot.distanceTo(path[0])<.98*scale)points.push({p:pivot,r:.085*scale});
  const limbIndex=actor.children.indexOf(subject.limb);
  const arm=actor.children.slice(0,limbIndex).findLast(n=>n.name.startsWith('Antebrazo_'));
  const forearm=arm&&subject.limb.name.startsWith('Palma_')&&
    subject.tracks.find(t=>t.name===arm.uuid+'.position');
  if(forearm)for(let i=0;i<forearm.values.length;i+=3){
    const p=new Vector3().fromArray(forearm.values,i).applyMatrix4(actor.matrixWorld);
    points.push({p,r:.186*scale});
  }
  const box=new Box3();
  for(const {p,r} of points)box.union(new Box3().setFromCenterAndSize(p,new Vector3(2*r,2*r,2*r)));
  const target=box.getCenter(new Vector3());
  const forward=new Vector3(0,0,1).transformDirection(actor.matrixWorld);
  const look=new Vector3(0,0,1).transformDirection(head.matrixWorld);
  const yaw=Math.atan2(forward.x,forward.z);
  const side=Math.sign(track.values[0])||1;
  const stops=[0,.25,.75].map(t=>Math.round((path.length-1)*t));
  const swing=path[stops[1]].clone().sub(path[stops[2]]);
  const travels=swing.length()>.048*scale;
  swing.normalize();
  const candidates=[];
  const ratio=Number.isFinite(aspect)&&aspect>0?Math.max(.25,aspect):1;
  for(const angle of [.58,.91,.26,1.22,0,-.52,-.96]){
    for(const rise of [.18,.43,.04]){
      const dir=new Vector3(0,rise,1).normalize().applyAxisAngle(up,yaw+side*angle);
      const right=new Vector3().crossVectors(up,dir).normalize();
      const vertical=new Vector3().crossVectors(dir,right);
      let distance=1.44*scale;
      for(const {p,r} of points){
        const off=p.clone().sub(target);
        const width=(Math.abs(off.dot(right))+r)/ratio,height=Math.abs(off.dot(vertical))+r;
        distance=Math.max(distance,off.dot(dir)+Math.max(width,height)/(tan*.84));
      }
      const eye=target.clone().addScaledVector(dir,distance);
      // A face can be clear of props yet disappear beneath its own cap.
      // Prefer looking into the eyes over peering down at a tilted head.
      const towards=eye.clone().sub(face).normalize();
      const high=Math.max(0,towards.y-look.y-.2);
      const profile=Math.max(0,.82-look.dot(towards));
      // A stroke towards the lens can look static. Prefer the visible
      // part of the arc, with room between the hand and the eyes.
      const foreshortening=travels?swing.dot(dir)**2:0;
      const overlap=Math.max(0,.27-Math.abs(path[0].clone().sub(face).dot(right))/scale);
      const preference=Math.abs(angle-.58)*.76+Math.abs(rise-.18)+5*high+3*profile+
        1.65*foreshortening+overlap*1.35;
      candidates.push({eye,right,vertical,distance,preference});
    }
  }
  const visible=visibility(root,subject,target,Math.max(...candidates.map(c=>c.distance)),scale,stops);
  let best;
  for(const candidate of candidates){
    const {eye,right,vertical,preference}=candidate;
    const obscured=stops.filter((n,i)=>!visible(eye,path[n],i,path[n])).length;
    const faceHidden=stops.some((n,i)=>!visible(eye,face,i));
    let score=obscured*10+(faceHidden?15:0)+preference;
    if(best&&score>=best.score)continue;
    // Keep room for fingers around the centre. Seeing a single point
    // through a gap between foreground props is a poor view of the hand.
    for(const [i,n] of stops.entries())for(const axis of [right,vertical])for(const sign of [-1,1]){
      const edge=path[n].clone().addScaledVector(axis,sign*.044*scale);
      if(!visible(eye,edge,i,path[n]))score+=.63;
    }
    if(!best||score<best.score)best={eye,score,obscured,faceHidden};
    if(score===0)break;
  }
  return {camera:{position:best.eye.toArray(),target:target.toArray(),fov},
    obscured:best.obscured,faceHidden:best.faceHidden};
}
