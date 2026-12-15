import * as THREE from 'three';
import { singleRail, stripGeometry } from './path-strip.js';
import { Kit, rad } from './kit.js';

const iron='#494250',white='#e5ddd3';
export function carriage(map,kind,length,paint,first,last) {
  const b=new Kit(kind==='rail'?'Cercanías':'Metro',map);
  const c=paint??(kind==='rail'?'#356052':'#285170');
  const box=(...args)=>b.box(...args);
  box('Bastidor',[0,.48,0],[2.46,.37,length],iron);
  box('Faldón',[0,1.3,0],[2.77,1.35,length],c);
  box('Línea',[0,1.738,0],[2.8,.12,length+.02],'#eec577');
  box('Cabina',[0,2.38,0],[2.76,1.1,length],white);
  box('Techo',[0,3.015,0],[2.79,.25,length+.04],c);
  box('Cubierta',[0,3.219,0],[2.46,.19,length],'#8b8886','stone');
  const n=Math.max(2,Math.floor(length/1.49));
  for (const s of [-1,1]) {
    const dir=s*1.393;
    for(let i=0;i<n;i++) {
      const z=length*((i+.5)/n-.5);
      if (i===n-1 && length>5){
        box('Puerta',[dir,1.756,z],[.06,2.25,1.24],c);
        box('Ventanilla',[s*1.432,2.29,z],[.68,.74,.026],white,'glass',[0,s*Math.PI/2,0]);
      }else box('Ventanilla',[dir,2.374,z],[length/n*.82,.864,.046],white,'glass',[0,s*Math.PI/2,0]).materialType='Basic';
    }
    for (const end of [-1,1]) b.cylinder('Rueda',[s*.895,.402,end*length*.334],.3,.3,.28,iron,null,[0,0,Math.PI/2]);
  }
  for(const s of [-1,1]) {
    if (s>0?!first:!last) continue;
    const z=s*(length*.5+.031);
    box('Franja',[0,1.262,z],[2.78,.372,.088],'#ac3932');
    for (const dx of [-1,1]){
      box('Parabrisas',[dx*.644,2.33,z],[1.178,.831,.064],'#a2b3c2','glass');
      b.cylinder('Faro',[dx*.952,1.22,z+.081*s],.154,.154,.151,s>0?'#fff8c4':'#e52a38',null,[Math.PI/2,0,0]).materialType='Basic';
    }
  }
  if(first) {
    for(const s of [-1,1]){
      b.rod('Pantógrafo',[s*.5,3.28,-1],[s*.5,3.97,.2],.052,'#7b3731');
      b.rod('Pantógrafo',[s*.5,3.97,.2],[s*.5,4.6,-.52],.052,'#7b3731');
    }
    box('Contacto',[0,4.6,-.52],[1.7,.073,.15],iron);
  }
  return b;
}

