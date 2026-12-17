import { Vector3 } from 'three';
import { fabric } from './cloth.js';
import { tint, rad } from './kit.js';
import { realmOf, realms } from './realms.js';
import { realmKinds } from './realm-fields.js';
import { rosette, bookcase, arcade } from './realm-arch.js';
import { crossing, joinery } from './realm-furniture.js';
import { detail } from './realm-details.js';

// A gnarled trunk, spreading roots and forks share a single bark map and
// draw call. Reuse UVs along the grain rather than projecting the branches.
function snag(k,spec,t,[w,h,d],rng){
  const vertices=[],faces=[],uvs=[];
  const point=([x,y,z])=>new Vector3(x*w,y*h,z*d);
  const radius=Math.min(w,d,h);
  function stem(a,b,r,s,n=5){
    const from=point(a),to=point(b);
    const axis=to.clone().sub(from).normalize();
    const u=new Vector3(Math.abs(axis.z)>.94?1:0,0,Math.abs(axis.z)>.94?0:1).cross(axis).normalize();
    const v=axis.clone().cross(u);
    for(let i=0;i<=n;i++){
      const angle=Math.PI*2*i/n,delta=u.clone().multiplyScalar(Math.cos(angle)).addScaledVector(v,Math.sin(angle));
      const j=vertices.length;
      vertices.push(from.clone().addScaledVector(delta,r*radius).toArray(),to.clone().addScaledVector(delta,s*radius).toArray());
      uvs.push([i/n,0],[i/n,1]);
      if(i)faces.push([j-2,j,j+1],[j-2,j+1,j-1]);
    }
  }
  const main=[[0,.006,0],[-.046,.241,.043],[.031,.446,.013],[-.036,.634,-.044],
    [.058,.761,.003],[.034,.868,.04],[.117,.974,.03]];
  const widths=[.14,.081,.065,.044,.029,.016,.004];
  for(let i=1;i<main.length;i++)stem(main[i-1],main[i],widths[i-1],widths[i],7);
  for(let i=0;i<6;i++){
    const a=2*Math.PI*i/6;
    stem([0,.148,0],[.23*Math.sin(a),.012,.224*Math.cos(a)],.074,.008);
  }
  for(let i=0;i<11;i++){
    const a=i*2.4+rng()*.51,s=1+Math.floor(i*.424),y=main[s][1],l=.45-.018*i;
    const p=(u,v,b=0)=>[l*u*Math.sin(a+b),y+(1-y)*v,l*u*Math.cos(a+b)];
    const j=p(.44,.16,.19),m=p(.81,.256,-.11),tip=p(1,.34+rng()*.26,.08);
    const r=widths[s]*.62;
    stem(main[s],j,r,.69*r);stem(j,m,.73*r,.32*r);
    stem(m,tip,.36*r,.0028);stem(m,p(.948,.5,-.49),.224*r,.002);
    stem(j,p(.62,.42,.55),.32*r,.003);
    if(k.map.era!=='ps1')stem(tip,p(1.05,.734,.14),.003,.0008);
  }
  // Normalize after growing the forks so even an unusually broad, low tree
  // has its roots at the authored Y and stays inside its declared footprint.
  for(const [i,span] of [w,h,d].entries()){
    const values=vertices.map(p=>p[i]);
    const lo=Math.min(...values),hi=Math.max(...values);
    for(const p of vertices)p[i]=((p[i]-lo)/(hi-lo)-(i===1?0:.5))*span;
  }
  k.custom('Tronco y ramas',[0,0,0],{vertices,faces,uvs},spec.color??t.wood,spec.material??'bark');
}

function standard(k,spec,t,[w,h,d]){
  const c=spec.color??t.fabric,trim=spec.trim??t.metal;
  const n=k.map.era==='ps1'?8:12;
  const panel=fabric(n,5,(u,v)=>{
    const a=2*Math.abs(u-.5);
    const cut=spec.cut==='square'?0:spec.cut==='triangle'?.55*a:.218*(1-a);
    const ripple=Math.sin(5*Math.PI*u+v)*.279+.136*Math.cos(3*Math.PI*v);
    return [(u-.5)*.833*w,h*(cut+(.926-cut)*v),ripple*d];
  },[0,0,-.041*d]);
  k.custom('Pendón',[0,0,0],panel,c,[spec.material??'heraldry',1,1,{part:true,finish:spec.finish}]);
  const r=Math.min(w*.024,h*.022,d*.218);
  k.rod('Asta',[-.463*w,.944*h,0],[.463*w,.944*h,0],r,trim,'patina');
  for(const s of [-1,1]){
    k.ball('Remate',[s*w*.458,.944*h,0],[w*.042,h*.045,d*.487],trim,'patina');
    for(const a of [.185,.356])k.box('Lazo',[s*w*a,h*.917,0],[w*.065,h*.103,d*.61],c,'damask');
  }
}

