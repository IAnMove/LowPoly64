// Turn an assembly of loose solids into one low-poly skin with a painted
// atlas, a skeleton and a shared set of moves. The design itself is never modified.
import { zlibSync } from 'three/addons/libs/fflate.module.js';
import { invalid } from './object-assembly.js';
import { resultHeader, withObject } from './object-report.js';
import { checkData } from './template-source.js';
import { glbWriter } from './glb-writer.js';
import { rgbPng } from './rgb-png.js';
import { capsule, eachCell, fieldGrid, lookup, near, sample, signedField, skinPieces, smin } from './skin-field.js';
import { decimate, faceVector, surfaceNets, unit } from './skin-mesh.js';
import { bake, charts, pack } from './skin-atlas.js';
import { sheetFrame, skinSheet } from './skin-paint.js';
import { clips } from './skin-motion.js';
import { limbs, limbWeights, skeleton, supportTree, trunkWeights } from './skin-rig.js';
import { findEyes, hand, paw, pincer, shoe, solid } from './skin-sculpt.js';
import { dress, surfacePainter } from './skin-surface.js';

export const skinLooks=Object.freeze({
  psx:{triangles:900,texture:256,bits:5,paint:.85,relief:1.5,samples:3,grid:96,hand:[24,64],shoe:[22,52]},
  ps2:{triangles:2800,texture:512,bits:8,paint:.75,relief:1.3,samples:2,grid:112,hand:[34,150],shoe:[30,130]},
  ps3:{triangles:9000,texture:1024,bits:8,paint:.3,relief:1.15,samples:1,grid:128,hand:[44,460],shoe:[40,340],maps:true},
});
const centre=p=>p.lo.map((v,a)=>(v+p.hi[a])/2);
const colorKey=p=>p.color.map(v=>v>>4).join();

// Small models often hang a whole face or belly in FRONT of its support when
// they mean a mask on it. A solid that covers much of the front is seated.
// Children follow through their own mounts. Nothing else moves.
export function seatFronts(design){
  if(!Array.isArray(design?.parts))return {design,seated:[]};
  const next=structuredClone(design),byName=new Map(next.parts.map(p=>[p.name,p])),seated=[];
  for(const p of next.parts){
    const {to,face,center,gap}=p.attach??{},host=byName.get(to);
    if(face!=='front'||center||gap||!Array.isArray(p.size)||!Array.isArray(host?.size)||p.rotation||host.rotation)continue;
    if(!['sphere','loft','lathe'].includes(p.shape)||p.size[2]<.45*host.size[2])continue;
    if(p.size[0]*p.size[1]<.3*host.size[0]*host.size[1]||Math.abs(p.at?.[2]??0)>.1*p.size[2])continue;
    p.at=[p.at?.[0]??0,p.at?.[1]??0,+((p.at?.[2]??0)-.65*p.size[2]).toFixed(5)];
    seated.push(p.name);
  }
  return {design:seated.length?next:design,seated};
}

function nearestPoint({tris,lo,hi},goal,pull=.18){
  let best=Infinity,at;
  for(let i=0;i<tris.length;i+=3){
    const v=[tris[i],tris[i+1],tris[i+2]],d=Math.hypot(...v.map((x,a)=>x-goal[a]));
    if(d<best){best=d;at=v;}
  }
  return at.map((v,a)=>v+((lo[a]+hi[a])/2-v)*pull);
}
// A nose a finger's width from the snout is moved, never stretched.
function seatSmall(pieces,contact,total,height,axis){
  const moved=[];
  for(const p of pieces){
    if(p.volume>=.015*total||p.part.radial||p.part.repeat||pieces.some(q=>q!==p&&contact(p,q)))continue;
    const hosts=pieces.filter(q=>q!==p&&q.volume>p.volume&&q.part!==p.part),named=hosts.filter(q=>q.part.name===(p.part.attach?.to??p.part.on));
    let best;
    for(const q of named.length?named:hosts){
      const to=nearestPoint(q,centre(p),0),from=nearestPoint(p,to,0),d=to.map((v,a)=>v-from[a]),gap=Math.hypot(...d);
      if(!best||gap<best.gap)best={d,gap};
    }
    if(!best||best.gap>(p.volume<.0015*total?.1:Math.abs(centre(p)[0]-axis)<.1*height?.06:0)*height)continue;
    const shift=best.d.map(v=>v*(1+.012*height/(best.gap||1)));
    for(let i=0;i<p.tris.length;i++)p.tris[i]+=shift[i%3];
    p.lo=p.lo.map((v,a)=>v+shift[a]);p.hi=p.hi.map((v,a)=>v+shift[a]);
    moved.push(p);
    if(p.low)for(let i=0;i<p.low.tris.length;i++)p.low.tris[i]+=shift[i%3];
  }
  return moved;
}

// The author's attach.to says which piece was meant to carry the loose one.
function bridges(pieces,touch,height,figure,root){
  const group=new Map(pieces.map(p=>[p,p])),find=p=>group.get(p)===p?p:find(group.get(p));
  for(const [a,b] of touch)group.set(find(a),find(b));
  const made=[],loose=[],total=pieces.reduce((s,p)=>s+(p.soft?p.volume:0),0);
  const islands=()=>[...new Set(pieces.map(find))].filter(g=>g!==find(root));
  const byDistance=(p,q)=>Math.hypot(...centre(p).map((v,a)=>v-centre(root)[a]))-Math.hypot(...centre(q).map((v,a)=>v-centre(root)[a]));
  for(const g of islands().sort(byDistance)){
    const own=pieces.filter(p=>find(p)===find(g)),others=pieces.filter(p=>find(p)!==find(g)&&p.soft&&!p.glow&&!own.some(q=>q.part===p.part));
    const from=own.filter(p=>p.soft&&!p.glow).sort((a,b)=>b.volume-a.volume)[0];
    if(find(g)===find(root))continue;
    if(!from||!others.length||from.volume<.0015*total){loose.push(...own);continue;}
    const declared=others.filter(p=>own.some(q=>q.part.attach?.to===p.part.name));
    const c=centre(from),flesh=own.filter(p=>p.soft&&!p.glow);
    const carried=others.filter(p=>find(p)===find(root)),hosts=declared.length?declared:carried.length?carried:others;
    const options=hosts.map(p=>{
      const side=Math.sign(c[0]-centre(p)[0]),high=p.lo[1]+.72*(p.hi[1]-p.lo[1]);
      // An arm starts at the shoulder and ends in the middle of the hand.
      if(figure&&p===root&&Math.abs(c[0]-centre(p)[0])>.35*(p.hi[0]-p.lo[0])&&c[1]<high){
        const at=nearestPoint(p,[side>0?p.hi[0]:p.lo[0],high,centre(p)[2]]);
        return {p,q:from,a:c,b:at,limb:true,gap:Math.hypot(...at.map((v,a)=>v-c[a]))};
      }
      // Anything else grows between the two closest ends.
      const near=nearestPoint(p,c,0);
      const {q,a}=flesh.map(q=>{const a=nearestPoint(q,near,0);return {q,a,d:Math.hypot(...a.map((v,k)=>v-near[k]))};}).sort((x,y)=>x.d-y.d)[0];
      const b=nearestPoint(p,a,0);
      return {p,q,a:nearestPoint(q,b),b:nearestPoint(p,a),limb:made.some(m=>m.limb&&m.from===p),gap:Math.hypot(...a.map((v,k)=>v-b[k]))};
    }).sort((x,y)=>x.gap-y.gap);
    const {p,q,a,b,gap,limb}=options[0];
    if(gap>(limb?.42:.25)*height){loose.push(...own);continue;}
    const thick=Math.max(.016*height,Math.min(...q.hi.map((v,k)=>(v-q.lo[k])*.36),.05*height));
    // Sleeves take the colour of the shoulder, other joints that of the part.
    made.push({from:q,to:p,limb,color:(limb?p:q).color,a:limb?centre(q):a,b,ra:thick,rb:Math.min(thick*1.25,.06*height)});
    group.set(find(g),find(p));
  }
  return {made,loose};
}

