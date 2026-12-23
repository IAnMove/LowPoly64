// Where a character can stand. Works on world-space triangles alone, so any
// scene is supported and no object needs a hand-made collider.
const step=.42,body=1.45;

export function floorGrid(meshes,{x,z,radius=13,cell=.2}){
  const n=Math.ceil(2*radius/cell),grid={x:x-radius,z:z-radius,cell,nx:n,nz:n};
  const floor=new Float32Array(n*n).fill(NaN),blocked=new Uint8Array(n*n);
  const column=(px,pz)=>{const i=Math.floor((px-grid.x)/cell),k=Math.floor((pz-grid.z)/cell);return i<0||k<0||i>=n||k>=n?-1:k*n+i;};
  const each=fn=>{for(const {tris,solid} of meshes)for(let t=0;t<tris.length;t+=9)fn(tris,t,solid);};
  // The lowest broad surface near the origin is the floor of the scene.
  const flat=(T,t)=>{
    const ux=T[t+3]-T[t],uy=T[t+4]-T[t+1],uz=T[t+5]-T[t+2],vx=T[t+6]-T[t],vy=T[t+7]-T[t+1],vz=T[t+8]-T[t+2];
    const a=uy*vz-uz*vy,b=uz*vx-ux*vz,c=ux*vy-uy*vx,l=Math.hypot(a,b,c);
    return l>1e-9&&Math.abs(b)/l>.72;
  };
  const raise=level=>each((T,t)=>{
    if(!flat(T,t))return;
    const [ax,ay,az,bx,by,bz,cx,cy,cz]=T.subarray(t,t+9),area=(bx-ax)*(cz-az)-(bz-az)*(cx-ax);
    if(Math.abs(area)<1e-9)return;
    const i0=Math.max(0,Math.floor((Math.min(ax,bx,cx)-grid.x)/cell)),i1=Math.min(n-1,Math.floor((Math.max(ax,bx,cx)-grid.x)/cell));
    const k0=Math.max(0,Math.floor((Math.min(az,bz,cz)-grid.z)/cell)),k1=Math.min(n-1,Math.floor((Math.max(az,bz,cz)-grid.z)/cell));
    for(let k=k0;k<=k1;k++)for(let i=i0;i<=i1;i++){
      const px=grid.x+(i+.5)*cell,pz=grid.z+(k+.5)*cell;
      const v=((cx-px)*(az-pz)-(cz-pz)*(ax-px))/area,w=((ax-px)*(bz-pz)-(az-pz)*(bx-px))/area,u=1-v-w;
      if(u<-1e-4||v<-1e-4||w<-1e-4)continue;
      const y=ay*u+by*v+cy*w,q=k*n+i;
      if(level(y,floor[q]))floor[q]=y;
    }
  });
  raise((y,f)=>y>-1.2&&y<.35&&!(y<=f));
  // One more pass climbs kerbs and steps that rise from that floor.
  raise((y,f)=>Number.isFinite(f)&&y>f&&y-f<step&&y<1.4);
  each((T,t,solid)=>{
    if(!solid)return;
    const p=[0,3,6].map(o=>[T[t+o],T[t+o+1],T[t+o+2]]),long=Math.max(...p.map((a,i)=>Math.hypot(a[0]-p[(i+1)%3][0],a[2]-p[(i+1)%3][2],a[1]-p[(i+1)%3][1])));
    if(Math.min(p[0][1],p[1][1],p[2][1])>4)return;
    const m=Math.max(1,Math.min(360,Math.ceil(long/(cell*.6))));
    for(let a=0;a<=m;a++)for(let b=0;b<=m-a;b++){
      const u=a/m,v=b/m,w=1-u-v,q=column(p[0][0]*w+p[1][0]*u+p[2][0]*v,p[0][2]*w+p[1][2]*u+p[2][2]*v);
      if(q<0)continue;
      const y=p[0][1]*w+p[1][1]*u+p[2][1]*v-floor[q];
      if(y>step&&y<body)blocked[q]=1;
    }
  });
  for(let q=0;q<floor.length;q++)if(blocked[q])floor[q]=NaN;
  return {...grid,floor};
}

// The connected area with most cells that a camera can see.
export function walkable(grid,visible=()=>true){
  const {nx,nz,floor}=grid,area=new Int32Array(nx*nz).fill(-1),areas=[];
  for(let s=0;s<floor.length;s++){
    if(area[s]>=0||!Number.isFinite(floor[s]))continue;
    const cells=[s];area[s]=areas.length;let seen=0;
    for(let h=0;h<cells.length;h++){
      const q=cells[h],i=q%nx,k=q/nx|0;
      if(visible(q))seen++;
      for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const x=i+a,z=k+b,r=z*nx+x;
        if(x<0||z<0||x>=nx||z>=nz||area[r]>=0||!(Math.abs(floor[r]-floor[q])<step))continue;
        area[r]=areas.length;cells.push(r);
      }
    }
    areas.push({cells,seen});
  }
  return areas.sort((a,b)=>b.seen-a.seen)[0];
}
export const cellCentre=(grid,q)=>[grid.x+(q%grid.nx+.5)*grid.cell,grid.floor[q],grid.z+((q/grid.nx|0)+.5)*grid.cell];
