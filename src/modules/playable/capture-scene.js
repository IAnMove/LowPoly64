// Turns the scene in the editor into painted views with depth, a walkable
// floor and the lights that a live character needs to belong there.
import * as THREE from 'three';
import { state } from '../shared/state.js';
import { captureViewportCanvas } from '../viewport/viewport-shot.js';
import { cellCentre, floorGrid, walkable } from './floor-grid.js';

const vertexShader=`#include <common>
#include <skinning_pars_vertex>
varying vec2 at;uniform mat3 place;void main(){at=(place*vec3(uv,1.)).xy;
#include <beginnormal_vertex>
#include <skinbase_vertex>
#include <begin_vertex>
#include <skinning_vertex>
#include <project_vertex>
}`;
const fragmentShader=`varying vec2 at;uniform sampler2D map;uniform float cut;void main(){if(cut>0.&&texture2D(map,at).a<cut)discard;
float d=floor(gl_FragCoord.z*16777215.+.5);gl_FragColor=vec4(floor(d/65536.),floor(mod(d,65536.)/256.),mod(d,256.),255.)/255.;}`;

const isGhost=o=>o.isSprite||o.isPoints||o.isLine||o.isLineSegments;
const materials=o=>Array.isArray(o.material)?o.material:[o.material];
const seeThrough=m=>!m||m.visible===false||m.depthWrite===false||m.transparent&&m.opacity<.92;

function depthPass(camera,width,height){
  const {renderer,scene}=state,swap=new Map(),hidden=[],used=[];
  const target=new THREE.WebGLRenderTarget(width,height,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter});
  const helper=state.transformControls?.getHelper();
  const make=m=>{
    const cut=m.alphaTest||(m.transparent&&m.map?.5:0);
    m.map?.updateMatrix();
    const d=new THREE.ShaderMaterial({vertexShader,fragmentShader,side:m.side,uniforms:{map:{value:cut?m.map:null},cut:{value:cut&&m.map?cut:0},place:{value:m.map?.matrix??new THREE.Matrix3()}}});
    used.push(d);return d;
  };
  scene.traverse(o=>{
    if(!o.visible)return;
    if(isGhost(o)||o===helper||o.isMesh&&materials(o).every(seeThrough)){hidden.push(o);o.visible=false;}
    else if(o.isMesh){swap.set(o,o.material);o.material=Array.isArray(o.material)?o.material.map(make):make(o.material);}
  });
  const background=scene.background,previous=renderer.getRenderTarget(),clear=renderer.getClearColor(new THREE.Color()),alpha=renderer.getClearAlpha(),shadows=renderer.shadowMap.autoUpdate;
  const pixels=new Uint8Array(width*height*4);
  try{
    scene.background=null;renderer.shadowMap.autoUpdate=false;
    renderer.setRenderTarget(target);renderer.setClearColor(0xffffff,1);renderer.clear();
    renderer.render(scene,camera);
    renderer.readRenderTargetPixels(target,0,0,width,height,pixels);
  }finally{
    scene.background=background;renderer.setRenderTarget(previous);renderer.setClearColor(clear,alpha);renderer.shadowMap.autoUpdate=shadows;
    for(const [o,m] of swap)o.material=m;
    for(const o of hidden)o.visible=true;
    for(const m of used)m.dispose();
    target.dispose();
  }
  // WebGL rows start at the bottom.
  const flipped=new Uint8ClampedArray(pixels.length);
  for(let y=0;y<height;y++)flipped.set(pixels.subarray((height-1-y)*width*4,(height-y)*width*4),y*width*4);
  return {data:flipped,width,height};
}
const depthAt=({data,width,height},x,y)=>{const i=4*(Math.min(height-1,Math.floor((.5-y/2)*height))*width+Math.min(width-1,Math.floor((x/2+.5)*width)));return (data[i]*65536+data[i+1]*256+data[i+2])/16777215;};

