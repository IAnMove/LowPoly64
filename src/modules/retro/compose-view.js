import { Vector3 } from 'three';
import { collectSurfaces, shotMeter } from './shot-meter.js';

const up=new Vector3(0,1,0);
const vector=(...v)=>new Vector3(...v);

// Fit separate bounds, not a single world-aligned cuboid. For every
// visible point, perspective imposes upper/lower bounds on the camera
// target. Solving each interval yields the minimum unobstructed distance
// along a fixed viewing direction. Keep some air above the skyline.
export function fitView(points,normal,aspect,fov){
  if(!points.length)return;
  const side=vector().crossVectors(up,normal);
  if(side.lengthSq()<1e-8)side.set(1,0,0);
  side.normalize();
  const vertical=vector().crossVectors(normal,side);
  const ty=Math.tan(fov*Math.PI/360)*.905,tx=ty*aspect;
  let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity,near=-Infinity;
  for(const point of points){
    const x=point.dot(side),y=point.dot(vertical),z=point.dot(normal);
    left=Math.min(left,x-tx*z);
    right=Math.max(right,x+tx*z);
    bottom=Math.min(bottom,y-ty*z);
    top=Math.max(top,y+ty*z);
    near=Math.max(near,z);
  }
  const front=Math.max((right-left)/(2*tx),(top-bottom)/(2*ty),near+.18);
  if(!Number.isFinite(front))return;
  const center=side.multiplyScalar((right+left)*.5).addScaledVector(vertical,(top+bottom)*.5);
  const depth=points.reduce((s,p)=>s+p.dot(normal),0)/points.length;
  return {position:center.clone().addScaledVector(normal,front).toArray(),
    target:center.addScaledVector(normal,depth).toArray(),fov};
}

// Keep the scene dressing and a carried prop in the frame but do not
// let an infinite floor or sky determine the size of the shot.
function corners(roots){
  const points=[];
  for(const g of roots){
    g.updateWorldMatrix(true,true);
    g.traverseVisible(mesh=>{
      if(!mesh.isMesh||mesh.userData.isProxy||mesh.userData.isTerrain||mesh.material?.opacity===0)return;
      const geometry=mesh.geometry;
      if(!geometry.boundingBox)geometry.computeBoundingBox();
      const bounds=geometry.boundingBox;
      if(bounds.isEmpty())return;
      const {min,max}=bounds;
      for(let j=0;j<8;j++)points.push(vector(j&1?max.x:min.x,j&2?max.y:min.y,j&4?max.z:min.z).applyMatrix4(mesh.matrixWorld));
    });
  }
  return points;
}

// Give nearby text a vote in a cast shot. A plaque behind a head may
// technically be in the frame but still unreadable. Score visible ink
// using the depth pass, and penalize clipping and edge-on viewing.
function signScore(row,angle,yaw){
  if(!row.screen||row.behind||!row.visible)return 0;
  const [l,t,r,b]=row.screen;
  const clip=(a,b)=>Math.max(0,Math.min(1,b)-Math.max(0,a))/Math.max(.0001,b-a);
  const facing=Math.max(0,Math.cos(angle-yaw));
  const whole=l>=.01&&t>=.01&&r<=.99&&b<=.99;
  // A nearly visible plaque can still lose its first or last letter.
  return Math.min(1,row.coverage*70)*row.fraction*clip(l,r)*clip(t,b)*facing*(whole?1:.68);
}

export function composeView(mode,groups,original,aspect,items=[]){
  const all=groups.filter(g=>!g.userData.backdrop&&g.visible!==false);
  const cast=all.filter(g=>Number.isInteger(g.userData.retroActorRow));
  const focus=mode==='cast'&&cast.length?cast:all;
  const points=corners(focus);
  if(!points.length)return;
  const normal=vector(...original.position).sub(vector(...original.target)).normalize();
  if(normal.lengthSq()<.5)normal.set(0,.1,1).normalize();
  const ratio=Number.isFinite(aspect)&&aspect>0?Math.max(.15,Math.min(aspect,6)):1;
  if(mode==='wide'||!cast.length)return fitView(points,normal,ratio,original.fov);
  // Score a few neighbouring views using the same real triangle depth
  // test as the scene director. Bound both the geometry and raster work.
  const geometry=collectSurfaces(all,150000);
  const ids=cast.map(g=>all.indexOf(g));
  const signs=[];
  for(const [id,g] of all.entries()){
    const item=items[g.userData.retroItemRow];
    if(item?.kind==='sign'&&item.finish?.text&&!item.group&&!(item.repeat>1)){
      signs.push({id,yaw:(item.yaw??0)*Math.PI/180});
      if(signs.length===4)break;
    }
  }
  // With one placard the camera can also back up a little, without
  // turning a conversation into a distant establishing shot.
  const context=signs.length===1?[...points,...corners([all[signs[0].id]])]:null;
  const bearing=Math.atan2(normal.x,normal.z);
  const elevation=Math.max(-.08,Math.min(.32,normal.y));
  const fov=Math.max(27,Math.min(43,original.fov));
  let best,score=-Infinity,work=12500000;
  // A small lateral move can separate lettering from a face without
  // losing the skyline. A higher angle is a fallback for tight spaces.
  const pan=signs.length?.31:.39;
  const views=[0,-pan,pan,-.81,.81,-1.34,1.34].map(delta=>({delta,rise:elevation}));
  if(signs.length)views.splice(3,0,...[0,-pan,pan].map(delta=>({delta,rise:.54})));
  for(const {delta,rise} of views){
    const angle=bearing+delta;
    const axis=vector(Math.sin(angle),rise,Math.cos(angle)).normalize();
    const shot=fitView(points,axis,ratio,fov);
    if(!shot)return best;
    if(!geometry)return shot;
    const shots=[{shot,shift:0}];
    if(context){
      const framed=fitView(context,axis,ratio,fov);
      const position=vector(...shot.position);
      const shift=framed&&position.distanceTo(vector(...framed.position))/
        Math.max(.18,position.distanceTo(vector(...shot.target)));
      if(shift>.015&&shift<.66)shots.push({shot:framed,shift});
    }
    for(const frame of shots){
      const pass=shotMeter(geometry,frame.shot,ratio,73,work);
      if(!pass)return best??shot;
      work-=pass.work;
      const visible=ids.map(i=>pass.marks[i]);
      let value=Math.min(...visible.map(m=>m.fraction));
      for(const m of visible)value+=(m.fraction+Math.sqrt(m.coverage)*.82)/ids.length;
      value-=Math.abs(delta)*.115+frame.shift*.15+Math.abs(rise-elevation)*.4;
      let label=0;
      for(const sign of signs)label=Math.max(label,signScore(pass.marks[sign.id],angle,sign.yaw));
      value+=label*.55;
      if(value>score){best=frame.shot;score=value;}
      if(work<=0)return best;
    }
  }
  return best;
}