function build(pieces,look,figure,joints,face){
  const cells=look.grid,grid=fieldGrid(pieces,cells),height=Math.max(...pieces.map(p=>p.hi[1]))-Math.min(...pieces.map(p=>p.lo[1]));
  const span=grid.size*cells,ground=Math.min(...pieces.map(p=>p.lo[1])),margin=.09*span;
  for(const p of pieces)p.near=signedField(grid,p,margin);
  const soft=pieces.filter(p=>p.soft&&!p.glow);
  if(!soft.length)invalid('/parts','No hay volúmenes blandos que fundir.',undefined,'NOTHING_TO_SKIN');
  const total=soft.reduce((s,p)=>s+p.volume,0),largest=Math.max(...soft.map(p=>p.volume));
  // The trunk is central, low and bulky. A big head alone never wins.
  const axis=soft.reduce((s,p)=>s+centre(p)[0]*p.volume,0)/total,rank=p=>(centre(p)[1]-ground)/height-.3*p.volume/largest;
  const trunk=soft.filter(p=>Math.abs(centre(p)[0]-axis)<.2*(p.hi[0]-p.lo[0])&&p.lo[1]>ground+.02*height&&p.volume>.08*largest);
  const root=joints&&soft.find(p=>p.part.name===joints.trunk)||[...(trunk.length?trunk:soft)].sort((a,b)=>rank(a)-rank(b))[0];
  const cache=new Map(),contact=(a,b)=>{
    const key=pieces.indexOf(a)*4096+pieces.indexOf(b);
    if(cache.has(key))return cache.get(key);
    // Compare the cells that both pieces share.
    const from=a.near.a.map((v,k)=>Math.max(v,b.near.a[k])),to=a.near.b.map((v,k)=>Math.min(v,b.near.b[k]));
    let n=0,deep=0;const p=[0,0,0],at=(q,i,j,k)=>q.values[i-q.a[0]+q.n[0]*(j-q.a[1]+q.n[1]*(k-q.a[2]))];
    for(let k=from[2];k<=to[2];k++)for(let j=from[1];j<=to[1];j++)for(let i=from[0];i<=to[0];i++){
      const d=Math.max(at(a.near,i,j,k),at(b.near,i,j,k));
      if(d>.006*span)continue;
      if(d<-.0013*span)deep++;
      n++;p[0]+=i;p[1]+=j;p[2]+=k;
    }
    const result=n?{strength:n+deep,deep,point:p.map((v,i)=>grid.origin[i]+v/n*grid.size)}:undefined;
    cache.set(key,result);cache.set(pieces.indexOf(b)*4096+pieces.indexOf(a),result);
    return result;
  };
  for(const p of seatSmall(pieces,contact,total,height,axis)){
    p.near=signedField(grid,p,margin);p.moved=true;cache.clear();
  }
  // A rod thinner than the grid would vanish when it is fused.
  const thin=p=>{const l=Math.hypot(...p.hi.map((v,a)=>v-p.lo[a]));return Math.sqrt(p.volume/l)<.0165*span&&l>.066*span;};
  const touch=[];
  pieces.forEach((a,i)=>pieces.slice(i+1).forEach(b=>{const c=contact(a,b);if(c&&(c.deep>0||!a.soft||!b.soft||thin(a)||thin(b)))touch.push([a,b]);}));
  const {made,loose}=bridges(pieces,touch,height,figure,root);

  // Petals and other counted repetitions keep the gaps the author drew.
  const counted=p=>p.part.radial?.count>2||p.part.repeat?.count>2;
  // A stalk or a tail counts by its length, unless the grid cannot hold it.
  const long=p=>{const l=Math.hypot(...p.hi.map((v,a)=>v-p.lo[a]));return l>.14*height&&Math.sqrt(p.volume/l)>.0184*span;};
  // Small things that a plan adds to its skeleton stay crisp on their own.
  const body=joints&&new Set([joints.trunk,...joints.limbs.flatMap(l=>l.parts),'neck','belly']),prop=p=>body&&!body.has(p.part.name.replace(/_X$/,''))&&p.volume<.035*total&&!long(p);
  // A nose of the same colour grows out of the face.
  const bare=new Set(joints?.face?.bare),skull=joints?.face&&soft.find(p=>p.part.name===joints.face.flesh),grown=p=>skull&&bare.has(p.part.name)&&colorKey(p)===colorKey(skull)||p.part.name===joints?.face?.nose&&skull&&Math.hypot(...p.color.map((v,a)=>v-skull.color[a]))<60;
  // The rims of a pair of glasses are never flesh nor paint.
  const crisp=new Set(joints?.face?.crisp),rim=p=>crisp.has(p.part.name.replace(/_X$/,''));
  let base=soft.filter(p=>!rim(p)&&!counted(p)&&!thin(p)&&((p.volume>.004*total||long(p))&&!prop(p)||grown(p))||made.some(b=>b.from===p));
  for(const b of made){
    b.distance=capsule(b.a,b.b,b.ra,b.rb);
    const r=Math.max(b.ra,b.rb),lo=b.a.map((v,a)=>Math.min(v,b.b[a])-r),hi=b.a.map((v,a)=>Math.max(v,b.b[a])+r);
    b.near=sample(grid,lo,hi,margin,b.distance);
  }
  const side=p=>{const x=centre(p)[0]-(root.lo[0]+root.hi[0])/2;return Math.abs(x)<.25*(p.hi[0]-p.lo[0])?0:Math.sign(x);};
  const state={grid,height,span,ground,root,marks:joints?.marks,side,base,made,contact,pieces,ends:[],sculpted:[]};
  anatomy(state,joints);
  if(figure)ends(state,look);
  base=state.base;
  // A wing or a fin thinner than a cell would come out full of holes, and
  // its torn edges would take the triangles of the whole body.
  for(const p of base){
    const lean=sheetness(p),want=1.7*grid.size;
    if(lean<want)for(let i=0;i<p.near.values.length;i++)p.near.values[i]-=(want-lean)/2;
  }
  // Blend each half with the centre and join both with a plain minimum.
  // Two boots standing side by side never melt into one.
  const skin=new Float32Array(grid.length).fill(1e9);
  for(const half of figure?[-1,1]:[0]){
    const colors=new Map(),one=new Float32Array(grid.length).fill(1e9),here=p=>!half||side(p)!==-half;
    for(const p of base)if(here(p))colors.set(colorKey(p),[...(colors.get(colorKey(p))??[]),p]);
    for(const list of colors.values()){
      const f=new Float32Array(grid.length).fill(1e9);
      for(const p of list)eachCell(grid,p.near,(c,v)=>{f[c]=smin(f[c],v,.055*span);});
      for(let c=0;c<f.length;c++)if(f[c]<1e8)one[c]=smin(one[c],f[c],.02*span);
    }
    for(const b of made)if(here(b.from))eachCell(grid,b.near,(c,v)=>{one[c]=smin(one[c],v,.035*span);});
    for(let c=0;c<one.length;c++)if(one[c]<skin[c])skin[c]=one[c];
  }
  // The eyeball swells under the same skin that the painter draws on.
  const eyes=(joints?.face?.features??[]).filter(f=>f.kind==='eye');
  for(const {at,n,w,h} of eyes){
    const b=.34*h,r=Math.max(w,h),reach=(x,y,z)=>{
      const d=[x-at[0],y-at[1],z-at[2]],o=d[0]*n[0]+d[1]*n[1]+d[2]*n[2],l=Math.sqrt(Math.max(0,d[0]**2+d[1]**2+d[2]**2-o*o));
      return (Math.hypot(l/(.96*r),o/b)-1)*b;
    };
    eachCell(grid,sample(grid,at.map(v=>v-r),at.map(v=>v+r),2*grid.size,reach),(c,v)=>{if(v<skin[c])skin[c]=smin(skin[c],v,.004*span);});
  }
  // A detail that barely rises above the skin becomes paint.
  const isBase=new Set([...base,...state.ends]),kept=[...state.sculpted],painted=[];
  for(const p of pieces)if(!isBase.has(p)){
    let rise=0,buried=true;
    const check=(...v)=>{const d=lookup(grid,skin,...v);rise=Math.max(rise,d);if(d>0)buried=false;},t=p.tris;
    for(let i=0;i<t.length;i+=3)check(t[i],t[i+1],t[i+2]);
    // Both ends of a mast can be buried while its middle is in plain sight.
    for(let i=0;i<t.length;i+=9)check(...[0,1,2].map(a=>(t[i+a]+t[i+3+a]+t[i+6+a])/3));
    p.rise=rise;
    if(buried)continue;
    (rise<.028*span&&!p.glow&&!rim(p)&&!made.some(b=>b.to===p)?painted:kept).push(p);
  }
  Object.assign(state,{kept,painted});
  const all=skin.slice();
  for(const p of kept)eachCell(grid,p.near,(c,v)=>{all[c]=Math.min(all[c],v);});
  state.patches=figure?patches(state,all,face,look):[];
  // Loose pieces take at most half of the budget, and the body the rest.
  const count=p=>(p.low??p).tris.length/9,flaps=state.patches.reduce((n,p)=>n+p.tris.length,0),wanted=kept.reduce((n,p)=>n+count(p),0);
  if(wanted+flaps>.5*look.triangles){
    const heavy=kept.filter(p=>!p.image&&count(p)>24),light=wanted-heavy.reduce((n,p)=>n+count(p),0),k=Math.max(.2,(.5*look.triangles-flaps-light)/(wanted-light||1));
    for(const p of heavy)p.low=lighter(p.low??p,Math.max(16,Math.floor(count(p)*k)));
  }
  const spare=kept.reduce((n,p)=>n+count(p),0)+flaps,target=Math.max(look.triangles*.35,look.triangles-spare);
  const accents=[...painted,...base.filter(p=>p.volume<.02*total||p.part.marks)];
  const gaze=p=>eyes.some(f=>Math.hypot(...p.map((v,a)=>v-f.at[a]))<1.5*Math.max(f.w,f.h)),mouths=joints?.face?.features??[];
  const detail=p=>gaze(p)?look.maps?4:7:accents.some(q=>p.every((v,a)=>v>q.lo[a]-.01*span&&v<q.hi[a]+.01*span))?3:1;
  const front=p=>gaze(p)||mouths.some(f=>Math.hypot(...p.map((v,a)=>v-f.at[a]))<1.2*f.w)||base.some(q=>q.art&&p.every((v,a)=>v>q.lo[a]-.01*span&&v<q.hi[a]+.01*span));
  const dense=surfaceNets(grid,skin);
  const mesh=decimate(dense,Math.round(target),detail);
  const hover=loose.filter(p=>kept.includes(p)&&!pieces.some(q=>q!==p&&contact(p,q)));
  return Object.assign(state,{moved:pieces.filter(p=>p.moved),loose:hover,skin,all,mesh,detail,front});
}

