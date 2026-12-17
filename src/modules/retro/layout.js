import { fitPanels } from './panel-fit.js';
import { fitShore } from './shore-fit.js';
import { fitRealm } from './realm-fit.js';
import { fitStores } from './store-fit.js';
import { fitOrigins } from './origin-fit.js';
import { fitArchitecture } from './architecture-fit.js';
import { fitUprights } from './upright-fit.js';
import { fitSightlines } from './sightlines.js';
import { fitLinks } from './link-fit.js';
import { completeCamera } from './aim.js';
import { fitLegs } from './leg-fit.js';
import { primitiveSize } from './solid-fields.js';
import { fitRails } from './path-strip.js';
import { bindCargo } from './cargo.js';
import { fitRods } from './rod-fit.js';
import { fitPacks } from './pack-fit.js';
import { fitReach } from './reach-fit.js';

// Resolve relations using only distances and orientations. No scene IDs,
// language-specific prompts, or recorded coordinates enter this pass.
const rad=Math.PI/180;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const nearest=(list,p,limit)=>{
  let best;
  for(const item of list) {
    const d=distance(item,p);
    if(d<limit){best=item;limit=d;}
  }
  return best;
};
function local(p,table){
  const a=(table.yaw??0)*rad,c=Math.cos(a),s=Math.sin(a);
  const x=p.x-table.x,z=p.z-table.z;
  return {x:c*x-s*z,z:s*x+c*z};
}
function world(x,z,table){
  const a=(table.yaw??0)*rad,c=Math.cos(a),s=Math.sin(a);
  return {x:table.x+c*x+s*z,z:table.z-s*x+c*z};
}
const dims=table=>primitiveSize(table).map(n=>n*(table.scale??1));
const clamp=(v,n)=>Math.max(-n,Math.min(v,n));

export function insideRoom(room,p){
  const pt=local(p,room);
  const [w,h,d]=room.size??[8,3.2,7],s=room.scale??1;
  const y=(p.y??0)-(room.y??0);
  return Math.abs(pt.x)<=w*s/2&&Math.abs(pt.z)<=d*s/2&&y>=0&&y<h*s;
}

// A freestanding window has its origin at the bottom of the frame. Move
// it to the nearest wall only when the opening fits that wall completely.
function mountWindow(win,room){
  const p=local(win,room),[width,height,depth]=room.size??[8,3.2,7];
  const reverse=win.yaw==null&&win.size?.[0]<=.24&&win.size[2]>=.66;
  const size=reverse?[win.size[2],win.size[1],win.size[0]]:win.size??[3.8,2.4,.15];
  const [w,h,d]=size.map(v=>v*(win.scale??1));
  const scale=room.scale??1,hw=width*scale/2,hd=depth*scale/2;
  const onX=hw-Math.abs(p.x)<hd-Math.abs(p.z);
  const side=Math.sign(onX?p.x:p.z)||1;
  const inset=(onX?hw:hd)-.01-d*.5;
  if(inset<=0||Math.abs(inset-Math.abs(onX?p.x:p.z))>1.3||
    Math.abs(onX?p.z:p.x)+w/2>(onX?hd:hw)||
    (win.y??0)+h>(room.y??0)+height*scale)return false;
  if(reverse&&!onX)return false;
  if(reverse)win.size=size;
  const pv=onX?world(side*inset,p.z,room):world(p.x,side*inset,room);
  const direction=onX?-90*side:side>0?180:0;
  Object.assign(win,pv,{yaw:((room.yaw??0)+direction)%360});
  return true;
}

