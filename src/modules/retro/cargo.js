import { Box3, Vector3, Quaternion, Euler, Matrix4 } from 'three';
import { bodyFit, packOrigin, packSize } from './body-fit.js';
import { poseFrame } from './limb-ik.js';
import { itemBasis } from './targets.js';
import { checkAssembly } from './assembly.js';

const rad=Math.PI/180;
function packSite(actor,index){
  if(!actor.gear?.includes('backpack')||actor.attach?.some(a=>a.slot==='pack')||
      actor.attach?.length>=4||actor.repeat>1)return;
  const fit=bodyFit(actor),frame=poseFrame(actor,fit);
  const position=new Vector3(actor.x,actor.y??0,actor.z);
  const scale=actor.scale??1,rotation=new Quaternion().setFromEuler(new Euler(0,(actor.yaw??0)*rad,0));
  const top=new Vector3(...frame.upperPoint(packOrigin(fit))).multiplyScalar(scale).applyQuaternion(rotation).add(position);
  const basis=rotation.multiply(frame.bend).invert();
  return {actor,index,top,basis,scale,size:packSize(fit),rows:[]};
}

function candidate(row,site){
  const [width,height,depth]=site.size;
  const center=new Vector3(row.x,row.y,row.z).sub(site.top).applyQuaternion(site.basis).divideScalar(site.scale);
  if(center.y<0||center.y>height || Math.abs(center.x)>width/2 || Math.abs(center.z)>depth)return;
  const scale=(row.scale??1)/site.scale;
  if(scale<.08||scale>5)return;
  const rotation=new Matrix4().makeRotationFromQuaternion(site.basis).multiply(itemBasis(row));
  const size=new Vector3(...row.size).multiplyScalar(scale);
  const bounds=new Box3().setFromCenterAndSize(new Vector3(),size).applyMatrix4(rotation);
  let half=bounds.max;
  // Only free, small objects just above the opening. Leave explicitly
  // attached cargo, grouped props, supported surfaces and large gaps alone.
  const gap=center.y-half.y;
  if(gap<.002||gap>height*.43||half.y>height*.48||Math.abs(center.z)>depth/2+half.z)return;
  // A thin object lying across the short axis can be turned a quarter
  // turn around the opening normal to clear both edges of the pocket.
  if(half.z>depth/2 && half.x<depth/2 && half.z<width/2){
    const yaw=new Euler().setFromRotationMatrix(rotation,'YXZ').y;
    rotation.premultiply(new Matrix4().makeRotationY(yaw>0?-Math.PI/2:Math.PI/2));
    half=new Vector3(half.z,half.y,half.x);
  }
  if(half.x>width*.55||half.z>depth*.65||Math.abs(center.x)+half.x>width*.67)return;
  const angles=new Euler().setFromRotationMatrix(rotation,'YXZ');
  const next=center.clone();
  next.y=half.y-Math.min(.088,half.y*.62)+Math.min(.038,gap*.38);
  next.z*=.32;
  const delta=next.distanceTo(center)*site.scale;
  return {gap:gap*site.scale,delta,pose:{x:next.x,y:next.y,z:next.z,scale,
    pitch:-angles.x/rad,yaw:angles.y/rad,roll:angles.z/rad}};
}

// Express inferred placements using the same editable def + attach contract
// available to a model. Never modify the submitted plan or infer from words.
export function bindCargo(input){
  if(input.snap===false || !input.items?.length)return;
  const sites=(input.actors??[]).map(packSite).filter(Boolean);
  if(!sites.length)return;
  const targets=new Set(input.actors.flatMap(a=>Object.values(a.targets??{})));
  const names=new Set(input.items.map(item=>item.def));
  for(const [index,row] of input.items.entries()){
    if(!['box','sphere','cylinder'].includes(row.kind)||row.y==null||!row.size||
        row.fit===false||row.def||row.group||row.mirror||row.repeat>1||targets.has(row.label))continue;
    const matches=sites.map(site=>({site,match:candidate(row,site)})).filter(e=>e.match);
    if(matches.length===1)matches[0].site.rows.push({index,...matches[0].match});
  }
  const touched=sites.filter(site=>site.rows.length);
  if(!touched.length)return;
  const plan=structuredClone(input),changes=[];
  for(const site of touched){
    const actor=plan.actors[site.index];
    let name='Carga '+(site.index+1);
    while(names.has(name))name+='+';
    if(name.length>40)return;
    names.add(name);
    (actor.attach??=[]).push({slot:'pack',of:name});
    for(const {index,pose,gap,delta} of site.rows){
      Object.assign(plan.items[index],pose,{def:name});
      changes.push({actor:site.index,item:index,gap:+gap.toFixed(5),distance:+delta.toFixed(5)});
    }
  }
  if(checkAssembly(plan))return;
  return {plan,changes};
}
