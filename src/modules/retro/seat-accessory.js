import { Box3, Vector3 } from 'three';
import { seatTube } from './accessory-contact.js';

const dimensions=['x','y','z'];
const saturate=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
function gap(a,b){
  const delta=new Vector3();
  for(const k of dimensions){
    if(a.max[k]<b.min[k])delta[k]=a.max[k]-b.min[k]-.001;
    if(a.min[k]>b.max[k])delta[k]=a.min[k]-b.max[k]+.001;
  }
  return delta;
}

// A small worn item needs to hold together even when its designer mixed
// centre and bottom heights. Join neighbouring disconnected islands only
// on an automatic pin. Keep their internal spacing and the source intact.
function settle(node,slot){
  if(node.children.length<2||node.children.length>24)return;
  node.updateMatrixWorld(true);
  const items=node.children.map(child=>({child,bounds:new Box3().setFromObject(child,true)}))
    .filter(p=>!p.bounds.isEmpty());
  const volume=part=>{
    const span=part.bounds.getSize(new Vector3());
    return span.x*span.y*span.z;
  };
  items.sort((a,b)=>volume(b)-volume(a));
  if(!items.length)return;
  const connected=[items.shift()];
  // Grow one component. Move a whole already connected island by the
  // shortest admissible displacement into the assembled part.
  while(items.length){
    let delta,closest,dist=slot==='head'?.125:.065;
    for(const fixed of connected)for(const moving of items){
      const offset=gap(fixed.bounds,moving.bounds);
      if(offset.length()>=dist)continue;
      closest=moving;delta=offset;dist=offset.length();
    }
    if(!closest)break;
    const island=[closest];
    items.splice(items.indexOf(closest),1);
    for(const member of island){
      for(let i=items.length-1;i>=0;i--){
        if(member.bounds.intersectsBox(items[i].bounds))island.push(...items.splice(i,1));
      }
    }
    const local=delta.clone().applyQuaternion(node.quaternion.clone().invert()).divide(node.scale);
    for(const part of island){
      part.child.position.add(local);
      part.bounds.translate(delta);
      connected.push(part);
    }
  }
}

// A broad, thin disc near the top of a domed fitting often hides the
// crown rather than forming a brim. Seat only a concentric, oversized
// rim that already intersects the cap. Peaked visors and badges stay put.
function seatRim(node){
  if(node.children.length<2||node.children.length>24)return;
  node.updateMatrixWorld(true);
  const parts=node.children.map(child=>{
    const box=new Box3().setFromObject(child,true);
    return {child,box,size:box.getSize(new Vector3()),center:box.getCenter(new Vector3())};
  });
  const crowns=parts.filter(({size,box})=>size.y>=.1&&size.y<=.24&&size.x>=.19&&
    size.z>=.19&&size.x<=.34&&size.z<=.34&&box.min.y>=-.008);
  if(crowns.length!==1)return;
  const [cap]=crowns;
  for(const {child,box,size,center} of parts){
    if(size.x<cap.size.x*1.22||size.z<cap.size.z*1.22||size.y>cap.size.y*.42||
       Math.hypot(center.x-cap.center.x,center.z-cap.center.z)>.02||
       box.min.y<cap.center.y||!box.intersectsBox(cap.box))continue;
    const delta=new Vector3(0,cap.box.min.y+.006-box.min.y,0);
    child.position.add(delta.applyQuaternion(node.quaternion.clone().invert()).divide(node.scale));
  }
}