// Thickness of a piece that is wide in two directions, or Infinity.
function sheetness(p){
  let area=0;const t=p.tris;
  for(let i=0;i<t.length;i+=9)area+=Math.hypot(...faceVector([t[i],t[i+1],t[i+2]],[t[i+3],t[i+4],t[i+5]],[t[i+6],t[i+7],t[i+8]]))/2;
  const thick=2*p.volume/area,[,wide]=p.hi.map((v,a)=>v-p.lo[a]).sort((a,b)=>b-a);
  return wide>7*thick&&wide*wide>2*p.volume/thick*.35?thick:Infinity;
}

function lighter({tris},target){
  const ids=new Map(),vertices=[],faces=[];
  for(let i=0;i<tris.length;i+=9){
    const f=[0,3,6].map(o=>{const p=[...tris.subarray(i+o,i+o+3)],key=p.map(v=>v.toFixed(5)).join();if(!ids.has(key))ids.set(key,vertices.push(p)-1);return ids.get(key);});
    if(new Set(f).size===3)faces.push(f);
  }
  const mesh=decimate({vertices,faces},target,()=>1,true),out=new Float64Array(mesh.faces.length*9);
  mesh.faces.forEach((f,i)=>f.forEach((v,k)=>out.set(mesh.vertices[v],i*9+k*3)));
  return {tris:out};
}

