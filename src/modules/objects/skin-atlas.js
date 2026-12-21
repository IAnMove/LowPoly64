// Planar charts, one shelf-packed atlas and a bake of the original pieces
// onto the low-poly surface. Everything runs on the CPU.
import { faceVector, dot, unit } from './skin-mesh.js';
import { lookup } from './skin-field.js';

export function charts(tris,density){
  const n=tris.length,normal=tris.map(t=>unit(faceVector(...t.p))),edges=new Map(),link=tris.map(()=>[]);
  tris.forEach((t,i)=>{for(let k=0;k<3;k++){
    const [a,b]=[t.v[k],t.v[(k+1)%3]],key=a<b?a+'_'+b:b+'_'+a,other=edges.get(key);
    if(other===undefined)edges.set(key,i);else{link[i].push(other);link[other].push(i);}
  }});
  const area=tris.map(t=>Math.hypot(...faceVector(...t.p))),seen=Array(n).fill(false),list=[];
  for(const seed of [...area.keys()].sort((a,b)=>area[b]-area[a])){
    if(seen[seed])continue;
    const axis=normal[seed],ids=[seed],queue=[seed];seen[seed]=true;
    while(queue.length)for(const f of link[queue.shift()])
      if(!seen[f]&&dot(normal[f],axis)>.55&&tris[f].group===tris[seed].group){seen[f]=true;ids.push(f);queue.push(f);}
    // Keep world up as texture up whenever the chart faces sideways.
    const up=Math.abs(axis[1])<.9?[0,1,0]:[0,0,-1];
    const u=unit([up[1]*axis[2]-up[2]*axis[1],up[2]*axis[0]-up[0]*axis[2],up[0]*axis[1]-up[1]*axis[0]]);
    const v=[axis[1]*u[2]-axis[2]*u[1],axis[2]*u[0]-axis[0]*u[2],axis[0]*u[1]-axis[1]*u[0]];
    const scale=Math.max(...ids.map(f=>density(tris[f])));
    const uv=ids.map(f=>tris[f].p.map(p=>[dot(p,u)*scale,dot(p,v)*scale]));
    const lo=[0,1].map(a=>Math.min(...uv.flat().map(p=>p[a]))),hi=[0,1].map(a=>Math.max(...uv.flat().map(p=>p[a])));
    list.push({ids,uv:uv.map(t=>t.map(p=>[p[0]-lo[0],p[1]-lo[1]])),w:hi[0]-lo[0],h:hi[1]-lo[1]});
  }
  return list;
}
export function pack(list,size){
  const order=[...list].sort((a,b)=>b.h-a.h);
  const attempt=scale=>{
    let x=0,y=0,row=0;const at=new Map();
    for(const c of order){
      const w=Math.ceil(c.w*scale)+3,h=Math.ceil(c.h*scale)+3;
      if(w>size)return;
      if(x+w>size){x=0;y+=row;row=0;}
      if(y+h>size)return;
      at.set(c,[x+1.5,y+1.5]);x+=w;row=Math.max(row,h);
    }
    return at;
  };
  let lo=0,hi=size*4,at;
  for(let i=0;i<30;i++){const m=(lo+hi)/2,r=attempt(m);if(r){lo=m;at=r;}else hi=m;}
  if(!at)throw Error('El atlas no admite tantas piezas.');
  return {scale:lo,at};
}

function rayTriangle(t,i,o,d){
  const ax=t[i],ay=t[i+1],az=t[i+2],bx=t[i+3]-ax,by=t[i+4]-ay,bz=t[i+5]-az,cx=t[i+6]-ax,cy=t[i+7]-ay,cz=t[i+8]-az;
  const px=d[1]*cz-d[2]*cy,py=d[2]*cx-d[0]*cz,pz=d[0]*cy-d[1]*cx,det=bx*px+by*py+bz*pz;
  if(det<1e-12)return;
  const sx=o[0]-ax,sy=o[1]-ay,sz=o[2]-az,u=(sx*px+sy*py+sz*pz)/det;
  if(u<0||u>1)return;
  const qx=sy*bz-sz*by,qy=sz*bx-sx*bz,qz=sx*by-sy*bx,v=(d[0]*qx+d[1]*qy+d[2]*qz)/det;
  if(v<0||u+v>1)return;
  return [(cx*qx+cy*qy+cz*qz)/det,u,v];
}
export function pieceColor(piece,i,u,v){
  if(!piece.image)return piece.color;
  const {uvs,image}=piece,k=i/9*6,w=1-u-v;
  const x=Math.min(image.width-1,Math.max(0,Math.floor((uvs[k]*w+uvs[k+2]*u+uvs[k+4]*v)*image.width)));
  const y=Math.min(image.height-1,Math.max(0,Math.floor((uvs[k+1]*w+uvs[k+3]*u+uvs[k+5]*v)*image.height)));
  return image.data.subarray((y*image.width+x)*4,(y*image.width+x)*4+3);
}
// First original surface met by a ray cast from outside the skin.
export function project(pieces,point,normal,reach){
  const o=point.map((p,a)=>p+normal[a]*reach),d=normal.map(n=>-n);let best;
  const end=point.map((p,a)=>p-normal[a]*reach);
  const lo=o.map((v,a)=>Math.min(v,end[a])),hi=o.map((v,a)=>Math.max(v,end[a]));
  for(const piece of pieces){
    if(piece.lo.some((v,a)=>v>hi[a])||piece.hi.some((v,a)=>v<lo[a]))continue;
    for(let i=0;i<piece.tris.length;i+=9){
      const h=rayTriangle(piece.tris,i,o,d);
      if(h&&h[0]>=0&&h[0]<=2*reach&&(!best||h[0]<best.t))best={t:h[0],piece,i,u:h[1],v:h[2]};
    }
  }
  return best;
}

