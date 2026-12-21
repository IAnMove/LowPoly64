// A generic skeleton from contacts and position. Works for any creature
// because it never reads part names. The front of the model is +Z.
const mean=(list,a)=>list.reduce((s,p)=>s+p[a],0)/list.length;

export function supportTree(pieces,contact,root){
  const parent=new Map([[root,null]]),links=[];
  // Strongest contacts first, so an eye joins the face and not an ear.
  while(true){
    let best;
    for(const a of parent.keys())for(const b of pieces)if(!parent.has(b)){
      const c=contact(a,b);
      if(c&&(!best||c.strength>best.c.strength))best={a,b,c};
    }
    if(!best)break;
    parent.set(best.b,best.a);links.push(best);
  }
  for(const b of pieces)if(!parent.has(b))parent.set(b,root);
  return {parent,links};
}

export function limbs(pieces,{parent,links},root,height,ground,low=p=>p.lo[1]){
  const centre=p=>p.lo.map((v,a)=>(v+p.hi[a])/2),mid=centre(root),half=(root.hi[0]-root.lo[0])/2;
  const branch=p=>{const ids=[p];for(const q of pieces)if(parent.get(q)===p)ids.push(...branch(q));return ids;};
  const result=[],used=new Set([root]);
  const tops=pieces.filter(p=>parent.get(p)===root).map(p=>({p,all:branch(p)}));
  const pivot=p=>links.find(l=>l.b===p)?.c.point??centre(p);
  const add=(kind,p,all)=>{
    const c=all.map(centre),lo=[0,1,2].map(a=>Math.min(...all.map(q=>q.lo[a]))),hi=[0,1,2].map(a=>Math.max(...all.map(q=>q.hi[a])));
    const from=pivot(p),far=all.map(centre).sort((a,b)=>Math.hypot(...b.map((v,i)=>v-from[i]))-Math.hypot(...a.map((v,i)=>v-from[i])))[0];
    const to=kind==='leg'?[mean(c,0),lo[1],far[2]]:kind==='head'?[mid[0],hi[1],from[2]]:far;
    all.forEach(q=>used.add(q));
    result.push({kind,pieces:all,from,to,side:Math.sign(mean(c,0)-mid[0])||1,front:mean(c,2)>=mid[2]});
  };
  // A bag hangs on one side. Arms, wings and ears come in pairs.
  const paired=({all})=>tops.some(t=>{
    const a=[mean(all.map(centre),0)-mid[0],mean(all.map(centre),1)],b=[mean(t.all.map(centre),0)-mid[0],mean(t.all.map(centre),1)];
    return a[0]*b[0]<0&&Math.abs(a[0]+b[0])<.5*Math.abs(a[0])&&Math.abs(a[1]-b[1])<.14*height;
  });
  for(const top of tops){
    const {p,all}=top;
    const lo=Math.min(...all.map(low)),c=all.map(centre),x=mean(c,0)-mid[0],y=mean(c,1),z=mean(c,2)-mid[2];
    if(lo<ground+.045*height&&y<mid[1])add('leg',p,all);
    else if(y>root.hi[1]-.12*(root.hi[1]-root.lo[1])&&Math.abs(x)<half*.6)add('head',p,all);
    else if(Math.abs(x)>half*.62&&paired(top))add('arm',p,all);
    else if(z<-.3*(root.hi[2]-root.lo[2]))add('tail',p,all);
  }
  return result;
}

const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
export function skeleton(root,parts){
  const mid=root.lo.map((v,a)=>(v+root.hi[a])/2),bones=[{name:'root',at:[mid[0],root.lo[1],mid[2]],parent:-1}];
  const count={};
  for(const limb of parts){
    const n=limb.kind+'_'+(count[limb.kind]=(count[limb.kind]??0)+1);
    limb.bone=bones.push({name:n,at:limb.from,parent:0,limb,upper:true})-1;
    if(limb.kind==='leg'||limb.kind==='arm'){
      limb.knee=limb.from.map((v,a)=>(v+limb.to[a])/2);
      limb.lower=bones.push({name:n+'_low',at:limb.knee,parent:limb.bone,limb})-1;
    }
  }
  return bones;
}
// Split a limb at its middle joint. band is the length of the soft bend.
export function limbWeights(limb,p,weight,out){
  if(limb.lower===undefined){out.push([limb.bone,weight]);return;}
  const d=limb.to.map((v,a)=>v-limb.from[a]),l=d.reduce((s,v)=>s+v*v,0)||1;
  const t=p.reduce((s,v,a)=>s+(v-limb.from[a])*d[a],0)/l,low=smooth((t-.36)/.28);
  if(low<1)out.push([limb.bone,weight*(1-low)]);
  if(low>0)out.push([limb.lower,weight*low]);
}

const quat=(x,y=0,z=0)=>{
  const [a,b,c]=[x,y,z].map(v=>v*Math.PI/360),[sa,sb,sc]=[a,b,c].map(Math.sin),[ca,cb,cc]=[a,b,c].map(Math.cos);
  return [sa*cb*cc+ca*sb*sc,ca*sb*cc-sa*cb*sc,ca*cb*sc+sa*sb*cc,ca*cb*cc-sa*sb*sc];
};
export function clips(bones,height){
  const legs=bones.filter(b=>b.upper&&b.limb.kind==='leg').length,steps=16,tau=2*Math.PI;
  const make=(name,seconds,pose)=>({name,times:Array.from({length:steps+1},(_,i)=>i/steps*seconds),
    tracks:bones.map((b,i)=>({bone:i,...Object.fromEntries(['rotation','lift'].map(k=>[k,Array.from({length:steps+1},(_,j)=>pose(b,j/steps*tau)[k])]))}))});
  const idle=make('idle',2.4,(b,t)=>{
    const s=Math.sin(t),kind=b.limb?.kind;
    if(!b.limb)return {rotation:quat(0,0,s*.6),lift:0};
    if(!b.upper)return {rotation:quat(kind==='arm'?-4-2*s:0),lift:0};
    return {rotation:kind==='head'?quat(1.5*s,3*Math.sin(t)):kind==='arm'?quat(2*s,0,b.limb.side*(1+1.5*s)):kind==='tail'?quat(0,9*s):quat(0),lift:0};
  });
  const walk=make('walk',legs>2?.9:1,(b,t)=>{
    if(!b.limb)return legs?{rotation:quat(3,3*Math.sin(t),2*Math.sin(t)),lift:height*.012*Math.cos(2*t)}:{rotation:quat(6*Math.sin(t)),lift:height*.1*Math.abs(Math.sin(t))};
    const {kind,side,front}=b.limb;
    const phase=t+(side>0?0:Math.PI)+(legs>2&&!front?Math.PI:0);
    if(kind==='leg')return {rotation:b.upper?quat(-26*Math.sin(phase)-4):quat(4+38*Math.max(0,Math.cos(phase))),lift:0};
    if(kind==='arm')return {rotation:b.upper?quat(20*Math.sin(phase),0,side*3):quat(-14-10*Math.max(0,-Math.sin(phase))),lift:0};
    if(kind==='tail')return {rotation:quat(4*Math.cos(2*t),16*Math.sin(t)),lift:0};
    return {rotation:quat(-2+2*Math.cos(2*t),-3*Math.sin(t)),lift:0};
  });
  return [idle,walk];
}
