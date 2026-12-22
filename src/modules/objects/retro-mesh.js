// Any triangle mesh, for example one made by an image-to-3D model, reduced
// to a console budget with one painted atlas. It keeps no skeleton.
import { zlibSync } from 'three/addons/libs/fflate.module.js';
import { glbWriter } from './glb-writer.js';
import { rgbPng } from './rgb-png.js';
import { hit, nearestOnTriangle } from './skin-field.js';
import { decimate, faceVector, unit } from './skin-mesh.js';
import { bake, charts, pack, shade } from './skin-atlas.js';

export const retroLooks=Object.freeze({psx:{triangles:900,texture:256,bits:5},ps2:{triangles:2400,texture:512,bits:8},ps3:{triangles:9000,texture:1024,bits:8}});

// Joins corners at the same place. cells limits how many survive, so a mesh
// of a million triangles reaches the slower quadric pass already small.
function weld(tris,cell){
  const ids=new Map(),vertices=[],count=[],faces=[],seen=new Set();
  for(let i=0;i<tris.length;i+=9){
    const f=[0,3,6].map(o=>{
      const p=[tris[i+o],tris[i+o+1],tris[i+o+2]],key=p.map(v=>Math.round(v/cell)).join();
      let id=ids.get(key);
      if(id===undefined){id=vertices.push([0,0,0])-1;count.push(0);ids.set(key,id);}
      count[id]++;p.forEach((v,a)=>{vertices[id][a]+=(v-vertices[id][a])/count[id];});
      return id;
    });
    if(f[0]===f[1]||f[1]===f[2]||f[0]===f[2])continue;
    const key=[...f].sort((a,b)=>a-b).join();
    if(!seen.has(key)){seen.add(key);faces.push(f);}
  }
  return {vertices,faces};
}

function lookupGrid(tris,lo,span,n=48){
  const cell=span/n,map=new Map(),id=(i,j,k)=>i+(n+3)*(j+(n+3)*k),at=(v,a)=>Math.floor((v-lo[a])/cell)+1;
  for(let i=0;i<tris.length;i+=9){
    const r=[0,1,2].map(a=>{const v=[tris[i+a],tris[i+3+a],tris[i+6+a]];return [at(Math.min(...v),a),at(Math.max(...v),a)];});
    for(let z=r[2][0];z<=r[2][1];z++)for(let y=r[1][0];y<=r[1][1];y++)for(let x=r[0][0];x<=r[0][1];x++){
      const k=id(x,y,z);if(!map.has(k))map.set(k,[]);map.get(k).push(i);
    }
  }
  return (p,normal)=>{
    const c=p.map(at);let best=Infinity,found;
    for(let ring=0;ring<=5;ring++){
      if(found&&best<((ring-1)*cell)**2)break;
      for(let z=-ring;z<=ring;z++)for(let y=-ring;y<=ring;y++)for(let x=-ring;x<=ring;x++){
        if(Math.max(Math.abs(x),Math.abs(y),Math.abs(z))!==ring)continue;
        for(const i of map.get(id(c[0]+x,c[1]+y,c[2]+z))??[]){
          let d=nearestOnTriangle(tris,i,...p);
          // The inner side of a thin wall must not paint the outer one.
          const f=faceVector([tris[i],tris[i+1],tris[i+2]],[tris[i+3],tris[i+4],tris[i+5]],[tris[i+6],tris[i+7],tris[i+8]]);
          if(f[0]*normal[0]+f[1]*normal[1]+f[2]*normal[2]<0)d=d*4+(.02*span)**2;
          if(d<best){best=d;found=[i,hit[0],hit[1]];}
        }
      }
    }
    return found;
  };
}

