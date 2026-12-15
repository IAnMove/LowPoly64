import { Euler, Matrix4, Vector3 } from 'three';
import { angles, tint } from './kit.js';
import { gripSection } from './round-contact.js';

// The contact stays on the mathematical sphere throughout the clip. Put
// the knuckles on a slightly larger sphere so the fingers cover the knob
// without hiding their centres inside the support.
function wrapKnob(k,hand,wrist,{normal,radius},side,color){
  const n=new Vector3(...normal);
  const c=new Vector3(...hand).addScaledVector(n,-radius);
  const up=new Vector3(0,1,0).projectOnPlane(n);
  if(up.lengthSq()<1e-6){
    up.subVectors(new Vector3(...hand),new Vector3(...wrist)).projectOnPlane(n);
    if(up.lengthSq()<1e-6)up.set(0,0,1).projectOnPlane(n);
  }
  up.normalize();
  const wide=n.clone().cross(up).normalize();
  const r=radius+.011;
  const shade=tint(color,.83);
  const pos=(u,reach)=>{
    const rim=Math.sqrt(r*r-u*u);
    const angle=Math.min(2.56,reach/rim);
    return c.clone().addScaledVector(wide,u)
      .addScaledVector(n,rim*Math.cos(angle)).addScaledVector(up,rim*Math.sin(angle)).toArray();
  };
  k.ball('Palma',hand,[.051,.032,.051],color,null,angles([0,0,0],normal));
  k.rod('Dorso',wrist,hand,.038,color,null,.044,8);
  for(let i=0;i<4;i++){
    const u=(i-1.5)*.021*side;
    const length=[.132,.142,.135,.117][i];
    const a=pos(u,.019),b=pos(u,length*.49),d=pos(u,length*.77),e=pos(u,length);
    k.rod('Nudillo',a,b,.012,color,null,.011,7);
    k.rod('Dedo',b,d,.011,color,null,.0105,7);
    k.rod('Yema',d,e,.0105,shade,null,.0095,7);
  }
  const thumb=t=>c.clone().addScaledVector(n,(r+.003)*Math.cos(t))
    .addScaledVector(wide,-side*r*.93*Math.sin(t)).addScaledVector(up,-r*.4*Math.sin(t)).toArray();
  const angle=Math.min(1.73,.107/r);
  k.rod('Pulgar',thumb(.29),thumb(angle*.68),.018,color,null,.015,8);
  k.rod('Pulgar',thumb(angle*.68),thumb(angle),.015,color,null,.013,8);
}

// Cup a curved surface with four separate fingers. The fingertips follow
// their own section radii. Account for the chord between successive joints
// so a straight phalanx does not cut far into a small radius.
function cup(k,hand,wrist,{normal,forward,axis,radii,palmRadius},color){
  const n=new Vector3(...normal),t=new Vector3(...forward),up=new Vector3(...axis);
  const p=new Vector3(...hand),center=p.clone().addScaledVector(n,-palmRadius);
  const at=(r,h,travel,pad)=>{
    const a=travel/(r+pad);
    return center.clone().addScaledVector(up,h).addScaledVector(n,Math.cos(a)*(r+pad))
      .addScaledVector(t,Math.sin(a)*(r+pad)).toArray();
  };
  const shade=tint(color,.92);
  k.ball('Palma',hand,[.051,.026,.051],color,null,angles([0,0,0],normal));
  k.rod('Dorso',wrist,hand,.031,color,null,.027);
  for(let i=0;i<4;i++){
    const h=(1.5-i)*.021,r=radii[i];
    const len=Math.min([.129,.136,.125,.103][i],r*1.5);
    const base=p.clone().addScaledVector(up,h*.84).addScaledVector(t,.018).toArray();
    const a=at(r,h,len*.43,.016),b=at(r,h,len*.73,.0135),tip=at(r,h,len,.0108);
    k.rod('Nudillo',base,a,.0125,color,null,.011,7);
    k.rod('Dedo',a,b,.011,color,null,.0105,7);
    k.rod('Falange',b,tip,.0105,shade,null,.01,7);
    k.ball('Yema',tip,[.0108,.0108,.0108],shade);
  }
  const thumb=p.clone().addScaledVector(up,.025).addScaledVector(t,-.024);
  const knuckle=thumb.clone().addScaledVector(up,.033).addScaledVector(n,.009);
  const tip=knuckle.clone().addScaledVector(t,.035).addScaledVector(up,.018);
  k.rod('Pulgar',thumb.toArray(),knuckle.toArray(),.018,color,null,.016,8);
  k.rod('Pulgar',knuckle.toArray(),tip.toArray(),.016,color,null,.013,8);
}

