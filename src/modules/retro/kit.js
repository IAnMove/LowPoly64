import { isGameArt, isPainted } from '../shared/game-art.js';
import { spanRatio, undersideCurve, bandSample } from './bends.js';
import { paintRealmSurface, inscription } from './realm-print.js';
import { plate } from './illustration.js';
import * as THREE from 'three';
import { buildPieceGroups } from '../viewport/piece-groups.js';
import { paintPortrait } from './portrait-paint.js';
import { paintStrands, paintGameStrands, paintEar, paintFolds, paintBraid, paintMedal, paintSash } from './portrait-material.js';
import { paintFaceArt } from './face-art.js';
import { storePaint } from './store-paint.js';
import { paintSurface } from './surface-detail.js';
import { innerBand, paintCeramic, shadeInterior } from './vessel-finish.js';
import { paintFacade } from './facade.js';
import { paintPaving } from './paving.js';
import { paintFace } from './face-map.js';
import { paintWork } from './work-print.js';
import { printMap } from './print-map.js';
import { paintInset } from './inset.js';
import { paintWorld, paintWindow, paintRaindrops } from './world-print.js';
import { wallpaper } from './wallpaper.js';

export const rad = Math.PI / 180;
export const tint = (hex,k) => '#'+new THREE.Color(hex).multiplyScalar(k).getHexString();
export function random(seed=37) {
  let n=seed>>>0;
  return ()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
}
const surfaces=['snow','ruts','ice','stone','flats','balconies','timber','pane','birch','train','glass','tiles','fur','knit','wool','leather'];
let images;
function atlas(url) {
  const img=new Image();
  img.src=url;
  return img.decode().then(()=>img);
}

function plateMap(ctx,art){
  const {width:w,height:h}=ctx.canvas;
  const pixels=ctx.getImageData(0,0,w,h);
  plate(pixels.data,w,h,art);
  ctx.putImageData(pixels,0,0);
}

// Cartridge-inspired low-resolution ramps. Lift dark textures slightly,
// preserve hue in the shadows and let bilinear filtering soften the steps.
function cartridgeInk(ctx){
  const {width:w,height:h}=ctx.canvas;
  const pixels=ctx.getImageData(0,0,w,h);
  const a=pixels.data;
  for(let i=0;i<a.length;i+=4){
    const luma=(a[i]*2+a[i+1]*5+a[i+2])/8;
    for(let j=0;j<3;j++){
      const v=luma+(a[i+j]-luma)*1.14+Math.min(12,luma*.12)*(1-luma/255);
      a[i+j]=Math.round(v/8)*8;
    }
  }
  ctx.putImageData(pixels,0,0);
}

