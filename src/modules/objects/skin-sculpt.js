// Small solids with more shape than a ball: a hand that opens or grips, a
// shoe with a sole, a paw and an eyelid. They replace the round end of a
// limb. Only the position, size and direction of that end are read.
import { capsule, fieldGrid, sample, smin } from './skin-field.js';
import { decimate, dot, surfaceNets, unit } from './skin-mesh.js';

const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const square=(v,d)=>unit(v.map((x,a)=>x-d[a]*dot(v,d)));

// A closed low-poly solid of its own, sampled finer than the body.
export function solid({distance,lo,hi},resolution,triangles){
  const grid=fieldGrid([{lo,hi}],resolution),{values}=sample(grid,lo,hi,8*grid.size,distance);
  const {vertices,faces}=decimate(surfaceNets(grid,values),triangles),tris=new Float64Array(faces.length*9);
  faces.forEach((f,i)=>f.forEach((v,k)=>tris.set(vertices[v],i*9+k*3)));
  return tris;
}

const open={palm:[.02,0,0],r:.19,
  fingers:[[.45,-.02],[.95,.08],[1.3,.36]],width:[.31,.29,.25],spread:[.46,.52,.52],
  thumb:[[-.2,.42,.1],[.2,.84,.26],[.56,.98,.44]],thumbWidth:[.33,.3,.25]};
const fist={palm:[-.02,0,-.1],r:.19,
  fingers:[[.5,-.1],[.98,.18],[.74,.74],[.24,.66]],width:[.29,.28,.26,.24],spread:[.43,.43,.42,.4],
  thumb:[[-.15,.46,.16],[.36,.72,.66],[.72,.34,.96]],thumbWidth:[.3,.27,.23]};

// centre and radius of the round end, the direction of the forearm, the side
// of the body and, when it holds a rod, the direction of that rod.
export function hand({at,radius,along,side,rod}){
  let d=unit(along),t;
  if(rod){
    t=unit(rod);if(t[1]+.5*t[2]<0)t=t.map(v=>-v);
    d=Math.abs(dot(d,t))>.8?square([0,0,1],t):square(d,t);
  }else t=square(Math.abs(d[2])>.8?[0,1,0]:[0,.15,1],d);
  let n=cross(d,t);
  if(n[0]*-side-.6*n[1]<0)n=n.map(v=>-v);
  const pose=rod?fist:open,r=radius,shift=rod?[-.42,0,-.4]:[.42,0,0];
  const world=(u,v,w)=>at.map((c,a)=>c+r*(d[a]*(u+shift[0])+t[a]*(v+shift[1])+n[a]*(w+shift[2])));
  const parts=[];
  const chain=(points,widths)=>points.slice(1).map((p,i)=>capsule(world(...points[i]),world(...p),widths[i]*r,widths[i+1]*r));
  for(const f of [-1,0,1]){
    const reach=f?.93:1;
    parts.push(chain(pose.fingers.map(([u,w],i)=>[.5+(u-.5)*reach,f*pose.spread[i],w]),pose.width));
  }
  parts.push(chain(pose.thumb,pose.thumbWidth));
  // A gripping palm sits beside the forearm: its wrist starts thin, hidden
  // inside the sleeve, or it would show through the cloth.
  const back=at.map((c,a)=>c-unit(along)[a]*r*1.1),wrist=capsule(back,world(-.2,0,0),(rod?.24:.52)*r,.52*r);
  const centre=world(...pose.palm),half=[.56,.6,.3].map(v=>v*r),round=.24*r;
  const palm=(x,y,z)=>{
    const q=[x-centre[0],y-centre[1],z-centre[2]],e=[d,t,n].map((axis,a)=>Math.abs(dot(q,axis))-half[a]+round);
    return Math.hypot(...e.map(v=>Math.max(0,v)))+Math.min(0,Math.max(...e))-round;
  };
  const distance=(x,y,z)=>{
    let v=smin(palm(x,y,z),wrist(x,y,z),.3*r);
    // Fingers melt into the palm, never into each other.
    let tips=Infinity;
    for(const chain of parts){let one=Infinity;for(const f of chain)one=smin(one,f(x,y,z),.06*r);tips=Math.min(tips,smin(one,v,.13*r));}
    return Math.min(v,tips);
  };
  const reach=2.4*r;
  return {distance,lo:at.map(v=>v-reach),hi:at.map(v=>v+reach)};
}

