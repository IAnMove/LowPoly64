import { groundReflection } from './ground-reflection.js';
import * as THREE from 'three';
import { stream, noiseField, ramp } from './world-noise.js';

function flareMap(){
  const n=96;
  const data=new Uint8Array(4*n*n);
  for(let i=0;i<n*n;i++){
    const x=(i%n+.5)/n*2-1,y=(Math.floor(i/n)+.5)/n*2-1;
    const d=Math.hypot(x,y);
    const a=Math.max(0,1-d);
    const horizontal=Math.exp(-Math.abs(y)*58)*a*.08;
    data.set([255,255,255,Math.round((a**3*.78+horizontal)*255)],i*4);
  }
  const map=new THREE.DataTexture(data,n,n);
  map.minFilter=map.magFilter=THREE.LinearFilter;
  map.needsUpdate=true;
  return map;
}

function addHalos(root,points){
  let map;
  const cameraPos=new THREE.Vector3();
  for(const {at,color,halo} of points){
    if(!halo)continue;
    map??=flareMap();
    const material=new THREE.SpriteMaterial({map,color,transparent:true,opacity:.41,
      depthWrite:false,blending:THREE.AdditiveBlending,fog:true});
    const sprite=new THREE.Sprite(material);
    const center=new THREE.Vector3(...at);
    sprite.position.copy(center);
    sprite.name='Resplandor';
    sprite.scale.setScalar(halo*3.1);
    // Keep the glint on the near side of its emitting mesh. Opaque geometry
    // in front of it still occludes the entire sprite through the depth test.
    sprite.onBeforeRender=(_renderer,_scene,camera)=>{
      const v=camera.getWorldPosition(cameraPos).sub(center);
      const n=v.length();
      if(n>0)v.multiplyScalar(Math.min(n*.48,halo*.47)/n);
      sprite.matrixWorld.setPosition(v.add(center));
    };
    sprite.raycast=()=>{};
    root.add(sprite);
  }
}