// tris holds nine numbers per triangle. color(triangle,u,v) returns sRGB bytes.
export function buildRetroMesh({tris,color,name='retro'},{look:id='psx',triangles,light=.35}={}){
  const look={...retroLooks[id],...(triangles?{triangles}:{})};
  if(!retroLooks[id])throw Error('Usa psx, ps2 o ps3.');
  if(!tris?.length||tris.length%9||tris.some(v=>!Number.isFinite(v)))throw Error('El modelo no contiene triángulos válidos.');
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<tris.length;i++){lo[i%3]=Math.min(lo[i%3],tris[i]);hi[i%3]=Math.max(hi[i%3],tris[i]);}
  const span=Math.max(...hi.map((v,a)=>v-lo[a]));
  if(!(span>0))throw Error('El modelo no tiene volumen.');
  let mesh=weld(tris,span*1e-5);
  for(let n=220;mesh.faces.length>30000&&n>40;n*=.75)mesh=weld(tris,span/n);
  mesh=decimate(mesh,look.triangles,()=>1,true);
  const sum=mesh.vertices.map(()=>[0,0,0]),faces=mesh.faces.filter(f=>Math.hypot(...faceVector(...f.map(v=>mesh.vertices[v])))>1e-12*span*span);
  for(const f of faces){const n=faceVector(...f.map(v=>mesh.vertices[v]));for(const v of f)n.forEach((x,a)=>{sum[v][a]+=x;});}
  const out=faces.map(v=>{
    const p=v.map(i=>mesh.vertices[i]),face=unit(faceVector(...p));
    // Hard edges stay hard. Only gentle turns share a normal.
    return {group:0,v,p,n:v.map(i=>{const n=unit(sum[i]);return n.reduce((d,x,a)=>d+x*face[a],0)>.6?n:face;})};
  });
  const list=charts(out,()=>1),layout=pack(list,look.texture),nearest=lookupGrid(tris,lo,span);
  const texel=(t,w,out)=>{
    const p=[0,1,2].map(a=>t.p[0][a]*w[0]+t.p[1][a]*w[1]+t.p[2][a]*w[2]),n=unit([0,1,2].map(a=>t.n[0][a]*w[0]+t.n[1][a]*w[1]+t.n[2][a]*w[2]));
    const at=nearest(p,n);
    shade(at?[...color(at[0]/9,at[1],at[2])]:[128,128,128],p,n,{lo:lo[1],height:hi[1]-lo[1]||span,amount:light}).forEach((v,a)=>{out[a]=v;});
  };
  const [rgb]=bake(out,list,layout,look.texture,texel,{bits:look.bits});
  const writer=glbWriter(name),{doc,block,accessor}=writer,index=[],seen=new Map(),d={p:[],n:[],t:[]};
  for(const t of out)for(let k=0;k<3;k++){
    const key=[t.v[k],...t.uv[k].map(v=>v.toFixed(6)),...t.n[k].map(v=>v.toFixed(3))].join();
    if(!seen.has(key)){seen.set(key,d.p.length/3);d.p.push(...t.p[k]);d.n.push(...t.n[k]);d.t.push(...t.uv[k]);}
    index.push(seen.get(key));
  }
  const pixel=look.bits<8;
  doc.images=[{bufferView:block(rgbPng(look.texture,look.texture,rgb,zlibSync)),mimeType:'image/png'}];
  doc.samplers=[{magFilter:pixel?9728:9729,minFilter:pixel?9728:9987,wrapS:33071,wrapT:33071}];
  doc.textures=[{source:0,sampler:0}];
  doc.materials.push({name:'retro',pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:1,baseColorTexture:{index:0}}});
  doc.meshes.push({name:'retro',primitives:[{attributes:{POSITION:accessor(d.p,3,34962,true),NORMAL:accessor(d.n,3,34962),TEXCOORD_0:accessor(d.t,2,34962)},indices:accessor(index,1,34963),material:0}]});
  doc.scenes[0].nodes.push(doc.nodes.push({name:'retro',mesh:0})-1);
  const glb=writer.finish();
  return {glb,stats:{before:tris.length/9,triangles:out.length,meshes:1,texture:look.texture,bytes:glb.length}};
}
