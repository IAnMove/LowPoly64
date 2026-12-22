// The painter of the fused skin. Every texel asks three things: which piece
// owns this point, how far the next colour is, and what the piece is made
// of. Materials come from the design. What it leaves out is deduced from the
// anatomy, never from a name.
import { dot, unit } from './skin-mesh.js';
import { lookup, near } from './skin-field.js';
import { pieceColor, project } from './skin-atlas.js';
import { paintProbe } from './skin-paint.js';
import { blend, drawEye, drawLid, drawMouth, drawMuzzle, luma } from './skin-face.js';
import { detailPalette, surfaceDetail } from './surface-detail.js';
import { markPattern } from './skin-marks.js';

const clamp=x=>Math.max(0,Math.min(1,x));
const step=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const bytes=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));

// Value noise over a fixed table. The same model always gets the same paint.
const table=new Float32Array(512),mixer=new Uint8Array(512);
{let s=7;for(let i=0;i<256;i++){s=Math.imul(s,1664525)+1013904223>>>0;table[i]=table[i+256]=s/4294967296;mixer[i]=i;}
  for(let i=255;i>0;i--){s=Math.imul(s,1664525)+1013904223>>>0;const j=s%(i+1),t=mixer[i];mixer[i]=mixer[j];mixer[j]=t;}
  for(let i=0;i<256;i++)mixer[i+256]=mixer[i];}
export function noise(x,y,z){
  const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z);let u=x-i,v=y-j,w=z-k;
  u=u*u*(3-2*u);v=v*v*(3-2*v);w=w*w*(3-2*w);
  const a=i&255,b=j&255,c=k&255,A=mixer[a]+b,B=mixer[a+1]+b;
  const g=(m,n)=>table[mixer[m]+n];
  const p=g(A,c),q=g(B,c),r=g(A+1,c),s=g(B+1,c),P=g(A,c+1),Q=g(B,c+1),R=g(A+1,c+1),S=g(B+1,c+1);
  const e=p+(q-p)*u,f=r+(s-r)*u,E=P+(Q-P)*u,F=R+(S-R)*u,m=e+(f-e)*v;
  return m+(E+(F-E)*v-m)*w;
}

//             rough metal gloss sharp  painted highlight and its width
const finishes={cloth:[.94,0,0,1],plain:[.8,0,.05,14],fur:[.96,0,0,1],skin:[.62,0,.07,10],leather:[.55,0,.13,18],metal:[.36,.8,.42,26],
  glass:[.08,0,.55,60],wood:[.72,0,.05,14],stone:[.92,0,0,1],rubber:[.45,0,.16,16],leaf:[.6,0,.08,14],light:[.6,0,0,1],eye:[.12,0,.5,50],paper:[.95,0,0,1],horn:[.5,0,.14,18]};
const chroma=c=>{const m=(c[0]+c[1]+c[2])/3;return c.map(v=>v-m);};
function sameHue(a,b){
  const x=chroma(a),y=chroma(b),l=Math.hypot(...x),m=Math.hypot(...y);
  return l<14||m<14?Math.hypot(...a.map((v,i)=>v-b[i]))<48:dot(x,y)/(l*m)>.955;
}

