import { gameRelief } from '../shared/game-relief.js';
import { printPixels } from './print-art.js';
import { printFor } from './print-map.js';

// One UV set for the engine. Color and emission use sRGB, the two detail
// maps are linear. Shared plates are copied only once. Even dimensions
// leave an exact half-resolution footprint for normal and ORM.
const border = 6;
const even = n => 2 * Math.max(2, Math.round(n / 2));
const bound = (x, n) => Math.max(0, Math.min(n - 1, x));

function layout(cards, maxSize) {
  const sheets = [...cards.values()].sort((a,b) =>
    b.print.image.height - a.print.image.height || b.print.image.width - a.print.image.width);
  // Minimum tiles (4 px + two gutters) fit all 240 allowed pieces
  // even in the smallest distant atlas. Keep the loop bounded as well.
  for (let scale=1; scale>1/1024; scale*=.91) {
    for (let size=256; size<=maxSize; size*=2) {
      let x=0, y=0, height=0;
      for (const card of sheets) {
        const { image } = card.print;
        const w=even(image.width*scale), h=even(image.height*scale);
        if (x + w + 2*border > size) {
          x=0; y=height;
        }
        card.x=x+border;
        card.y=y+border;
        card.w=w;
        card.h=h;
        x+=w+2*border;
        height=Math.max(height,y+h+2*border);
        if (height>size || x>size) break;
      }
      if (height<=size && x<=size) return size;
    }
  }
  throw new Error('Atlas capacity exceeded');
}

function blitColor(source, card, output, size) {
  const {w,h,x,y,print:{image:{width,height}}}=card;
  for(let j=-border;j<h+border;j++) {
    const v=bound((bound(j,h)+.5)*height/h-.5,height);
    const y0=Math.floor(v),y1=Math.min(height-1,y0+1),t=v-y0;
    for(let i=-border;i<w+border;i++) {
      const u=bound((bound(i,w)+.5)*width/w-.5,width);
      const x0=Math.floor(u),x1=Math.min(width-1,x0+1),s=u-x0;
      const to=((j+y)*size+i+x)*4;
      for(let k=0;k<3;k++){
        const a=source[(y0*width+x0)*4+k], b=source[(y0*width+x1)*4+k];
        const c=source[(y1*width+x0)*4+k], d=source[(y1*width+x1)*4+k];
        output[to+k]=Math.round((a+(b-a)*s)*(1-t)+(c+(d-c)*s)*t);
      }
    }
  }
}

function blitSurface(card, maps, packed, normals, size) {
  const {roughness,metalness,normalScale}=card.print.surface;
  const w=card.w/2,h=card.h/2,pad=border/2;
  for(let y=-pad;y<h+pad;y++) for(let x=-pad;x<w+pad;x++) {
    const dest=4*((card.y/2+y)*size+card.x/2+x);
    // Flat surfaces still need the same material factors as the editable
    // file. Unused maps are neutral rather than rough black metal.
    if (!maps) {
      packed[dest]=255;
      packed[dest+1]=Math.round(roughness*255);
      packed[dest+2]=Math.round(metalness*255);
      if (normals) {
        normals[dest]=normals[dest+1]=128;
        normals[dest+2]=255;
      }
      continue;
    }
    const u=Math.floor((bound(x,w)+.5)*maps.width/w);
    const v=Math.floor((bound(y,h)+.5)*maps.height/h);
    const src=4*(u+v*maps.width);
    packed[dest]=maps.orm[src];
    packed[dest+1]=Math.round(maps.orm[src+1]*roughness);
    packed[dest+2]=Math.round(maps.orm[src+2]*metalness);
    const dx=(maps.normal[src]-127.5)*normalScale;
    const dy=(maps.normal[src+1]-127.5)*normalScale;
    const dz=maps.normal[src+2]-127.5;
    const gain=127.5/Math.hypot(dx,dy,dz);
    normals[dest]=Math.round(127.5+dx*gain);
    normals[dest+1]=Math.round(127.5+dy*gain);
    normals[dest+2]=Math.round(127.5+dz*gain);
  }
}

export function gameAtlas(writer, group, texture, maxSize = 2048) {
  const cards = new Map(), tiles = new Map();
  let emit=0, bump=false;
  for (const pivot of group.children) {
    const print=printFor(pivot.children[0]);
    if(!cards.has(print.id))cards.set(print.id,{print});
    emit=Math.max(emit,print.surface.emission);
    if(print.surface.normalScale)bump=true;
  }
  const size=layout(cards, maxSize);
  const albedo=new Uint8Array(size*size*4);
  const emissive=emit ? new Uint8Array(albedo.length) : null;
  const packed=new Uint8Array(size*size);
  const normals=bump ? new Uint8Array(packed.length) : null;
  for(const card of cards.values()) {
    const { image,surface:{kind,normalScale,decorated,emission} }=card.print;
    const data=printPixels(image);
    blitColor(data,card,albedo,size);
    if(emission)blitColor(data,card,emissive,size);
    let maps;
    if(normalScale) {
      if(decorated) maps=gameRelief(kind,{width:image.width,height:image.height,data});
      else {
        if(!tiles.has(kind))tiles.set(kind,gameRelief(kind));
        maps=tiles.get(kind);
      }
    }
    blitSurface(card,maps,packed,normals,size/2);
  }
  const full={width:size,height:size,filter:'linear'};
  const half={width:size/2,height:size/2,filter:'linear'};
  const baseColorTexture=texture(writer,full,albedo);
  const metallicRoughnessTexture=texture(writer,half,packed);
  writer.doc.materials.push({
    name:'Retrovisor game atlas',
    pbrMetallicRoughness:{baseColorTexture,metallicRoughnessTexture},
    occlusionTexture:metallicRoughnessTexture,
    ...(normals ? {normalTexture:texture(writer,half,normals,true)} : {}),
    ...(emissive ? {emissiveFactor:[emit,emit,emit],emissiveTexture:texture(writer,full,emissive)} : {}),
  });
  return {size, cards, bump};
}
