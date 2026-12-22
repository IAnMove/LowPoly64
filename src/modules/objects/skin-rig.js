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
  // The same anatomy always gets the same names, so a clip can be reused.
  const used=new Set(),legs=parts.filter(l=>l.kind==='leg').length;
  for(const limb of parts){
    const paired=limb.kind==='leg'||limb.kind==='arm';
    const base=(limb.kind==='leg'&&legs>2?limb.front?'foreleg':'hindleg':limb.kind)+(paired?limb.side>0?'_left':'_right':'');
    let n=base;for(let i=2;used.has(n);i++)n=base+'_'+i;
    used.add(n);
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
// One library of moves for every anatomy. Each move reads only the kind,
// side and rest direction of a limb, never the name of a character.
export const moves=Object.freeze(['idle','walk','run','jump','wave','attack','fall','talk','cheer']);
const wrap=a=>((a+540)%360+360)%360-180;
// Degrees around Z that turn a resting limb towards a direction seen from the front.
const aim=({from,to},x,y)=>wrap((Math.atan2(y,x)-Math.atan2(to[1]-from[1],to[0]-from[0]))*180/Math.PI);
const pulse=(u,a,b)=>smooth((u-a)/(b-a));

// Seconds in which the lids close and the mouth opens during each move.
const winks={idle:[[1.3,1.42]],wave:[[1.42,1.52]],talk:[[.86,.97]],cheer:[[.18,.42],[.7,.94]],fall:[[.1,.3],[.72,9]]};
const words={talk:[[.05,.18],[.28,.4],[.47,.68],[.8,.9],[1.02,1.24],[1.36,1.46]],wave:[[.3,1.2]],cheer:[[.12,.96]],attack:[[.24,.46]],fall:[[.04,.34]]};
function shows(all,name,seconds){
  return all.map((b,bone)=>({b,bone})).filter(({b})=>b.patch).map(({b,bone})=>{
    const times=[0],on=[false];
    for(const [from,to] of (b.patch==='talk'?words:winks)[name]??[]){
      times.push(from);on.push(true);
      if(to<seconds){times.push(to);on.push(false);}
    }
    if(times.at(-1)<seconds){times.push(seconds);on.push(on.at(-1));}
    return {bone,times,on};
  });
}

export function clips(all,height){
  const bones=all.filter(b=>!b.patch);
  const uppers=bones.filter(b=>b.upper),legs=uppers.filter(b=>b.limb.kind==='leg').length;
  const arms=uppers.filter(b=>b.limb.kind==='arm').map(b=>b.limb),steps=16,tau=2*Math.PI;
  // The hand that hangs lowest is the free one. It does the waving.
  const active=arms.find(l=>l.side<0)??arms[0],free=[...arms].sort((a,b)=>a.to[1]-b.to[1]||a.side-b.side)[0],still={rotation:quat(0),lift:0};
  // rest closes an arm that was modelled open. free lets a move ignore it.
  const settle=({rotation:[x,y,z,w],free=0},b)=>{
    const [,,k,c]=quat(0,0,b.upper&&b.limb.rest?-b.limb.side*b.limb.rest*(1-free):0);
    return [x*c+y*k,y*c-x*k,z*c+w*k,w*c-z*k];
  };
  const make=(name,seconds,pose,loop=true)=>({name,loop,shows:shows(all,name,seconds),times:Array.from({length:steps+1},(_,i)=>i/steps*seconds),
    tracks:bones.map((b,i)=>{
      const list=Array.from({length:steps+1},(_,j)=>pose(b,j/steps));
      return {bone:i,rotation:list.map(p=>settle(p,b)),lift:list.map(p=>p.lift)};
    })});
  const idle=make('idle',2.4,(b,u)=>{
    const s=Math.sin(u*tau),kind=b.limb?.kind;
    if(!b.limb)return {rotation:quat(0,0,s*.6),lift:0};
    if(!b.upper)return {rotation:quat(kind==='arm'?-4-2*s:0),lift:0};
    return {rotation:kind==='head'?quat(1.5*s,3*s):kind==='arm'?quat(2*s,0,b.limb.side*(1+1.5*s)):kind==='tail'?quat(0,9*s):kind==='wing'?quat(0,0,b.limb.side*8*s):quat(0),lift:0};
  });
  // Running is the same diagonal gait with a longer stride and a lean.
  const gait=(name,seconds,{lean,stride,knee,arm,elbow,bounce})=>make(name,seconds,(b,u)=>{
    const t=u*tau;
    if(!b.limb)return legs?{rotation:quat(lean,3*Math.sin(t),2*Math.sin(t)),lift:height*bounce*Math.cos(2*t)}:{rotation:quat(6*Math.sin(t)),lift:height*(.09+bounce)*Math.abs(Math.sin(t))};
    const {kind,side,front}=b.limb;
    const phase=t+(side>0?0:Math.PI)+(legs>2&&!front?Math.PI:0);
    if(kind==='leg')return {rotation:b.upper?quat(-stride*Math.sin(phase)-4):quat(4+knee*Math.max(0,Math.cos(phase))),lift:0};
    if(kind==='arm')return {rotation:b.upper?quat(arm*Math.sin(phase),0,side*3):quat(-elbow-10*Math.max(0,-Math.sin(phase))),lift:0};
    if(kind==='wing')return {rotation:quat(0,0,side*(10+24*Math.sin(t))),lift:0};
    if(kind==='tail')return {rotation:quat(4*Math.cos(2*t),16*Math.sin(t)),lift:0};
    return {rotation:quat(-2+2*Math.cos(2*t)-lean*.6,-3*Math.sin(t)),lift:0};
  });
  const jump=make('jump',1,(b,u)=>{
    const crouch=pulse(u,0,.2)-pulse(u,.2,.32)+pulse(u,.74,.84)-pulse(u,.84,1),air=u>.25&&u<.8?Math.sin((u-.25)/.55*Math.PI):0;
    if(!b.limb)return {rotation:quat(8*crouch-5*air),lift:height*(.28*air-.05*crouch)};
    const {kind,side}=b.limb;
    if(kind==='leg')return {rotation:b.upper?quat(-34*crouch-16*air):quat(62*crouch+30*air),lift:0};
    if(kind==='arm')return {rotation:b.upper?quat(28*crouch-50*air,0,side*34*air):quat(-18*crouch-12*air),lift:0};
    if(kind==='wing')return {rotation:quat(0,0,side*(46*air*Math.cos(u*tau*3)-10*crouch)),lift:0};
    return {rotation:kind==='tail'?quat(-24*air+8*crouch):quat(6*crouch-8*air),lift:0};
  });
  const wave=make('wave',1.6,(b,u)=>{
    const up=pulse(u,0,.2)-pulse(u,.8,1),s=Math.sin(u*tau*3)*up,{limb}=b;
    if(!limb)return {rotation:quat(0,0,arms.length?-2*up*free.side:5*s),lift:0};
    if(limb===free)return {rotation:b.upper?quat(0,0,aim(limb,free.side*.62,.78)*up):quat(0,0,free.side*(12*up+20*s)),lift:0,free:up};
    if(limb.kind==='head')return {rotation:quat(0,0,arms.length?4*up*(free.side):8*s),lift:0};
    return limb.kind==='tail'?{rotation:quat(0,14*s),lift:0}:still;
  });
  const attack=make('attack',.8,(b,u)=>{
    const wind=pulse(u,0,.3)-pulse(u,.34,.48),hit=pulse(u,.34,.48)-pulse(u,.62,1),{limb}=b;
    if(!limb)return {rotation:quat(-8*wind+12*hit,(active?.side??0)*(-22*wind+24*hit)),lift:0};
    if(limb===active)return {rotation:b.upper?quat(-150*wind-68*hit):quat(-46*wind-6*hit),lift:0};
    // Without arms the head does the biting.
    if(limb.kind==='head')return {rotation:arms.length?quat(-4*hit):quat(-26*wind+22*hit),lift:0};
    if(limb.kind==='arm')return {rotation:b.upper?quat(18*hit-14*wind):quat(-24*(wind+hit)),lift:0};
    if(limb.kind==='wing')return {rotation:quat(0,0,limb.side*(30*wind-20*hit)),lift:0};
    return limb.kind==='tail'?{rotation:quat(0,18*wind-18*hit),lift:0}:still;
  });
  const fall=make('fall',1.1,(b,u)=>{
    const down=pulse(u,.12,.72),knock=pulse(u,0,.12)-pulse(u,.12,.4),bump=u>.72&&u<.92?Math.sin((u-.72)/.2*Math.PI):0;
    const {limb}=b,four=legs>2;
    // Two legs fall on their back and four legs on their side.
    if(!limb)return {rotation:four?quat(0,0,84*down-4*bump):quat(-84*down+5*bump),lift:height*((four?.1:.04)*down+.02*bump)};
    if(limb.kind==='leg')return {rotation:b.upper?quat(-14*knock-8*down):quat(20*knock+14*down),lift:0};
    if(limb.kind==='arm')return {rotation:b.upper?quat(-60*knock,0,limb.side*38*down):quat(-16*down),lift:0};
    if(limb.kind==='wing')return {rotation:quat(0,0,limb.side*-24*down),lift:0};
    return {rotation:quat(-14*knock+10*bump),lift:0};
  },false);
  const talk=make('talk',1.6,(b,u)=>{
    const s=Math.sin(u*tau),beat=Math.sin(u*tau*2),{limb}=b;
    if(!limb)return {rotation:quat(0,2*s),lift:0};
    if(limb===free)return {rotation:b.upper?quat(-16-8*beat,0,limb.side*(10+4*s)):quat(-62-16*beat,0,0),lift:0,free:.4};
    if(limb.kind==='head')return {rotation:quat(3*beat,6*s,2*s),lift:0};
    if(limb.kind==='arm')return {rotation:quat(b.upper?3*s:-8),lift:0};
    return limb.kind==='tail'?{rotation:quat(0,10*s),lift:0}:still;
  });
  const cheer=make('cheer',1.1,(b,u)=>{
    const hop=Math.abs(Math.sin(u*tau)),{limb}=b;
    if(!limb)return {rotation:quat(-3*hop),lift:height*.09*hop};
    const {kind,side}=limb;
    if(kind==='arm')return {rotation:b.upper?quat(0,0,aim(limb,side*.5,.86)*(.86+.14*hop)):quat(0,0,side*(10+16*hop)),lift:0,free:1};
    if(kind==='leg')return {rotation:b.upper?quat(-12*hop):quat(26*hop),lift:0};
    if(kind==='wing')return {rotation:quat(0,0,side*(40*hop-8)),lift:0};
    return {rotation:kind==='tail'?quat(0,20*Math.sin(u*tau*2)):quat(-7*hop),lift:0};
  });
  return [idle,
    gait('walk',legs>2?.9:1,{lean:3,stride:26,knee:38,arm:20,elbow:14,bounce:.012}),
    gait('run',legs>2?.5:.6,{lean:9,stride:42,knee:74,arm:44,elbow:62,bounce:.03}),
    jump,wave,attack,fall,talk,cheer];
}
