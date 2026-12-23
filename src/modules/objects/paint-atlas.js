import { detailPalette, surfaceDetail, detailSampler } from './surface-detail.js';
import { Box3, Vector3 } from 'three';
import { paintSky } from './paint-sky.js';
import { inkLayer } from './front-art.js';
import { inkOutline } from './ink-outline.js';
import { paintTiles, paintUVs } from '../viewport/paint-uv.js';
import { isGameArt } from '../shared/game-art.js';
import { brush, pigment, finePigment, paintClass, characterTraits } from './paint-pigments.js';

const clamp=x=>Math.min(1,Math.max(0,x));
const digits='0123456789abcdef';
const bytes=Array.from({length:256},(_,i)=>i.toString(16).padStart(2,'0'));
const nameSeed=s=>Array.from(s).reduce((n,c)=>Math.imul(n,31)+c.charCodeAt(0)|0,41)&65535;
const roundedTypes=['sphere','lathe','limbLoft','cylinder','cone'];
const worldPoint=(mesh,i)=>new Vector3().fromBufferAttribute(mesh.geometry.attributes.position,i).applyMatrix4(mesh.matrixWorld);

// Approximate short contact shadows with the occupied volume of close
// neighbours. Open rims, loops and thin strokes must not ink their interiors.
// Moving and static parts never cast permanent shadows onto one another.
function occluders(row,all) {
  const close=[];
  for (const other of all) {
    if (row===other || row.drive!==other.drive || other.hollow || other.kind==='light') continue;
    const reach=Math.min(row.span*.16,other.span*.34,Math.sqrt(row.span*other.span)*.12);
    if (!reach) continue;
    const d=row.box.distanceToPoint(other.center);
    if (d>other.span*.94+reach) continue;
    const {size,center}=other;
    const rx=size.x/2, ry=size.y/2, rz=size.z/2;
    if (Math.min(rx,ry,rz)<1e-6) continue;
    const dx=Math.max(0,Math.abs(row.center.x-center.x)-row.size.x/2-rx);
    const dy=Math.max(0,Math.abs(row.center.y-center.y)-row.size.y/2-ry);
    const dz=Math.max(0,Math.abs(row.center.z-center.z)-row.size.z/2-rz);
    if (dx*dx+dy*dy+dz*dz>=reach*reach) continue;
    close.push({center,rx,ry,rz,round:other.rounded,reach,score:d/other.span});
  }
  return close.sort((a,b)=>a.score-b.score).slice(0,12);
}

function contactAt(x,y,z,normal,near) {
  let total=0;
  for (const {center,rx,ry,rz,round,reach} of near) {
    const dx=center.x-x,dy=center.y-y,dz=center.z-z;
    if (Math.abs(dx)>rx+reach || Math.abs(dy)>ry+reach || Math.abs(dz)>rz+reach) continue;
    const h=normal.x*dx+normal.y*dy+normal.z*dz;
    const e=Math.abs(normal.x)*rx+Math.abs(normal.y)*ry+Math.abs(normal.z)*rz;
    if (h<-.14*e) continue;
    const strength=clamp(.24+h/(e*.7));
    let distance;
    if (round) {
      const t=Math.sqrt((dx/rx)**2+(dy/ry)**2+(dz/rz)**2);
      distance=t<=1 ? 0 : (1-1/t)*Math.sqrt(dx*dx+dy*dy+dz*dz);
    } else {
      distance=Math.sqrt(Math.max(0,Math.abs(dx)-rx)**2+Math.max(0,Math.abs(dy)-ry)**2+Math.max(0,Math.abs(dz)-rz)**2);
    }
    const a=clamp(1-distance/reach);
    total=Math.max(total,a*a*(3-2*a)*strength);
  }
  return total;
}

