// Signed distance fields of the compiled pieces. No name, title or prompt
// affects the result. Only geometry, material and declared supports count.
import { Vector3 } from 'three';
import { printFor } from './print-map.js';
import { printPixels } from './print-art.js';
import { createLimbLoftGeometry } from '../viewport/custom-geometries.js';
import { inkOutline } from './ink-outline.js';
import { markColor } from './front-art.js';
import { blend, drawEye, drawMouth } from './skin-face.js';

const rigidShapes=new Set(['box','bevel','ring','stroke','band','extrude','plate','grille','text','print']);
const rigidSurfaces=new Set(['metal','glass','light','wood','stone','paper','eye']);

// Slices of a loft joined by a curve instead of straight walls. The curve
// never leaves the range of two neighbours, so a flat step stays flat.
function rounded(geometry){
  const {sections,...rest}=geometry.parameters;
  if(sections.length<3)return geometry;
  const keys=['radiusX','radiusZ','offsetX','offsetZ'],tilt=key=>{
    const d=sections.slice(1).map((s,i)=>(s[key]-sections[i][key])/(s.y-sections[i].y||1e-9)),h=sections.slice(1).map((s,i)=>s.y-sections[i].y);
    return sections.map((_,i)=>{
      if(!i||i===d.length)return d[i?i-1:0]*1.35;
      const a=2*h[i]+h[i-1],b=h[i]+2*h[i-1];
      return d[i-1]*d[i]<=0?0:(a+b)/(a/d[i-1]+b/d[i]);
    });
  },slopes=Object.fromEntries(keys.map(k=>[k,tilt(k)])),out=[];
  sections.forEach((s,i)=>{
    const e=sections[i+1];
    if(!e){out.push(s);return;}
    const h=e.y-s.y;
    for(let j=0;j<5;j++){
      const t=j/5,a=2*t**3-3*t*t+1,b=t**3-2*t*t+t,c=3*t*t-2*t**3,d=t**3-t*t;
      const row=Object.fromEntries(keys.map(k=>[k,a*s[k]+b*h*slopes[k][i]+c*e[k]+d*h*slopes[k][i+1]]));
      out.push({y:s.y+t*h,...row,radiusX:Math.max(1e-4,row.radiusX),radiusZ:Math.max(1e-4,row.radiusZ)});
    }
  });
  return createLimbLoftGeometry({...rest,sections:out});
}