function interiors(plan,items,tables,adjustments){
  const {camera}=plan;
  if(camera&&['wood','tile'].includes(plan.ground)&&!plan.paths?.some(p=>p.kind==='wall')){
    const [x,y,z]=camera;
    for(const item of items){
      if(item.kind!=='apartment'||item.size||item.roofShape||item.group||item.repeat>1)continue;
      const shell={...item,size:[14,3.2,9]};
      if(!insideRoom(shell,{x,y,z})||!tables.some(t=>insideRoom(shell,t))||
        !plan.actors?.some(a=>insideRoom(shell,a)))continue;
      // The camera, furniture and cast all landed inside the same solid
      // building. Substitute its walkable ground floor in assisted mode.
      item.kind='room';
      item.size=shell.size;
      adjustments.interiors=(adjustments.interiors??0)+1;
    }
  }
  const rooms=items.filter(o=>o.kind==='room'&&!(o.repeat>1));
  if(!rooms.length)return;
  for(const win of items){
    if(win.kind!=='window'||win.group||win.repeat>1)continue;
    const matches=rooms.filter(room=>insideRoom(room,win));
    if(matches.length===1&&mountWindow(win,matches[0]))adjustments.windows=(adjustments.windows??0)+1;
  }
}

// A shot aimed right at a pair of hand targets may have the seated
// character between the lens and the action. Orbit to their working side.
function frameHands(plan,person){
  if(!plan.camera||!person.targets)return;
  const {rightHand:a,leftHand:b}=person.targets;
  if(!Array.isArray(a)||!Array.isArray(b))return;
  const [x,y,z,tx,ty,tz]=plan.camera;
  const p=local({x,z},person);
  if(p.z>-.7||Math.abs(p.x)>-p.z*.77)return;
  const [gx,gy,gz]=a.map((v,i)=>(v+b[i])/2);
  if(Math.hypot(tx-gx,ty-gy,tz-gz)>.38)return;
  const side=Math.sign(person.look??0)||Math.sign(p.x)||1;
  const d=Math.min(2.6,Math.max(1.7,Math.hypot(x-tx,y-ty,z-tz)));
  const eye=world(side*.685*d,.835*d,person);
  plan.camera=[eye.x,gy+.88,eye.z,gx*.77+person.x*.23,gy+.132,gz*.77+person.z*.23];
  return true;
}

function seat(person,table){
  const p=local(person,table),[w,,d]=dims(table);
  const yaw=table.yaw??0;
  if (Math.abs(p.x)/w>Math.abs(p.z)/d){
    const s=p.x<0?-1:1;
    return {...world(s*(w/2+.303),clamp(p.z,d*.32),table),yaw:yaw-s*90};
  }
  const s=p.z<0?-1:1;
  return {...world(clamp(p.x,w*.36),s*(d/2+.303),table),yaw:yaw+(s>0?180:0)};
}

const tabletop=new Set(['tray','burger','cup','plate','fruit','bottle','radio','tapes','tv','box']);
// Surface counters include already seated props. A comparison in the editor
// should only highlight displacements that can actually be seen or measured.
export function placementFits(input,plan,adjustments){
  if(!adjustments.windows&&!adjustments.surfaces)return [];
  const moves=[];
  for(const [item,o] of (input.items??[]).entries()){
    const placed=plan.items?.[item];
    if(o.def||o.fit===false||o.kind!==placed?.kind)continue;
    const window=o.kind==='window'&&adjustments.windows;
    if(!window&&(!adjustments.surfaces||!tabletop.has(o.kind)))continue;
    const distance=Math.hypot(...['x','y','z'].map(k=>(placed[k]??0)-(o[k]??0)));
    if(distance>=.001)moves.push({kind:'placement',item,distance});
  }
  return moves;
}

// The tray is its own local frame. Clamp once inside the rim instead of
// adding another sideways displacement whenever a fitted plan is reopened.
function onTray(o,tray){
  if(!tray||tray.empty===false||tray.repeat>1||o.repeat>1)return 0;
  let [w,,d]=o.kind==='box'?o.size??[1,1,1]:({
    burger:[.17,0,.17],cup:[.107,0,.107],bottle:[.086,0,.086],
  })[o.kind]??[1,1,1];
  const s=tray.scale??1,a=((o.yaw??0)-(tray.yaw??0))*rad;
  const u=Math.abs(Math.sin(a)),v=Math.abs(Math.cos(a)),scale=(o.scale??1)/2;
  const limitX=.246*s-scale*(v*w+u*d),limitZ=.15*s-scale*(u*w+v*d);
  if(limitX<0||limitZ<0)return 0;
  const p=local(o,tray);
  const x=Math.abs(p.x)<.001?(o.kind==='burger'?-.09:o.kind==='cup'?.124:0)*s:p.x;
  const place=world(clamp(x,limitX),clamp(p.z,limitZ),tray);
  if(distance(o,place)>1e-8)Object.assign(o,place);
  tray.empty=true;
  return .036*s;
}