// Each build has its own cache. Exporters and the paint tools see ordinary
// editable canvas maps, never a URL, a shader dependency or a sprite.
export async function makePalette(era,world,planSeed) {
  const {createMaterial,configureTexture,rememberTextureTransform,setRetroFilter}=await import('./kit-editor.js');
  if (!images) images=Promise.all([
    atlas(new URL('../../assets/retro/faces.webp',import.meta.url)),
    atlas(new URL('../../assets/retro/materials.webp',import.meta.url)),
  ]).catch(e=>{ images=null; throw e; });
  const sheets=await images;
  const game=isGameArt(world?.art);
  const physical=world?.art==='ps3';
  const arcade=world?.art==='dreamcast';
  const cache=new Map();
  function map(style,color='#ffffff',rx=1,ry=1,options={}) {
    const {features,seed,finish,part,work}=options;
    const id=JSON.stringify([style,color,rx,ry,features,seed,finish,part,options.facade,options.sign,options.underside,options.sweep,options.aspect,options.wet,options.expression,options.skinColor,work,options.cavity,
      options.trim,options.turn,options.inscription,options.ink,options.faceArt,options.faceArt&&[options.hair,options.hairColor,options.accent,options.visage,options.noseShape,options.facialHair]]);
    if (!cache.has(id)) {
      const isFace=style.startsWith('face');
      const sign=style.startsWith('text:');
      const pane=style==='panorama';
      const grain=['wool','birch','stone','leather','fur','skin'].includes(style);
      const largePrint=world&&finish&&part&&(finish.tiles??0)>6;
      const small=era==='ps1'||era==='n64';
      const architectural=['stained','rose-glass','arch-glass','stock-books','stock-vials','stock-candles','heraldry','runes'].includes(style);
      const painted=isPainted(world?.art),portrait=isFace&&options.faceArt==='portrait';
      const size=game ? (portrait ? (physical?512:384) : architectural || style==='damask' ? 256 : grain||style==='tress' ? 192 : 160) :
        arcade ? (portrait?192:grain||style==='tress'?96:144) :
        portrait ? (small?96:256):style==='tress'?128:style==='galloon'?128:painted&&grain?96:architectural?(small?96:160):largePrint?128:grain&&!finish&&!work?(small?32:48):small?64:128;
      const lettering=part&&finish?.text&&!finish.art;
      const board=options.sign&&lettering;
      const canvas=document.createElement('canvas');
      const w=canvas.width=game&&portrait?size:pane||options.wet?384:board?384:sign||lettering||options.inscription?256:Math.min(384,size*rx);
      const h=canvas.height=game&&portrait?size:pane||options.wet?160:board||sign?64:Math.min(options.aspect&&!small?768:384,Math.round(size*ry*(options.aspect??1)));
      const ctx=canvas.getContext('2d',{willReadFrequently:true});
      // Three's box UVs put the top at v=1. Retrovisor exports flipY=false.
      ctx.translate(0,h); ctx.scale(1,-1);
      if(portrait)paintPortrait(ctx,w,color,options,game);
      else if(style==='nape'){
        ctx.fillStyle=color;ctx.fillRect(0,0,w,h);
        const shade=ctx.createLinearGradient(0,0,0,h);
        for(const [d,c] of [[0,'#2b0f24c9'],[.28,'#4e19355c'],[.61,'#35112589'],[1,'#340b2255']])shade.addColorStop(d,c);
        ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
      }
      else if(style==='tress'&&game)paintGameStrands(ctx,color);
      else if(style==='tress')paintStrands(ctx,color);
      else if(style==='pinna'||style==='concha')paintEar(ctx,color,style==='concha');
      else if(style==='sash')paintSash(ctx,color,options.trim??'#bc8d4a');
      else if(style==='enamel-jewel')paintMedal(ctx,color,options.trim??'#bc8d4a');
      else if(style==='galloon')paintBraid(ctx,color,options.trim??'#bc8d4a');
      else if(isFace&&options.faceArt){
        paintFaceArt(ctx,Number(style.slice(4)),w,color,options);
      }else if(paintRealmSurface(ctx,style,color,world,options,seed??planSeed)){
        // Shared by native primitives, procedural architecture and cloth.
      }else if(['canopy','shop-panel','shop-glass'].includes(style)){
        storePaint(ctx,style,color,options.trim);
      }else if(style==='facade'){
        paintFacade(ctx,color,options.facade,seed??planSeed);
      }else if(style.startsWith('inset:')){
        paintInset(ctx,style.slice(6),color);
      }else if(pane){
        paintWindow(ctx,map.sky);
      }else if (sign) {
        ctx.fillStyle=color; ctx.fillRect(0,0,w,h);
        ctx.strokeStyle='#e6c692'; ctx.lineWidth=3; ctx.strokeRect(4,4,w-8,h-8);
        ctx.fillStyle='#ffeed0';ctx.font='bold 42px Arial';ctx.textAlign='center';
        ctx.fillText(style.slice(5),w/2,47,w-18);
      } else if(paintWorld(ctx,world&&style==='stone'?'porphyry':style,color,seed??planSeed)){
        // Finished below in the same UV space as all other textures.
      } else if(style==='ceramic'){
        paintCeramic(ctx,color,era==='ps1');
      } else if(style==='concrete'){
        paintPaving(ctx,seed,era==='ps1');
      } else if(['skin','paper','enamel'].includes(style)){
        paintSurface(ctx,style,color,era==='ps1');
      } else if(style==='wallpaper'){
        wallpaper(ctx,w,h,color);
      } else if(style==='flat'||style==='metal'||style==='rust'){
        ctx.fillStyle=color;ctx.fillRect(0,0,w,h);
        if(style!=='flat'){
          const sheen=ctx.createLinearGradient(0,0,w,0);
          for(const [x,c] of [[0,'#1b243358'],[.24,'#feffee31'],[.55,'#1b243341'],[.84,'#feffee2c'],[1,'#1b243358']])
            sheen.addColorStop(x,c);
          ctx.fillStyle=sheen;ctx.fillRect(0,0,w,h);
          if(style==='rust'&&finish?.pattern!=='rust')
            printMap(ctx,{pattern:'rust',wear:finish?.wear??.61},false,era==='ps1');
        }
      } else {
        const image=sheets[isFace?0:1];
        const n=isFace?3:4;
        const cell=image.width/n, index=isFace?Number(style.slice(4)):surfaces.indexOf(style);
        if (index<0) throw new Error('Unknown surface '+style);
        const pad=isFace?4:6;
        ctx.imageSmoothingQuality='high';
        if(isFace && (features||options.skin||options.skinColor||options.expression))paintFace(ctx,image,index,w,color,options);
        else for(let x=0;x<rx;x++) for(let y=0;y<ry;y++)
          ctx.drawImage(image,(index%n)*cell+pad,Math.floor(index/n)*cell+pad,cell-pad*2,cell-pad*2,
            Math.round(x*w/rx),Math.round(y*h/ry),Math.ceil(w/rx),Math.ceil(h/ry));
        const pixels=ctx.getImageData(0,0,w,h), data=pixels.data;
        const c=new THREE.Color(isFace?'#ffffff':color).convertLinearToSRGB().toArray();
        for (let i=0;i<data.length;i+=4) {
          const value=style==='wool' ? (data[i]+data[i+1]+data[i+2])/390 : null;
          for(let j=0;j<3;j++) {
            let v=value===null?data[i+j]*c[j]:255*value*c[j];
            if (isFace) v=.85*v+.15*data[i+1]+(j===2?9:0);
            data[i+j]=era==='ps1'?Math.round(v/8)*8:v;
          }
        }
        ctx.putImageData(pixels,0,0);
      }
      // The seam follows the underside through every bend and station. Follow the
      // lower contour even where diameter or centerline changes abruptly.
      if(options.underside){
        ctx.fillStyle=options.underside;
        ctx.globalAlpha=.92;
        const bands=options.sweep?undersideCurve(options.sweep,era==='ps1'):null;
        for(let j=0;j<h;j++){
          const span=w*(.182+.028*Math.sin(Math.PI*j/h));
          // Canvas Y was inverted for the non-flipped export texture.
          const center=w*bandSample(bands,1-(j+.5)/h);
          const start=center-span;
          ctx.fillRect(start,j,2*span,1);
          if(start<0)ctx.fillRect(w+start,j,2*span,1);
          if(center+span>w)ctx.fillRect(start-w,j,2*span,1);
        }
        ctx.globalAlpha=1;
      }
      if(painted&&!part&&(style==='wool'||style==='leather'))paintFolds(ctx,style==='leather');
      if(work)paintWork(ctx,work);
      if(finish)printMap(ctx,finish,!part,era==='ps1',board,options.aspect);
      if(options.inscription)inscription(ctx,options,world);
      if(options.wet)paintRaindrops(ctx,random((planSeed??37)^901));
      if(portrait&&!physical)plateMap(ctx,arcade||world?.art==='n64'?world.art:small?'psx':'ps2');
      else if(!physical&&world?.art&&!isFace&&!pane&&!sign&&!lettering)plateMap(ctx,world.art);
      if(era==='n64'&&world?.art!=='n64'&&!isFace&&!pane&&!sign&&!lettering)cartridgeInk(ctx);
      if(options.cavity!=null)shadeInterior(ctx,options.cavity);
      const tex=new THREE.CanvasTexture(canvas);
      configureTexture(tex);
      if(game)tex.userData.gameStyle=style;
      if(arcade)setRetroFilter(tex,'mipmap');
      else if((painted||portrait)&&!small||era==='n64'||board||sign||pane||options.wet)setRetroFilter(tex,'soft');
      else if(era==='ps1')setRetroFilter(tex,'crisp');
      else if(!isFace)setRetroFilter(tex,'mipmap');
      tex.name='Retrovisor '+(finish?(part?'print':'fabric'):work?'tejido · '+(work.cut??work.part):style);
      cache.set(id,tex);
    }
    return cache.get(id).clone();
  }
  map.createMaterial=createMaterial;
  map.remember=rememberTextureTransform;
  map.era=era;
  map.detail=game?(physical?2:1):0;
  map.world=world;
  return map;
}