export function worldMeshes(){
  const list=[],p=new THREE.Vector3();
  state.scene.updateMatrixWorld(true);
  state.scene.traverseVisible(o=>{
    if(!o.isMesh||isGhost(o)||!o.geometry?.attributes.position||materials(o).every(m=>!m||m.visible===false||m.depthWrite===false||m.transparent&&m.opacity<.35))return;
    // The ground of a set is part of its backdrop. It can be stepped on, but
    // the scenery around it is no obstacle.
    let backdrop=false,helper=false;
    for(let q=o;q;q=q.parent){backdrop||=!!q.userData.backdrop;helper||=q===state.transformControls?.getHelper();}
    if(helper)return;
    const {index,attributes:{position}}=o.geometry,count=index?.count??position.count,copies=o.isInstancedMesh?o.count:1,tris=new Float64Array(count*3*copies),matrix=new THREE.Matrix4();
    for(let c=0;c<copies;c++){
      if(o.isInstancedMesh){o.getMatrixAt(c,matrix);matrix.premultiply(o.matrixWorld);}
      for(let i=0;i<count;i++){
        const v=index?index.getX(i):i;
        if(o.isSkinnedMesh)o.getVertexPosition(v,p).applyMatrix4(o.matrixWorld);
        else p.fromBufferAttribute(position,v).applyMatrix4(o.isInstancedMesh?matrix:o.matrixWorld);
        p.toArray(tris,(c*count+i)*3);
      }
    }
    list.push({tris,solid:!backdrop&&!o.userData.isTerrain});
  });
  return list;
}

function sceneLight(){
  const ambient=[0,0,0],sun=[0,0,0],way=new THREE.Vector3(0,1,0),points=[];let strongest=0;
  const add=(to,c,k)=>{to[0]+=c.r*k;to[1]+=c.g*k;to[2]+=c.b*k;};
  state.scene.traverseVisible(l=>{
    if(!l.isLight||!l.intensity)return;
    if(l.isHemisphereLight){add(ambient,l.color,l.intensity*.6);add(ambient,l.groundColor,l.intensity*.4);}
    else if(l.isAmbientLight)add(ambient,l.color,l.intensity);
    else if(l.isDirectionalLight){
      if(l.intensity<strongest){add(ambient,l.color,l.intensity*.25);return;}
      if(strongest)ambient.forEach((v,i)=>{ambient[i]=v+sun[i]*.25;});
      sun.fill(0);add(sun,l.color,l.intensity);strongest=l.intensity;
      way.copy(l.getWorldPosition(new THREE.Vector3())).sub(l.target.getWorldPosition(new THREE.Vector3())).normalize();
    }else if(l.isPointLight)points.push({at:l.getWorldPosition(new THREE.Vector3()).toArray(),color:[l.color.r,l.color.g,l.color.b].map(v=>v*l.intensity),range:l.distance||12});
  });
  // A black silhouette is unreadable at this size, so keep a small floor.
  const level=Math.max(...ambient)+.5*Math.max(...sun);
  if(level<1.1)ambient.forEach((v,i)=>{ambient[i]=v+(1.1-level);});
  return {ambient,sun,way:way.toArray(),points:points.sort((a,b)=>Math.max(...b.color)-Math.max(...a.color))};
}

function sceneFog(){
  const {fog}=state.scene;
  if(!fog)return {color:[0,0,0],near:1e6,far:2e6};
  const c=fog.color.clone().convertLinearToSRGB();
  return {color:[c.r,c.g,c.b],near:fog.isFogExp2?.2/fog.density:fog.near,far:fog.isFogExp2?2/fog.density:fog.far};
}

const project=(camera,p)=>{const v=new THREE.Vector3(...p).applyMatrix4(camera.matrixWorldInverse);const front=v.z<-camera.near;v.applyMatrix4(camera.projectionMatrix);return front&&Math.abs(v.x)<.95&&Math.abs(v.y)<.95?v:undefined;};
const png=async({data,width,height})=>{const c=document.createElement('canvas');c.width=width;c.height=height;c.getContext('2d').putImageData(new ImageData(data,width,height),0,0);return c.toDataURL('image/png');};

