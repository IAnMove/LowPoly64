// Two orthographic pictures, front and back. The same framing is used to
// draw the guide and to project a painted version back onto the skin.

export function sheetFrame({base,kept,painted}){
  const all=[...base,...kept,...painted];
  const lo=[0,1].map(a=>Math.min(...all.map(p=>p.lo[a]))),hi=[0,1].map(a=>Math.max(...all.map(p=>p.hi[a])));
  return {side:Math.max(...hi.map((v,a)=>v-lo[a]))*1.08,x:(lo[0]+hi[0])/2,y:(lo[1]+hi[1])/2};
}

const depthSize=256;
export function paintProbe(images,state,tris){
  const frame=sheetFrame(state),{side,x,y}=frame,views=skinDepth(tris,frame,depthSize);
  return (p,n)=>{
    const face=n[2]>.22?'front':n[2]<-.22?'back':undefined,image=images[face];
    if(!image)return;
    const way=face==='front'?1:-1,u=.5+way*(p[0]-x)/side,v=.5-(p[1]-y)/side;
    if(u<0||u>=1||v<0||v>=1)return;
    // A hand or a letter in front of the chest hides that part of the
    // picture. Its outline is never sharp, so look one step around it.
    const cx=Math.floor(u*depthSize),cy=Math.floor(v*depthSize),depth=views[face];
    for(let j=Math.max(0,cy-1);j<=Math.min(depthSize-1,cy+1);j++)for(let i=Math.max(0,cx-1);i<=Math.min(depthSize-1,cx+1);i++)
      if(depth[j*depthSize+i]-p[2]*way>.045*side)return;
    const i=4*(Math.floor(v*image.height)*image.width+Math.floor(u*image.width));
    return image.data[i+3]>200?image.data.subarray(i,i+3):undefined;
  };
}

// Calls back for each pixel that a triangle covers in one of the views.
function scan(tris,{side,x,y},size,way,put){
  for(const t of tris){
    const [a,b,c]=t.p.map(p=>[(.5+way*(p[0]-x)/side)*size,(.5-(p[1]-y)/side)*size,p[2]*way]);
    const area=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
    if(Math.abs(area)<1e-9)continue;
    for(let j=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1])));j<=Math.min(size-1,Math.max(a[1],b[1],c[1]));j++)
      for(let i=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0])));i<=Math.min(size-1,Math.max(a[0],b[0],c[0]));i++){
        const px=i+.5,py=j+.5,v=((c[0]-px)*(a[1]-py)-(c[1]-py)*(a[0]-px))/area,w=((a[0]-px)*(b[1]-py)-(a[1]-py)*(b[0]-px))/area,u=1-v-w;
        if(u<-1e-6||v<-1e-6||w<-1e-6)continue;
        put(j*size+i,a[2]*u+b[2]*v+c[2]*w,t,u,v,w);
      }
  }
}
const views=[['front',1],['back',-1]];
const skinDepth=(tris,frame,size)=>Object.fromEntries(views.map(([name,way])=>{
  const depth=new Float32Array(size*size).fill(-Infinity);
  scan(tris,frame,size,way,(q,z)=>{if(z>depth[q])depth[q]=z;});
  return [name,depth];
}));

export function skinSheet(tris,rgb,texture,frame,size){
  return Object.fromEntries(views.map(([name,way])=>{
    const data=new Uint8ClampedArray(size*size*4),depth=new Float32Array(size*size).fill(-Infinity);
    scan(tris,frame,size,way,(q,z,t,u,v,w)=>{
      if(z<=depth[q])return;
      depth[q]=z;
      const at=k=>Math.min(texture-1,Math.floor((t.uv[0][k]*u+t.uv[1][k]*v+t.uv[2][k]*w)*texture)),i=(at(1)*texture+at(0))*3;
      data.set(rgb.subarray(i,i+3),q*4);data[q*4+3]=255;
    });
    return [name,{width:size,height:size,data}];
  }));
}