// Gives every piece a material and a frame that tells which way it hangs.
export function dress(state,face){
  const {base,painted,kept,made,limbs,owner,root,grid,height,pieces}=state,centre=p=>p.lo.map((v,a)=>(v+p.hi[a])/2);
  const told=p=>{const m=p.part.material;return m&&m!=='paint'&&m!=='plain'?m:undefined;};
  const head=limbs.find(l=>l.kind==='head'),legs=limbs.filter(l=>l.kind==='leg'),fleshy=p=>['skin','fur'].includes(told(p));
  const inHead=base.filter(p=>head&&owner.get(p)===head);
  const flesh=(face?.flesh&&inHead.find(p=>p.part.name===face.flesh))||inHead.filter(fleshy).sort((a,b)=>b.volume-a.volume)[0]||[...inHead].sort((a,b)=>b.volume-a.volume)[0]||root;
  const wild=face?.wild??(told(flesh)==='fur'||legs.length>2||limbs.some(l=>l.kind==='tail'));
  // A head without eyes, nose or mouth is a helmet, not flesh.
  const body=told(flesh)??(face?.flesh&&!face.features.length?'plain':wild?'fur':'skin'),clothed=legs.length===2||told(root)===undefined&&legs.length>0&&!sameHue(root.color,flesh.color);
  const labels=new Set(face?.bare);
  const guess=p=>{
    const own=p.part.name.replace(/_X$/,'');
    if(own===face?.nose&&!sameHue(p.color,flesh.color))return 'rubber';
    if(labels.has(own))return body;
    const limb=owner.get(p),shade=luma(p.color)/(luma(flesh.color)||1);
    if(sameHue(p.color,flesh.color)&&(!clothed||shade>.74&&shade<1.35))return body;
    if(!clothed)return base.includes(p)?body:'plain';
    if(p.soft&&limb?.kind==='head')return centre(p)[1]>centre(flesh)[1]+.22*(flesh.hi[1]-flesh.lo[1])?'cloth':body;
    if(p.shoe)return 'leather';
    return base.includes(p)?'cloth':'plain';
  };
  const mid=centre(root),front=head?[centre(flesh)[0],centre(flesh)[1]-.1*(flesh.hi[1]-flesh.lo[1]),flesh.hi[2]]:mid;
  const frames=new Map(limbs.map((l,i)=>{
    const d=l.to.map((v,a)=>v-l.from[a]),length=Math.hypot(...d)||1;
    return [l,l.kind==='head'?{polar:true,o:front,seed:i*7.3}:{o:l.from,d:unit(d),length,limb:true,seed:i*7.3+3}];
  }));
  const trunk={o:mid,d:[0,-1,0],length:root.hi[1]-root.lo[1],seed:1.7,trunk:true};
  for(const f of [trunk,...frames.values()])if(f.d){f.a=unit(cross(Math.abs(f.d[2])<.8?[0,0,1]:[1,0,0],f.d));f.b=cross(f.d,f.a);}
  const list=[];
  const add=(piece,block,color,frame,kind,order=0)=>{
    const size=piece.hi.map((v,a)=>v-piece.lo[a]),thin=Math.min(...size);
    list.push({id:list.length,rank:order,order:height/100*(.6*order+(kind==='cloth'&&frame.polar?Math.min(.9,12*thin/height):0)),small:thin<.04*height,piece,block,color,kind,frame,thin,key:kind+color.map(v=>v>>3).join(),flare:kind==='cloth'&&frame===trunk&&piece!==root&&piece.tris?flare(piece):0,
      lo:block.a.map((v,a)=>grid.origin[a]+v*grid.size),hi:block.b.map((v,a)=>grid.origin[a]+v*grid.size)});
    return list.at(-1);
  };
  const by=new Map();
  for(const p of [...base,...painted,...kept])by.set(p,add(p,p.near,p.color,frames.get(owner.get(p))??trunk,p.glow?'light':told(p)??guess(p),Math.max(0,pieces.indexOf(p))/pieces.length));
  const joined=made.map(m=>{const own=by.get(m.color===m.to.color?m.to:m.from);return add({lo:m.a.map((v,a)=>Math.min(v,m.b[a])),hi:m.a.map((v,a)=>Math.max(v,m.b[a])+m.ra),part:{},made:true},m.near,m.color,frames.get(owner.get(m.from))??trunk,own?.kind??body);});
  return {by,skin:[...base,...painted].map(p=>by.get(p)).concat(joined),body,flesh:by.get(flesh)};
}
// A skirt or a coat tail is wider at the hem than at the waist.
function flare({tris,lo,hi}){
  const h=hi[1]-lo[1],wide=[0,0];
  for(let i=0;i<tris.length;i+=3){
    const t=(tris[i+1]-lo[1])/h,k=t<.25?0:t>.75?1:-1;
    if(k>=0)wide[k]=Math.max(wide[k],Math.abs(tris[i]-(lo[0]+hi[0])/2));
  }
  return wide[0]>1.22*wide[1]&&h>.35*(hi[0]-lo[0])?1:0;
}

