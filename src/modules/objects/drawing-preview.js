import { Vector3 } from 'three';
import { buildObject, disposeObject, objectSource } from './object-review.js';
import { partRows } from './object-fits.js';
import { paintDepth, worldMesh } from './mesh-depth.js';

// A small picking buffer for the drawing inspector. Use the actual copies
// of each row. Neither the editor's visible group nor its materials change.
const side=256, area=side*side;
export const drawingAngles={front:[0,0,1],side:[1,0,0],angle:[.6,.32,1],left:[-.6,.32,1],
  high:[.58,.87,1],highLeft:[-.58,.87,1],studio:[.32,.18,1],top:[0,1,0]};

function frameFor(items,view){
  const w=new Vector3(...drawingAngles[view]).normalize();
  const u=view==='top'?new Vector3(1,0,0):new Vector3(w.z,0,-w.x).normalize();
  const v=new Vector3().crossVectors(u,w);
  const center=new Vector3();
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(const item of items)for(const mesh of item.meshes)for(const p of mesh.world){
    const x=p.dot(u),y=p.dot(v);
    x0=Math.min(x,x0);x1=Math.max(x,x1);
    y0=Math.min(y,y0);y1=Math.max(y,y1);
  }
  center.addScaledVector(u,(x0+x1)/2).addScaledVector(v,(y0+y1)/2);
  const scale=(side-16)/Math.max(x1-x0,y1-y0);
  return {u:u.multiplyScalar(scale),v:v.multiplyScalar(scale),w,center,scale,side};
}

function layersFor(items,view){
  const frame=frameFor(items,view);
  const depth=new Float32Array(area), budget={pixels:18000000},layers=[];
  let size=0;
  for(const {meshes,color} of items){
    depth.fill(-Infinity);
    for(const mesh of meshes)if(!paintDepth(mesh,frame,depth,budget))return;
    const at=[],z=[];
    for(let i=0;i<area;i++){
      if(depth[i]===-Infinity)continue;
      if(++size>1200000)return;
      at.push(i);z.push(depth[i]);
    }
    const rgb=parseInt(color.slice(1),16);
    layers.push({at:new Uint16Array(at),z:new Float32Array(z),rgb:[rgb>>16,rgb>>8&255,rgb&255]});
  }
  return layers;
}

// Clicks, slider steps and isolation all query the same depth comparison.
export function drawingPreview(design,view='angle'){
  if(!Object.hasOwn(drawingAngles,view))return;
  return drawingProjector(design)(view);
}

// Several camera angles share the same world-space vertex buffer.
// Dispose the temporary Three group before rasterising any views.
export function drawingProjector(design){
  const group=buildObject(design,undefined,undefined,false);
  try{
    const rows=partRows(group,objectSource(group));
    const items=rows.map(({part,children})=>({
      color:part.color??'#80909F',meshes:children.map(child=>worldMesh(child.children[0])),
    }));
    return view=>Object.hasOwn(drawingAngles,view)?raster(layersFor(items,view)):undefined;
  }finally{disposeObject(group);}
}

function raster(layers){
  if(!layers)return;
  const depth=new Float32Array(area),owner=new Int16Array(area);
  const slope=(i,j)=>owner[i]===owner[j]?Math.max(-2,Math.min(2,depth[i]-depth[j])):0;
  function paint(pixels,end=layers.length,only=false){
    owner.fill(-1);depth.fill(-Infinity);
    for(let id=only?end-1:0;id<end;id++){
      const {at,z}=layers[id];
      for(let j=0;j<at.length;j++){
        const i=at[j];
        if(z[j]>depth[i]){depth[i]=z[j];owner[i]=id;}
      }
    }
    if(!pixels)return;
    pixels.fill(0);
    for(let i=0;i<area;i++){
      const id=owner[i];
      if(id<0)continue;
      const rgb=layers[id].rgb;
      const dx=slope(i,i-1)-slope(i,i+1),dy=slope(i,i-side)-slope(i,i+side);
      const shading=.62+(.78+.27*dx+.39*dy)/Math.sqrt(4+dx*dx+dy*dy);
      const light=shading*(end<layers.length && id!==end-1 ? .69 : 1);
      const edge=owner[i]!==owner[i-1]||owner[i]!==owner[i-side];
      for(let c=0;c<3;c++)pixels[i*4+c]=rgb[c]*light+(edge?24:0);
      pixels[i*4+3]=255;
    }
  }
  // Read the complete assembly's depth buffer. The hatch appears only
  // where another part is actually closer in the chosen projection.
  // Leave the pick buffer intact so clicking the obstruction selects it.
  function locate(pixels,id){
    const target=layers[id];
    if(!target)return;
    paint(pixels);
    return locateProjection(pixels,id,owner,target.at);
  }
  // Read only after paint(). All copies of a row share one owner ID.
  function coverage(){
    const visible=new Uint32Array(layers.length);
    for(const id of owner)if(id>=0)visible[id]++;
    return layers.map((layer,i)=>({area:layer.at.length,visible:visible[i]}));
  }
  return {side,paint,locate,coverage,owners:()=>owner.slice(),footprints:()=>layers.map(l=>l.at),pick:(x,y)=>x>=0&&x<side&&y>=0&&y<side?owner[Math.floor(y)*side+Math.floor(x)]:-1};
}

// Use the original visible layer and compressed part footprint for both the
// drawing inspector and the rough sketches. The hidden hatch is a local
// overlay. It never changes the pick buffer, the actual paint or the mesh.
export function locateProjection(pixels,id,owner,footprint){
  const blockers=new Map();
  for(let i=0;i<area;i++){
    if(owner[i]===id)continue;
    for(let c=0;c<3;c++)pixels[i*4+c]*=.53;
  }
  let visible=0;
  for(const i of footprint){
    const cover=owner[i];
    if(cover===id){
      visible++;
      pixels[i*4+1]=Math.min(255,pixels[i*4+1]+28);
      continue;
    }
    blockers.set(cover,(blockers.get(cover)??0)+1);
    const stripe=((i%side+Math.floor(i/side))%7)<3;
    const k=i*4;
    pixels[k]=stripe?255:105;
    pixels[k+1]=stripe?200:71;
    pixels[k+2]=stripe?89:46;
  }
  const main=[...blockers].sort((a,b)=>b[1]-a[1])[0];
  return {visible,area:footprint.length,blocker:main?.[0]};
}
