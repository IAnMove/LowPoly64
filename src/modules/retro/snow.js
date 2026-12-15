import * as THREE from 'three';
import { random } from './kit.js';
import { configureTexture,rememberTextureTransform } from '../shared/textures.js';

// A single terrain map with world-scale grain and wind streaks. Radial foot
// shadows are baked for the original layout, so the distant tree line also
// reads in GLB viewers without the editor's contact shadow layer.
export function snowSurface(groups,seed,era) {
  const mesh=groups[0].children[0].children[0],source=mesh.material.map.image;
  const rng=random(seed??187);
  const canvas=document.createElement('canvas'),size=era==='ps1'?512:1024;
  canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#ded9e3';ctx.fillRect(0,0,size,size);
  ctx.globalAlpha=.46;
  for(let i=0;i<8;i++)for(let j=0;j<8;j++){
    ctx.save();
    ctx.translate((i+.5)*size/8,(j+.5)*size/8);
    ctx.rotate(Math.floor(rng()*4)*Math.PI/2);
    ctx.drawImage(source,-size/16,-size/16,size/8,size/8);
    ctx.restore();
  }
  ctx.globalAlpha=1;
  const span=290;
  ctx.translate(size*.5,size*.5);ctx.scale(size/span,size/span);
  function blur(x,z,w,d,a,ink) {
    ctx.save();ctx.translate(x,z);ctx.rotate(a);ctx.scale(w,d);
    const g=ctx.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,ink);g.addColorStop(1,'#8580a200');
    ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  }
  for(let j=0;j<740;j++)blur((rng()-.5)*span,(rng()-.5)*span,2+14*rng(),1+rng()*3,-.24,
    j%2?'#ffffff4c':'#76748e33');
  const box=new THREE.Box3();
  for(const g of groups.slice(1)){
    if(g.userData.backdrop)continue;
    const {x,z}=g.position;
    if(g.children.length>120)continue;
    box.setFromObject(g);
    const height=box.max.y;
    if (height<.45||height>42||box.max.x-box.min.x>22||box.max.z-box.min.z>22)continue;
    const w=box.max.x-box.min.x,d=box.max.z-box.min.z;
    blur(x,z,w*.99,d*.98,0,'#4237559a');
    blur(x+height*.28,z-height*.33,Math.max(w,height*.82),Math.max(w*.36,1),-.79,'#4d486b87');
    if(w>4&&d>4) {
      ctx.save();ctx.translate(x,z);ctx.rotate(-g.rotation.y);
      ctx.fillStyle='#615a702a';
      ctx.fillRect(-w*.54,-d*.54,w*1.08,d*1.08);
      ctx.restore();
    }
  }
  const tex=new THREE.CanvasTexture(canvas);
  configureTexture(tex);
  tex.minFilter=THREE.LinearMipmapLinearFilter;tex.anisotropy=4;
  tex.wrapS=tex.wrapT=THREE.MirroredRepeatWrapping;
  const geo=mesh.geometry,uv=geo.attributes.uv,p=geo.attributes.position;
  for(let i=0;i<uv.count;i++){
    const u=p.getX(i)/span+.5,v=p.getZ(i)/span+.5;
    uv.setXY(i,u,v);
    geo.parameters.uvs[i]=[u,v];
    mesh.userData.geometryParams.uvs[i]=[u,v];
  }
  uv.needsUpdate=true;
  mesh.material.map.dispose();
  mesh.material.map=mesh.userData.texture=tex;
  rememberTextureTransform(mesh,tex);
}
