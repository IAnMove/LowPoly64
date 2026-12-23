// Planar charts, one shelf-packed atlas and a bake of the original pieces
// onto the low-poly surface. Everything runs on the CPU.
import { faceVector, dot, unit } from './skin-mesh.js';

// hint gives a fixed axis to the triangles that must stay in one piece, such
// as those of a face. They are laid out before the rest.
export function charts(tris,density,hint=()=>undefined){
  const n=tris.length,normal=tris.map(t=>unit(faceVector(...t.p))),edges=new Map(),link=tris.map(()=>[]);
  tris.forEach((t,i)=>{for(let k=0;k<3;k++){
    const [a,b]=[t.v[k],t.v[(k+1)%3]],key=a<b?a+'_'+b:b+'_'+a,other=edges.get(key);
    if(other===undefined)edges.set(key,i);else{link[i].push(other);link[other].push(i);}
  }});
  const area=tris.map(t=>Math.hypot(...faceVector(...t.p))),seen=Array(n).fill(false),list=[],step=Math.sqrt(area.reduce((a,b)=>a+b,0)/2)/260;
  const held=tris.map(hint),order=[...area.keys()].sort((a,b)=>!held[a]-!held[b]||area[b]-area[a]);
  for(const seed of order){
    if(seen[seed])continue;
    const axis=held[seed]&&dot(normal[seed],held[seed])>.3?held[seed]:normal[seed],least=axis===held[seed]?.3:.55,ids=[],queue=[];
    // Keep world up as texture up whenever the chart faces sideways.
    const up=Math.abs(axis[1])<.9?[0,1,0]:[0,0,-1];
    const u=unit([up[1]*axis[2]-up[2]*axis[1],up[2]*axis[0]-up[0]*axis[2],up[0]*axis[1]-up[1]*axis[0]]);
    const v=[axis[1]*u[2]-axis[2]*u[1],axis[2]*u[0]-axis[0]*u[2],axis[0]*u[1]-axis[1]*u[0]];
    // An arm in front of the hip faces the same way. Its triangles start a
    // chart of their own, or both would be painted on the same texels.
    const depth=new Map(),room=f=>{
      const q=tris[f].p.map(p=>[dot(p,u)/step,dot(p,v)/step,dot(p,axis)]),[a,b,c]=q,turn=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]),cells=[];
      for(let y=Math.floor(Math.min(a[1],b[1],c[1]));y<=Math.max(a[1],b[1],c[1]);y++)for(let x=Math.floor(Math.min(a[0],b[0],c[0]));x<=Math.max(a[0],b[0],c[0]);x++){
        const s=((b[0]-x)*(c[1]-y)-(b[1]-y)*(c[0]-x))/turn,t=((c[0]-x)*(a[1]-y)-(c[1]-y)*(a[0]-x))/turn;
        if(!(s>=0&&t>=0&&s+t<=1))continue;
        const key=x+'_'+y,z=a[2]*s+b[2]*t+c[2]*(1-s-t),other=depth.get(key);
        // Neighbours only share the points of their common edge.
        if(other!==undefined&&Math.abs(other-z)>.4*step)return false;
        cells.push([key,z]);
      }
      // A triangle smaller than a cell still has a middle.
      if(!cells.length){
        const [x,y,z]=[0,1,2].map(k=>(a[k]+b[k]+c[k])/3),key=Math.round(x)+'_'+Math.round(y),other=depth.get(key);
        if(other!==undefined&&Math.abs(other-z)>2.5*step)return false;
        cells.push([key,z]);
      }
      for(const [key,z] of cells)depth.set(key,z);
      seen[f]=true;ids.push(f);queue.push(f);
      return true;
    };
    room(seed);
    while(queue.length)for(const f of link[queue.shift()])
      if(!seen[f]&&dot(normal[f],axis)>least&&tris[f].group===tris[seed].group&&(least===.55||held[f]===axis))room(f);
    const scale=Math.max(...ids.map(f=>density(tris[f])));
    const uv=ids.map(f=>tris[f].p.map(p=>[dot(p,u)*scale,dot(p,v)*scale]));
    const lo=[0,1].map(a=>Math.min(...uv.flat().map(p=>p[a]))),hi=[0,1].map(a=>Math.max(...uv.flat().map(p=>p[a])));
    // texel is the side of one texel in metres, once the pack scale is known.
    for(const f of ids){tris[f].u=u;tris[f].texel=1/scale;}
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
export function shade(color,p,n,{lo,height,amount}){
  const sun=Math.max(0,dot(n,key)),sky=n[1]*.5+.5,rise=Math.min(1,(p[1]-lo)/(height*.7));
  const light=(.42+.3*sky+.42*sun)*(.82+.18*rise),mix=Math.max(0,Math.min(1,light));
  const tint=[.86+.18*mix,.9+.11*mix,1.08-.1*mix];
  return color.map((c,a)=>c*(1+amount*(light*1.26*tint[a]-1)));
}
// Paints the atlas. texel(triangle,weights,out) fills three numbers of colour
// and, with nine channels, a tangent normal and occlusion, roughness and metal.
// samples per side smooth the drawing before it is reduced to few colours.
export function bake(tris,list,{scale,at},size,texel,{bits=8,channels=3,samples=1}={}){
  const S=size*samples,wide=new Float32Array(S*S*channels),filled=new Uint8Array(S*S),out=new Float64Array(channels),w3=[0,0,0];
  for(const c of list){
    const [ox,oy]=at.get(c);
    c.ids.forEach((f,j)=>{
      const uv=c.uv[j].map(p=>[ox+p[0]*scale,oy+p[1]*scale]);
      tris[f].uv=uv.map(p=>[p[0]/size,1-p[1]/size]);
      const [a,b,d]=uv.map(p=>[p[0]*samples,p[1]*samples]),area=(b[0]-a[0])*(d[1]-a[1])-(b[1]-a[1])*(d[0]-a[0]);
      if(Math.abs(area)<1e-9)return;
      const slack=-1.6/Math.sqrt(Math.abs(area))-.05;
      // Texels whose centre lies just outside belong to the padding.
      for(let y=Math.floor(Math.min(a[1],b[1],d[1])-1);y<=Math.max(a[1],b[1],d[1])+1;y++)
        for(let x=Math.floor(Math.min(a[0],b[0],d[0])-1);x<=Math.max(a[0],b[0],d[0])+1;x++){
          if(x<0||y<0||x>=S||y>=S)continue;
          const px=x+.5,py=y+.5,q=y*S+x;
          if(filled[q]===2)continue;
          let v=((b[0]-px)*(d[1]-py)-(b[1]-py)*(d[0]-px))/area,w=((d[0]-px)*(a[1]-py)-(d[1]-py)*(a[0]-px))/area,u=1-v-w;
          const inside=v>=0&&w>=0&&u>=0;
          if(!inside&&(filled[q]||Math.min(u,v,w)<slack))continue;
          if(!inside){v=Math.max(0,v);w=Math.max(0,w);u=Math.max(0,u);const s=u+v+w;v/=s;w/=s;u/=s;}
          w3[0]=v;w3[1]=w;w3[2]=u;
          texel(tris[f],w3,out);filled[q]=inside?2:1;
          for(let k=0;k<channels;k++)wide[q*channels+k]=out[k];
        }
    });
  }
  const total=size*size,full=new Uint8Array(total),mean=new Float32Array(total*channels);
  for(let y=0,q=0;y<size;y++)for(let x=0;x<size;x++,q++){
    let sum=0;
    for(let j=0;j<samples;j++)for(let i=0;i<samples;i++){
      const r=(y*samples+j)*S+x*samples+i,k=filled[r]===2?1:filled[r]*.01;
      if(!k)continue;
      sum+=k;for(let c=0;c<channels;c++)mean[q*channels+c]+=wide[r*channels+c]*k;
    }
    if(sum){full[q]=1;for(let c=0;c<channels;c++)mean[q*channels+c]/=sum;}
  }
  // Bleed colour into empty texels. A sliver can miss every texel centre.
  for(let pass=0;pass<4;pass++){
    const next=full.slice();
    for(let q=0;q<total;q++)if(!full[q]){
      const x=q%size,from=[x>0&&q-1,x<size-1&&q+1,q-size,q+size].find(n=>n!==false&&n>=0&&n<total&&full[n]);
      if(from===undefined)continue;
      mean.copyWithin(q*channels,from*channels,(from+1)*channels);next[q]=1;
    }
    full.set(next);
  }
  const maps=Array.from({length:channels/3},()=>new Uint8Array(total*3)),levels=(1<<bits)-1;
  for(let y=0,q=0;y<size;y++)for(let x=0;x<size;x++,q++){
    const target=((size-1-y)*size+x)*3;
    for(let k=0;k<channels;k++){
      const v=mean[q*channels+k],map=k/3|0;
      const n=map===0?(bits<8?Math.round(v/255*levels+bayer[(y&3)*4+(x&3)]*.55)/levels*255:v):map===1?full[q]?127.5+127.5*v:k===5?255:128:v*255;
      maps[map][target+k%3]=Math.max(0,Math.min(255,Math.round(n)));
    }
  }
  return maps;
}
