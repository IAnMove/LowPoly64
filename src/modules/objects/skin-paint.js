// Two orthographic pictures, front and back. The same framing is used to
// draw the guide and to project a painted version back onto the skin.
import { lookup } from './skin-field.js';

export function sheetFrame({base,kept,painted}){
  const all=[...base,...kept,...painted];
  const lo=[0,1].map(a=>Math.min(...all.map(p=>p.lo[a]))),hi=[0,1].map(a=>Math.max(...all.map(p=>p.hi[a])));
  return {side:Math.max(...hi.map((v,a)=>v-lo[a]))*1.08,x:(lo[0]+hi[0])/2,y:(lo[1]+hi[1])/2};
}

export function paintProbe(images,state){
  const {grid,all,span}=state,{side,x,y}=sheetFrame(state);
  return (p,n)=>{
    const face=n[2]>.22?'front':n[2]<-.22?'back':undefined,image=images[face];
    if(!image)return;
    // A hand in front of the chest hides that part of the picture.
    const way=face==='front'?1:-1;
    for(let s=.05*span;s<.7*span;s+=.7*grid.size)if(lookup(grid,all,p[0],p[1],p[2]+way*s)<-.1*grid.size)return;
    const u=.5+way*(p[0]-x)/side,v=.5-(p[1]-y)/side;
    if(u<0||u>=1||v<0||v>=1)return;
    const i=4*(Math.floor(v*image.height)*image.width+Math.floor(u*image.width));
    return image.data[i+3]>200?image.data.subarray(i,i+3):undefined;
  };
}

export function skinSheet(tris,rgb,texture,{side,x,y},size){
  return Object.fromEntries([['front',1],['back',-1]].map(([name,way])=>{
    const data=new Uint8ClampedArray(size*size*4),depth=new Float32Array(size*size).fill(-Infinity);
    for(const t of tris){
      const s=t.p.map(p=>[(.5+way*(p[0]-x)/side)*size,(.5-(p[1]-y)/side)*size,p[2]*way]),[a,b,c]=s;
      const area=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
      if(Math.abs(area)<1e-9)continue;
      for(let j=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1])));j<=Math.min(size-1,Math.max(a[1],b[1],c[1]));j++)
        for(let i=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0])));i<=Math.min(size-1,Math.max(a[0],b[0],c[0]));i++){
          const px=i+.5,py=j+.5,v=((c[0]-px)*(a[1]-py)-(c[1]-py)*(a[0]-px))/area,w=((a[0]-px)*(b[1]-py)-(a[1]-py)*(b[0]-px))/area,u=1-v-w;
          if(u<-1e-6||v<-1e-6||w<-1e-6)continue;
          const z=a[2]*u+b[2]*v+c[2]*w,q=j*size+i;
          if(z<=depth[q])continue;
          depth[q]=z;
          const tx=Math.min(texture-1,Math.floor((t.uv[0][0]*u+t.uv[1][0]*v+t.uv[2][0]*w)*texture)),ty=Math.min(texture-1,Math.floor((t.uv[0][1]*u+t.uv[1][1]*v+t.uv[2][1]*w)*texture));
          data.set(rgb.subarray((ty*texture+tx)*3,(ty*texture+tx)*3+3),q*4);data[q*4+3]=255;
        }
    }
    return [name,{width:size,height:size,data}];
  }));
}
