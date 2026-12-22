// One closed surface from a field: surface nets, then quadric decimation.
export function surfaceNets(grid,field){
  const {nx,ny,nz,origin,size,index}=grid,ids=new Int32Array(grid.length).fill(-1),vertices=[],faces=[];
  const corners=[[0,0,0],[1,0,0],[0,1,0],[1,1,0],[0,0,1],[1,0,1],[0,1,1],[1,1,1]];
  const edges=[[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]];
  const step=corners.map(([x,y,z])=>x+nx*(y+ny*z)),v=new Float64Array(8);
  for(let k=0;k<nz-1;k++)for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){
    const at=index(i,j,k);let inside=0;
    for(let c=0;c<8;c++)if((v[c]=field[at+step[c]])<0)inside++;
    if(!inside||inside===8)continue;
    const p=[0,0,0];let n=0;
    for(const [a,b] of edges)if((v[a]<0)!==(v[b]<0)){
      const t=v[a]/(v[a]-v[b]);n++;
      for(let c=0;c<3;c++)p[c]+=corners[a][c]+(corners[b][c]-corners[a][c])*t;
    }
    ids[at]=vertices.push([origin[0]+(i+p[0]/n)*size,origin[1]+(j+p[1]/n)*size,origin[2]+(k+p[2]/n)*size])-1;
  }
  const quad=(a,b,c,d,flip)=>{
    if(Math.min(a,b,c,d)<0)return;
    if(flip)faces.push([a,c,b],[a,d,c]);else faces.push([a,b,c],[a,c,d]);
  };
  for(let k=1;k<nz-1;k++)for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){
    const v=field[index(i,j,k)]<0;
    const x=field[index(i+1,j,k)]<0,y=field[index(i,j+1,k)]<0,z=field[index(i,j,k+1)]<0;
    if(v!==x)quad(ids[index(i,j-1,k-1)],ids[index(i,j,k-1)],ids[index(i,j,k)],ids[index(i,j-1,k)],!v);
    if(v!==y)quad(ids[index(i-1,j,k-1)],ids[index(i-1,j,k)],ids[index(i,j,k)],ids[index(i,j,k-1)],!v);
    if(v!==z)quad(ids[index(i-1,j-1,k)],ids[index(i,j-1,k)],ids[index(i,j,k)],ids[index(i-1,j,k)],!v);
  }
  return {vertices,faces};
}
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const faceVector=(a,b,c)=>cross(sub(b,a),sub(c,a));
export const unit=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l);};