// Closed lids and an open mouth wait inside the head. A move brings them out
// for an instant, so a face blinks and talks without a second texture.
function patches({grid,height},field,face,look){
  const turns=look.maps?16:8,U=height/100,list=[];
  for(const f of face?.features??[]){
    const eye=f.kind==='eye';
    if(!eye&&f.kind!=='mouth'&&f.kind!=='muzzle')continue;
    const [cx,cy,rx,ry]=eye?[0,0,...f.piece?[1.18,1.18]:[1.25,1.25]]:f.kind==='mouth'?[0,-.14,1.2,.86]:[0,-.36,.95,.72],slope=[0,0,0],reach=Math.max(f.w,f.h);
    const vertex=(u,v)=>{
      const p=f.at.map((c,a)=>c+f.u[a]*u*f.w+f.v[a]*v*f.h+f.n[a]*1.3*reach);let d;
      for(let i=0;i<40&&(d=lookup(grid,field,...p))>.02*U;i++)for(let a=0;a<3;a++)p[a]-=f.n[a]*Math.min(d,.4*reach)*.8;
      lookup(grid,field,...p,slope);const n=unit(slope);
      return {p:p.map((v,a)=>v+n[a]*.3*U),n};
    };
    const rings=[[vertex(cx,cy)],...[.55,1].map(r=>Array.from({length:turns},(_,i)=>{const t=i/turns*2*Math.PI;return vertex(cx+rx*r*Math.cos(t)*f.side,cy+ry*r*Math.sin(t));}))];
    const tris=[],add=(...v)=>{const n=faceVector(...v.map(q=>q.p));if(Math.hypot(...n)>1e-12)tris.push(n[0]*f.n[0]+n[1]*f.n[1]+n[2]*f.n[2]<0?[v[0],v[2],v[1]]:v);};
    for(let i=0;i<turns;i++){
      const j=(i+1)%turns,[c]=rings[0],[a,b]=[rings[1],rings[2]];
      add(c,a[i],a[j]);add(a[i],b[i],b[j]);add(a[i],b[j],a[j]);
    }
    // Few flat sides cut through a round eyeball, so lift the lid clear of it.
    let sunk=0;
    for(const t of tris)for(const w of [[1,1,1],[1,1,0],[0,1,1],[1,0,1]]){
      const sum=w[0]+w[1]+w[2],d=lookup(grid,field,...[0,1,2].map(a=>t.reduce((s,q,k)=>s+q.p[a]*w[k],0)/sum));
      sunk=Math.max(sunk,.12*U-d);
    }
    if(eye&&sunk>0)for(const q of rings.flat())q.p=q.p.map((v,a)=>v+(q.n[a]+.4*f.n[a])*Math.min(sunk,.3*reach));
    list.push({name:eye?'blink'+(f.side>0?'_left':'_right'):'talk',feature:f,tris,at:f.at,hide:f.n.map(v=>-v*(1.5*reach+3*U))});
  }
  return list;
}

// Limbs are found before the skin is made, so their ends can be reshaped.
function anatomy(state,joints){
  state.floats=joints?.floats;
  const {base,made,contact,root,height,ground,pieces,side}=state;
  // Joining capsules take part as if they were pieces of the model.
  const link=(a,b)=>{
    const m=made.find(m=>m.from===a&&m.to===b||m.from===b&&m.to===a);
    if(m)return {strength:1e6,point:m.b};
    // The left leg never hangs from the right one.
    if(a!==root&&side(a)*side(b)<0)return;
    const c=contact(a,b),declared=b.part.attach?.to===a.part.name||[b.part.from?.to,b.part.to?.to].includes(a.part.name);
    return c&&declared?{...c,strength:c.strength*50}:c;
  };
  const loose=pieces.filter(p=>!base.includes(p));
  const tree=supportTree(base,link,root),low=p=>Math.min(p.lo[1],...loose.filter(q=>q.lo[1]<p.lo[1]&&contact(p,q)).map(q=>q.lo[1]));
  state.limbs=joints?declaredLimbs(joints,base,tree,root,pieces):limbs(base,tree,root,height,ground,low);
  state.owner=new Map();for(const l of state.limbs)for(const p of l.pieces)state.owner.set(p,l);
  if(joints)strands(state);
}

// A soft thin stroke that is held by one end swings on its own: a tentacle,
// an antenna, the ends of a scarf. Rods, metal and wood stay stiff.
function strands(state){
  const {pieces,contact,owner,limbs:parts,root,height}=state,head=parts.find(l=>l.kind==='head');
  for(const p of pieces){
    const {path,shape,material}=p.part;
    if(shape!=='sweep'||path?.length<2||owner.get(p)&&owner.get(p)!==head||/metal|wood|steel|gold/.test(material??''))continue;
    const flip=p.part.mirror&&centre(p)[0]*path.reduce((s,q)=>s+q[0],0)<0?-1:1,line=path.map(([x,y,z])=>[x*flip,y,z]);
    const box=[0,1,2].map(a=>(Math.min(...line.map(q=>q[a]))+Math.max(...line.map(q=>q[a])))/2),at=line.map(q=>q.map((v,a)=>v+centre(p)[a]-box[a]));
    const gap=(a,b)=>Math.hypot(...a.map((v,k)=>v-b[k])),long=at.slice(1).reduce((s,q,i)=>s+gap(q,at[i]),0),thick=path.reduce((s,q)=>s+q[3],0)/path.length;
    const held=pieces.filter(q=>q!==p).map(q=>({q,c:contact(p,q)})).filter(x=>x.c),near=held.map(({c})=>gap(c.point,at[0])<gap(c.point,at.at(-1)));
    if(!held.length||long<.13*height||near.some(v=>v!==near[0]))continue;
    const [start,end]=near[0]?[at[0],at.at(-1)]:[at.at(-1),at[0]],host=held.sort((a,b)=>b.c.strength-a.c.strength)[0].q;
    if(held.some(({c})=>gap(c.point,start)>.4*long))continue;
    const top=head&&host===head.pieces.find(q=>q.part.name==='head');
    if(!(top?thick<.14*long:host===root&&thick<.3*long&&path.length>2))continue;
    const limb={kind:top?'antenna':'strand',side:Math.abs(centre(p)[0]-centre(root)[0])<.03*height?0:Math.sign(centre(p)[0]-centre(root)[0]),front:true,parts:[],pieces:[p],from:start,to:end,mid:at.length>2?at[Math.floor(at.length/2)]:undefined,order:parts.length};
    const old=owner.get(p);if(old)old.pieces.splice(old.pieces.indexOf(p),1);
    parts.push(limb);owner.set(p,limb);
  }
}

// The longest direction of a slender piece, or nothing for a compact one.
function rodOf({tris}){
  const c=[0,0,0],n=tris.length/3;
  for(let i=0;i<tris.length;i++)c[i%3]+=tris[i]/n;
  const m=[0,0,0,0,0,0];
  for(let i=0;i<tris.length;i+=3){const [x,y,z]=[tris[i]-c[0],tris[i+1]-c[1],tris[i+2]-c[2]];m[0]+=x*x;m[1]+=x*y;m[2]+=x*z;m[3]+=y*y;m[4]+=y*z;m[5]+=z*z;}
  let v=[.3,1,.2];
  for(let i=0;i<24;i++)v=unit([m[0]*v[0]+m[1]*v[1]+m[2]*v[2],m[1]*v[0]+m[3]*v[1]+m[4]*v[2],m[2]*v[0]+m[4]*v[1]+m[5]*v[2]]);
  let along=0,across=0;
  for(let i=0;i<tris.length;i+=3){const d=[tris[i]-c[0],tris[i+1]-c[1],tris[i+2]-c[2]],t=d[0]*v[0]+d[1]*v[1]+d[2]*v[2];along=Math.max(along,Math.abs(t));across=Math.max(across,Math.hypot(...d.map((x,a)=>x-t*v[a])));}
  return along>2.6*across?{centre:c,direction:v,along}:undefined;
}