function counter(k,spec,t,[w,h,d]){
  const c=spec.color??t.wood,trim=spec.trim??t.metal;
  k.box('Mueble',[0,h*.491,0],[w*.961,h*.894,d*.948],c,spec.material??'boards');
  for(const b of [.061,.939]){
    k.box('Cornisa',[0,h*b,0],[w,h*.122,d],tint(c,.77),'timber');
    k.box('Perfil',[0,h*(b<.5?.14:.846),0],[w*.988,h*.032,d*.985],trim,'patina');
  }
  for(const s of [-1,1]){
    k.box('Pilastra',[s*w*.437,h*.498,0],[w*.052,h*.707,d*.98],t.deep,'ribs');
    k.box('Panel',[s*w*.244,h*.498,d*.482],[w*.314,h*.563,d*.023],tint(c,.76),'boards');
  }
  const tag=spec.finish?.text;
  k.box('Insignia',[0,h*.5,d*.485],[w*(tag?.58:.171),h*.613,d*.03],t.fabric,
    tag?['damask',1,1,{part:true,finish:spec.finish}]:'heraldry');
}


// A board keeps its own UV island. Paint legible gilding with the same
// pigments as nearby trim, then add narrow rails in real geometry.
function plaque(k,spec,t,[w,h,d]){
  const c=spec.color??t.wood,trim=spec.trim??t.metal;
  const text=spec.finish?.text??(!spec.finish?.art?spec.label:undefined);
  const finish=text&&!spec.finish?.art?{...spec.finish,text:undefined}:spec.finish;
  const options={part:true,finish,inscription:!finish?.art?text:undefined,trim,ink:spec.finish?.ink};
  const board=k.box('Rótulo',[0,h*.5,0],[w,h*.959,d*.852],c,
    [spec.material??'boards',2,1,options]);
  if(spec.glow>0)k.emitter(board,trim,spec.glow,.53);
  for(const s of [-1,1]){
    k.box('Moldura',[0,h*(.5+s*.464),0],[w,h*.072,d],trim,'patina');
    k.box('Esquina',[w*.46*s,h*.5,0],[w*.022,h*.93,d*.951],trim,'patina');
    k.ball('Clavo',[w*.414*s,h*.5,d*.43],[w*.013,h*.048,d*.063],trim,'patina');
  }
}

// Indicate which models already own a primary surface and local emitters
// without writing editor metadata into the scene.
export const assembled=new WeakSet();
export function realmProp(k,spec,size,rng){
  const {kind,x,y=0,z,yaw=0,scale=1,material,trim,finish}=spec;
  const theme=realmOf(k.map.world);
  const arch=kind==='arch'&&(spec.crown||spec.infill||spec.stock||spec.size||spec.surround||theme);
  if(!arch&&!realmKinds.includes(kind)&&!(theme&&['window','counter','sign','table','bench','chair','bridge'].includes(kind)))return;
  const t=theme??realms.gothic;
  const [w,h,d]=size;
  const wall=spec.color??t.stone;
  const paint=style=>[material??style,1,1,{part:true,finish}];
  switch(kind){
    case 'arch':arcade(k,spec,t,size);break;
    case 'window':arcade(k,{...spec,infill:'glass'},t,size);break;
    case 'sign':plaque(k,spec,t,size);break;
    case 'table':case 'bench':case 'chair':joinery(k,spec,t,size);break;
    case 'bridge':crossing(k,spec,t,size);break;
    case 'counter':counter(k,spec,t,size);break;
    case 'rosette':rosette(k,spec,t,size);break;
    case 'shelf':bookcase(k,spec,t,size);break;
    case 'snag':snag(k,spec,t,size,rng);break;
    case 'banner':standard(k,spec,t,size);break;
    case 'slab':
      k.box('Losa',[0,h*.5,0],size,spec.color??t.floor,paint('setts'));
      break;
    case 'plinth':
      k.box('Dado',[0,h*.5,0],[w*.836,h*.756,d*.834],wall,paint('ribs'));
      for(const b of [.085,.915]){
        k.box('Moldura',[0,h*b,0],[w,h*.17,d],tint(wall,b<.5?.63:1.04),'ashlar');
        k.box('Canto',[0,h*(b<.5?.191:.809),0],[w*.902,.044*h,d*.902],trim??t.metal,'patina');
      }
      break;
    case 'steps':{
      const n=spec.steps??5;
      for(let i=1;i<=n;i++){
        const rise=h*i/n,depth=d/n;
        const center=d*.5-(i-.5)*depth;
        k.box('Escalón',[0,(rise-h*.116/n)/2,center],[w*.986,rise-h*.116/n,depth],tint(wall,.77),material??'ashlar');
        k.box('Huella',[0,rise-h*.075/n,center],[w,h*.15/n,depth],trim??wall,paint('stone'));
      }
      break;
    }
    default:detail(k,spec,t,size);
  }
  const root=k.build([x,y,z],yaw,scale);
  if(spec.pitch)root.rotateX(-spec.pitch*rad);
  if(spec.roll)root.rotateZ(spec.roll*rad);
  assembled.add(root);
  return root;
}