// Glossy pavements approximate a blurred specular lobe with a small decal.
// The center is the intersection of the ray to a mirrored point light and
// the horizontal floor. It follows the camera, respects depth and vanishes
// when the ground is hidden, removed or tilted.
function addGleams(root,world,points,objects){
  if(!world.sheen||!points?.length)return;
  let terrain;
  objects.traverse(m=>{if(!terrain&&m.isMesh&&m.userData.isTerrain)terrain=m;});
  if(!terrain)return;
  const n=96,rgba=new Uint8Array(4*n*n),rng=stream(world.seed^2771);
  for(let j=0;j<n;j++){
    const row=(rng()-.5)*.24;
    for(let i=0;i<n;i++){
      const x=(i+.5)*2/n-1,y=(j+.5)*2/n-1;
      const r=Math.hypot(x+row*Math.abs(y),y);
      const alpha=Math.max(0,1-r)**2*(.64+rng()*.13+row);
      rgba.set([255,255,255,Math.round(255*alpha)],4*(j*n+i));
    }
  }
  const map=new THREE.DataTexture(rgba,n,n);
  map.minFilter=map.magFilter=THREE.LinearFilter;
  map.needsUpdate=true;
  const eye=new THREE.Vector3(),floor=new THREE.Vector3();
  for(const {at,color,intensity,halo} of points){
    const material=new THREE.MeshBasicMaterial({map,color,transparent:true,opacity:0,
      blending:THREE.AdditiveBlending,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
    const geo=new THREE.PlaneGeometry(1,1);
    geo.rotateX(-Math.PI/2);
    const patch=new THREE.Mesh(geo,material);
    patch.name='Reflejo';
    patch.raycast=()=>{};
    patch.frustumCulled=false;
    const source=new THREE.Vector3(...at);
    patch.position.copy(source);patch.position.y=0;
    patch.onBeforeRender=(_renderer,_scene,camera)=>{
      material.opacity=0;
      let obj=terrain;
      while(obj!==objects){
        if(!obj?.visible)return;
        obj=obj.parent;
      }
      if(!objects.visible)return;
      const e=terrain.matrixWorld.elements;
      if(Math.abs(e[4])+Math.abs(e[6])>.0001||e[5]<=0)return;
      floor.setFromMatrixPosition(terrain.matrixWorld);
      camera.getWorldPosition(eye);
      const a=eye.y-floor.y,b=source.y-floor.y;
      if(a<=.01||b<=.01)return;
      const dx=source.x-eye.x,dz=source.z-eye.z;
      const stretch=Math.min(5,Math.hypot(a+b,dx,dz)/(a+b));
      const size=Math.max(.24,Math.min(7,(halo??.6)*.58+.18*b));
      patch.position.lerpVectors(eye,source,a/(a+b));
      patch.position.y=floor.y+.003;
      patch.rotation.y=Math.atan2(dx,dz);
      patch.scale.set(size,1,1.43*size*stretch);
      patch.updateMatrixWorld(true);
      material.opacity=world.sheen*Math.min(.93,.22*Math.sqrt(intensity))*Math.min(1,3.8/b);
    };
    root.add(patch);
  }
}

// A pair of translucent banks in world space. Depth testing lets a near
// pillar interrupt the haze. Keep the centre clear for the subject.
function addMist(root,world,tint) {
  if(world.weather!=='mist'||world.sheltered||world.haze===0)return;
  const noise=noiseField(world.seed^0xfed2);
  const W=384,H=48,S=Math.min(68,Math.max(3,world.span));
  const [x,y,z]=world.focus;
  for(let i=0;i<2;i++){
    const buffer=new Uint8Array(4*W*H);
    for(let b=0;b<H;b++)for(let a=0;a<W;a++){
      const u=a/W,v=(b+.5)/H;
      const n=noise(u*11,v*3+i*8,11),rag=noise(u*31,v*6+i,31);
      const veil=ramp(.02,.22,v)*ramp(.42+n*.54,.19,v);
      const k=4*(W*b+a);
      buffer[k]=buffer[k+1]=buffer[k+2]=255;
      buffer[k+3]=Math.round(230*veil*(n*.72+rag*.28));
    }
    const map=new THREE.DataTexture(buffer,W,H);
    map.wrapS=THREE.RepeatWrapping;
    map.minFilter=map.magFilter=THREE.LinearFilter;
    map.needsUpdate=true;
    const radius=S*(.68+i*.85);
    const height=S*(.41+.24*i);
    const bank=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,height,40,1,true),
      new THREE.MeshBasicMaterial({color:tint||'#9cc9bb',map,transparent:true,opacity:.22+(world.haze??.4)*.5,
        side:THREE.BackSide,depthWrite:false,fog:false}));
    bank.name='Bruma';
    bank.position.set(x,(world.land ? 0 : y-.17*S)+height*.31,z);
    bank.raycast=()=>{};
    root.add(bank);
  }
}

