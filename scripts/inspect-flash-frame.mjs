// Inspect a Retrovisor set trial offline. Only embedded geometry, never
// request external textures. Projection is from the actual exported camera.
// Projected vertices reveal cropping. A low-resolution depth pass estimates
// the unobstructed fraction of each silhouette (opaque, two-sided surfaces).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Box3, Matrix4, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { shotMeter } from '../src/modules/retro/shot-meter.js';
import { glbTranslations, glbMotion } from './flash-evidence.mjs';

const round=v=>+v.toFixed(5);
const xy=v=>v.toArray().map(round);
function finite(n){return Number.isSafeInteger(n)&&n>=0;}
export function inspectFrame(bytes,pose,aspect=1){
  if(!Number.isFinite(aspect)||aspect<.01||aspect>100)throw Error('Invalid aspect ratio');
  const translations=glbTranslations(bytes),turns=glbMotion(bytes);
  const end=20+bytes.readUInt32LE(12),start=end+8;
  if(bytes.length>128*1024*1024||start>bytes.length||bytes.readUInt32LE(end+4)!==0x004e4942||
      bytes.readUInt32LE(end)+start!==bytes.length)throw Error('Invalid binary section');
  const doc=JSON.parse(bytes.toString('utf8',20,end));
  if(!Array.isArray(doc.nodes)||doc.nodes.length>100000||doc.buffers?.length!==1)throw Error('Expected one embedded buffer');
  const camera=new PerspectiveCamera(pose.fov,aspect,.02,4000);
  camera.position.fromArray(pose.position);
  camera.lookAt(new Vector3(...pose.target));
  camera.updateMatrixWorld(true);
  const vp=camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse);
  const animated=new Set([...translations,...turns].map(t=>t.node));
  const parts=[],traversed=new Set(),surfaces=[];
  const pointSets=new WeakMap();
  let totalDraws=0;
  function indicesOf(id){
    if(id==null)return;
    const a=doc.accessors?.[id],v=doc.bufferViews?.[a?.bufferView];
    const off=a?.byteOffset??0,base=v?.byteOffset??0;
    const step=({5121:1,5123:2,5125:4})[a?.componentType];
    if(!step||v?.buffer!==0||a.type!=='SCALAR'||a.sparse||v.byteStride!=null||
      ![v.byteLength,base,off,a.count].every(finite)||base+v.byteLength>bytes.length-start||
      off+a.count*step>v.byteLength||a.count<1)throw Error('Unexpected mesh indices');
    const indices=new Uint32Array(a.count);
    for(let i=0;i<indices.length;i++)indices[i]=bytes.readUIntLE(start+base+off+i*step,step);
    return indices;
  }
  let total=0,meshes=0,triangles=0,travels=0,unlit=0,transparent=0;
  let cameraError=null;
  function geometry(p,matrix,part,moving){
    const a=doc.accessors?.[p.attributes?.POSITION],v=doc.bufferViews?.[a?.bufferView];
    const stride=v?.byteStride??12,base=v?.byteOffset??0,off=a?.byteOffset??0;
    if(v?.buffer!==0||a.componentType!==5126||a.type!=='VEC3'||a.sparse||
      ![v.byteLength,stride,base,off,a.count].every(finite)||base+v.byteLength>bytes.length-start||
      stride<12||off+(a.count-1)*stride+12>v.byteLength||a.count<1||
      (total+=a.count)>6000000)throw Error('Unexpected mesh data');
    const material=doc.materials?.[p.material];
    if(material?.extensions?.KHR_materials_unlit)unlit++;
    if(material?.alphaMode==='BLEND')transparent++;
    const count=p.indices==null?a.count:doc.accessors[p.indices]?.count;
    if((totalDraws+=count)>6000000)throw Error('Too much geometry');
    if((p.mode??4)!==4||!finite(count)||count%3)throw Error('Expected triangles');
    triangles+=count/3;
    part.triangles+=count/3;
    part.meshes++;
    meshes++;
    if(moving){travels++;part.moving++;}
    const vtx=new Vector3(),positions=new Float32Array(3*a.count),indices=indicesOf(p.indices);
    if(!pointSets.has(part))pointSets.set(part,{meshes:[]});
    pointSets.get(part).meshes.push({positions,indices});
    for(let i=0;i<a.count;i++){
      const n=start+base+off+stride*i;
      vtx.set(bytes.readFloatLE(n),bytes.readFloatLE(n+4),bytes.readFloatLE(n+8)).applyMatrix4(matrix);
      if(!vtx.toArray().every(Number.isFinite))throw Error('Non-finite mesh');
      vtx.toArray(positions,3*i);
      part.bounds.expandByPoint(vtx);
      part.vertices++;
      vtx.applyMatrix4(vp);
      if(!Number.isFinite(vtx.z)||Math.abs(vtx.z)>1){part.clipped++;continue;}
      vtx.set(.5+.5*vtx.x,.5-.5*vtx.y,0);
      if(vtx.x>=0&&vtx.y>=0&&vtx.x<=1&&vtx.y<=1)part.inFrame++;
      part.frame.expandByPoint(vtx);
    }
  }
  function visit(index,parent,group,moving,depth){
    const o=doc.nodes[index];
    if(depth>96||!finite(index)||traversed.has(index)||!o)throw Error('Invalid node hierarchy');
    traversed.add(index);
    const m=o.matrix?new Matrix4().fromArray(o.matrix):new Matrix4().compose(
      new Vector3(...(o.translation??[0,0,0])),
      new Quaternion(...(o.rotation??[0,0,0,1])),
      new Vector3(...(o.scale??[1,1,1])));
    m.premultiply(parent);
    if(o.camera!=null){
      const look=new Vector3(0,0,-1).transformDirection(m);
      const target=camera.getWorldDirection(new Vector3());
      cameraError={metres:round(new Vector3().setFromMatrixPosition(m).distanceTo(camera.position)),
        degrees:round(look.angleTo(target)*180/Math.PI)};
    }
    const root=group??{name:o.name??'element',node:index,vertices:0,inFrame:0,clipped:0,
      bounds:new Box3(),frame:new Box3(),triangles:0,meshes:0,moving:0};
    const moves=moving||animated.has(index);
    if(o.mesh!=null)for(const p of doc.meshes[o.mesh].primitives)geometry(p,m,root,moves);
    for(const child of o.children??[])visit(child,m,depth===0&&o.mesh==null?null:root,moves,depth+1);
    if(!group&&root.meshes){
      surfaces.push(pointSets.get(root));
      const {bounds,frame,...counts}=root;
      parts.push({...counts,min:xy(bounds.min),max:xy(bounds.max),
        screen:frame.isEmpty()?null:[...xy(frame.min).slice(0,2),...xy(frame.max).slice(0,2)]});
    }
  }
  for(const node of doc.scenes[doc.scene??0].nodes)visit(node,new Matrix4(),null,false,0);
  const projection=aspect>=.05&&aspect<=8?shotMeter(surfaces,pose,aspect,224):null;
  if(projection)for(const [i,result] of projection.marks.entries()){
    const {outline,visible,fraction,coverage,bounds}=result;
    parts[i].pixels={outline,visible,unobstructed:round(fraction),fractionOfShot:round(coverage),
      visibleBounds:bounds?.map(round)??null};
  }
  return {aspect:round(aspect),depthPass:projection?[projection.width,projection.height]:null,
    cameraError,meshes,triangles,unlit,transparent,movingMeshes:travels,
    lights:doc.extensions?.KHR_lights_punctual?.lights?.length??0,textures:doc.images?.length??0,
    translations,turns,parts};
}

export function inspectTrial(dir){
  const read=file=>readFileSync(join(dir,file));
  const png=read('viewport.png'),scene=JSON.parse(read('scene.json'));
  if(png.toString('ascii',1,4)!=='PNG')throw Error('Expected viewport.png');
  return inspectFrame(read('scene.glb'),scene.camera,png.readUInt32BE(16)/png.readUInt32BE(20));
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  console.log(JSON.stringify(process.argv.slice(2).map(inspectTrial),null,2));
}