// A round end becomes a hand, a shoe or a paw of the same size and colour.
function ends(state,look){
  const {limbs:parts,pieces,made,owner,grid,span,contact}=state,legs=parts.filter(l=>l.kind==='leg').length,done=new Set();
  const round=p=>{const s=p.hi.map((v,a)=>v-p.lo[a]);return p.soft&&!p.part.marks&&!p.detail&&p.part.shape==='sphere'&&Math.max(...s)<3.2*Math.min(...s)?s:undefined;};
  for(const limb of parts){
    if(limb.kind!=='arm'&&(limb.kind!=='leg'||legs!==2))continue;
    const length=Math.hypot(...limb.to.map((v,a)=>v-limb.from[a])),far=p=>Math.hypot(...centre(p).map((v,a)=>v-limb.from[a]));
    const arm=limb.kind==='arm',last=[...limb.pieces,...pieces.filter(p=>arm&&!state.base.includes(p)&&!done.has(p)&&far(p)>.75*length&&limb.pieces.some(q=>contact(p,q)))].filter(p=>(arm||p.lo[1]<state.ground+.05*state.height)&&round(p)&&(!limb.parts||limb.parts.includes(p.part.name.replace(/_X$/,'')))).sort((a,b)=>far(b)-far(a))[0],s=last&&round(last),at=last&&centre(last);
    if(!s||far(last)<.4*length)continue;
    // The end of the sleeve tells the direction and the thickness.
    const before=limb.pieces.filter(p=>p!==last&&!(arm&&done.has(p))),joined=made.find(m=>m.from===last),r=(s[0]+s[1]+s[2])/6,near=[];
    for(const p of before)for(let i=0;i<p.tris.length;i+=3){const v=[p.tris[i],p.tris[i+1],p.tris[i+2]],d=Math.hypot(...v.map((x,a)=>x-at[a]));if(d<(arm?3.2*r:1e9)&&(arm||v[1]<last.hi[1]+.9*s[1]))near.push(v);}
    if(!near.length&&!joined)continue;
    const middle=near.length?[0,1,2].map(a=>near.reduce((t,v)=>t+v[a],0)/near.length):joined.b;
    const thick=near.length&&!arm?Math.max(...near.map(v=>v[0]))-Math.min(...near.map(v=>v[0])):1.2*r;
    let shape;
    if(arm){
      // A rod runs through the hand. The arm itself ends there.
      const held=pieces.map(p=>{
        const rod=p!==last&&!done.has(p)&&p.volume>.02*last.volume&&contact(p,last)&&rodOf(p);
        if(!rod)return;
        const t=rod.direction.reduce((v,x,a)=>v+x*(at[a]-rod.centre[a]),0);
        return Math.hypot(...at.map((v,a)=>v-rod.centre[a]-t*rod.direction[a]))<.7*r&&Math.abs(t)<rod.along-1.1*r?{...rod,p}:undefined;
      }).find(Boolean);
      if(held&&limb.pieces.includes(held.p)){limb.pieces.splice(limb.pieces.indexOf(held.p),1);done.add(held.p);}
      shape=limb.grip==='pincer'?pincer({at,radius:1.1*r,along:at.map((v,a)=>v-middle[a]),side:limb.side}):hand({at,radius:1.2*r,along:at.map((v,a)=>v-middle[a]),side:limb.side,rod:held?.direction});
    }else{
      if(s[1]>1.3*s[2]||s[2]>3*s[0])continue;
      const leg=before[0]??joined?.to,bare=leg&&colorKey(leg)===colorKey(last);
      shape=(bare?paw:shoe)(last,[middle[0],last.lo[1],near.length?middle[2]:at[2]],Math.min(thick,1.5*s[0]),.4);
    }
    const [cells,triangles]=arm?look.hand:look.shoe,tris=solid(shape,cells,triangles),lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
    for(let i=0;i<tris.length;i++){lo[i%3]=Math.min(lo[i%3],tris[i]);hi[i%3]=Math.max(hi[i%3],tris[i]);}
    const piece={id:last.id,part:last.part,copy:last.copy,color:last.color,tris,uvs:new Float32Array(tris.length/3*2),lo,hi,volume:last.volume,soft:true,smooth:true,
      shoe:!arm&&!!shape.sole,near:sample(grid,shape.lo,shape.hi,.05*span,shape.distance),
      ...(shape.sole?{tone:(x,y)=>y<shape.sole?.42:y<shape.sole+.012*state.height?.7:1}:{})};
    owner.set(piece,limb);if(limb.pieces.includes(last))limb.pieces.splice(limb.pieces.indexOf(last),1,piece);else limb.pieces.push(piece);limb.end=last;
    done.add(last);state.sculpted.push(piece);state.ends.push(last);
  }
  state.base=state.base.filter(p=>!done.has(p));
}

function triangles(state,face){
  const {mesh,kept}=state,sum=mesh.vertices.map(()=>[0,0,0]),tris=[];
  for(const f of mesh.faces){const n=faceVector(...f.map(v=>mesh.vertices[v]));for(const v of f)n.forEach((x,a)=>{sum[v][a]+=x;});}
  const normals=sum.map(unit),look=(face?.features??[]).filter(f=>f.kind==='eye'||f.kind==='mouth');
  // Artists turn the normals of a face towards the light, or the cheeks and
  // the chin go dark in every room. Only what looks down in front changes.
  if(look.length){
    const at=[0,1,2].map(a=>look.reduce((s,f)=>s+f.at[a],0)/look.length),reach=2.1*Math.max(...look.map(f=>Math.hypot(...f.at.map((v,a)=>v-at[a]))),.02);
    mesh.vertices.forEach((v,i)=>{
      const n=normals[i],near=1-Math.hypot(...v.map((c,a)=>c-at[a]))/reach;
      if(near>0&&n[2]>.15&&n[1]<.2)normals[i]=unit([n[0],n[1]+(.2-n[1])*Math.min(1,2.5*near),n[2]]);
    });
  }
  for(const f of mesh.faces){
    const p=f.map(v=>mesh.vertices[v]),face=unit(faceVector(...p));
    tris.push({group:0,v:f,p,n:f.map(v=>Math.hypot(...normals[v])>.5?normals[v]:Math.hypot(...face)>.5?face:[0,1,0])});
  }
  let id=mesh.vertices.length;
  kept.forEach((piece,k)=>{
    const ids=new Map(),list=[],{tris:source}=piece.low??piece;
    for(let i=0;i<source.length;i+=9){
      const p=[0,3,6].map(o=>[...source.subarray(i+o,i+o+3)]),n=faceVector(...p);
      if(Math.hypot(...n)<1e-9)continue;
      list.push({group:k+1,piece,i,p,face:unit(n),v:p.map(q=>{const s=q.map(x=>x.toFixed(5)).join();if(!ids.has(s))ids.set(s,id++);return ids.get(s);})});
    }
    for(const t of list)t.n=t.v.map(v=>{
      const s=[0,0,0];
      for(const u of list)if(u.v.includes(v)&&u.face.reduce((d,x,a)=>d+x*t.face[a],0)>(piece.smooth?-.2:.6))u.face.forEach((x,a)=>{s[a]+=x;});
      return Math.hypot(...s)>1e-6?unit(s):t.face;
    });
    tris.push(...list);
  });
  state.patches.forEach((patch,k)=>{
    const ids=new Map();
    for(const f of patch.tris)tris.push({group:kept.length+k+1,patch,p:f.map(v=>v.p),n:f.map(v=>v.n),v:f.map(v=>{if(!ids.has(v))ids.set(v,id++);return ids.get(v);})});
  });
  return tris;
}