export function resolveSet(input) {
  const plan=structuredClone(input);
  if(plan.camera?.length===3)plan.camera=completeCamera(plan);
  // Definitions are in local space, with their own origins and supports.
  const items=(plan.items??[]).filter(o=>!o.def&&o.fit!==false),actors=plan.actors??[];
  const adjustments={seats:0,surfaces:0,camera:false};
  if(plan.snap===false) return {plan,adjustments};
  const rails=fitRails(plan.paths,items);
  if(rails.length)adjustments.rails=rails;
  const tables=items.filter(o=>o.kind==='table');
  interiors(plan,items,tables,adjustments);
  const chairs=new Set(items.filter(o=>o.kind==='chair'));
  const counters=items.filter(o=>o.kind==='counter');
  // Stretch the worktop laterally. Floor-to-worktop height stays ergonomic.
  for(const c of counters) if(!c.size&&c.scale>1.3){
    c.size=[3.5*c.scale,1.05,.895];c.scale=1;
  }
  const surfaces=[...tables,...counters];
  for (const o of items) {
    if(!tabletop.has(o.kind))continue;
    const table=nearest(surfaces.filter(t=>{
      const p=local(o,t), [w,,d]=dims(t);
      return Math.abs(p.x)<=w/2+.072&&Math.abs(p.z)<=d/2+.072;
    }),o,25);
    if(!table)continue;
    const center=o.kind==='box'?(o.size?.[1]??1)*(o.scale??1)/2:0;
    const h=(table.y??0)+dims(table)[1]+center;
    if(o.y!=null && Math.abs(o.y-h)>.42)continue;
    const tray=o.kind!=='tray'&&nearest(items.filter(t=>t.kind==='tray'),o,.267);
    o.y=h+onTray(o,tray);
    adjustments.surfaces++;
  }
  const seated=[];
  for(const a of actors) {
    if (!['sit','eat'].includes(a.pose)||a.repeat>1)continue;
    const table=nearest(tables,a,1.9);
    if (!table)continue;
    const chair=nearest(chairs,a,1.04);
    const placement=seat(a,table);
    Object.assign(a,placement);
    if(a.pose==='sit'&&a.prop==='fries')a.pose='eat';
    if(chair) {Object.assign(chair,placement);chairs.delete(chair);}
    else (plan.items??=[]).push({kind:'chair',...placement});
    adjustments.seats++;
    seated.push(a);
  }
  // An empty chair just in front of an eye-level camera is a possible
  // viewpoint. Use it only when the target is another diner at the table.
  if(plan.camera && seated.length){
    const [x,y,z,tx,ty,tz]=plan.camera;
    const viewer=nearest(chairs,{x,z},1.6);
    const subject=nearest(seated,{x:tx,z:tz},1.08);
    if(viewer && subject && y>.94 && y<1.8 && ty<1.75) {
      const d=distance(viewer,subject);
      if(d>1.1 && d<4.2) {
        const fov=Math.min(48,plan.fov??45);
        plan.fov=fov;
        plan.camera=[viewer.x,1.32,viewer.z,subject.x,1.32-d*Math.tan(fov*rad*.215),subject.z];
        adjustments.camera=true;
      }
    }
  }
  if(seated.length===1 && actors.length===1 && frameHands(plan,seated[0]))adjustments.camera=true;
  const origins=fitOrigins(plan);
  const bound=bindCargo(plan);
  if(bound)adjustments.cargo=bound.changes;
  const fitted=bound?.plan??plan;
  const fits=[...origins,...fitShore(fitted),...fitStores(fitted),...fitRealm(fitted),...fitPanels(fitted),...fitArchitecture(fitted),...fitUprights(fitted),...fitLinks(fitted),...fitRods(fitted),...fitPacks(fitted),...fitReach(fitted),...fitLegs(fitted),...fitSightlines(fitted)];
  if(fits.length)adjustments.fits=fits;
  return {plan:fitted,adjustments};
}
