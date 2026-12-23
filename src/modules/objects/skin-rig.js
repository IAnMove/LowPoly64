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
const span=(a,b)=>Math.hypot(...a.map((v,k)=>v-b[k]));

// Parts that hang and swing are cut into links. The rest bend at one joint
// and end in a hand or a foot of their own.
const links={tail:3,cape:3,hair:2,ear:1,wing:2,strand:3,antenna:2};
function along(points,t){
  const long=points.slice(1).map((p,i)=>span(p,points[i])),total=long.reduce((s,v)=>s+v,0);let left=t*total;
  for(let i=0;i<long.length;i++){
    if(left<=long[i]||i===long.length-1){const k=long[i]?Math.min(1,left/long[i]):0;return points[i].map((v,a)=>v+(points[i+1][a]-v)*k);}
    left-=long[i];
  }
  return points[0];
}
export function skeleton(root,parts,ground=root.lo[1]){
  const mid=root.lo.map((v,a)=>(v+root.hi[a])/2),bones=[{name:'root',at:[mid[0],root.lo[1],mid[2]],parent:-1}];
  const legs=parts.filter(l=>l.kind==='leg').length,four=legs>2,size=root.hi.map((v,a)=>v-root.lo[a]);
  bones.trunk=root;bones.ground=ground;bones.four=four;
  // The back bends once: over the hips of two legs, or in the middle of four.
  bones.chest=bones.push({name:'chest',at:four?[mid[0],mid[1],mid[2]-.04*size[2]]:[mid[0],root.lo[1]+.42*size[1],mid[2]],parent:0,chest:true})-1;
  bones.bend=four?{axis:2,at:mid[2]-.04*size[2],band:.3*size[2]}:{axis:1,at:root.lo[1]+.42*size[1],band:.3*size[1]};
  // The same anatomy always gets the same names, so a clip can be reused.
  const used=new Set(),name=base=>{let n=base;for(let i=2;used.has(n);i++)n=base+'_'+i;used.add(n);return n;},add=b=>bones.push(b)-1;
  const order=[...parts].sort((a,b)=>(a.kind==='head'?0:1)-(b.kind==='head'?0:1));
  for(const limb of order){
    const {kind,from,to}=limb,sided=limb.side&&kind!=='head'&&kind!=='tail'&&kind!=='cape',skull=bones.findIndex(b=>b.limb?.kind==='head');
    const n=name((kind==='leg'&&four?limb.front?'foreleg':'hindleg':kind)+(sided?limb.side>0?'_left':'_right':''));
    const low=from[bones.bend.axis]<bones.bend.at,host=kind==='tail'||kind==='leg'&&!(four&&limb.front)||kind==='strand'&&low?0:['hair','ear','antenna'].includes(kind)&&skull>0?skull:bones.chest;
    limb.host=host;
    if(links[kind]){
      const points=[from,...limb.mid?[limb.mid]:[],to],count=links[kind];let parent=host;
      limb.path=points;limb.chain=[];
      for(let i=0;i<count;i++){
        parent=add({name:i?n+'_'+(i+1):n,at:along(points,i/count),tip:along(points,(i+1)/count),parent,limb,upper:!i});
        limb.chain.push(parent);
      }
      limb.bone=limb.chain[0];
      continue;
    }
    limb.bone=add({name:n,at:from,parent:host,limb,upper:true});
    if(kind!=='leg'&&kind!=='arm')continue;
    if(kind==='leg'){
      const long=from[1]-ground;
      limb.ankle=limb.ankle??[to[0],ground+Math.min(.2*long,.3*size[1]),to[2]];limb.toe??=.2*long;
      limb.knee=limb.mid??from.map((v,a)=>(v+limb.ankle[a])/2);
    }else{limb.knee=limb.mid??from.map((v,a)=>(v+to[a])/2);limb.ankle=limb.knee.map((v,a)=>v+(to[a]-v)*.84);}
    limb.path=[from,limb.knee,limb.ankle];
    limb.lower=add({name:n+'_low',at:limb.knee,parent:limb.bone,limb});
    limb.end3=add({name:kind==='leg'?n+'_foot':n+'_hand',at:limb.ankle,parent:limb.lower,limb});
  }
  const pair=parts.filter(l=>l.kind==='leg');
  if(pair.length===2&&pair[0].side!==pair[1].side)bones.stride={y:Math.min(...pair.map(l=>l.from[1])),long:pair[0].from[1]-ground,middle:mid[0],wide:.5*Math.abs(pair[0].from[0]-pair[1].from[0]),of:side=>pair.find(l=>l.side===side).bone};
  return bones;
}

// The hips keep the low half of the trunk and the chest carries the rest.
// Cloth that hangs below the hips is pushed by the thighs.
export function trunkWeights({bend,chest,stride},p,weight,out){
  if(stride&&p[1]<stride.y){
    const pushed=.62*smooth((stride.y-p[1])/(.55*stride.long)),left=smooth((p[0]-stride.middle)/(2.4*stride.wide)+.5);
    out.push([0,weight*(1-pushed)],[stride.of(1),weight*pushed*left],[stride.of(-1),weight*pushed*(1-left)]);return;
  }
  const k=smooth((p[bend.axis]-bend.at)/bend.band+.5);
  if(k<1)out.push([0,weight*(1-k)]);
  if(k>0)out.push([chest,weight*k]);
}
// Split a limb at its joints, with a soft bend around each one.
export function limbWeights(limb,p,weight,out){
  const {path,chain}=limb;
  if(!path){out.push([limb.bone,weight]);return;}
  const long=path.slice(1).map((q,i)=>span(q,path[i])),total=long.reduce((s,v)=>s+v,0)||1;let best=Infinity,at=0,before=0;
  for(let i=0;i<long.length;i++){
    const a=path[i],d=path[i+1].map((v,k)=>v-a[k]),l=long[i]**2||1,t=p.reduce((s,v,k)=>s+(v-a[k])*d[k],0)/l,open=Math.max(i?0:-9,Math.min(i===long.length-1?9:1,t));
    const gap=Math.hypot(...p.map((v,k)=>v-a[k]-d[k]*open));
    if(gap<best){best=gap;at=before+open*long[i];}
    before+=long[i];
  }
  // A foot turns with everything that lies under the ankle.
  if(limb.kind==='leg'){const under=smooth((limb.ankle[1]-p[1])/(.24*total)+.62);if(under>.999){out.push([limb.end3,weight]);return;}
    const low=smooth((at-long[0])/(.3*total)+.5);out.push([limb.end3,weight*under],[limb.lower,weight*(1-under)*low],[limb.bone,weight*(1-under)*(1-low)]);return;}
  const joints=chain??[limb.bone,limb.lower,limb.end3],cuts=chain?chain.slice(1).map((_,i)=>(i+1)/chain.length*total):[long[0],total],band=(chain?.5/chain.length:.26)*total;
  let left=weight;
  cuts.forEach((c,i)=>{const w=i===1&&!chain?.1*total:band,k=smooth((at-c)/w+(i===1&&!chain?.3:.5));if(k<1)out.push([joints[i],left*(1-k)]);left*=k;});
  if(left>0)out.push([joints.at(-1),left]);
}
