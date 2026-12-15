import * as THREE from 'three';
import { applySurface, setColor } from '../shared/materials.js';
import { configureTexture, rememberTextureTransform } from '../shared/textures.js';
import { paintPsxPanel } from './psx-paint.js';

const metadata = ['texture','textureEnabled','textureTransform','colorBeforeTexture','faceUVs',
  'textureProcessing','decalSpec','textureDefinition','decalTextureReady'];
const whole = { ou:0, ov:0, su:1, sv:1, rot:0 };

// These are the same six face rectangles the UV editor and JSON loader use.
// +X/-X, +Y/-Y, +Z/-Z. Insets keep neighboring texels off the seams.
function setFaces(mesh, faces) {
  const uv = mesh.geometry.attributes.uv;
  for (let face=0; face<6; face++) {
    const {ou,ov,su,sv} = faces?.[face] ?? whole;
    for (let i=0; i<4; i++) uv.setXY(4*face+i, ou+(i%2)*su, ov+(i<2?sv:0));
  }
  uv.needsUpdate = true;
  if (faces) mesh.userData.faceUVs = faces;
}

export function snapshotMap(mesh) {
  const data = {};
  for (const key of metadata) if (Object.hasOwn(mesh.userData,key)) data[key] = mesh.userData[key];
  const uv = mesh.geometry.attributes.uv;
  return { map:mesh.material.map, data, uv:uv?.count === 24 ? uv.array.slice() : null };
}

export function restoreMap(mesh, saved) {
  for (const key of metadata) delete mesh.userData[key];
  Object.assign(mesh.userData,saved.data);
  const uv = mesh.geometry.attributes.uv;
  if (saved.uv && uv?.count === 24) {
    uv.array.set(saved.uv);
    uv.needsUpdate = true;
  }
  mesh.material.map = saved.map;
  mesh.material.needsUpdate = true;
}

function sheet(mesh, style, color, variation) {
  const geo=mesh.geometry;
  if (!geo.boundingBox) geo.computeBoundingBox();
  const size=geo.boundingBox.getSize(new THREE.Vector3()).multiply(mesh.scale);
  if (mesh.parent?.userData.isPivot) size.multiply(mesh.parent.scale);
  const [x,y,z] = size.toArray().map(n=>Math.max(0.01,Math.abs(n)));
  const [kind]=style.split(':');
  const building = kind==='tower' || kind==='facade' || kind==='shop';
  const sign = kind==='neon' || kind==='svg';
  const cube = geo.type==='BoxGeometry' && geo.attributes.uv?.count===24;
  const atlas = cube && (building || sign);
  const pixels = n => Math.min(128,Math.max(32,Math.ceil(n)*8));
  let w=64, h=64;
  if (kind==='road') { w=128; h=256; }
  if (building) { w=pixels(x*1.35); h=pixels(y); }
  if (sign) {
    w=Math.round(Math.max(32,Math.min(128,128*x/y)));
    h=Math.round(Math.max(32,Math.min(128,128*y/x)));
    if (kind==='svg') w=h=64;
  }
  const side = atlas && building && z>.5 ? pixels(z*1.35) :
    atlas && sign && z>=x*.65 ? w : 0;
  const canvas=document.createElement('canvas');
  const W=canvas.width=w+side, H=canvas.height=h+(atlas?8:0);
  const ctx=canvas.getContext('2d');
  // Retrovisor stores images with flipY=false, including those exported to GLB.
  ctx.translate(0,H);
  ctx.scale(1,-1);
  ctx.drawImage(paintPsxPanel(style,color,w,h,x,y,variation),0,0);
  let faces;
  if (atlas) {
    if (side) ctx.drawImage(paintPsxPanel(style,color,side,h,z,y,variation+1),w,0);
    ctx.drawImage(paintPsxPanel('concrete',sign?'#282034':color,W,8,x,z),0,h);
    const panel=(left,bottom,width,height)=>({
      ou:(left+.5)/W, ov:(bottom+.5)/H, su:(width-1)/W, sv:(height-1)/H, rot:0,
    });
    const main=panel(0,8,w,h), cap=panel(0,0,W,8);
    const edge=side ? panel(w,8,side,h) : cap;
    faces=[edge,edge,cap,cap,main,main].map(face=>({...face}));
  }
  const texture=new THREE.CanvasTexture(canvas);
  configureTexture(texture);
  texture.userData.psx=style;
  texture.name='PSX '+kind;
  return {texture,faces};
}

// Never push history here. A placed group or appearance edit is a single action.
export function applySceneFinish(mesh, options, variation=0) {
  const style=options.texture;
  if (!style) {
    applySurface(mesh, options);
    if (options.color) setColor(mesh,options.color);
    return;
  }
  const luminous=/^(neon:|svg:|shop$|glow$)/.test(style);
  const base='#'+new THREE.Color(options.color ?? mesh.userData.colorBeforeTexture ?? mesh.material.color).getHexString();
  const generated=style!=='none' ? sheet(mesh,style,base,variation) : null;
  const finish=luminous && !options.material ? {...options,material:'Basic'} : options;
  applySurface(mesh,style==='glow' && options.opacity==null ? {...finish,opacity:.5} : finish);
  const remap=mesh.userData.faceUVs && mesh.geometry.type==='BoxGeometry' && mesh.geometry.attributes.uv?.count===24;
  for (const key of metadata) delete mesh.userData[key];
  if (remap || generated?.faces) setFaces(mesh,generated?.faces);
  mesh.material.map=generated?.texture ?? null;
  setColor(mesh,generated ? '#ffffff' : base);
  if (generated) {
    mesh.userData.colorBeforeTexture=new THREE.Color(base).getHex();
    mesh.userData.texture=generated.texture;
    mesh.userData.textureEnabled=true;
    rememberTextureTransform(mesh,generated.texture);
  }
  mesh.material.needsUpdate=true;
}
