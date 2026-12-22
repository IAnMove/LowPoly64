// Turn an assembly of loose solids into one low-poly skin with a painted
// atlas, a skeleton and a shared set of moves. The design itself is never modified.
import { zlibSync } from 'three/addons/libs/fflate.module.js';
import { invalid } from './object-assembly.js';
import { resultHeader, withObject } from './object-report.js';
import { checkData } from './template-source.js';
import { glbWriter } from './glb-writer.js';
import { rgbPng } from './rgb-png.js';
import { capsule, eachCell, fieldGrid, lookup, pieceDistance, sample, skinPieces, smin } from './skin-field.js';
import { decimate, faceVector, surfaceNets, unit } from './skin-mesh.js';
import { bake, charts, pack, pieceColor, project, shade } from './skin-atlas.js';
import { paintProbe, sheetFrame, skinSheet } from './skin-paint.js';
import { clips, limbs, limbWeights, skeleton, supportTree } from './skin-rig.js';

export const skinLooks=Object.freeze({
  psx:{triangles:900,texture:256,bits:5,paint:.85},
  ps2:{triangles:2400,texture:512,bits:8,paint:.75},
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

function build(pieces,look,figure,joints){
  const grid=fieldGrid(pieces,76),height=Math.max(...pieces.map(p=>p.hi[1]))-Math.min(...pieces.map(p=>p.lo[1]));
  const span=grid.size*76,ground=Math.min(...pieces.map(p=>p.lo[1])),margin=.07*span;
  for(const p of pieces)p.near=sample(grid,p.lo,p.hi,margin,(x,y,z)=>pieceDistance(p,x,y,z));
  const flat=pieces.map(p=>{const f=new Float32Array(grid.length).fill(1e9);eachCell(grid,p.near,(c,v)=>{f[c]=v;});return f;});
  const field=new Map(pieces.map((p,i)=>[p,flat[i]]));
  const soft=pieces.filter(p=>p.soft&&!p.glow);
  if(!soft.length)invalid('/parts','No hay volúmenes blandos que fundir.',undefined,'NOTHING_TO_SKIN');
  const total=soft.reduce((s,p)=>s+p.volume,0),largest=Math.max(...soft.map(p=>p.volume));
  // The trunk is central, low and bulky. A big head alone never wins.
  const axis=soft.reduce((s,p)=>s+centre(p)[0]*p.volume,0)/total,rank=p=>(centre(p)[1]-ground)/height-.3*p.volume/largest;
  const trunk=soft.filter(p=>Math.abs(centre(p)[0]-axis)<.2*(p.hi[0]-p.lo[0])&&p.lo[1]>ground+.02*height&&p.volume>.08*largest);
  const root=joints&&soft.find(p=>p.part.name===joints.trunk)||[...(trunk.length?trunk:soft)].sort((a,b)=>rank(a)-rank(b))[0];
  const cache=new Map();
  const contact=(a,b)=>{
    const key=pieces.indexOf(a)*4096+pieces.indexOf(b);
    if(cache.has(key))return cache.get(key);
    const other=field.get(b);let n=0,deep=0;const p=[0,0,0];
    let q=0;const {a:o,b:e,values}=a.near;
    for(let k=o[2];k<=e[2];k++)for(let j=o[1];j<=e[1];j++)for(let i=o[0];i<=e[0];i++,q++){
      const d=Math.max(values[q],other[grid.index(i,j,k)]);
      if(d>.45*grid.size)continue;
      if(d<-.1*grid.size)deep++;
      n++;p[0]+=i;p[1]+=j;p[2]+=k;
    }
    const result=n?{strength:n+deep,deep,point:p.map((v,i)=>grid.origin[i]+v/n*grid.size)}:undefined;
    cache.set(key,result);cache.set(pieces.indexOf(b)*4096+pieces.indexOf(a),result);
    return result;
  };
  for(const p of seatSmall(pieces,contact,total,height,axis)){
    p.near=sample(grid,p.lo,p.hi,margin,(x,y,z)=>pieceDistance(p,x,y,z));
    const f=field.get(p).fill(1e9);eachCell(grid,p.near,(c,v)=>{f[c]=v;});p.moved=true;
    cache.clear();
  }
  // A rod thinner than the grid would vanish when it is fused.
  const thin=p=>{const l=Math.hypot(...p.hi.map((v,a)=>v-p.lo[a]));return Math.sqrt(p.volume/l)<1.25*grid.size&&l>5*grid.size;};
  const touch=[];
  pieces.forEach((a,i)=>pieces.slice(i+1).forEach(b=>{const c=contact(a,b);if(c&&(c.deep>0||!a.soft||!b.soft||thin(a)||thin(b)))touch.push([a,b]);}));
  const {made,loose}=bridges(pieces,touch,height,figure,root);

  // Petals and other counted repetitions keep the gaps the author drew.
  const counted=p=>p.part.radial?.count>2||p.part.repeat?.count>2;
  // A stalk or a tail counts by its length, unless the grid cannot hold it.
  const long=p=>{const l=Math.hypot(...p.hi.map((v,a)=>v-p.lo[a]));return l>.14*height&&Math.sqrt(p.volume/l)>1.4*grid.size;};
  const base=soft.filter(p=>!counted(p)&&!thin(p)&&(p.volume>.004*total||long(p))||made.some(b=>b.from===p));
  for(const b of made){
    b.distance=capsule(b.a,b.b,b.ra,b.rb);
    const r=Math.max(b.ra,b.rb),lo=b.a.map((v,a)=>Math.min(v,b.b[a])-r),hi=b.a.map((v,a)=>Math.max(v,b.b[a])+r);
    b.near=sample(grid,lo,hi,margin,b.distance);
  }
  // Blend each half with the centre and join both with a plain minimum.
  // Two boots standing side by side never melt into one.
  const middle=(root.lo[0]+root.hi[0])/2;
  const side=p=>{const x=centre(p)[0]-middle;return Math.abs(x)<.25*(p.hi[0]-p.lo[0])?0:Math.sign(x);};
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
  // A detail that barely rises above the skin becomes paint.
  const isBase=new Set(base),kept=[],painted=[];
  for(const p of pieces)if(!isBase.has(p)){
    let rise=0,buried=true;
    const check=(...v)=>{const d=lookup(grid,skin,...v);rise=Math.max(rise,d);if(d>0)buried=false;},t=p.tris;
    for(let i=0;i<t.length;i+=3)check(t[i],t[i+1],t[i+2]);
    // Both ends of a mast can be buried while its middle is in plain sight.
    for(let i=0;i<t.length;i+=9)check(...[0,1,2].map(a=>(t[i+a]+t[i+3+a]+t[i+6+a])/3));
    p.rise=rise;
    if(buried)continue;
    (rise<.028*span&&!p.glow&&!made.some(b=>b.to===p)?painted:kept).push(p);
  }
  const all=skin.slice();
  for(const p of kept)eachCell(grid,p.near,(c,v)=>{all[c]=Math.min(all[c],v);});
  const spare=kept.reduce((n,p)=>n+p.tris.length/9,0),target=Math.max(look.triangles*.45,look.triangles-spare);
  const accents=[...painted,...base.filter(p=>p.volume<.02*total||p.part.marks)];
  const detail=p=>accents.some(q=>p.every((v,a)=>v>q.lo[a]-.01*span&&v<q.hi[a]+.01*span))?3:1;
  const dense=surfaceNets(grid,skin);
  const mesh=decimate(dense,Math.round(target),detail);
  const hover=loose.filter(p=>kept.includes(p)&&!pieces.some(q=>q!==p&&contact(p,q)));
  return {grid,height,span,ground,root,side,moved:pieces.filter(p=>p.moved),base,painted,kept,made,loose:hover,contact,skin,all,mesh,detail,dense:dense.faces.length};
}

function triangles(state){
  const {mesh,kept}=state,sum=mesh.vertices.map(()=>[0,0,0]),tris=[];
  for(const f of mesh.faces){const n=faceVector(...f.map(v=>mesh.vertices[v]));for(const v of f)n.forEach((x,a)=>{sum[v][a]+=x;});}
  const normals=sum.map(unit);
  for(const f of mesh.faces){
    const p=f.map(v=>mesh.vertices[v]),face=unit(faceVector(...p));
    tris.push({group:0,v:f,p,n:f.map(v=>Math.hypot(...normals[v])>.5?normals[v]:Math.hypot(...face)>.5?face:[0,1,0])});
  }
  let id=mesh.vertices.length;
  kept.forEach((piece,k)=>{
    const ids=new Map(),list=[];
    for(let i=0;i<piece.tris.length;i+=9){
      const p=[0,3,6].map(o=>[...piece.tris.subarray(i+o,i+o+3)]),n=faceVector(...p);
      if(Math.hypot(...n)<1e-9)continue;
      list.push({group:k+1,piece,i,p,face:unit(n),v:p.map(q=>{const s=q.map(x=>x.toFixed(5)).join();if(!ids.has(s))ids.set(s,id++);return ids.get(s);})});
    }
    for(const t of list)t.n=t.v.map(v=>{
      const s=[0,0,0];
      for(const u of list)if(u.v.includes(v)&&u.face.reduce((d,x,a)=>d+x*t.face[a],0)>.6)u.face.forEach((x,a)=>{s[a]+=x;});
      return Math.hypot(...s)>1e-6?unit(s):t.face;
    });
    tris.push(...list);
  });
  return tris;
}

function paintAtlas(state,tris,look,images){
  const {grid,all,base,painted,made,detail,span,height,ground}=state,sources=[...base,...painted];
  const list=charts(tris,t=>t.piece?1.1:detail(t.p[0].map((v,a)=>(v+t.p[1][a]+t.p[2][a])/3))>1?2:1);
  const layout=pack(list,look.texture);
  const lightField={grid,field:all,lo:ground,height,amount:look.paint};
  const picked=images&&paintProbe(images,state,tris);
  const texel=(t,w)=>{
    const p=[0,1,2].map(a=>t.p[0][a]*w[0]+t.p[1][a]*w[1]+t.p[2][a]*w[2]);
    const n=unit([0,1,2].map(a=>t.n[0][a]*w[0]+t.n[1][a]*w[1]+t.n[2][a]*w[2]));
    // An artist's picture already carries its light. Only a hint is added.
    const picture=picked?.(p,n);
    if(picture)return shade([...picture],p,n,{...lightField,amount:.25*look.paint});
    if(t.piece){
      const color=pieceColor(t.piece,t.i,w[1],w[2]);
      return t.piece.glow?color:shade([...color],p,n,{...lightField,open:Math.min(...t.piece.hi.map((v,a)=>v-t.piece.lo[a]))<3*grid.size});
    }
    const hit=project(sources,p,n,.045*span);
    let color=hit&&pieceColor(hit.piece,hit.i,hit.u,hit.v);
    if(!hit||made.length&&hit.t>.045*span){
      // Joining flesh keeps the colour of the piece that carries it.
      let near=hit?Math.abs(hit.t-.045*span):Infinity;
      for(const b of made){const d=Math.abs(b.distance(...p));if(d<near){near=d;color=b.color;}}
      if(!color)for(const q of sources){const d=Math.abs(pieceDistance(q,...p));if(d<near){near=d;color=q.color;}}
    }
    return shade([...color],p,n,lightField);
  };
  return bake(tris,list,layout,look.texture,texel,look.bits);
}

// A plan that starts from the skeleton already knows its limbs. Its points
// are relative to the trunk. Loose extras still follow their support.
function declaredLimbs({limbs},base,{parent},root){
  const mid=centre(root),owner=new Map();
  const parts=limbs.map(l=>({...l,from:l.from.map((v,a)=>v+mid[a]),to:l.to.map((v,a)=>v+mid[a]),
    pieces:base.filter(p=>l.parts.includes(p.part.name.replace(/_X$/,''))&&(!l.side||(centre(p)[0]-mid[0])*l.side>0))})).filter(l=>l.pieces.length);
  for(const l of parts)for(const p of l.pieces)owner.set(p,l);
  for(const p of base)if(p!==root&&!owner.has(p)){
    let up=parent.get(p);
    while(up&&!owner.has(up))up=parent.get(up);
    if(up){owner.set(p,owner.get(up));owner.get(up).pieces.push(p);}
  }
  return parts;
}

function rig(state,tris,joints){
  const {base,made,contact,root,height,ground,span,kept,side}=state;
  // Joining capsules take part as if they were pieces of the model.
  const link=(a,b)=>{
    const m=made.find(m=>m.from===a&&m.to===b||m.from===b&&m.to===a);
    if(m)return {strength:1e6,point:m.b};
    // The left leg never hangs from the right one.
    if(a!==root&&side(a)*side(b)<0)return;
    const c=contact(a,b),declared=b.part.attach?.to===a.part.name||[b.part.from?.to,b.part.to?.to].includes(a.part.name);
    return c&&declared?{...c,strength:c.strength*50}:c;
  };
  const tree=supportTree(base,link,root),low=p=>Math.min(p.lo[1],...kept.filter(q=>q.lo[1]<p.lo[1]&&contact(p,q)).map(q=>q.lo[1])),
    parts=joints?declaredLimbs(joints,base,tree,root):limbs(base,tree,root,height,ground,low),bones=skeleton(root,parts);
  const owner=new Map();for(const l of parts)for(const p of l.pieces)owner.set(p,l);
  const memo=new Map(),band=.035*span;
  const at=p=>{
    const key=p.map(v=>v.toFixed(5)).join();
    if(memo.has(key))return memo.get(key);
    const d=base.map(q=>{
      if(q.lo.some((v,a)=>p[a]<v-2.5*band)||q.hi.some((v,a)=>p[a]>v+2.5*band))return Infinity;
      return pieceDistance(q,...p);
    });
    const near=made.map(m=>m.distance(...p)),low=Math.min(...d,...near),out=[];
    const spread=(limb,v)=>{const w=Math.max(0,1-(v-low)/band)**2;if(w)limb?limbWeights(limb,p,w,out):out.push([0,w]);};
    if(low===Infinity)out.push([0,1]);
    else{d.forEach((v,i)=>spread(owner.get(base[i]),v));made.forEach((m,i)=>spread(owner.get(m.from),near[i]));}
    const sum=new Map();for(const [b,w] of out)sum.set(b,(sum.get(b)??0)+w);
    const top=[...sum].sort((a,b)=>b[1]-a[1]).slice(0,4),total=top.reduce((s,x)=>s+x[1],0);
    const r=top.map(([b,w])=>[b,w/total]);memo.set(key,r);return r;
  };
  // Hard accessories stay rigid. They follow the piece that supports them.
  const ride=new Map();
  for(const p of kept){
    const declared=p.part.attach?.to??p.part.on,side=centre(p);
    const near=q=>Math.hypot(...centre(q).map((v,a)=>v-side[a]));
    let host=base.filter(q=>q.part.name===declared).sort((a,b)=>near(a)-near(b))[0];
    // Straps and buckles touch arms too, but they belong to the trunk.
    host??=base.map(q=>({q,s:(contact(p,q)?.strength??0)*(q===root?8:1)})).filter(x=>x.s).sort((a,b)=>b.s-a.s)[0]?.q;
    // So does a bag that a passing hand happens to brush.
    if(!declared&&host&&host!==root&&p.volume>host.volume&&contact(p,root))host=root;
    if(!host){const other=kept.find(q=>q.part.name===declared&&ride.has(q));if(other){ride.set(p,ride.get(other));continue;}}
    host??=[...base].sort((a,b)=>near(a)*(a===root?.55:1)-near(b)*(b===root?.55:1))[0];
    const limb=owner.get(host),out=[];
    if(limb)limbWeights(limb,side,1,out);
    ride.set(p,out.length?[[out.sort((a,b)=>b[1]-a[1])[0][0],1]]:[[0,1]]);
  }
  for(const t of tris)t.w=t.piece?[0,1,2].map(()=>ride.get(t.piece)):t.p.map(at);
  return bones;
}

function write(name,tris,rgb,look,bones,motion){
  const writer=glbWriter(name),{doc,block,accessor}=writer,index=[],seen=new Map(),data={p:[],n:[],t:[],j:[],w:[]};
  for(const t of tris)for(let k=0;k<3;k++){
    const key=[t.v[k],...t.uv[k].map(v=>v.toFixed(6)),...t.n[k].map(v=>v.toFixed(3))].join();
    if(!seen.has(key)){
      seen.set(key,data.p.length/3);
      data.p.push(...t.p[k]);data.n.push(...t.n[k]);data.t.push(...t.uv[k]);
      if(bones)for(let i=0;i<4;i++){data.j.push(t.w[k][i]?.[0]??0);data.w.push(t.w[k][i]?.[1]??0);}
    }
    index.push(seen.get(key));
  }
  const source=doc.images=[{bufferView:block(rgbPng(look.texture,look.texture,rgb,zlibSync)),mimeType:'image/png'}];
  const pixel=look.bits<8;
  doc.samplers=[{magFilter:pixel?9728:9729,minFilter:pixel?9728:9987,wrapS:33071,wrapT:33071}];
  doc.textures=[{source:source.length-1,sampler:0}];
  doc.materials.push({name:'skin',pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:1,baseColorTexture:{index:0}}});
  const attributes={POSITION:accessor(data.p,3,34962,true),NORMAL:accessor(data.n,3,34962),TEXCOORD_0:accessor(data.t,2,34962)};
  const body={name:'skin',mesh:0};
  if(bones){
    const joints=block(Uint8Array.from(data.j),34962);
    attributes.JOINTS_0=doc.accessors.push({bufferView:joints,componentType:5121,count:data.j.length/4,type:'VEC4'})-1;
    attributes.WEIGHTS_0=accessor(data.w,4,34962);
    const first=doc.nodes.length;
    bones.forEach(b=>{
      const from=b.parent<0?[0,0,0]:bones[b.parent].at;
      doc.nodes.push({name:b.name,translation:b.at.map((v,a)=>v-from[a])});
    });
    bones.forEach((b,i)=>{if(b.parent>=0)(doc.nodes[first+b.parent].children??=[]).push(first+i);});
    const inverse=Float32Array.from(bones.flatMap(b=>[1,0,0,0,0,1,0,0,0,0,1,0,-b.at[0],-b.at[1],-b.at[2],1]));
    const view=block(new Uint8Array(inverse.buffer));
    const matrices=doc.accessors.push({bufferView:view,componentType:5126,count:bones.length,type:'MAT4'})-1;
    doc.skins=[{joints:bones.map((_,i)=>first+i),inverseBindMatrices:matrices,skeleton:first}];
    body.skin=0;doc.scenes[0].nodes.push(first);
    doc.animations=motion.map(({name:id,loop,times,tracks})=>{
      const input=accessor(times,1,undefined,true),channels=[],samplers=[];
      const put=(node,path,values,size)=>{samplers.push({input,output:accessor(values,size),interpolation:'LINEAR'});channels.push({sampler:samplers.length-1,target:{node,path}});};
      for(const t of tracks){
        put(first+t.bone,'rotation',t.rotation.flat(),4);
        if(t.lift.some(Boolean))put(first+t.bone,'translation',t.lift.flatMap(y=>doc.nodes[first+t.bone].translation.map((v,a)=>a===1?v+y:v)),3);
      }
      return {name:id,channels,samplers,extras:{loop}};
    });
  }
  doc.meshes.push({name:'skin',primitives:[{attributes,indices:accessor(index,1,34963),material:0}]});
  doc.scenes[0].nodes.push(doc.nodes.push(body)-1);
  return {glb:writer.finish(),vertices:data.p.length/3};
}

export function buildSkinGLB(input,options={}){
  const {design,seated}=options?.figure===false?{design:input,seated:[]}:seatFronts(input);
  return withObject(design,'exportGLB',ctx=>{
    const {paint:_,...plain}=options??{};
    checkData(plain);
    if(!options||typeof options!=='object'||Array.isArray(options)||Object.keys(options).some(k=>!['look','figure','rig','triangles','joints','paint'].includes(k)))
      invalid('/options','Usa look, figure, rig, triangles, joints y paint.',undefined,'INVALID_OPTION');
    const {look:name='psx',figure=true,rig:withRig=figure,joints,paint}=options;
    if(paint!==undefined&&!['front','back'].some(k=>paint?.[k]?.data?.length===4*paint[k].width*paint[k].height))invalid('/options/paint','Usa front o back con width, height y data RGBA.',undefined,'INVALID_OPTION');
    if(joints!==undefined&&(typeof joints?.trunk!=='string'||!Array.isArray(joints.limbs)))invalid('/options/joints','Usa los joints que devuelve figure.',undefined,'INVALID_OPTION');
    if(!Object.hasOwn(skinLooks,name))invalid('/options/look','Usa psx o ps2.',undefined,'INVALID_OPTION');
    if([figure,withRig].some(v=>typeof v!=='boolean'))invalid('/options','figure y rig son true o false.',undefined,'INVALID_OPTION');
    const count=options.triangles??skinLooks[name].triangles;
    if(!Number.isInteger(count)||count<100||count>10000)invalid('/options/triangles','Usa de 100 a 10000.',undefined,'INVALID_OPTION');
    const look={...skinLooks[name],triangles:count};
    const pieces=skinPieces(ctx);
    // The masses of a skeleton are flesh, also when they are made of brass.
    const flesh=new Set(joints?[joints.trunk,...joints.limbs.flatMap(l=>l.parts)]:[]);
    for(const p of pieces)if(flesh.has(p.part.name.replace(/_X$/,'')))p.soft=true;
    const state=build(pieces,look,figure,joints),tris=triangles(state),rgb=paintAtlas(state,tris,look,paint);
    const bones=withRig?rig(state,tris,joints):undefined;
    const {glb,vertices}=write(ctx.group.name||'skin',tris,rgb,look,bones,bones&&clips(bones,state.height));
    const result={...resultHeader,operation:'skinGLB',ok:true,issues:[],
      stats:{pieces:pieces.length,meshes:1,triangles:tris.length,vertices,texture:look.texture,bones:bones?.length??0,bytes:glb.length},
      skin:{fused:state.base.map(p=>p.id),painted:state.painted.map(p=>p.id),kept:state.kept.map(p=>p.id),
        joined:state.made.map(b=>({piece:b.from.id,to:b.to.id})),moved:state.moved.map(p=>p.id),loose:state.loose.map(p=>p.id),seated,
        ...(bones?{bones:bones.map(b=>b.name)}:{})}};
    // Two flat views at the same framing that paint expects back.
    Object.defineProperty(result,'sheet',{value:(size=512)=>skinSheet(tris,rgb,look.texture,sheetFrame(state),size)});
    return Object.defineProperty(result,'glb',{value:glb});
  });
}