function textureFor(row,near,finish,budget) {
  const {mesh,kind,color,rounded,seed,tile,part}=row;
  const type=mesh.userData.geometryType;
  const native=type==='sphere'||type==='torus';
  const geometry=mesh.geometry;
  if (!native) {
    paintUVs(geometry);
    if (type==='cube') mesh.userData.faceUVs=paintTiles.map(t=>({...t}));
    else mesh.userData.geometryParams.uvLayout='atlas6';
  }
  const {position,uv}=geometry.attributes;
  const index=geometry.index?.array;
  const width=tile*3,height=tile*2;
  const box=geometry.boundingBox ?? new Box3().setFromBufferAttribute(position);
  const mid=box.getCenter(new Vector3()),size=box.getSize(new Vector3());
  const tones=pigment(color,finish,kind,row.explicit);
  const marks=row.piece.marks;
  const border=marks?.some(m=>m.op==='border')?
    inkOutline(geometry,mid,size,mesh.getWorldScale(new Vector3()),tile,budget.outline):undefined;
  // 91 base shades, up to 6 pigments with 16 shades each and at most
  // 56 trim entries fit one indexed8 texture with a spare transparent slot.
  const ramps=marks&&row.explicit&&isGameArt(finish)?{
    palette:finePigment(tones,6),step:6,ink:hex=>pigment(hex,finish,kind,true),
  }:undefined;
  const art=marks && inkLayer(marks,tones,kind==='skin'&&finish!=='plain',border,ramps);
  const fine=isGameArt(finish) && !art;
  const detail=row.piece.detail;
  const ornament=detail && surfaceDetail(detail,rounded || part.shape==='band' && type!=='cube');
  const antialias=!!ornament && isGameArt(finish);
  const steps=fine ? (ornament?8:16) : 1;
  const palette=art?.palette ?? (fine?finePigment(tones,steps):tones);
  const first=palette.length;
  if (detail) palette.push(...detailPalette(detail,color,antialias));
  const shade=finish==='plain' || kind==='plain' ? ()=>7 : brush({
    color,finish,kind,seed,name:row.explicit?'':part.name,rounded,segments:row.piece.assetShape ?? part.shape,
    glint:row.glint,size,explicit:row.explicit,
  });
  const pixels=new Uint8Array(width*height).fill(255);
  const vertices=Array.from({length:position.count},(_,i)=>{
    const p=new Vector3().fromBufferAttribute(position,i).sub(mid);
    return {
      u:uv.getX(i)*width,v:uv.getY(i)*height,
      a:size.x?2*p.x/size.x:0,b:size.y?2*p.y/size.y:0,c:size.z?2*p.z/size.z:0,
      pos:worldPoint(mesh,i),
    };
  });
  const point=k=>vertices[index?index[k]:k];
  const normal=new Vector3(),edge=new Vector3();
  const inv=mesh.parent.quaternion.clone().invert();
  for(let i=0;i<(index?.length ?? position.count);i+=3) {
    const a=point(i),b=point(i+1),c=point(i+2);
    const ux=b.u-a.u,uy=b.v-a.v,vx=c.u-a.u,vy=c.v-a.v;
    const area=ux*vy-vx*uy;
    if(Math.abs(area)<1e-9) continue;
    const x0=Math.max(0,Math.floor(Math.min(a.u,b.u,c.u)));
    const x1=Math.min(width-1,Math.ceil(Math.max(a.u,b.u,c.u)));
    const y0=Math.max(0,Math.floor(Math.min(a.v,b.v,c.v)));
    const y1=Math.min(height-1,Math.ceil(Math.max(a.v,b.v,c.v)));
    const visits=(x1-x0+1)*(y1-y0+1);
    // Keep pathological overlapping custom geometry bounded. The fallback
    // texel below retains the authored hue even when no chart fits.
    if (visits>budget.remaining) break;
    budget.remaining-=visits;
    normal.subVectors(b.pos,a.pos).cross(edge.subVectors(c.pos,a.pos)).normalize();
    const local=normal.clone().applyQuaternion(inv);
    const face=native ? 4 : Math.floor(a.u/tile)+3*Math.floor(a.v/tile);
    const sample=antialias?detailSampler(ornament,a,b,c,area,ux,uy,vx,vy):ornament;
    for(let y=y0;y<=y1;y++) for(let x=x0;x<=x1;x++) {
      const du=x+.5-a.u,dv=y+.5-a.v;
      const t=(du*vy-dv*vx)/area,s=(dv*ux-du*uy)/area,r=1-t-s;
      if (Math.min(r,t,s)<-1e-6) continue;
      const A=a.a*r+b.a*t+c.a*s,B=a.b*r+b.b*t+c.b*s,C=a.c*r+b.c*t+c.c*s;
      const X=a.pos.x*r+b.pos.x*t+c.pos.x*s,Y=a.pos.y*r+b.pos.y*t+c.pos.y*s,Z=a.pos.z*r+b.pos.z*t+c.pos.z*s;
      const contact=near.length ? contactAt(X,Y,Z,normal,near) : 0;
      const ao=budget.sky && kind!=='light'?Math.min(1,.66*contact+.81*budget.sky(X,Y,Z,normal)):contact;
      const smooth=rounded ? .84 : 0;
      const nx=local.x*(1-smooth)+A*smooth,ny=local.y*(1-smooth)+B*smooth,nz=local.z*(1-smooth)+C*smooth;
      const base=shade(A,B,C,nx,ny,nz,face,ao,x,y);
      const level=art?.wide?base:Math.round(base);
      let index=art ? art.pixel(A,B,C,local.z,level) : Math.round(base*steps);
      if (ornament && (!art || index===art.pixel(A,B,C,-1,level))) {
        const trim=sample(A,B,C,face,base);
        if (trim>=0) index=first+trim;
      }
      pixels[y*width+x]=index;
    }
  }
  // Bleed the edge pigment over empty texels so minification and the
  // nearest sample on the last pixel of a sloped chart do not show seams.
  for(let n=0;n<2;n++){
    const prev=pixels.slice();
    for(let y=0;y<height;y++)for(let x=0;x<width;x++) {
      const i=y*width+x;
      if(prev[i]!==255) continue;
      if(x>0 && prev[i-1]!==255)pixels[i]=prev[i-1];
      else if(x+1<width && prev[i+1]!==255)pixels[i]=prev[i+1];
      else if(y>0 && prev[i-width]!==255)pixels[i]=prev[i-width];
      else if(y+1<height && prev[i+width]!==255)pixels[i]=prev[i+width];
    }
  }
  const wide=fine||!!detail||art?.wide;
  const rows=[],codes=wide?bytes:digits;
  const empty=art?.base ?? 7*steps;
  for(let y=0;y<height;y++) {
    let line='';
    for(let x=0;x<width;x++) {
      const i=pixels[y*width+x];
      line+=codes[i===255 ? empty : i];
    }
    rows.push(line);
  }
  return {format:wide?'indexed8':'indexed4',origin:'bottom-left',
    filter:['n64','dreamcast','ps2'].includes(finish)||isGameArt(finish)?'linear':'nearest',colorSpace:'sRGB',
    width,height,palette,rows};
}