export function surfacePainter(state,tris,look,{images,face}={}){
  const {grid,skin,all,height,ground,wear}=state,U=height/100,{by,skin:sources,body,flesh}=wear;
  const picked=images&&paintProbe(images,state,tris),texelSize=look.texelSize??.5*U;
  const slope=[0,0,0],fine=step(1.1*U,.45*U,texelSize);
  let own,other,first,second;
  function owners(x,y,z){
    own=other=undefined;first=second=Infinity;
    for(const s of sources){
      if(x<s.lo[0]||y<s.lo[1]||z<s.lo[2]||x>s.hi[0]||y>s.hi[1]||z>s.hi[2])continue;
      // Among surfaces that almost coincide, the one drawn later lies on top.
      const d=near(grid,s.block,x,y,z)-s.order;
      if(d<first){if(own&&own.key!==s.key){other=own;second=first;}own=s;first=d;}
      else if(d<second&&s.key!==own.key){other=s;second=d;}
    }
  }
  const border=(s,o,x,y,z)=>o?(near(grid,o.block,x,y,z)-o.order-near(grid,s.block,x,y,z)+s.order)/(2*U):99;
  // Strands follow the limb, or flow away from the front of the face.
  function strand({frame:f},x,y,z,across,along){
    const p=x-f.o[0],q=y-f.o[1],r=z-f.o[2];
    if(f.polar){
      const l=Math.hypot(p,q,r)||1,k=7*U/across/l,v=noise(p*k+9,q*k+9,r*k+l/along);
      // Strands start short around the nose.
      return .5+(v-.5)*step(2*U,9*U,l);
    }
    const t=p*f.d[0]+q*f.d[1]+r*f.d[2],a=p*f.a[0]+q*f.a[1]+r*f.a[2],b=p*f.b[0]+q*f.b[1]+r*f.b[2];
    return noise(a/across+f.seed,t/along+.35*Math.abs(a)/across,b/across+f.seed);
  }
  function folds(s,x,y,z){
    const f=s.frame,p=x-f.o[0],q=y-f.o[1],r=z-f.o[2];
    if(s.flare){
      const angle=Math.atan2(p,r),down=clamp((s.piece.hi[1]-y)/(s.piece.hi[1]-s.piece.lo[1]));
      const wave=Math.cos(angle*9+2.4*noise(angle*1.5+5,y/(14*U),2)+f.seed);
      return U*(.25+1.1*down)*(Math.pow(Math.abs(wave),.6)-.7);
    }
    if(f.polar)return .5*U*(noise(p/(5*U)+3,q/(3*U),r/(5*U))-.5);
    const t=(p*f.d[0]+q*f.d[1]+r*f.d[2])/f.length,a=p*f.a[0]+q*f.a[1]+r*f.a[2],b=p*f.b[0]+q*f.b[1]+r*f.b[2];
    const bell=(c,w)=>Math.exp(-(((t-c)/w)**2)),window=f.limb?.22+bell(.5,.13)+.95*bell(.92,.1):.24+.85*bell(.42,.16)+.6*bell(-.38,.13);
    // Rings that wander, fade and gather where the limb bends.
    const l=t*f.length,wander=1.5*noise(a/(5*U)+f.seed,l/(9*U),b/(5*U))+(f.trunk?.1*Math.abs(a)/U:0),wave=Math.sin(6.283*(l/(f.limb?4.6*U:6.4*U)+wander));
    const mask=step(.38,.68,noise(a/(3.4*U)+f.seed+11,l/(3.2*U),b/(3.4*U)));
    return U*window*mask*(wave>0?.55*wave:1.05*wave*Math.abs(wave));
  }
  // Relief in metres. b is the distance to the next colour, in hundredths.
  function relief(s,b,x,y,z,edge){
    let h=0;const kind=s.kind;
    if(kind==='cloth'||kind==='leather'){
      if(kind==='cloth')h+=folds(s,x,y,z)*step(0,2.6,b);
      else h+=.16*U*(noise(x/(1.6*U),y/(1.6*U),z/(1.6*U))-.5)*fine;
      const hem=Math.min(1.8,.2*s.thin/U);
      if(edge)h+=U*(.4*step(.05,.5,b)*(1-step(hem,hem+.35,b))-.16*step(hem-.1,hem+.25,b)*(1-step(hem+.25,hem+.7,b)));
      if(look.maps&&kind==='cloth')h+=.022*U*Math.sin(x/(.2*U))*Math.sin(y/(.2*U))*Math.cos(z/(.2*U));
    }else if(kind==='fur'){
      h+=U*(.75*(strand(s,x,y,z,1.5*U,6*U)-.5)+.4*fine*(strand(s,x,y,z,.6*U,3.6*U)-.5));
    }else if(kind==='wood')h+=.3*U*(grain(s,x,y,z)-.5);
    else if(kind==='stone')h+=.5*U*(noise(x/(1.8*U),y/(1.8*U),z/(1.8*U))-.5);
    else if(kind==='skin'&&look.maps)h+=.05*U*(noise(x/(.35*U),y/(.35*U),z/(.35*U))-.5);
    return h;
  }
  function grain({piece},x,y,z){
    const size=piece.hi.map((v,a)=>v-piece.lo[a]),axis=size.indexOf(Math.max(...size)),p=[x,y,z].map((v,a)=>v/((a===axis?9:.9)*U));
    return noise(p[0]+4,p[1]+.5*noise(...p),p[2]);
  }
  const prints=new Map();
  for(const m of state.marks??[]){
    const on=bytes(m.on),print={ink:bytes(m.ink),cover:markPattern(m,{noise,texel:texelSize}),invert:m.invert};
    for(const s of new Set([...by.values(),...sources]))if(s.color.every((v,a)=>v===on[a]))prints.set(s,print);
  }
  function pigment(s,b,x,y,z,n,out,edge){
    const [r,g,c]=s.color,print=prints.get(s);out[0]=r;out[1]=g;out[2]=c;
    if(print){const k=print.cover(s,x,y,z);blend(out,print.ink,print.invert?1-k:k);}
    const cloud=noise(x/(7*U)+5,y/(7*U),z/(7*U))-.5,kind=s.kind;let k=1+.1*cloud;
    if(kind==='fur'){
      const big=strand(s,x,y,z,1.5*U,6*U),hair=strand(s,x,y,z,.6*U,3.6*U);
      k+=.34*(big-.5)+.3*fine*(hair-.5);
      // Tips catch a warmer light than the roots.
      out[0]*=1+.05*(big-.5);out[2]*=1-.12*(big-.5);
    }else if(kind==='skin'){
      const warm=.5*step(.35,.8,noise(x/(5*U),y/(5*U)+7,z/(5*U)));
      out[0]*=1+.03*warm;out[1]*=1-.05*warm;out[2]*=1-.05*warm;
    }else if(kind==='leather')k+=.26*(noise(x/(2.4*U),y/(2.4*U),z/(2.4*U)+3)-.5);
    else if(kind==='wood')k+=.5*(grain(s,x,y,z)-.5);
    else if(kind==='stone')k+=.3*(noise(x/(1.6*U),y/(1.6*U),z/(1.6*U))-.5);
    else if(kind==='leaf')k+=.24*(noise(x/(3*U),y/(1.2*U),z/(3*U))-.5);
    else if(kind==='metal'&&!look.maps){
      // The sky above, a dark horizon and the ground below.
      const up=n[1]+.18*cloud;
      k*=.62+.62*step(-.05,.75,up)+.28*step(-.1,-.8,up);
    }
    if(b<6){
      // The next piece rests on this one, so the edge is dark and warm.
      const press=kind==='cloth'||kind==='leather'?.42*(1-step(.08,.5,b)):.26*(1-step(.1,1.5,b));
      k*=1-press;
      const hem=Math.min(1.8,.2*s.thin/U);
      if(edge&&(kind==='cloth'||kind==='leather')&&hem>.9&&b<hem+1){
        const f=s.frame,turn=f.polar||f.trunk?Math.atan2(x-f.o[0],z-f.o[2])*Math.hypot(x-f.o[0],z-f.o[2]):Math.atan2((x-f.o[0])*f.a[0]+(y-f.o[1])*f.a[1]+(z-f.o[2])*f.a[2],(x-f.o[0])*f.b[0]+(y-f.o[1])*f.b[1]+(z-f.o[2])*f.b[2])*s.thin*.5;
        k*=1-.3*(1-step(.1,.32,Math.abs(b-hem-.15)));
        const dash=Math.abs(((turn/(1.5*U))%1+1)%1-.5),thread=(1-step(.09,.24+.3*(1-fine),Math.abs(b-.62*hem)))*(1-step(.26,.34,dash))*step(.25,.6,fine);
        blend(out,luma(s.color)>150?[96,72,60]:[236,216,178],.4*thread);
      }
    }
    out[0]*=k;out[1]*=k;out[2]*=k;
  }
  const key=unit([.45,.75,.55]),shine=unit([.36,.66,.66]);
  function light(out,s,p,n,open,bend,amount){
    const sun=Math.max(0,dot(n,key)),sky=n[1]*.5+.5,rise=Math.min(1,(p[1]-ground)/(height*.7));
    const level=(.42+.3*sky+.42*sun)*(.45+.55*open)*(.82+.18*rise),mix=clamp(level),warm=s.kind==='skin'||s.kind==='fur';
    if(s.kind==='skin')amount*=.66;
    const tint=s.kind==='skin'?[1.02+.03*mix,.9+.13*mix,.88+.14*mix]:warm?[.97+.06*mix,.85+.16*mix,.82+.17*mix]:[.86+.18*mix,.9+.11*mix,1.08-.1*mix];
    // Edges wear lighter and creases hold dirt.
    const edge=1+(s.kind==='leather'||s.kind==='metal'||s.kind==='wood'?.3:.15)*step(.16,.5,bend)-.3*step(.04,.3,-bend);
    const [, ,gloss,sharp]=finishes[s.kind]??finishes.plain,spark=look.maps?0:gloss*Math.pow(Math.max(0,dot(n,shine)),sharp)*open*255;
    for(let a=0;a<3;a++)out[a]=out[a]*(1+amount*(level*1.26*tint[a]-1))*(1+amount*(edge-1))+spark;
  }
  const marks=new Map();
  for(const s of by.values())if(s.piece.local){
    const {art,detail,local,color}=s.piece;
    if(art||detail)marks.set(s,{local,art,ornament:detail&&surfaceDetail(detail,s.piece.soft),inks:detail&&detailPalette(detail,'#'+color.map(v=>v.toString(16).padStart(2,'0')).join(''),false).map(bytes)});
  }
  const q=[0,0,0];
  // Position inside the box of the piece, where its author drew the marks.
  const inside=({m,mid,size},x,y,z)=>{
    for(let a=0;a<3;a++)q[a]=2*(m[a]*x+m[4+a]*y+m[8+a]*z+m[12+a]-mid[a])/size[a];
    return q;
  };
  const turned=({m},n)=>unit([0,1,2].map(a=>m[a]*n[0]+m[4+a]*n[1]+m[8+a]*n[2]));
  function drawn(s,texel,x,y,z,n,out){
    const mark=marks.get(s);
    if(!mark)return;
    const [a,b,c]=inside(mark.local,x,y,z),m=turned(mark.local,n);
    if(mark.ornament){
      const axis=[0,1,2].sort((i,j)=>Math.abs(m[j])-Math.abs(m[i]))[0],side=axis*2+(m[axis]>0?0:1);
      const id=mark.ornament(a,b,c,side,8);
      if(id>=0)blend(out,mark.inks[id],1);
    }
    if(mark.art&&m[2]>.05&&c>-.5)mark.art(a,b,out,texel);
  }
  const features=face?.features??[],watched=new Set(features.map(f=>f.piece).filter(Boolean));
  function facial(s,{texel,patch,piece},x,y,z,n,out){
    const mask=face.mask;
    if(mask&&!piece&&s.frame.polar&&s.kind===body&&!s.small){
      // Wide around each eye, narrow over the nose and towards the ears.
      const u=Math.abs(x-mask.at[0]),q=y-mask.at[1],r=z-mask.at[2],side=Math.max(0,(u-mask.x)/(mask.w-mask.x)),tall=mask.h*(u<mask.x?.5+.5*step(.25,.8,u/mask.x):1-.7*side);
      const lift=u<mask.x?.12*mask.h*(1-u/mask.x):.45*mask.h*side*side,k=step(-1.2*texel,1.2*texel,tall-Math.abs(q-lift))*step(-.35*mask.w,-.1*mask.w,r);
      if(k){const light=Math.min(1.1,.55+.5*luma(out)/(luma(s.color)||1));blend(out,mask.color.map(c=>c*light),k);}
    }
    for(const f of features){
      const live=patch?.feature===f;
      // A nose keeps its own colour. A cap can hide the brow.
      if(!live&&(f.piece?s.piece!==f.piece:s.kind!==body||f.kind!=='eye'&&s.small))continue;
      const p=x-f.at[0],q=y-f.at[1],r=z-f.at[2],out3=p*f.n[0]+q*f.n[1]+r*f.n[2];
      if(!live&&(Math.abs(out3)>f.depth||dot(n,f.n)<.12))continue;
      const u=(p*f.u[0]+q*f.u[1]+r*f.u[2])/f.w,v=(p*f.v[0]+q*f.v[1]+r*f.v[2])/f.h;
      if(Math.abs(u)>1.6||Math.abs(v)>2.4)continue;
      const soft=Math.max(.02,.3*texel/Math.min(f.w,f.h));
      if(f.kind==='eye'){if(f.piece){const k=Math.min(1.1,.55+.5*luma(out)/(luma(s.color)||1));flesh.color.forEach((c,a)=>{out[a]=c*k;});}if(live)drawLid(out,u,v,{...f.style,soft});else drawEye(out,u,v,f.side,{...f.style,soft});}
      else if(f.kind==='mouth')drawMouth(out,u,v,{...f.style,...(live?{open:.72}:{}),soft});
      else if(f.kind==='muzzle')drawMuzzle(out,u,v,{...f.style,...(live?{open:.8}:{}),soft});
      else if(f.kind==='blush')blend(out,f.style.color,.34*(1-step(.2,1,Math.hypot(u,v))));
    }
  }
  const p=[0,0,0],m=[0,0,0];
  return function texel(t,w,out){
    for(let a=0;a<3;a++){p[a]=t.p[0][a]*w[0]+t.p[1][a]*w[1]+t.p[2][a]*w[2];m[a]=t.n[0][a]*w[0]+t.n[1][a]*w[1]+t.n[2][a]*w[2];}
    let [x,y,z]=p;const flat=unit(m);let n=flat;
    let s,o,b=99;
    if(t.piece){s=by.get(t.piece);n=flat;}
    else{
      if(look.maps){
        // Wide differences hide the cells of the grid under a glossy light.
        const c=1.6*grid.size;
        slope[0]=(lookup(grid,skin,x+c,y,z)-lookup(grid,skin,x-c,y,z))/(2*c);slope[1]=(lookup(grid,skin,x,y+c,z)-lookup(grid,skin,x,y-c,z))/(2*c);slope[2]=(lookup(grid,skin,x,y,z+c)-lookup(grid,skin,x,y,z-c))/(2*c);
      }else lookup(grid,skin,x,y,z,slope);
      const l=Math.hypot(...slope);
      if(l>.4&&dot(slope,flat)>.35*l)n=unit([slope[0]+.35*flat[0]*l,slope[1]+.35*flat[1]*l,slope[2]+.35*flat[2]*l]);
      owners(x,y,z);s=own??flesh;o=other;
      b=o?(second-first)/(2*U):99;
      if(o&&s.kind==='fur'&&o.kind==='fur'&&b<1.4&&!s.small&&!o.small){
        // Tufts of hair cross the border along their own direction.
        const tuft=(strand(s,x,y,z,1.1*U,5*U)-.5)*(s.id<o.id?2.6:-2.6);
        if(b<tuft)[s,o]=[o,s];
        b=Math.abs(b-tuft);
      }
    }
    // Cloth is hemmed where it ends, not where something else lies on it.
    const edge=o&&(o.kind===body||s.rank>o.rank);
    const picture=picked?.(p,flat);
    if(picture){out[0]=picture[0];out[1]=picture[1];out[2]=picture[2];}
    else if(s.piece.image){
      const hit=project([s.piece],p,flat,.03*height),c=hit?pieceColor(s.piece,hit.i,hit.u,hit.v):s.color;
      out[0]=c[0];out[1]=c[1];out[2]=c[2];
    }else{
      pigment(s,b,x,y,z,n,out,edge);
      if(s.piece.tone){const c=s.piece.tone(x,y,z);if(c){const k=c===1?1:c;out[0]*=k;out[1]*=k;out[2]*=k;}}
    }
    // Slope of the relief along two directions of the surface.
    const T=unit(cross(Math.abs(n[1])<.9?[0,1,0]:[1,0,0],n)),B=cross(n,T),e=Math.max(.32*U,.7*texelSize);
    const h=relief(s,b,x,y,z,edge),at=(d)=>{const X=x+e*d[0],Y=y+e*d[1],Z=z+e*d[2];return relief(s,o&&b<5?Math.abs(border(s,o,X,Y,Z)):b,X,Y,Z,edge);};
    const du=(at(T)-h)/e,dv=(at(B)-h)/e,strength=picture?.3:look.relief,shaped=unit(n.map((v,a)=>v-strength*(du*T[a]+dv*B[a])));
    let open=1;const small=t.piece&&s.thin<2.2*grid.size;
    if(!small)for(const [reach,weight] of [[.012,.3],[.03,.3],[.065,.25],[.11,.15]]){
      const d=reach*height;
      open-=weight*clamp(1-lookup(grid,all,x+n[0]*d,y+n[1]*d,z+n[2]*d)/d);
    }
    let bend=0;
    if(!t.piece){
      const c=1.5*U,here=lookup(grid,all,x,y,z);
      for(const d of [T,B])for(const k of [c,-c])bend+=lookup(grid,all,x+k*d[0],y+k*d[1],z+k*d[2]);
      bend=(bend/4-here)/c;
    }else if(t.piece.local&&!t.piece.soft){
      const [a,b2,c]=inside(t.piece.local,x,y,z).map((v,i)=>(1-Math.abs(v))*t.piece.local.reach[i]/U).sort((i,j)=>i-j);
      bend=.6*(1-step(.12,.8,b2))*(.35+.9*noise(x/(1.3*U),y/(1.3*U),z/(1.3*U)));
    }
    if(s.kind!=='light')light(out,s,p,shaped,open,bend,picture?.25*look.paint:look.paint);
    else{const g=Math.max(0,shaped[2]*.5+shaped[1]*.5);blend(out,[255,255,255],.45*g*g);}
    if(!picture){
      drawn(s,t.texel,x,y,z,n,out);
      if(features.length&&(!t.piece||watched.has(t.piece)))facial(s,t,x,y,z,flat,out);
    }
    if(look.maps){
      const N=flat,u=t.u,k=dot(u,N),tx=unit(u.map((v,a)=>v-k*N[a])),ty=cross(N,tx);
      out[3]=dot(shaped,tx);out[4]=dot(shaped,ty);out[5]=Math.max(.05,dot(shaped,N));
      const [rough,metal]=finishes[s.kind]??finishes.plain;
      out[6]=open;out[7]=rough+.12*(noise(x/(2*U),y/(2*U),z/(2*U))-.5);out[8]=metal;
    }
  };
}