// A round palm with two curved fingers that close, one larger than the other.
export function pincer({at,radius:r,along,side}){
  const d=unit(along),t=square(Math.abs(d[1])>.8?[side||1,0,0]:[0,1,0],d);
  const world=(u,v)=>at.map((c,a)=>c+r*(d[a]*u+t[a]*v)),chain=(points,widths)=>points.slice(1).map((p,i)=>capsule(world(...points[i]),world(...p),widths[i]*r,widths[i+1]*r));
  const fingers=[chain([[.5,.34],[1.25,.92],[2.1,.78],[2.75,.12]],[.62,.66,.44,.08]),chain([[.5,-.4],[1.15,-.72],[1.8,-.6],[2.4,-.1]],[.5,.44,.3,.07])];
  const palm=capsule(world(-.5,0),world(.35,0),.6*r,.86*r);
  const distance=(x,y,z)=>{const base=palm(x,y,z);return Math.min(...fingers.map(f=>smin(f.reduce((v,c)=>smin(v,c(x,y,z),.1*r),Infinity),base,.22*r)));};
  return {distance,lo:at.map(v=>v-3*r),hi:at.map(v=>v+3*r)};
}

// A shoe. box is the round foot, ankle the end of the leg.
export function shoe({lo,hi},ankle,thick,shaft=1){
  const ground=lo[1],w=(hi[0]-lo[0])/2,l=(hi[2]-lo[2])/2,h=Math.max(hi[1]-lo[1],.62*thick),x=(lo[0]+hi[0])/2,z=(lo[2]+hi[2])/2;
  const ball=(cy,cz,a,b,c)=>(px,py,pz)=>{const u=(px-x)/a,v=(py-ground-cy)/b,t=(pz-z-cz)/c,k=Math.hypot(u,v,t);return (k-1)*Math.min(a,b,c)*(k>1?.9:1);};
  const toe=ball(.34*h,.4*l,.98*w,.62*h,.64*l),heel=ball(.42*h,-.42*l,.84*w,.72*h,.52*l);
  const top=ground+h*(1.05+.75*shaft),leg=capsule([ankle[0],ground+.55*h,ankle[2]],[ankle[0],top,ankle[2]],.52*thick,.58*thick);
  const cut=(px,py,pz)=>Math.max(leg(px,py,pz),py-top);
  const cuff=(px,py,pz)=>Math.max(Math.hypot(px-ankle[0],pz-ankle[2])-.68*thick,Math.abs(py-top+.13*h)-.13*h);
  const sole=ground+.2*h;
  const slab=(px,py,pz)=>{
    const t=Math.max(-.52*l,Math.min(.46*l,pz-z)),r=(t>0?1.04:.92)*w,side=Math.hypot(px-x,(pz-z-t)*r/(.56*l))-r;
    return Math.max(side,py-sole,ground-py);
  };
  const distance=(px,py,pz)=>{
    const upper=smin(smin(toe(px,py,pz),heel(px,py,pz),.5*h),cut(px,py,pz),.4*h);
    return Math.min(Math.max(upper,ground-py),slab(px,py,pz),cuff(px,py,pz));
  };
  return {distance,sole,top,lo:[Math.min(lo[0],ankle[0]-.7*thick)-.05*w,ground,Math.min(lo[2],ankle[2]-.7*thick)],hi:[Math.max(hi[0],ankle[0]+.7*thick)+.05*w,top+.02*h,hi[2]+.08*l]};
}

// A bare foot with three toes that keeps the size of the ball.
export function paw({lo,hi},ankle,thick){
  const ground=lo[1],w=(hi[0]-lo[0])/2,l=(hi[2]-lo[2])/2,h=hi[1]-lo[1],x=(lo[0]+hi[0])/2,z=(lo[2]+hi[2])/2;
  const ball=(cx,cy,cz,a,b,c)=>(px,py,pz)=>{const k=Math.hypot((px-x-cx)/a,(py-ground-cy)/b,(pz-z-cz)/c);return (k-1)*Math.min(a,b,c);};
  const body=ball(0,.4*h,-.12*l,.92*w,.62*h,.86*l),toes=[-1,0,1].map(i=>ball(i*.6*w,.3*h,(i?.56:.68)*l,.38*w,.42*h,.4*l));
  const leg=capsule([ankle[0],ground+.5*h,ankle[2]],[ankle[0],ground+1.5*h,ankle[2]],.42*thick,.4*thick);
  const distance=(px,py,pz)=>{
    const v=smin(body(px,py,pz),leg(px,py,pz),.5*h);
    return Math.max(toes.reduce((d,t)=>Math.min(d,smin(t(px,py,pz),v,.14*h)),v),ground-py);
  };
  return {distance,lo:[lo[0]-.06*w,ground,Math.min(lo[2],ankle[2]-.5*thick)],hi:[hi[0]+.06*w,ground+1.6*h,hi[2]+.1*l]};
}