export function skinPieces(ctx,round=false) {
  const pieces=[],pixels=new Map();
  for(const {part,children,perCopy} of ctx.rows)children.forEach((pivot,i)=>{
    const mesh=pivot.children[0],print=printFor(mesh),shape=round&&!print&&mesh.geometry.type==='LimbLoftGeometry'?rounded(mesh.geometry):mesh.geometry,{index,attributes:{position,uv}}=shape;
    const count=index?.count??position.count,tris=new Float64Array(count*3),uvs=new Float32Array(count*2);
    const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity],p=new Vector3();
    for(let k=0;k<count;k++){
      const v=index?index.getX(k):k;
      p.fromBufferAttribute(position,v).applyMatrix4(mesh.matrixWorld).toArray(tris,k*3);
      if(uv){uvs[k*2]=uv.getX(v);uvs[k*2+1]=uv.getY(v);}
      for(let a=0;a<3;a++){lo[a]=Math.min(lo[a],tris[k*3+a]);hi[a]=Math.max(hi[a],tris[k*3+a]);}
    }
    // A reflected transform turns a closed solid inside out.
    let volume=signedVolume(tris);
    if(volume<0){
      for(let k=0;k<count;k+=3)for(let a=0;a<3;a++){
        [tris[k*3+3+a],tris[k*3+6+a]]=[tris[k*3+6+a],tris[k*3+3+a]];
        if(a<2)[uvs[k*2+2+a],uvs[k*2+4+a]]=[uvs[k*2+4+a],uvs[k*2+2+a]];
      }
      volume=-volume;
    }
    if(print&&!pixels.has(print.image))pixels.set(print.image,printPixels(print.image));
    pieces.push({
      id:pivot.name,part,copy:Math.floor(i/perCopy),tris,uvs,lo,hi,volume,
      color:mesh.material.color.clone().convertLinearToSRGB().toArray().map(n=>Math.round(n*255)),
      image:print&&{...print.image,data:pixels.get(print.image)},
      local:localFrame(mesh),detail:part.detail,art:part.marks&&markArt(part.marks,mesh),
      soft:!rigidShapes.has(part.shape)&&!rigidSurfaces.has(part.material),
      glow:part.material==='light',
    });
  });
  return pieces;
}
// Marks are written in the box of their piece, from -1 to 1.
function localFrame(mesh){
  const {geometry,matrixWorld}=mesh,scale=new Vector3().setFromMatrixScale(matrixWorld),size=new Vector3(),mid=new Vector3();
  geometry.computeBoundingBox();geometry.boundingBox.getSize(size);geometry.boundingBox.getCenter(mid);
  return {m:matrixWorld.clone().invert().elements.slice(),mid:mid.toArray(),size:size.toArray().map(v=>v||1e-6),reach:size.multiply(scale).toArray().map(v=>v/2)};
}
const ink=hex=>[1,3,5].map(i=>parseInt((hex.length===4?'#'+[...hex.slice(1)].map(c=>c+c).join(''):hex).slice(i,i+2),16));
function markArt(marks,mesh){
  const {geometry}=mesh,{size,mid,reach}=localFrame(mesh),box={x:size[0],y:size[1],z:size[2]};
  const outline=marks.some(m=>m.op==='border')?inkOutline(geometry,new Vector3(...mid),box,mesh.getWorldScale(new Vector3()),112,{pixels:4e6}):undefined;
  const flat=marks.filter(m=>m.op!=='eyes'&&m.op!=='mouth'),drawn=flat.length&&markColor(flat,outline);
  const live=marks.filter(m=>m.op==='eyes'||m.op==='mouth').map(({op,color,points:p})=>{
    const paint=ink(color);
    if(op==='eyes'){
      const [spread,v,w,h,tilt=0]=p,half=Math.min(w*reach[0],h*reach[1])/2;
      const style={white:[255,248,233],iris:paint,line:[40,28,50],brow:[40,28,50],mood:'calm',aspect:w*reach[0]/(h*reach[1])};
      return (x,y,out,texel)=>{const u=(Math.abs(x)-spread)*2/w;if(Math.abs(u)<1.6)drawEye(out,u,(y-v)*2/h-u*tilt*.46,Math.sign(x)||1,{...style,soft:Math.max(.02,.3*texel/half)});};
    }
    const [v,w,bend,open=0]=p,half=w*reach[0]/2,k=reach[1]/half;
    return (x,y,out,texel)=>drawMouth(out,x*2/w,(y-v-.35*bend)*k,{color:paint,bend:bend*k,open:open*k,soft:Math.max(.02,.3*texel/half)});
  });
  return (x,y,out,texel)=>{
    for(const draw of live)draw(x,y,out,texel);
    const c=drawn&&drawn(x,y);
    if(c)blend(out,c,1);
  };
}
function signedVolume(t){
  let v=0;
  for(let i=0;i<t.length;i+=9)
    v+=t[i]*(t[i+4]*t[i+8]-t[i+5]*t[i+7])-t[i+1]*(t[i+3]*t[i+8]-t[i+5]*t[i+6])+t[i+2]*(t[i+3]*t[i+7]-t[i+4]*t[i+6]);
  return v/6;
}