const ahead=[0,0,1];
function paintAtlas(state,tris,look,images,face){
  const {detail,front,limbs:parts}=state,middle=t=>t.p[0].map((v,a)=>(v+t.p[1][a]+t.p[2][a])/3),head=parts.find(l=>l.kind==='head');
  const crown=p=>head?.pieces.some(q=>p.every((v,a)=>v>=q.lo[a]&&v<=q.hi[a]));
  const list=charts(tris,t=>{const c=middle(t);return t.piece?t.piece.smooth?1.35:1.1:t.patch||front(c)?2.6:detail(c)>1?1.7:crown(c)?1.5:1;},t=>!t.piece&&!t.patch&&(face?.features??[]).find(f=>Math.hypot(...middle(t).map((v,a)=>v-f.at[a]))<1.9*Math.max(f.w,f.h))&&Math.abs((face?.features??[])[0].n[0])<.8?ahead:undefined);
  const layout=pack(list,look.texture);
  for(const t of tris)t.texel/=layout.scale;
  state.wear=dress(state,face);
  const texel=surfacePainter(state,tris,{...look,texelSize:1/layout.scale},{images,face});
  return bake(tris,list,layout,look.texture,texel,{bits:look.bits,samples:look.samples,channels:look.maps?9:3});
}

// A plan that starts from the skeleton already knows its limbs. Its points
// are relative to the trunk. Loose extras still follow their support.
function declaredLimbs({limbs},base,{parent},root,pieces){
  const mid=centre(root),owner=new Map(),place=v=>v?.map((c,a)=>c+mid[a]),hung=new Set(['cape','hair','ear']);
  const parts=limbs.map(l=>({...l,from:place(l.from),to:place(l.to),mid:place(l.mid),ankle:place(l.ankle),
    pieces:(hung.has(l.kind)?pieces:base).filter(p=>l.parts.includes(p.part.name.replace(/_X$/,''))&&(!l.side||(centre(p)[0]-mid[0])*l.side>0))})).filter(l=>l.pieces.length);
  for(const l of parts)for(const p of l.pieces)owner.set(p,l);
  for(const p of base)if(p!==root&&!owner.has(p)){
    let up=parent.get(p);
    while(up&&!owner.has(up))up=parent.get(up);
    if(up){owner.set(p,owner.get(up));owner.get(up).pieces.push(p);}
  }
  return parts;
}

function rig(state,tris){
  const {base,made,contact,root,span,kept,ends,limbs:parts,owner,grid,patches:faces}=state,bones=skeleton(root,parts,state.ground);
  const skull=Math.max(0,bones.findIndex(b=>b.limb?.kind==='head')),names=new Set();
  for(const p of faces){let name=p.name;for(let i=2;names.has(name);i++)name=p.name+'_'+i;names.add(name);p.bone=bones.push({name,at:p.at,parent:skull,patch:p.name.split('_')[0],hide:p.hide,feature:p.feature})-1;}
  const memo=new Map(),band=.035*span;
  const at=p=>{
    const key=p.map(v=>v.toFixed(5)).join();
    if(memo.has(key))return memo.get(key);
    const d=base.map(q=>{
      if(q.lo.some((v,a)=>p[a]<v-2.5*band)||q.hi.some((v,a)=>p[a]>v+2.5*band))return Infinity;
      return near(grid,q.near,...p);
    });
    const links=made.map(m=>m.distance(...p)),low=Math.min(...d,...links),out=[];
    const spread=(limb,v)=>{const w=Math.max(0,1-(v-low)/band)**2;if(w)limb?limbWeights(limb,p,w,out):trunkWeights(bones,p,w,out);};
    if(low===Infinity)trunkWeights(bones,p,1,out);
    else{d.forEach((v,i)=>spread(owner.get(base[i]),v));made.forEach((m,i)=>spread(owner.get(m.from),links[i]));}
    const sum=new Map();for(const [b,w] of out)sum.set(b,(sum.get(b)??0)+w);
    const top=[...sum].sort((a,b)=>b[1]-a[1]).slice(0,4),total=top.reduce((s,x)=>s+x[1],0);
    const r=top.map(([b,w])=>[b,w/total]);memo.set(key,r);return r;
  };
  // Hard accessories stay rigid. They follow the piece that supports them.
  // Cloth and hair bend along their own links.
  const ride=new Map(),flex=new Map(),solidBase=[...base,...ends],size=p=>Math.hypot(...p.hi.map((v,a)=>v-p.lo[a]));
  const seat=(p,bone,limb)=>{
    ride.set(p,[[bone,1]]);
    // What a hand holds decides which one strikes.
    if(limb?.kind==='arm'&&bone===limb.end3)limb.load=(limb.load??0)+size(p);
    const {stride}=bones;
    if(!limb&&p.soft&&stride&&p.lo[1]<stride.y-.25*stride.long&&p.hi[0]-p.lo[0]>.8*(root.hi[0]-root.lo[0]))flex.set(p,v=>{const w=[];trunkWeights(bones,v,1,w);return w;});
  };
  const waiting=[];
  for(const p of kept){
    const own=owner.get(p);
    if(own?.chain){flex.set(p,v=>{const out=[];limbWeights(own,v,1,out);return out;});ride.set(p,[[own.bone,1]]);continue;}
    if(p.smooth){ride.set(p,[[own.end3??own.bone,1]]);continue;}
    // A cuff belongs to the forearm that wears it, not to the hand.
    const worn=!own&&parts.find(l=>l.parts?.includes(p.part.name.replace(/_X$/,''))&&(!l.side||(centre(p)[0]-centre(root)[0])*l.side>0));
    if(worn){const out=[];limbWeights(worn,centre(p),1,out);ride.set(p,[[out.sort((a,b)=>b[1]-a[1])[0][0],1]]);continue;}
    waiting.push(p);
  }
  const from=(p,host)=>{
    const limb=owner.get(host),out=[];
    if(limb&&limb.end===host)out.push([limb.end3??limb.bone,1]);
    else if(limb)limbWeights(limb,centre(p),1,out);
    else trunkWeights({...bones,stride:undefined},centre(p),1,out);
    seat(p,out.sort((a,b)=>b[1]-a[1])[0][0],limb);
  };
  // First what touches the body, then what hangs from something that does:
  // the head of a hammer follows its handle and the handle follows the hand.
  while(waiting.length){
    const before=waiting.length;
    for(const last of [false,true]){
      for(const p of [...waiting]){
        const declared=p.part.attach?.to??p.part.on,mid=centre(p),away=q=>Math.hypot(...centre(q).map((v,a)=>v-mid[a]));
        let host=solidBase.filter(q=>q.part.name===declared).sort((a,b)=>away(a)-away(b))[0];
        // Straps and buckles touch arms too, but they belong to the trunk.
        host??=solidBase.map(q=>({q,s:(contact(p,q)?.strength??0)*(q===root?8:1)})).filter(x=>x.s).sort((a,b)=>b.s-a.s)[0]?.q;
        // So does a bag that a passing hand happens to brush.
        if(!declared&&host&&host!==root&&p.volume>host.volume&&contact(p,root))host=root;
        const other=kept.filter(q=>q!==p&&ride.has(q)&&!flex.has(q)).map(q=>({q,s:q.part.name===declared?1e9:contact(p,q)?.strength??0})).filter(x=>x.s).sort((a,b)=>b.s-a.s)[0]?.q;
        if(host)from(p,host);
        else if(other){const bone=ride.get(other)[0][0];seat(p,bone,bones[bone].limb);}
        else if(last&&waiting.length===before)from(p,[...solidBase].sort((a,b)=>away(a)*(a===root?.55:1)-away(b)*(b===root?.55:1))[0]);
        else continue;
        waiting.splice(waiting.indexOf(p),1);
      }
      if(waiting.length<before)break;
    }
  }
  for(const l of parts)if(l.kind==='arm')l.load=(l.load??0)+l.pieces.filter(p=>p!==l.end&&!p.smooth&&!l.parts?.includes(p.part.name.replace(/_X$/,''))&&centre(p).every((v,a)=>Math.abs(v-l.to[a])<.5*size(p))&&size(p)>.35*state.height).reduce((n,p)=>n+size(p),0);
  for(const t of tris)t.w=t.patch?[0,1,2].map(()=>[[t.patch.bone,1]]):flex.has(t.piece)?t.p.map(flex.get(t.piece)):t.piece?[0,1,2].map(()=>ride.get(t.piece)):t.p.map(at);
  bones.floats=!!state.floats;
  return bones;
}