export function paintPart(mesh,map,spec){
  const fabric=spec.kind==='awning' && (!spec.material || spec.material==='canvas');
  const style=fabric?'canopy':spec.material??(spec.finish?.pattern==='stone'?'porphyry':'flat');
  const tube=['sweep','coil'].includes(spec.kind);
  const aspect=tube&&spec.finish?Math.min(10,Math.max(1,spanRatio(spec))):undefined;
  const tex=map(style,spec.color??(fabric?'#ad3941':'#b2b4b8'),1,1,{part:true,sign:spec.kind==='sign',trim:fabric?spec.trim:undefined,
    aspect,sweep:spec.kind==='sweep'&&spec.trim?spec.profile:undefined,underside:tube||spec.kind==='loft'?spec.trim:null,wet:spec.wet,finish:spec.finish,cavity:innerBand(spec)});
  mesh.material.map?.dispose();
  mesh.material.color.set('#ffffff');
  mesh.material.map=mesh.userData.texture=tex;
  mesh.userData.textureEnabled=true;
  map.remember?.(mesh,tex);
  mesh.material.needsUpdate=true;
}

const vec=a=>new THREE.Vector3(...a);
const up=new THREE.Vector3(0,1,0);
export const angles=(a,b)=>new THREE.Euler().setFromQuaternion(
  new THREE.Quaternion().setFromUnitVectors(up,vec(b).sub(vec(a)).normalize())).toArray().slice(0,3);