function addAir(root,{weather,span,focus,seed,sheltered}){
  if(!['snow','rain','fireflies','petals','dust','embers'].includes(weather))return;
  if(sheltered&&['snow','rain','petals'].includes(weather))return;
  const rng=stream(seed^0x772d);
  const rain=weather==='rain',petals=weather==='petals',glow=weather==='fireflies'||weather==='embers';
  const n=rain?1770:glow?122:petals?172:630;
  const size=Math.max(2,Math.min(span*1.7,66));
  const coords=[],colors=[];
  const palette=({
    snow:['#f9f9ff','#cff3ff'],rain:['#acd6fb','#e3ffff'],
    fireflies:['#f2ff58','#99fff1'],petals:['#fe7093','#ffeacf'],
    embers:['#ff7839','#ffc662'],dust:['#ffda78','#ffd997'],
  })[weather].map(v=>new THREE.Color(v));
  for(let i=0;i<n;i++){
    const x=(rng()-.5)*size*2,z=(rng()-.5)*size*2;
    const y=(rng()-.47)*size;
    const r=(.17+.83*rng())*Math.min(.011*size,.29);
    const c=palette[i%2].clone().multiplyScalar(.5+rng()*.51);
    if(rain) {
      // Short world-space streaks at a fixed pixel width stay legible in
      // small previews without turning into long wedges near the lens.
      const len=r*1.52;
      coords.push(x,y,z,x-len*.21,y+len,z+len*.095);
      colors.push(c.r,c.g,c.b,.95,c.r,c.g,c.b,.04);
    }else if(petals){
      const theta=rng()*Math.PI;
      const dx=.37*r*Math.sin(theta),dz=.37*r*Math.cos(theta);
      coords.push(x-dx,y,z-dz,x+dx,y,z+dz,x+.2*r,y+.57*r,z+.33*r);
      for(let j=0;j<3;j++)colors.push(c.r,c.g,c.b);
    }else{
      coords.push(x,y,z);colors.push(c.r,c.g,c.b);
    }
  }
  const geom=new THREE.BufferGeometry();
  geom.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));
  geom.setAttribute('color',new THREE.Float32BufferAttribute(colors,rain?4:3));
  const common={depthWrite:false,transparent:true,vertexColors:true};
  const air=rain?new THREE.LineSegments(geom,new THREE.LineBasicMaterial({...common,opacity:.43})):petals?
    new THREE.Mesh(geom,new THREE.MeshBasicMaterial({...common,side:THREE.DoubleSide,opacity:.91})):
    new THREE.Points(geom,new THREE.PointsMaterial({...common,size:Math.min(size*.0038,.078),
      opacity:glow?.95:.64,blending:glow?THREE.AdditiveBlending:THREE.NormalBlending}));
  air.position.fromArray(focus);
  air.raycast=()=>{};
  air.name='Aire';
  root.add(air);
}

function lightShadows(sun,world,renderer,objects){
  const {focus,span}=world;
  const half=Math.max(3,span*1.1);
  const camera=sun.shadow.camera;
  sun.castShadow=true;
  sun.position.normalize().multiplyScalar(half*2.7).add(new THREE.Vector3(...focus));
  sun.shadow.mapSize.set(1024,1024);
  Object.assign(camera,{left:-half,right:half,bottom:-half,top:half,near:.1,far:half*6});
  camera.updateProjectionMatrix();
  sun.shadow.normalBias=Math.min(.09,.002*half);
  sun.shadow.bias=-.00022;
  const saved=[];
  objects.traverse(mesh=>{
    if(!mesh.isMesh||mesh.material?.transparent||mesh.material?.isMeshBasicMaterial)return;
    const old=[mesh,mesh.castShadow,mesh.receiveShadow];
    saved.push(old);
    mesh.castShadow=!mesh.userData.isTerrain;
    mesh.receiveShadow=true;
  });
  const {enabled,type}=renderer.shadowMap;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFShadowMap;
  return ()=>{
    for(const [mesh,cast,receive] of saved){
      mesh.castShadow=cast;mesh.receiveShadow=receive;
    }
    renderer.shadowMap.enabled=enabled;
    renderer.shadowMap.type=type;
    sun.shadow.dispose();
  };
}

// View helpers belong to the stage, outside picking, mesh counts and GLB.
// Call the returned release even when changing to an unstyled project.
export function addWorldEffects(rig,settings,renderer,objects){
  const {world,points=[]}=settings;
  if(!world&&!points.some(p=>p.halo))return;
  const overlays=new THREE.Group();
  overlays.name='Retrovisor_Atmosphere';
  addHalos(overlays,points);
  if(world){
    addMist(overlays,world,settings.horizon);
    addAir(overlays,world);
    addGleams(overlays,world,points,objects);
  }
  const releaseMirror=groundReflection(overlays,settings,renderer,objects);
  rig.add(overlays);
  const sun=rig.children.find(o=>o.isDirectionalLight);
  const reset=world&&!world.sheltered&&sun&&renderer?.shadowMap?
    lightShadows(sun,world,renderer,objects):null;
  return ()=>{
    releaseMirror?.();
    reset?.();
    const maps=new Set();
    overlays.traverse(o=>{
      if(!o.isSprite)o.geometry?.dispose();
      if(o.material?.map)maps.add(o.material.map);
      o.material?.dispose();
    });
    maps.forEach(map=>map.dispose());
    overlays.removeFromParent();
  };
}