export function pathObjects(map,path) {
  const {kind,points,cars=0,color}=path;
  const rail=kind==='rail'||kind==='metro';
  const width=path.width??({road:6,river:4,walk:2})[kind]??3.4;
  const height=path.height??({wall:3.2,boards:1.04,fence:1.05,wire:5.7})[kind];
  const curve=new THREE.CatmullRomCurve3(points.map(([x,z])=>new THREE.Vector3(x,0,z)));
  const length=curve.getLength(),groups=[];
  const point=(t,off=0,h=0)=>{
    const u=Math.max(0,Math.min(1,t));
    const {x,z}=curve.getPointAt(u),v=curve.getTangentAt(u);
    return [x+off*v.z,h,z-off*v.x];
  };
  if(kind==='strip'||singleRail(path)){
    const name=kind==='strip'?'Franja':'Carril';
    const strip=new Kit(name,map);
    const segments=points.length===2?1:Math.max(points.length*4,Math.ceil(length/.75));
    const section=stripGeometry(point,segments,length,path.width??.16,path.height??.1);
    strip.custom(name,[0,0,0],section,color??iron);
    return [strip.build()];
  }
  const b=new Kit(kind,map);
  const steps=Math.max(2,Math.ceil(length/1.35));
  function strip(name,w,off,y,c,surface) {
    const vertices=[],faces=[],uvs=[];
    for(let i=0;i<=steps;i++){
      const n=i*2,t=i/steps;
      vertices.push(point(t,off-w/2,y),point(t,off+w/2,y));
      uvs.push([0,t*length/Math.max(3,w)],[1,t*length/Math.max(3,w)]);
      if(i)faces.push([n-2,n,n+1],[n-2,n+1,n-1]);
    }
    b.custom(name,[0,0,0],{vertices,faces,uvs},c,surface);
  }
  if (rail){
    strip('Balasto',width,0,.063,'#817775','stone');
    for(let i=0;i<length;i+=.96){
      const t=i/length,v=curve.getTangentAt(t);
      b.box('Traviesa',point(t,0,.092),[2.62,.077,.24],'#574a43',null,[0,Math.atan2(v.x,v.z),0]);
    }
    for(const s of [-1,1]) strip('Carril',.154,s*.868,.142,iron);
  } else if (['road','river','walk'].includes(kind)) {
    const river=kind==='river';
    if (river) strip('Orilla',width+.38,0,.012,'#b3b0bb','snow');
    strip(kind,width,0,river?.021:kind==='road'?.047:.033,color??(river?'#bfd5ee':'#eee5e4'),
      river?'ice':kind==='road'?'ruts':'stone');
  }
  if (rail||kind==='wire'){
    const n=Math.max(1,Math.ceil(length/14)), y=rail?4.6:height;
    for(let j=0;j<=n;j++){
      const t=j/n,x=rail?2.45:0;
      b.rod('Poste',point(t,x),point(t,x,y+.55),.107,'#584943',null,.077);
      b.rod('Cruceta',point(t,rail?-.3:-1,y),point(t,rail?2.53:1,y),.066,iron);
      if(j) b.rod('Cable',point(t,0,y),point((j-1)/n,0,y),.023,iron);
    }
  }
  if(['fence','boards','wall'].includes(kind)){
    const n=Math.ceil(length/(kind==='fence'?.39:2.55));
    for(let j=0;j<=n;j++){
      const t=j/n,v=curve.getTangentAt(t);
      if(kind==='fence') b.box('Listón',point(t,0,height*.5),[.113,height,.21],color??'#856557','wool',[0,Math.atan2(v.x,v.z),0]);
      if(!j)continue;
      if(kind!=='fence') {
        const pos=(j-.5)/n;
        b.box('Panel',point(pos,0,height/2),[.16,height,length/n+.04],color??(kind==='boards'?'#93abb1':'#f6dfc9'),'stone',[0,Math.atan2(curve.getTangentAt(pos).x,curve.getTangentAt(pos).z),0]);
        if(kind==='wall'){
          const turn=[0,Math.atan2(curve.getTangentAt(pos).x,curve.getTangentAt(pos).z),0];
          b.box('Zócalo',point(pos,0,.445),[.224,.89,length/n+.038],'#884942','wool',turn);
          b.box('Moldura',point(pos,0,.933),[.244,.086,length/n+.04],'#5d3830',null,turn);
        }
      }
      if(kind!=='wall') b.rod('Pasamanos',point(t,0,height*.87),point((j-1)/n,0,height*.87),.069,'#704635');
    }
  }
  groups.push(b.build());
  if(rail&&cars){
    const len=Math.min(9,length/cars*.92);
    if(len<2.8)throw new Error('La vía es demasiado corta para el número de vagones.');
    for(let i=0;i<cars;i++){
      const u=.5+((cars-1)/2-i)*len/length;
      const front=point(u+len*.5/length),back=point(u-len*.5/length);
      const yaw=Math.atan2(front[0]-back[0],front[2]-back[2])/rad;
      const place=front.map((v,j)=>(v+back[j])*.5);
      const chord=Math.hypot(front[0]-back[0],front[2]-back[2]);
      if(chord<2.7)throw new Error('Curva demasiado cerrada para el tren.');
      groups.push(carriage(map,kind,chord-.32,color,i===0,i===cars-1).build(place,yaw));
    }
  }
  return groups;
}