// Exact distance to a triangle, squared (Ericson, Real-Time Collision Detection).
export function nearestOnTriangle(t,i,x,y,z){
  const ax=t[i],ay=t[i+1],az=t[i+2];
  const bx=t[i+3]-ax,by=t[i+4]-ay,bz=t[i+5]-az,cx=t[i+6]-ax,cy=t[i+7]-ay,cz=t[i+8]-az;
  const px=x-ax,py=y-ay,pz=z-az;
  const d1=bx*px+by*py+bz*pz,d2=cx*px+cy*py+cz*pz;
  let u=0,v=0;
  if(!(d1<=0&&d2<=0)){
    const bb=bx*bx+by*by+bz*bz,bc=bx*cx+by*cy+bz*cz,cc=cx*cx+cy*cy+cz*cz;
    const d3=d1-bb,d4=d2-bc,d5=d1-bc,d6=d2-cc;
    if(d3>=0&&d4<=d3)u=1;
    else if(d6>=0&&d5<=d6)v=1;
    else{
      const vc=d1*d4-d3*d2,vb=d5*d2-d1*d6,va=d3*d6-d5*d4;
      if(vc<=0&&d1>=0&&d3<=0)u=d1/(d1-d3);
      else if(vb<=0&&d2>=0&&d6<=0)v=d2/(d2-d6);
      else if(va<=0&&d4-d3>=0&&d5-d6>=0){v=(d4-d3)/((d4-d3)+(d5-d6));u=1-v;}
      else{const s=va+vb+vc;if(s){u=vb/s;v=vc/s;}}
    }
  }
  const dx=px-bx*u-cx*v,dy=py-by*u-cy*v,dz=pz-bz*u-cz*v;
  hit[0]=u;hit[1]=v;
  return dx*dx+dy*dy+dz*dz;
}
// Barycentric u and v of the last point found. Avoids one array per test.
export const hit=[0,0];
// Signed distance of a closed solid on the cells around its box. The nearest
// triangle spreads from the surface outwards, so the cost follows the volume
// and not the number of triangles. The sign counts crossings along X.
export function signedField(grid,{tris,lo,hi},margin){
  const {size,origin}=grid,{a,b,n}=block(grid,lo,hi,margin),[nx,ny,nz]=n,total=nx*ny*nz;
  const values=new Float32Array(total).fill(Infinity),face=new Int32Array(total).fill(-1),turns=new Int16Array(total);
  const x=i=>origin[0]+(a[0]+i)*size,y=j=>origin[1]+(a[1]+j)*size,z=k=>origin[2]+(a[2]+k)*size;
  const cell=(v,k,up)=>Math.max(0,Math.min(n[k]-1,(up?Math.ceil:Math.floor)((v-origin[k])/size)-a[k]));
  // Rows are nudged off the axes. A ray never runs along an edge.
  const dy=size*1.37e-3,dz=size*2.11e-3;
  for(let t=0;t<tris.length;t+=9){
    const lowest=k=>Math.min(tris[t+k],tris[t+3+k],tris[t+6+k]),highest=k=>Math.max(tris[t+k],tris[t+3+k],tris[t+6+k]);
    const s=[0,1,2].map(k=>cell(lowest(k)-size,k)),e=[0,1,2].map(k=>cell(highest(k)+size,k,true));
    for(let k=s[2];k<=e[2];k++)for(let j=s[1];j<=e[1];j++)for(let i=s[0];i<=e[0];i++){
      const q=i+nx*(j+ny*k),d=nearestOnTriangle(tris,t,x(i),y(j),z(k));
      if(d<values[q]){values[q]=d;face[q]=t;}
    }
    const ax=tris[t],ay=tris[t+1],az=tris[t+2],by=tris[t+4]-ay,bz=tris[t+5]-az,cy=tris[t+7]-ay,cz=tris[t+8]-az,area=by*cz-bz*cy;
    if(Math.abs(area)<1e-14)continue;
    for(let k=s[2];k<=e[2];k++)for(let j=s[1];j<=e[1];j++){
      const py=y(j)+dy-ay,pz=z(k)+dz-az,u=(py*cz-pz*cy)/area,v=(by*pz-bz*py)/area;
      if(u<0||v<0||u+v>1)continue;
      const at=ax+(tris[t+3]-ax)*u+(tris[t+6]-ax)*v,first=Math.ceil((at-origin[0])/size)-a[0];
      if(first<nx)turns[Math.max(0,first)+nx*(j+ny*k)]+=area>0?-1:1;
    }
  }
  const look=(q,from,i,j,k)=>{
    const t=face[from];
    if(t<0||t===face[q])return;
    const d=nearestOnTriangle(tris,t,x(i),y(j),z(k));
    if(d<values[q]){values[q]=d;face[q]=t;}
  };
  for(let pass=0;pass<2;pass++){
    for(let k=0,q=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++,q++){
      if(i)look(q,q-1,i,j,k);
      if(j)look(q,q-nx,i,j,k);
      if(k)look(q,q-nx*ny,i,j,k);
    }
    for(let k=nz-1,q=total-1;k>=0;k--)for(let j=ny-1;j>=0;j--)for(let i=nx-1;i>=0;i--,q--){
      if(i<nx-1)look(q,q+1,i,j,k);
      if(j<ny-1)look(q,q+nx,i,j,k);
      if(k<nz-1)look(q,q+nx*ny,i,j,k);
    }
  }
  for(let k=0,q=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0,turn=0;i<nx;i++,q++){
    turn+=turns[q];
    values[q]=Math.sqrt(values[q])*(turn?-1:1);
  }
  return {a,b,n,values};
}
export function capsule([ax,ay,az],[bx,by,bz],ra,rb){
  const x=bx-ax,y=by-ay,z=bz-az,l=x*x+y*y+z*z||1;
  return (px,py,pz)=>{
    const t=Math.max(0,Math.min(1,((px-ax)*x+(py-ay)*y+(pz-az)*z)/l));
    return Math.hypot(px-ax-x*t,py-ay-y*t,pz-az-z*t)-(ra+(rb-ra)*t);
  };
}