export const mid=(a,b,t=.5)=>a.map((v,i)=>v+(b[i]-v)*t);
export function loft(rows,segments=12,deform,frontDensity=0) {
  const vertices=[],faces=[],uvs=[];
  const stride=segments+1;
  for(let j=0;j<rows.length;j++) {
    const [y,x,z,dz=0]=rows[j];
    for(let i=0;i<=segments;i++) {
      const u=i/segments, base=(u-.5)*Math.PI*2;
      const theta=frontDensity ? base-frontDensity*Math.sin(base) : base;
      const p=[Math.sin(theta)*x,y,Math.cos(theta)*z+dz];
      const uv=[u,(y-rows[0][0])/(rows.at(-1)[0]-rows[0][0])];
      if(deform) deform(p,uv,theta,j);
      vertices.push(p);uvs.push(uv);
      if(j && i) {
        const a=j*stride+i;
        faces.push([a-stride-1,a-stride,a],[a-stride-1,a,a-1]);
      }
    }
  }
  const last=(rows.length-1)*stride;
  for(let i=1;i<segments-1;i++) faces.push([0,i+1,i],[last,last+i,last+i+1]);
  return {vertices,faces,uvs};
}

// Coordinates are local to the individual prop. These are native named pivots,
// preserving side selection, transformations, texture editing, JSON and GLB.
export const emissions=new WeakMap();
export class Kit {
  constructor(name,map) { this.name=name; this.map=map; this.parts=[]; this.skins=[]; }
  add(name,type,params,position,color,surface,rotation,scale) {
    const part={name:name+'_'+(this.parts.length+1),geometry:{type,params},position,
      color:surface?'#ffffff':color,materialType:'Lambert',rotation,scale};
    this.parts.push(part);
    if(surface) {
      const [style,nx=1,ny=1,options]=Array.isArray(surface)?surface:[surface];
      this.skins.push([this.parts.length-1,this.map(style,color,nx,ny,options)]);
    }
    return part;
  }
  box(name,p,[width,height,depth],color,surface,rotation) {
    return this.add(name,'cube',{width,height,depth},p,color,surface,rotation);
  }
  ball(name,p,r,color,surface,rotation) {
    const low=this.map.era==='ps1';
    const q=this.map.detail??0;
    return this.add(name,'sphere',{radius:1,widthSegments:low?7:10+q*4,heightSegments:low?4:7+q*3},p,color,surface,rotation,r);
  }
  cylinder(name,p,top,bottom,height,color,surface,rotation,n=10) {
    if(n>=8&&this.map.detail)n+=this.map.detail*4;
    return this.add(name,'cylinder',{radiusTop:top,radiusBottom:bottom,height,radialSegments:n},p,color,surface,rotation);
  }
  rod(name,a,b,r,color,surface,top=r,n=8) {
    return this.cylinder(name,mid(a,b),top,r,vec(a).distanceTo(vec(b)),color,surface,angles(a,b),n);
  }
  custom(name,p,geometry,color,surface,rotation) {
    return this.add(name,'custom',geometry,p,color,surface,rotation);
  }
  shape(name,p,rows,color,surface,rotation,n=12) {
    if(n>=8&&this.map.detail)n+=this.map.detail*4;
    return this.custom(name,p,loft(rows,this.map.era==='ps1'?Math.max(6,Math.round(n*.67)):n),color,surface,rotation);
  }
  emitter(part,color,glow=1,reach=1) {
    if(glow>0){
      part.materialType='Basic';
      (this.emitters??=[]).push([this.parts.indexOf(part),{color,glow,reach}]);
    }
    return part;
  }
  build([x,y,z]=[0,0,0],yaw=0,scale=1) {
    const obj=buildPieceGroups({name:this.name,pieces:this.parts},{createMaterial:this.map.createMaterial});
    obj.name=this.name;obj.position.set(x,y,z);obj.rotation.y=yaw*rad;obj.scale.setScalar(scale);
    for(const [i,source] of this.emitters??[]) {
      const mesh=obj.children[i]?.children[0];
      if(mesh)emissions.set(mesh,source);
    }
    for(const [i,map] of this.skins) {
      if(!map)continue;
      const m=obj.children[i].children[0];
      m.material.map=m.userData.texture=map;
      m.userData.textureEnabled=true;
      this.map.remember?.(m,map);
      m.material.needsUpdate=true;
    }
    return obj;
  }
}