// Fit only opt-in automatic pins, never change the definition itself. The
// artist can supply an exact local offset or opt out with fit:false.
export function seatAccessory(node,slot,offset,actor,rows){
  const grip=(slot==='hand'||slot==='other')&&seatTube(node,rows);
  if(!grip)settle(node,slot);
  if(slot==='head')seatRim(node);
  const bounds=new Box3().setFromObject(node,true);
  if(bounds.isEmpty())return;
  const center=bounds.getCenter(new Vector3()),span=bounds.getSize(new Vector3());
  if(slot==='head'){
    const scale=actor.headScale??1;
    // A shell enclosing the head has its own centre. Align its largest
    // enclosing volume with the cranium, ignoring projecting fittings.
    // Thin, wide pieces rest on the brow, not on the top of the hair.
    const shells=node.children.map(part=>new Box3().setFromObject(part,true)).filter(box=>{
      const size=box.getSize(new Vector3());
      return size.x>.21&&size.z>.21&&size.y>.212&&box.min.y<-.012;
    });
    if(shells.length){
      const core=shells.reduce((a,b)=>a.max.y-a.min.y>b.max.y-b.min.y?a:b);
      const middle=core.getCenter(new Vector3()),size=core.getSize(new Vector3());
      const fit=scale*saturate(Math.max(.284/size.x,.33/size.y,.3/size.z),.74,1.3);
      node.scale.multiplyScalar(fit);
      offset.copy(middle).multiplyScalar(-fit);
      offset.y-=.122*scale;
      return;
    }
    if(span.x>1.8*span.z&&span.y<=.147&&span.z<.136){
      const fit=scale*saturate(.208/span.x,.77,1.23);
      node.scale.multiplyScalar(fit);
      offset.set(-center.x*fit,-.069*scale-center.y*fit,.102*scale-center.z*fit);
      return;
    }
    const minimum=Math.max(.222/Math.max(.001,span.x),.222/Math.max(.001,span.z));
    const fit=scale*Math.min(1.35,Math.max(1,minimum),.54/Math.max(.001,span.x,span.z));
    node.scale.multiplyScalar(fit);
    offset.set(-center.x*fit,-(.085*scale+bounds.min.y*fit),-saturate(center.z,-.01,.01)*fit);
  }else if(slot==='chest'||slot==='waist'||slot==='back'){
    const reverse=slot==='back',belt=slot==='waist';
    const width=belt?.43:reverse?.53:.36;
    const height=belt?.24:reverse?.61:.32;
    const depth=reverse?.4:.145;
    const fit=Math.min(1,width/span.x,height/span.y,depth/span.z);
    const side=slot==='chest'&&span.x*fit<.18?.093:0;
    node.scale.multiplyScalar(fit);
    const contact=Math.min(.019,span.z*fit*.5);
    offset.set(side-center.x*fit,-center.y*fit,reverse?-bounds.max.z*fit+contact:-bounds.min.z*fit-contact);
  }else if(slot==='hand'||slot==='other'){
    if(grip){
      const candidate=bounds.containsPoint(offset)?offset:center.setY(bounds.min.y+.33*span.y);
      offset.copy(grip(candidate)).negate();
      return;
    }
    // Wide, flat cases hang below the knuckles. Centre their top edge in
    // the palm rather than punching the hand through the front face.
    if(span.x>.235&&span.x>span.z*1.65&&span.y>.17&&span.y<.56&&span.z<.24){
      offset.set(-center.x,-bounds.max.y+.018,-center.z);
      return;
    }
    // Limit solid loads in two or more dimensions. The scenery may use
    // a full-size copy of the exact same definition. A staff, rod or blade
    // can remain long. Bring the centre of mass down towards the palm.
    const axes=span.toArray().sort((a,b)=>a-b);
    if(axes[1]>.36||axes[0]>.18&&axes[2]>.47){
      const fit=Math.min(1,.36/axes[2],.24/Math.max(.001,span.z));
      node.scale.multiplyScalar(fit);
      offset.set(-center.x*fit,-center.y*fit,-center.z*fit);
      return;
    }
    // Preserve authored grips that already enclose the hand.
    if(!bounds.containsPoint(offset))offset.set(-center.x,-bounds.min.y-.33*span.y,-center.z);
  }else if(slot.endsWith('Shoulder')){
    offset.set(-center.x,.076-bounds.min.y,-center.z);
  }
}
