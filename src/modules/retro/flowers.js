import { Vector3 } from 'three';
import { loft, tint } from './kit.js';

// A bloom can grow out of the ground, a vase, or an actor's hand. Build
// closed lobes instead of transparent cut-outs. Batch by pigment, so adding
// leaves, stamens and petals does not add a mesh per petal.
const TAU=Math.PI*2;
const up=new Vector3(0,1,0);
const right=new Vector3(1,0,0);
const point=(...p)=>new Vector3(...p);
export function flowers(k,spec,t,[w,h,d],origin=[0,0,0]){
  const mixed=spec.kind==='bouquet',vase=mixed&&!spec.cutStems;
  const pink=spec.color??t.glass;
  const leaf=spec.trim??t.plant;
  const meshes=new Map();
  const low=k.map.era==='ps1';
  const groups={
    stem:['Tallos',tint(leaf,.71),'bark'],blade:['Hojas',leaf,'leaf-veins'],
    bud:['Pétalos',pink,'petal'],pollen:['Polen',t.lightColor,'patina'],
    reverse:['Corola',tint(pink,1.42),'petal'],
  };
  function cast(key,start,direction,normal,rows,bend=0,n=low?4:6){
    const y=direction.clone().normalize(),x=point().crossVectors(y,normal);
    if(x.lengthSq()<1e-7)x.crossVectors(y,right);
    x.normalize();
    const z=point().crossVectors(x,y);
    const section=loft(rows,n,(p,uv)=>{
      const [u,v,a]=p;
      const b=uv[1];
      start.clone().addScaledVector(x,u).addScaledVector(y,v)
        .addScaledVector(z,a+bend*b*b).toArray(p);
    });
    if(!meshes.has(key))meshes.set(key,{vertices:[],uvs:[],faces:[]});
    const mesh=meshes.get(key),base=mesh.vertices.length;
    mesh.vertices.push(...section.vertices);
    mesh.uvs.push(...section.uvs);
    for(const f of section.faces)mesh.faces.push(f.map(i=>i+base));
  }
  const shoots=mixed?7:1;
  for(let i=0;i<shoots;i++){
    const a=TAU*(i-1)/6+.217;
    const radial=point(Math.sin(a),0,Math.cos(a));
    const s=mixed?i?.178:.194:.328;
    const root=point(0,mixed?.286:0,0);
    const center=point(0,mixed?(i?.644+.054*Math.sin(1.7*i):.84):.737,0).addScaledVector(radial,i?.253:0);
    const stem=center.clone().sub(root),len=stem.length();
    const axis=point(0,i?.75:1,i?0:.58).addScaledVector(radial,i?.77:0).normalize();
    const p=point().crossVectors(axis,right).normalize(),q=point().crossVectors(axis,p);
    const r=mixed?.012:.018;
    cast('stem',root,stem,radial,[[0,r,r],[len,r*.7,r*.7]]);
    for(let b=0;b<(mixed?2:4);b++){
      const side=radial.clone().applyAxisAngle(up,b*2.39).addScaledVector(up,.77);
      const base=root.clone().addScaledVector(stem,mixed?.32+b*.25:.237+b*.139);
      const l=mixed?.304:.58-b*.043;
      cast('blade',base,side,up,[[0,.01,.004],[l*.33,l*.235,.023],[l*.67,l*.177,.018],[l,.003,.003]],-.084);
    }
    const petals=low?5:6;
    for(let j=0;j<petals;j++){
      const twist=TAU*j/petals+i*.46;
      const ray=p.clone().multiplyScalar(Math.cos(twist)).addScaledVector(q,Math.sin(twist));
      const outer=ray.clone().addScaledVector(axis,.23);
      cast('bud',center,outer,axis,[[0,s*.139,.006],[s*.54,s*.343,.015],[s*.88,s*.369,.012],[s,s*.15,.006]],.41*s);
      if(!low||!i)cast('reverse',center,ray.clone().addScaledVector(axis,1.09),axis,
        [[0,s*.097,.005],[s*.57,s*.325,.018],[s*.795,s*.238,.008]],.19*s);
    }
    cast('pollen',center,axis,right,[[0,.19*s,.19*s],[.44*s,.304*s,.304*s],[.62*s,.144*s,.144*s]],0,low?5:7);
  }
  // Fit the completed silhouette once (including curled leaves). Both
  // hardware looks respect the same requested bounds and ground contact.
  const lo=point(Infinity,Infinity,Infinity),hi=point(-Infinity,-Infinity,-Infinity);
  for(const g of meshes.values())for(const p of g.vertices){lo.min(point(...p));hi.max(point(...p));}
  const x=(lo.x+hi.x)/2,z=(lo.z+hi.z)/2;
  for(const [key,g] of meshes){
    for(const p of g.vertices){
      p[0]=(p[0]-x)*w/(hi.x-lo.x);
      p[1]=vase?h*(.302+.698*(p[1]-lo.y)/(hi.y-lo.y)):h*(p[1]-lo.y)/(hi.y-lo.y);
      p[2]=(p[2]-z)*d/(hi.z-lo.z);
    }
    const [name,dye,mat]=groups[key];
    k.custom(name,origin,g,dye,mat);
  }
  if(vase){
    const vessel=[[0,.195],[.022,.222],[.056,.186],[.168,.254],[.256,.246],[.32,.161],[.362,.194]];
    k.shape('Jarrón',origin,vessel.map(([y,r])=>[h*y,w*r,d*r]),t.deep,spec.material??'damask');
    k.shape('Boca',origin,[[.341,.197],[.367,.21],[.375,.192]].map(([y,r])=>[h*y,w*r,d*r]),t.metal,'patina');
    k.shape('Filete',origin,[[.127*h,.236*w,.236*d],[.153*h,.25*w,.25*d]],t.metal,'patina');
  }
}