export function fieldGrid(pieces,resolution){
  const lo=[0,1,2].map(a=>Math.min(...pieces.map(p=>p.lo[a]))),hi=[0,1,2].map(a=>Math.max(...pieces.map(p=>p.hi[a])));
  const size=Math.max(...hi.map((h,a)=>h-lo[a]))/resolution;
  const origin=lo.map(v=>v-4*size),dims=hi.map((h,a)=>Math.ceil((h-lo[a])/size)+9);
  const [nx,ny,nz]=dims;
  return {size,origin,dims,nx,ny,nz,length:nx*ny*nz,index:(i,j,k)=>i+nx*(j+ny*k)};
}
function block({size,origin,dims},lo,hi,margin){
  const a=lo.map((v,k)=>Math.max(0,Math.floor((v-margin-origin[k])/size)));
  const b=hi.map((v,k)=>Math.min(dims[k]-1,Math.ceil((v+margin-origin[k])/size)));
  return {a,b,n:b.map((v,k)=>v-a[k]+1)};
}
// Samples a formula only in the neighbourhood of its box.
export function sample(grid,lo,hi,margin,distance){
  const {size,origin}=grid,{a,b,n}=block(grid,lo,hi,margin),values=new Float32Array(n[0]*n[1]*n[2]);
  let q=0;
  for(let k=a[2];k<=b[2];k++)for(let j=a[1];j<=b[1];j++)for(let i=a[0];i<=b[0];i++)
    values[q++]=distance(origin[0]+i*size,origin[1]+j*size,origin[2]+k*size);
  return {a,b,n,values};
}
export function eachCell(grid,{a,b,values},fn){
  let q=0;
  for(let k=a[2];k<=b[2];k++)for(let j=a[1];j<=b[1];j++){
    let c=grid.index(a[0],j,k);
    for(let i=a[0];i<=b[0];i++)fn(c++,values[q++]);
  }
}
export const smin=(a,b,k)=>{
  if(a>=1e8||b>=1e8||Math.abs(a-b)>=k)return Math.min(a,b);
  const h=(k-Math.abs(a-b))/k;
  return Math.min(a,b)-h*h*k/4;
};
// Trilinear value of a field, and its gradient in slope when it is given.
export function lookup({origin,size,dims},field,x,y,z,slope){
  return trilinear(field,(x-origin[0])/size,(y-origin[1])/size,(z-origin[2])/size,dims[0],dims[1],dims[2],size,slope);
}
// Distance to one piece from the cells stored around it.
export function near({origin,size},{a,n,values},x,y,z){
  const i=(x-origin[0])/size-a[0],j=(y-origin[1])/size-a[1],k=(z-origin[2])/size-a[2];
  return i<0||j<0||k<0||i>n[0]-1||j>n[1]-1||k>n[2]-1?Infinity:trilinear(values,i,j,k,n[0],n[1],n[2],size);
}
function trilinear(f,x,y,z,nx,ny,nz,size,slope){
  x=Math.max(0,Math.min(nx-1.001,x));y=Math.max(0,Math.min(ny-1.001,y));z=Math.max(0,Math.min(nz-1.001,z));
  const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),u=x-i,v=y-j,w=z-k,q=i+nx*(j+ny*k),r=q+nx*ny;
  const a=f[q],b=f[q+1],c=f[q+nx],d=f[q+nx+1],e=f[r],g=f[r+1],h=f[r+nx],l=f[r+nx+1];
  const ab=a+(b-a)*u,cd=c+(d-c)*u,eg=e+(g-e)*u,hl=h+(l-h)*u,lo=ab+(cd-ab)*v,hi=eg+(hl-eg)*v;
  if(slope){
    slope[0]=(((b-a)*(1-v)+(d-c)*v)*(1-w)+((g-e)*(1-v)+(l-h)*v)*w)/size;
    slope[1]=((cd-ab)*(1-w)+(hl-eg)*w)/size;slope[2]=(hi-lo)/size;
  }
  return lo+(hi-lo)*w;
}