// Model a hollow grip around a tube. The palm pivot is on the axis so the
// edit handle, animation and attachments share the same reference point.
// Its skin is offset in local Z, tangent to the outside of the bar.
export function wrapFingers(k,hand,wrist,grip,side,color,handle){
  if(grip.curve)return cup(k,hand,wrist,grip.curve,color);
  if(grip.normal)return wrapKnob(k,hand,wrist,grip,side,color);
  const {center,normal}=handle;
  const axis=new Vector3(...grip.axis),p=new Vector3(...center);
  const outward=new Vector3(...normal);
  const tangent=new Vector3().crossVectors(axis,outward).normalize();
  const turn=new Euler().setFromRotationMatrix(new Matrix4().makeBasis(tangent,axis,outward));
  const r=grip.radius,shade=tint(color,.85);
  k.shape('Palma',center,[
    [-.049,.016,.013,r+.023],[-.038,.036,.023,r+.024],
    [.006,.041,.025,r+.0255],[.037,.036,.022,r+.023],[.049,.015,.013,r+.022],
  ],color,null,turn.toArray().slice(0,3),10);
  k.rod('Base de la mano',wrist,hand,.031,color,null,.022,8);
  const pos=(u,theta,pad)=>p.clone().addScaledVector(axis,u)
    .addScaledVector(outward,(r+pad)*Math.cos(theta))
    .addScaledVector(tangent,(r+pad)*Math.sin(theta)).toArray();
  const finger=k.map.era==='ps1'?.011:.0105;
  for(let i=0;i<4;i++){
    const u=(i-1.5)*.0215*side;
    const section=gripSection(grip,u,finger);
    const angle=Math.min(4.12,[.154,.162,.151,.133][i]/(section+finger));
    const step=(angle-.45)/4;
    // The inside of a straight phalanx must clear the chord of the cylinder.
    const pad=(section+finger)/Math.cos(step/2)-r+.0005;
    let a=pos(u,.45,pad+.006);
    for(const [j,label] of ['Nudillo','Dedo','Falange','Yema'].entries()){
      const b=pos(u,.45+step*(j+1),pad);
      k.rod(label,a,b,finger,j===3?shade:color,null,j===3?finger*.91:finger,7);
      a=b;
    }
  }
  const pad=(gripSection(grip,.042,.016)+.016)/Math.cos(.42)-r;
  const base=pos(side*.042,-.31,pad+.007);
  const joint=pos(side*.042,-1.12,pad);
  k.rod('Pulgar',base,joint,.018,color,null,.015,8);
  const tip=(gripSection(grip,.017,.016)+.016)/Math.cos(.42)-r;
  k.rod('Pulgar',joint,pos(side*.017,-1.92,tip),.015,color,null,.013,8);
}

// Rotate the fingers into the tabletop plane after undoing the actor's
// lean. The pads end tangent to the top without moving the palm anchor.
export function restHand(k,hand,wrist,{depth,up},side,color){
  const n=new Vector3(...up),p=new Vector3(...hand);
  const forward=p.clone().sub(new Vector3(...wrist)).projectOnPlane(n);
  if(forward.lengthSq()<1e-8)forward.set(0,0,1).projectOnPlane(n);
  forward.normalize();
  const wide=n.clone().cross(forward);
  const spin=new Euler().setFromRotationMatrix(new Matrix4().makeBasis(wide,n,forward)).toArray().slice(0,3);
  const at=(u,h,z)=>p.clone().addScaledVector(wide,u).addScaledVector(n,h)
    .addScaledVector(forward,z).toArray();
  const pad=.011;
  k.ball('Palma',hand,[.05,Math.min(.03,depth),.058],color,null,spin);
  k.rod('Dorso',wrist,hand,.035,color,null,.036);
  for(let i=0;i<4;i++){
    const u=(i-1.5)*.021*side,length=[.115,.126,.118,.098][i];
    const a=at(u,0,.027),b=at(u*1.1,-depth*.27,length*.66),c=at(u*1.2,pad-depth,length);
    k.rod('Nudillo',a,b,.012,color,null,pad,7);
    k.rod('Dedo',b,c,pad,color,null,.01,7);
    k.ball('Yema',c,[.0105,pad,.016],color,null,spin);
  }
  const base=at(-side*.031,0,-.013),tip=at(-side*.075,.014-depth,.054);
  k.rod('Pulgar',base,tip,.02,color,null,.014,7);
  k.ball('Pulpejo',tip,[.015,.014,.017],color,null,spin);
}