export async function capturePlayable({glb,title='Escena jugable',height=1.6,size=[640,480],views=3}){
  if(!state.userObjects.children.length)throw Error('EMPTY_SCENE');
  const base=state.camera,target=(state.orbitControls)?.target?.clone()??new THREE.Vector3(),[W,H]=size;
  // Turn around the subject, and step back and up when the plan is a close-up.
  const shot=([turn,far,rise])=>{
    const c=new THREE.PerspectiveCamera(base.fov,W/H,.08,160),d=base.position.clone().sub(target).applyAxisAngle(new THREE.Vector3(0,1,0),turn);
    const flat=Math.hypot(d.x,d.z)||1e-3,length=d.length()*far,pitch=Math.max(rise,Math.atan2(d.y,flat));
    d.set(d.x/flat*Math.cos(pitch),Math.sin(pitch),d.z/flat*Math.cos(pitch)).multiplyScalar(length);
    c.position.copy(target).add(d);c.lookAt(target);c.updateMatrixWorld(true);c.updateProjectionMatrix();return c;
  };
  const meshes=worldMeshes(),grid=floorGrid(meshes,{x:target.x,z:target.z});
  const survey=place=>{
    const camera=shot(place),depth=depthPass(camera,160,120),cells=new Map(),framed=new Set();
    for(let q=0;q<grid.floor.length;q++)if(Number.isFinite(grid.floor[q])){
      // The whole body has to fit in the picture, and not as a speck.
      const [x,y,z]=cellCentre(grid,q),[feet,v,head]=[.05,.55,1.05].map(h=>project(camera,[x,y+h*height,z]));
      if(!feet||!v||!head)continue;
      const tall=(head.y-feet.y)/2;
      if(tall<.13||tall>.8)continue;
      framed.add(q);
      if(v.z*.5+.5<=depthAt(depth,v.x,v.y)+2e-4)cells.set(q,Math.min(1,tall/.3));
    }
    return {camera,cells,framed};
  };
  const places=[.9,-.9,1.7,-1.7,Math.PI,0].flatMap(t=>[[t,1,-2],[t,1.6,.42],[t,2.4,.5]]).filter(([t,far])=>t||far>1).map(survey);
  let first=survey([0,1,-2]),area=walkable(grid,q=>first.cells.has(q));
  if(!area||area.seen<30){
    // Nobody can walk in a portrait. Use the view that shows most floor.
    const best=places.map(p=>({p,area:walkable(grid,q=>p.cells.has(q))})).sort((a,b)=>(b.area?.seen??0)-(a.area?.seen??0))[0];
    if((best.area?.seen??0)>(area?.seen??0)){first=best.p;area=best.area;places.splice(places.indexOf(first),1);}
  }
  if(!area||area.seen<12)throw Error('NO_FLOOR');
  let inside=new Set(area.cells);
  // Add the views that reveal most floor that no earlier view shows.
  const known=new Set([...first.cells.keys()].filter(q=>inside.has(q))),chosen=[first],rest=places;
  while(chosen.length<views){
    const gain=rest.map(r=>({r,n:[...r.cells].reduce((s,[q,w])=>s+(inside.has(q)&&!known.has(q)?w:0),0)})).sort((a,b)=>b.n-a.n)[0];
    if(!gain||gain.n<20)break;
    chosen.push(gain.r);rest.splice(rest.indexOf(gain.r),1);gain.r.cells.forEach((_,q)=>known.add(q));
  }
  // Nobody walks out of every picture. Behind an object is still allowed.
  for(let q=0;q<grid.floor.length;q++)if(!inside.has(q)||!chosen.some(c=>c.framed.has(q)))grid.floor[q]=NaN;
  area=walkable(grid,q=>first.cells.has(q));inside=new Set(area.cells);
  const {renderer}=state,old=renderer.getSize(new THREE.Vector2()),ratio=renderer.getPixelRatio(),cameras=[];
  try{
    renderer.setPixelRatio(1);renderer.setSize(W,H,false);
    for(const {camera} of chosen){
      const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
      canvas.getContext('2d').drawImage(captureViewportCanvas(W,H,true,camera),0,0,W,H);
      const d=camera.getWorldDirection(new THREE.Vector3());
      cameras.push({color:canvas.toDataURL('image/jpeg',.92),depth:await png(depthPass(camera,W,H)),
        view:camera.matrixWorldInverse.toArray(),projection:camera.projectionMatrix.toArray(),bearing:Math.atan2(d.x,d.z)});
    }
  }finally{renderer.setPixelRatio(ratio);renderer.setSize(old.x,old.y,false);}
  // Start on open floor, large and near the middle of the first picture.
  const open=area.cells.filter(q=>first.cells.has(q)&&[1,-1,2,-2,grid.nx,-grid.nx,2*grid.nx,-2*grid.nx].every(o=>inside.has(q+o)));
  const eye=first.camera.position,score=q=>{
    const [x,y,z]=cellCentre(grid,q),v=project(first.camera,[x,y+height/2,z]);
    return Math.abs(v?.x??2)+1.4*(1-(first.cells.get(q)??0));
  };
  const [x,,z]=cellCentre(grid,(open.length?open:area.cells).reduce((a,b)=>score(b)<score(a)?b:a));
  const text=bytes=>{let s='';for(let i=0;i<bytes.length;i+=32768)s+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(s);};
  const {floor,...frame}=grid;
  return {data:{title,size,cameras,height,glb:text(new Uint8Array(glb)),light:sceneLight(),fog:sceneFog(),start:[x,z,Math.atan2(eye.x-x,eye.z-z)],grid:{...frame,floor:text(new Uint8Array(floor.buffer))}},
    stats:{views:cameras.length,area:+(area.cells.length*grid.cell**2).toFixed(1)}};
}
