import { isGameArt } from '../shared/game-art.js';
import { gameSurface } from '../shared/game-surface.js';
import { gameNormals, surfaceShade } from '../viewport/game-normals.js';
import { printImage, PRINT_FACES } from './print-art.js';
import { paintAssembly } from './paint-atlas.js';

const prints=new WeakMap();
export const printFor = (mesh)=>prints.get(mesh);

function bindUVs(mesh, face, {width:w, height:h}) {
  const uv=mesh.geometry.attributes.uv;
  const panel={ou:0.5/w,ov:2.5/h,su:(w-1)/w,sv:(h-3)/h,rot:0};
  const base={ou:0.5/w,ov:0.5/h,su:(w-1)/w,sv:1/h,rot:0};
  mesh.userData.faceUVs=PRINT_FACES.map((name,i)=>{
    const region=(name===face || face==='all' || (face==='sides' && i!==2 && i!==3)) ? panel : base;
    for(let j=0;j<4;j++) {
      const k=i*4+j;
      uv.setXY(k,region.ou+uv.getX(k)*region.su,region.ov+uv.getY(k)*region.sv);
    }
    return {...region};
  });
  uv.needsUpdate=true;
}

// The same atlas and UVs are used by the CPU renderer, exported meshes and
// the optional editor canvas. No font, external image or browser is needed.
export function applyPrints(group, pieces, decorate, recipe, definition) {
  const cache=new Map();
  function register(mesh,data,curved=false) {
    const surface=gameSurface(recipe?.finish,data.kind,surfaceShade(mesh,curved),data.decorated);
    if (surface) {
      gameNormals(mesh.geometry,surface.shade);
      data={...data,surface};
    }
    prints.set(mesh,data);
    decorate?.(mesh,data);
  }
  pieces.forEach((piece,i)=>{
    if (!piece.print) return;
    const mesh=group.children[i].children[0];
    const { print:spec }=piece;
    const face=spec.face ?? 'front';
    const {width,height,depth}=mesh.geometry.parameters;
    const [sx,sy,sz]=piece.scale ?? [1,1,1];
    const aspect=face==='left'||face==='right' ? depth*sz/(height*sy)
      : face==='top'||face==='bottom' ? width*sx/(depth*sz) : width*sx/(height*sy);
    const color='#'+mesh.material.color.getHexString();
    const kind=piece.surfaceHint ?? 'paper';
    const key=JSON.stringify([color,spec,aspect.toFixed(5),gameSurface(recipe?.finish,kind)?.kind]);
    if (!cache.has(key)) cache.set(key,{
      id:'print-'+(cache.size+1), color, face, kind, pattern:spec.pattern, image:printImage(spec,color,aspect,isGameArt(recipe?.finish)),
    });
    const data=cache.get(key);
    bindUVs(mesh,face,data.image);
    register(mesh,data);
  });
  if (recipe) paintAssembly(group,recipe,definition,register);
}