export function paintAssembly(group,recipe,definition,register) {
  const {pieces,layout}=definition;
  if ((recipe.finish==='plain' || (!recipe.finish && !pieces.some(p=>p.surfaceHint))) && !pieces.some(p=>p.marks||p.detail)) return;
  const finish=recipe.finish ?? 'psx';
  const explicit=recipe.paintMode==='palette';
  const traits=explicit?undefined:characterTraits(pieces);
  const drives=new Map();
  if (recipe.motion) {
    for(const drive of [recipe.motion,...(recipe.motion.followers??[])]) {
      const {target,...rest}=drive;
      drives.set(target,drive.independent || !drive.pivot?target:JSON.stringify([rest.pivot,rest.pivotFace,
        rest.axis,rest.kind,rest.amount,rest.cycles]));
    }
  }
  let i=0;
  const rows=[];
  layout.forEach((entry,k)=>{
    const part=recipe.parts[k];
    for(let j=0;j<entry.pieces;j++,i++){
      const piece=pieces[i],mesh=group.children[i].children[0];
      const box=new Box3().setFromObject(mesh,true);
      const size=box.getSize(new Vector3()),center=box.getCenter(new Vector3());
      const type=mesh.userData.geometryType;
      const kind=explicit?(piece.surfaceHint??'paint'):paintClass(piece,traits);
      const color='#'+mesh.material.color.getHexString();
      const span=Math.max(size.x,size.y,size.z);
      rows.push({mesh,piece,part,kind,color,span,size,box,center,explicit,drive:drives.get(part.name),
        rounded:roundedTypes.includes(type),hollow:['stroke','band','tube','sweep','solid'].includes(part.shape)||type==='torus',
        seed:nameSeed((explicit?kind:part.name.replace(/[LR]$/,''))+color)});
    }
  });
  const highlights=new Set(rows.filter(r=>r.kind==='light').map(r=>r.part.attach?.to));
  const largest=Math.max(...rows.map(r=>r.span));
  const factor=finish==='dreamcast'?24:finish==='n64'?10:finish==='ps2'?21:15;
  const cap=Math.min(84,Math.floor(Math.sqrt(1000000/(6*rows.length))));
  const modern=isGameArt(finish);
  if (modern) {
    // Reserve room for every screw, then give the largest and marked
    // parts more pixels. Even 240 pieces share a single fixed allowance.
    const maxTile=finish==='ps3'?320:224;
    const total=finish==='ps3'?3200000:1840000;
    for(const row of rows) {
      const area=(row.span/largest)**1.85;
      const decorated=row.piece.marks?.length || row.piece.detail;
      row.weight=decorated ? Math.max(area*1.72,.24) : Math.max(area,.009);
    }
    const unit=(total/6-rows.length*144)/rows.reduce((n,r)=>n+r.weight,0);
    for(const row of rows) row.tile=Math.min(maxTile,Math.floor(Math.sqrt(144+unit*row.weight)));
  }
  const budget={remaining:modern ? 32000000 : 12500000,outline:{pixels:12000000},
    sky:explicit&&!recipe.motion&&finish!=='plain'?paintSky(rows):undefined};
  const maps=new Map();
  for (const row of rows) {
    const {kind,color,piece,mesh}=row;
    if (piece.print || (!piece.marks && !piece.detail && (finish==='plain' || (!modern && kind==='plain') || (!recipe.finish && !piece.surfaceHint)))) continue;
    row.glint=kind==='eye' && highlights.has(row.part.name);
    row.tile??=(piece.marks || piece.detail) ? cap : Math.max(12,Math.min(cap,4*Math.ceil(factor*Math.sqrt(row.span/largest))));
    const image=textureFor(row,occluders(row,rows),finish,budget);
    const key=kind+'|'+image.palette.join('')+'|'+image.rows.join('/');
    if (!maps.has(key)) maps.set(key,{id:'paint-'+kind+'-'+(maps.size+1),color,face:'all',
      pattern:finish+':'+kind,image,finish,kind,...(piece.detail?{decorated:true}:{})});
    register(mesh,maps.get(key),['bevel','sweep','tube','stroke','band','lathe','sphere','ring','hoop','loft'].includes(piece.assetShape ?? row.part.shape));
  }
}