// The horizontal axis of the chart, laid on the surface at one corner.
function tangent(u,n){
  const k=u.reduce((s,v,a)=>s+v*n[a],0),t=unit(u.map((v,a)=>v-k*n[a]));
  return Math.hypot(...t)>.5?t:Math.abs(n[1])<.9?unit([n[2],0,-n[0]]):[1,0,0];
}
function half(data,size){
  const n=size/2,out=new Uint8Array(n*n*3);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++)for(let k=0;k<3;k++){
    const q=(2*y*size+2*x)*3+k;
    out[(y*n+x)*3+k]=(data[q]+data[q+3]+data[q+size*3]+data[q+size*3+3])/4;
  }
  return out;
}

// A style that paints the face again needs to know what the eye was like.
const hex=c=>'#'+c.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
function eyeNote({n,w,h,style}){
  return {n:n.map(v=>+v.toFixed(3)),w:+w.toFixed(4),h:+h.toFixed(4),iris:hex(style.iris),mood:style.mood,...(style.white?{white:hex(style.white)}:{}),...(style.brow?{brow:hex(style.brow)}:{})};
}

// The colours that the author chose, without the light painted on them.
function palette(pieces,marks=[],face){
  const found=new Set(pieces.map(p=>hex(p.color))),add=v=>{if(/^#[0-9a-f]{6}/i.test(v??''))found.add(v.slice(0,7).toLowerCase());};
  for(const m of marks)add(m.ink);
  for(const p of pieces){add(p.part.detail?.ink);for(const m of p.part.marks??[])add(m.color);}
  for(const f of face?.features??[])if(f.kind!=='eye'&&Array.isArray(f.style.color))found.add(hex(f.style.color));
  return [...found].slice(0,48);
}

function write({name,says,colours},tris,[rgb,normal,orm],look,bones,motion){
  const writer=glbWriter(name),{doc,block,accessor}=writer,index=[],seen=new Map(),data={p:[],n:[],t:[],j:[],w:[],g:[]};
  for(const t of tris)for(let k=0;k<3;k++){
    const key=[t.v[k],...t.uv[k].map(v=>v.toFixed(6)),...t.n[k].map(v=>v.toFixed(3))].join();
    if(!seen.has(key)){
      seen.set(key,data.p.length/3);
      data.p.push(...t.p[k]);data.n.push(...t.n[k]);data.t.push(...t.uv[k]);
      if(normal)data.g.push(...tangent(t.u,t.n[k]),1);
      if(bones)for(let i=0;i<4;i++){const [bone=0,weight=0]=t.w[k][i]??[];data.j.push(weight?bone:0);data.w.push(weight);}
    }
    index.push(seen.get(key));
  }
  const picture=(data,size)=>({bufferView:block(rgbPng(size,size,data,zlibSync)),mimeType:'image/png'});
  doc.images=[picture(rgb,look.texture)];
  const pixel=look.bits<8;
  doc.samplers=[{magFilter:pixel?9728:9729,minFilter:pixel?9728:9987,wrapS:33071,wrapT:33071}];
  const material={name:'skin',pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:1,baseColorTexture:{index:0}}};
  const attributes={POSITION:accessor(data.p,3,34962,true),NORMAL:accessor(data.n,3,34962),TEXCOORD_0:accessor(data.t,2,34962)};
  if(normal){
    doc.images.push(picture(normal,look.texture),picture(half(orm,look.texture),look.texture/2));
    Object.assign(material,{normalTexture:{index:1},occlusionTexture:{index:2}});
    Object.assign(material.pbrMetallicRoughness,{metallicFactor:1,metallicRoughnessTexture:{index:2}});
    attributes.TANGENT=accessor(data.g,4,34962);
  }
  doc.textures=doc.images.map((_,source)=>({source,sampler:0}));
  doc.materials.push(material);
  const body={name:'skin',mesh:0};
  if(bones){
    const joints=block(Uint8Array.from(data.j),34962);
    attributes.JOINTS_0=doc.accessors.push({bufferView:joints,componentType:5121,count:data.j.length/4,type:'VEC4'})-1;
    attributes.WEIGHTS_0=accessor(data.w,4,34962);
    const first=doc.nodes.length;
    bones.forEach(b=>{
      const from=b.parent<0?[0,0,0]:bones[b.parent].at;
      doc.nodes.push({name:b.name,translation:b.at.map((v,a)=>v-from[a]+(b.hide?.[a]??0)),...(b.patch==='blink'?{extras:{eye:eyeNote(b.feature)}}:{})});
    });
    bones.forEach((b,i)=>{if(b.parent>=0)(doc.nodes[first+b.parent].children??=[]).push(first+i);});
    const inverse=Float32Array.from(bones.flatMap(b=>[1,0,0,0,0,1,0,0,0,0,1,0,-b.at[0],-b.at[1],-b.at[2],1]));
    const view=block(new Uint8Array(inverse.buffer));
    const matrices=doc.accessors.push({bufferView:view,componentType:5126,count:bones.length,type:'MAT4'})-1;
    doc.skins=[{joints:bones.map((_,i)=>first+i),inverseBindMatrices:matrices,skeleton:first}];
    body.skin=0;doc.scenes[0].nodes.push(first);
    const keys=writer.pool();
    doc.animations=motion.map(({name:id,loop,speed,tracks,shows})=>{
      const channels=[],samplers=[];
      const put=(node,path,values,size,own,step)=>{samplers.push({input:keys.add(own,1,true),output:keys.add(values,size),interpolation:step?'STEP':'LINEAR'});channels.push({sampler:samplers.length-1,target:{node,path}});};
      for(const {bone,path,times,values} of tracks){
        const rest=doc.nodes[first+bone].translation;
        put(first+bone,path,(path==='translation'?values.map(v=>v.map((c,a)=>c+rest[a])):values).flat(),path==='rotation'?4:3,times);
      }
      // A patch is either in place or hidden. There is nothing in between.
      for(const {bone,times:when,on} of shows){
        const b=bones[bone],from=bones[b.parent].at,place=b.at.map((v,a)=>v-from[a]);
        put(first+bone,'translation',on.flatMap(x=>place.map((v,a)=>x?v:v+b.hide[a])),3,when,true);
      }
      return {name:id,channels,samplers,extras:{loop,...(speed?{speed}:{})}};
    });
    keys.close();
  }
  doc.meshes.push({name:'skin',primitives:[{attributes,indices:accessor(index,1,34963),material:0}]});
  doc.scenes[0].nodes.push(doc.nodes.push(body)-1);
  // What the character says travels with it to any scene.
  if(says?.length||colours?.length)doc.scenes[0].extras={...(says?.length?{says}:{}),...(colours?.length?{colours}:{})};
  return {glb:writer.finish(),vertices:data.p.length/3};
}

// The same design compiled again with few sides. Loose hard pieces use it.
function plainPieces(design,finish){
  const {pieces}=withObject({...design,finish},'skinGLB',ctx=>({pieces:skinPieces(ctx)}));
  return pieces??[];
}

export function buildSkinGLB(input,options={}){
  const {design,seated}=options?.figure===false?{design:input,seated:[]}:seatFronts(input);
  // Round shapes with many sides give the volume. The finish is not painted.
  const smooth=design&&typeof design==='object'&&!Array.isArray(design)?{...design,finish:'ps3'}:design;
  return withObject(smooth,'skinGLB',ctx=>{
    const {paint:_,...plain}=options??{};
    checkData(plain);
    if(!options||typeof options!=='object'||Array.isArray(options)||Object.keys(options).some(k=>!['look','figure','rig','triangles','joints','paint'].includes(k)))
      invalid('/options','Usa look, figure, rig, triangles, joints y paint.',undefined,'INVALID_OPTION');
    const {look:name='psx',figure=true,rig:withRig=figure,joints,paint}=options;
    if(paint!==undefined&&!['front','back'].some(k=>paint?.[k]?.data?.length===4*paint[k].width*paint[k].height))invalid('/options/paint','Usa front o back con width, height y data RGBA.',undefined,'INVALID_OPTION');
    if(joints!==undefined&&(typeof joints?.trunk!=='string'||!Array.isArray(joints.limbs)))invalid('/options/joints','Usa los joints que devuelve figure.',undefined,'INVALID_OPTION');
    if(!Object.hasOwn(skinLooks,name))invalid('/options/look','Usa psx, ps2 o ps3.',undefined,'INVALID_OPTION');
    if([figure,withRig].some(v=>typeof v!=='boolean'))invalid('/options','figure y rig son true o false.',undefined,'INVALID_OPTION');
    const count=options.triangles??skinLooks[name].triangles;
    if(!Number.isInteger(count)||count<100||count>20000)invalid('/options/triangles','Usa de 100 a 20000.',undefined,'INVALID_OPTION');
    const look={...skinLooks[name],triangles:count},all=skinPieces(ctx,true),few=plainPieces(ctx.design,look.maps?'ps2plus':'plain');
    if(few.length===all.length)all.forEach((p,i)=>{p.low=few[i];});
    const declared=joints?.face&&placed(joints,all),hidden=new Set(declared?.hide),seen=figure&&!declared?gazes(all):undefined,face=declared??seen;
    const pieces=all.filter(p=>!hidden.has(p.part.name.replace(/_X$/,''))&&!seen?.gone.has(p));
    // The masses of a skeleton are flesh, also when they are made of brass.
    const flesh=new Set(joints?[joints.trunk,...joints.limbs.flatMap(l=>l.parts)]:[]);
    for(const p of pieces)if(flesh.has(p.part.name.replace(/_X$/,'')))p.soft=true;
    const state=build(pieces,look,figure,joints&&{...joints,face:declared},face),tris=triangles(state,face),maps=paintAtlas(state,tris,look,paint,face);
    const bones=withRig?rig(state,tris):undefined;
    const {glb,vertices}=write({name:ctx.group.name||'skin',says:joints?.says,colours:paint?undefined:palette(pieces,joints?.marks,face)},tris,maps,look,bones,bones&&clips(bones,state.height));
    const result={...resultHeader,operation:'skinGLB',ok:true,issues:[],
      stats:{pieces:all.length,meshes:1,triangles:tris.length,vertices,texture:look.texture,bones:bones?.length??0,bytes:glb.length},
      skin:{fused:state.base.map(p=>p.id),painted:state.painted.map(p=>p.id),kept:state.kept.map(p=>p.id),
        joined:state.made.map(b=>({piece:b.from.id,to:b.to.id})),moved:state.moved.map(p=>p.id),loose:state.loose.map(p=>p.id),seated,
        ...(bones?{bones:bones.map(b=>b.name)}:{})}};
    // Two flat views at the same framing that paint expects back.
    Object.defineProperty(result,'sheet',{value:(size=512)=>skinSheet(tris,maps[0],look.texture,sheetFrame(state),size)});
    return Object.defineProperty(result,'glb',{value:glb});
  });
}
// Balls that a design already uses as eyes keep their place and size. The
// painter draws the iris, the lids and the light on them.
function gazes(pieces){
  const {eyes,hide}=findEyes(pieces);
  if(!eyes.length)return;
  return {gone:hide,features:eyes.map(({piece,inner,look:n,side,dark})=>{
    const r=Math.hypot(n[0],n[2])||1,right=[n[2]/r,0,-n[0]/r],v=[n[1]*right[2],n[2]*right[0]-n[0]*right[2],-n[1]*right[0]],half=piece.hi.map((x,a)=>(x-piece.lo[a])/2);
    const line=[34,26,38],iris=inner.color;
    return {kind:'eye',piece,at:centre(piece),n,u:right.map(x=>x*side),v,w:half[0]*.99,h:half[1]*.99,depth:3*Math.max(...half),side,
      style:{mood:'calm',aspect:half[0]/half[1],...(dark?{line:piece.color,iris:[138,143,168]}:{white:piece.color,iris,line})}};
  })};
}
// Eyes and mouth are written from the centre of the trunk, like the limbs.
function placed({trunk,face},pieces){
  const root=pieces.find(p=>p.part.name===trunk);
  if(!root)return;
  const mid=centre(root),rgb=c=>typeof c==='string'?[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)):c;
  return {...face,...(face.mask?{mask:{...face.mask,at:face.mask.at.map((v,a)=>v+mid[a]),color:rgb(face.mask.color)}}:{}),features:face.features.map(f=>({...f,at:f.at.map((v,a)=>v+mid[a]),style:Object.fromEntries(Object.entries(f.style).map(([k,v])=>[k,['white','iris','line','brow','color'].includes(k)?rgb(v):v]))}))};
}