// Garland-Heckbert edge collapse. weight(p) > 1 keeps more triangles there.
// open=true also collapses along the borders of a mesh that is not closed.
export function decimate({vertices,faces},target,weight=()=>1,open=false){
  const V=vertices.map(p=>p.slice()),F=faces.map(f=>f.slice()),alive=F.map(()=>true);
  const Q=V.map(()=>new Float64Array(10)),around=V.map(()=>[]),stamp=new Uint32Array(V.length);
  F.forEach((f,i)=>{
    const n=faceVector(...f.map(v=>V[v])),area=Math.hypot(...n);
    if(!area){alive[i]=false;return;}
    const [a,b,c]=n.map(x=>x/area),d=-dot([a,b,c],V[f[0]]),w=area*weight(V[f[0]]);
    const q=[a*a,a*b,a*c,a*d,b*b,b*c,b*d,c*c,c*d,d*d];
    for(const v of f){around[v].push(i);for(let k=0;k<10;k++)Q[v][k]+=q[k]*w;}
  });
  if(open){
    // A border edge gets a plane at right angles, so the outline survives.
    const seen=new Map();
    F.forEach((f,i)=>{if(alive[i])for(let k=0;k<3;k++){const e=[f[k],f[(k+1)%3]].sort((a,b)=>a-b).join();seen.set(e,seen.has(e)?null:[f[k],f[(k+1)%3],i]);}});
    for(const edge of seen.values())if(edge){
      const [u,v,i]=edge,along=sub(V[v],V[u]),n=unit(cross(along,unit(faceVector(...F[i].map(x=>V[x]))))),d=-dot(n,V[u]),w=4*dot(along,along);
      const [a,b,c]=n,q=[a*a,a*b,a*c,a*d,b*b,b*c,b*d,c*c,c*d,d*d];
      for(const x of [u,v])for(let k=0;k<10;k++)Q[x][k]+=q[k]*w;
    }
  }
  const cost=(q,x,y,z)=>q[0]*x*x+2*q[1]*x*y+2*q[2]*x*z+2*q[3]*x+q[4]*y*y+2*q[5]*y*z+2*q[6]*y+q[7]*z*z+2*q[8]*z+q[9];
  const heap=[];
  const push=e=>{let i=heap.push(e)-1;while(i){const p=i-1>>1;if(heap[p].cost<=e.cost)break;heap[i]=heap[p];i=p;}heap[i]=e;};
  const pop=()=>{const top=heap[0],e=heap.pop();if(heap.length){let i=0;for(;;){let c=2*i+1;if(c>=heap.length)break;if(c+1<heap.length&&heap[c+1].cost<heap[c].cost)c++;if(heap[c].cost>=e.cost)break;heap[i]=heap[c];i=c;}heap[i]=e;}return top;};
  const q=new Float64Array(10);
  const edge=(a,b)=>{
    const A=V[a],B=V[b],qa=Q[a],qb=Q[b];
    for(let k=0;k<10;k++)q[k]=qa[k]+qb[k];
    const mx=(A[0]+B[0])/2,my=(A[1]+B[1])/2,mz=(A[2]+B[2])/2,length=Math.hypot(A[0]-B[0],A[1]-B[1],A[2]-B[2]);
    let x=A[0],y=A[1],z=A[2],best=cost(q,x,y,z);
    const option=(u,v,w)=>{const c=cost(q,u,v,w);if(c<best){best=c;x=u;y=v;z=w;}};
    option(B[0],B[1],B[2]);option(mx,my,mz);
    const c0=q[4]*q[7]-q[5]*q[5],c1=q[2]*q[5]-q[1]*q[7],c2=q[1]*q[5]-q[4]*q[2],det=q[0]*c0+q[1]*c1+q[2]*c2;
    if(Math.abs(det)>1e-3*(q[0]+q[4]+q[7])**3){
      const c3=q[0]*q[7]-q[2]*q[2],c4=q[1]*q[2]-q[0]*q[5],c5=q[0]*q[4]-q[1]*q[1];
      const u=-(c0*q[3]+c1*q[6]+c2*q[8])/det,v=-(c1*q[3]+c3*q[6]+c4*q[8])/det,w=-(c2*q[3]+c4*q[6]+c5*q[8])/det;
      if(Math.hypot(u-mx,v-my,w-mz)<2*length)option(u,v,w);
    }
    push({cost:best+1e-7*length*length,p:[x,y,z],a,b,sa:stamp[a],sb:stamp[b]});
  };
  // Marks tell which vertices were seen, without building a set each time.
  const mark=new Uint32Array(V.length);let round=0;
  const neighbours=v=>{
    const list=[];round++;mark[v]=round;
    for(const f of around[v])for(const u of F[f])if(mark[u]!==round){mark[u]=round;list.push(u);}
    return list;
  };
  V.forEach((_,v)=>{for(const u of neighbours(v))if(u>v)edge(v,u);});
  let count=alive.filter(Boolean).length;
  while(count>target&&heap.length){
    const {a,b,p,sa,sb}=pop();
    if(stamp[a]!==sa||stamp[b]!==sb)continue;
    const beside=neighbours(a);neighbours(b);
    let shared=0;for(const v of beside)if(v!==b&&mark[v]===round)shared++;
    if(shared!==2&&!(open&&shared===1))continue;
    const folds=v=>{
      for(const f of around[v]){
        const t=F[f];
        if(t.includes(a)&&t.includes(b))continue;
        const [P,R,S]=[V[t[0]],V[t[1]],V[t[2]]],[X,Y,Z]=[t[0]===v?p:P,t[1]===v?p:R,t[2]===v?p:S];
        const ax=R[0]-P[0],ay=R[1]-P[1],az=R[2]-P[2],bx=S[0]-P[0],by=S[1]-P[1],bz=S[2]-P[2];
        const cx=Y[0]-X[0],cy=Y[1]-X[1],cz=Y[2]-X[2],dx=Z[0]-X[0],dy=Z[1]-X[1],dz=Z[2]-X[2];
        const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx,mx=cy*dz-cz*dy,my=cz*dx-cx*dz,mz=cx*dy-cy*dx;
        if(nx*mx+ny*my+nz*mz<.25*(Math.hypot(nx,ny,nz)||1)*(Math.hypot(mx,my,mz)||1))return true;
      }
      return false;
    };
    if(folds(a)||folds(b))continue;
    V[a]=p;for(let k=0;k<10;k++)Q[a][k]+=Q[b][k];
    const gone=new Set();
    for(const f of around[b]){
      if(F[f].includes(a)){alive[f]=false;count--;gone.add(f);}
      else{F[f]=F[f].map(u=>u===b?a:u);around[a].push(f);}
    }
    for(const f of gone)for(const u of F[f])if(u!==b)around[u]=around[u].filter(g=>g!==f);
    around[b]=[];stamp[b]++;stamp[a]++;
    for(const u of neighbours(a))edge(a,u);
  }
  const ids=new Map(),out=[];
  const result=F.filter((_,i)=>alive[i]).map(f=>f.map(v=>{
    if(!ids.has(v))ids.set(v,out.push(V[v])-1);
    return ids.get(v);
  }));
  return {vertices:out,faces:result};
}