// Two equal balls, one on each side of the face, that carry a smaller ball
// or are dark themselves, are eyes. The nested ball tells where they look.
export function findEyes(pieces){
  const centre=p=>p.lo.map((v,a)=>(v+p.hi[a])/2),size=p=>p.hi.map((v,a)=>v-p.lo[a]),shade=p=>.3*p.color[0]+.59*p.color[1]+.11*p.color[2];
  const lo=[0,1].map(a=>Math.min(...pieces.map(p=>p.lo[a]))),hi=[0,1].map(a=>Math.max(...pieces.map(p=>p.hi[a]))),height=hi[1]-lo[1];
  const balls=pieces.filter(p=>p.part.shape==='sphere'&&!p.part.marks&&!p.glow&&centre(p)[1]>lo[1]+.45*height);
  // The nested ball sits on the front half and reaches out of the larger one.
  const inner=p=>balls.filter(q=>q!==p&&q.volume<.55*p.volume&&size(q).every((v,a)=>v<.9*size(p)[a])&&Math.hypot(...centre(q).map((v,a)=>(v-centre(p)[a])/size(p)[a]))<.75&&centre(q)[2]>centre(p)[2]-.05*size(p)[2]).sort((a,b)=>b.volume-a.volume)[0];
  // Two balls of one size in one place are an eye whose pupil covers it all.
  // The light one stays as the eye, and the dark one becomes the pupil.
  const cover=p=>balls.find(q=>q!==p&&Math.abs(Math.log(q.volume/p.volume))<.5&&Math.hypot(...centre(q).map((v,a)=>(v-centre(p)[a])/size(p)[a]))<.6&&Math.abs(shade(q)-shade(p))>70);
  const found=[],hide=new Set();
  for(const p of balls){
    const full=cover(p);
    if(full&&shade(full)>shade(p))continue;
    if(found.some(f=>f.piece===p||f.inner===p||f.shine===p)||Math.max(...size(p))>.4*height)continue;
    const twin=balls.find(q=>q!==p&&Math.abs(q.volume/p.volume-1)<.12&&Math.abs(centre(q)[1]-centre(p)[1])<.02*height&&Math.abs(centre(q)[2]-centre(p)[2])<.03*height&&Math.abs(centre(q)[0]-centre(p)[0])>.7*size(p)[0]&&Math.hypot(...q.color.map((v,a)=>v-p.color[a]))<40);
    if(!twin||found.some(f=>f.piece===twin))continue;
    const a=full??inner(p),b=full?cover(twin):inner(twin),dark=shade(p)<70;
    if(!a||!b||!dark&&shade(a)>shade(p)-25&&Math.hypot(...a.color.map((v,k)=>v-p.color[k]))<90)continue;
    const middle=(centre(p)[0]+centre(twin)[0])/2;
    for(const [ball,nested] of [[p,a],[twin,b]]){
      const c=centre(ball),g=centre(nested),look=unit([0,1,2].map(k=>dark||full?(k===2?1:k?0:(c[0]-middle)*.8/height):(g[k]-c[k])/size(ball)[k]+(k===2?.12:0)));
      const shine=full?undefined:inner(nested);
      found.push({piece:ball,inner:nested,shine,look,side:Math.sign(c[0]-middle)||1,dark});
      hide.add(nested);if(shine)hide.add(shine);
    }
  }
  // A third eye like the other two has no partner.
  for(const p of balls)if(found.length&&!found.some(f=>f.piece===p)&&!hide.has(p)){
    const like=found.find(f=>Math.abs(p.volume/f.piece.volume-1)<.5&&Math.hypot(...p.color.map((v,a)=>v-f.piece.color[a]))<30),nested=like&&inner(p);
    if(!nested)continue;
    const c=centre(p),g=centre(nested),shine=inner(nested);
    found.push({piece:p,inner:nested,shine,look:unit([0,1,2].map(k=>(g[k]-c[k])/size(p)[k]+(k===2?.12:0))),side:1,dark:false});
    hide.add(nested);if(shine)hide.add(shine);
  }
  return {eyes:found,hide};
}