const bayer=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5].map(v=>(v+.5)/16-.5);
const key=unit([.45,.75,.55]);
// Painted light. Cool shadows and warm tops, the way period artists did it
// by hand. The amount is modest, so the model still reacts to scene lights.
export function shade(color,p,n,{grid,field,lo,height,amount,open:flat}){
  let open=1;
  if(!flat)for(const [s,w] of [[.012,.3],[.03,.3],[.065,.25],[.11,.15]]){
    const d=s*height,f=lookup(grid,field,...p.map((v,a)=>v+n[a]*d));
    open-=w*Math.max(0,Math.min(1,1-f/d));
  }
  const sun=Math.max(0,dot(n,key)),sky=n[1]*.5+.5,rise=Math.min(1,(p[1]-lo)/(height*.7));
  const light=(.42+.3*sky+.42*sun)*(.45+.55*open)*(.82+.18*rise),mix=Math.max(0,Math.min(1,light));
  const tint=[.86+.18*mix,.9+.11*mix,1.08-.1*mix];
  return color.map((c,a)=>c*(1+amount*(light*1.26*tint[a]-1)));
}
export function bake(tris,list,{scale,at},size,texel,bits){
  const rgb=new Uint8Array(size*size*3),filled=new Uint8Array(size*size);
  for(const c of list){
    const [ox,oy]=at.get(c);
    c.ids.forEach((f,j)=>{
      const uv=c.uv[j].map(p=>[ox+p[0]*scale,oy+p[1]*scale]);
      tris[f].uv=uv.map(p=>[p[0]/size,1-p[1]/size]);
      const [a,b,d]=uv,area=(b[0]-a[0])*(d[1]-a[1])-(b[1]-a[1])*(d[0]-a[0]);
      if(Math.abs(area)<1e-9)return;
      // Texels whose centre lies just outside belong to the padding.
      for(let y=Math.floor(Math.min(a[1],b[1],d[1])-1);y<=Math.max(a[1],b[1],d[1])+1;y++)
        for(let x=Math.floor(Math.min(a[0],b[0],d[0])-1);x<=Math.max(a[0],b[0],d[0])+1;x++){
          if(x<0||y<0||x>=size||y>=size)continue;
          const px=x+.5,py=y+.5;
          let v=((b[0]-px)*(d[1]-py)-(b[1]-py)*(d[0]-px))/area,w=((d[0]-px)*(a[1]-py)-(d[1]-py)*(a[0]-px))/area,u=1-v-w;
          const inside=v>=0&&w>=0&&u>=0,q=y*size+x;
          if(filled[q]===2||(!inside&&filled[q]))continue;
          if(!inside){
            if(Math.min(u,v,w)<-1.6/Math.sqrt(Math.abs(area))-.05)continue;
            v=Math.max(0,v);w=Math.max(0,w);u=Math.max(0,u);const s=u+v+w;v/=s;w/=s;u/=s;
          }
          const color=texel(tris[f],[v,w,u]);filled[q]=inside?2:1;
          const target=((size-1-y)*size+x)*3,levels=(1<<bits)-1;
          for(let k=0;k<3;k++){
            const n=bits<8?Math.round(color[k]/255*levels+bayer[(y&3)*4+(x&3)]*.9)/levels*255:color[k];
            rgb[target+k]=Math.max(0,Math.min(255,Math.round(n)));
          }
        }
    });
  }
  // Bleed colour into empty texels. A sliver can miss every texel centre.
  for(let pass=0;pass<4;pass++){
    const next=filled.slice();
    for(let q=0;q<filled.length;q++)if(!filled[q]){
      const x=q%size,near=[x>0&&q-1,x<size-1&&q+1,q-size,q+size].find(n=>n!==false&&n>=0&&n<filled.length&&filled[n]);
      if(near===undefined)continue;
      const row=n=>((size-1-(n/size|0))*size+n%size)*3;
      rgb.copyWithin(row(q),row(near),row(near)+3);next[q]=1;
    }
    filled.set(next);
  }
  return rgb;
}
