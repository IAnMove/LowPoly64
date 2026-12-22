// Front-facing, palette-indexed marks on any closed primitive. All
// coordinates live on the object, independent of resolution and camera.
// The same data are baked into the editor preview, saved scene and GLB.
export const MARKS=['oval','ink','eyes','mouth','fill','border'];

function valid({op,points:p}) {
  const within=(a,b)=>a>=-b && a<=b;
  const positive=v=>v>=.01 && v<=2;
  const [a,b,c,d,e=0]=p;
  if (op==='fill') return p.length>=6&&p.length<=24&&p.length%2===0&&p.every(n=>within(n,1));
  if (op==='border') return p.length===2&&a>=.005&&b>=0&&a+b<=.500001;
  if (op==='oval') return p.length===4 && within(a,1) && within(b,1) && positive(c) && positive(d);
  if (op==='ink') return p.length>=5 && p.length%2===1 && positive(a) && p.slice(1).every(v=>within(v,1));
  if (op==='eyes') return [4,5].includes(p.length) && a>=.05 && a<1 && within(b,1) &&
    positive(c) && positive(d) && c<=2*a && within(e,1);
  if (op==='mouth') return [3,4].includes(p.length) && within(a,1) && positive(b) && within(c,1) &&
    (d===undefined || d>=0 && d<=1);
  return false;
}

export function checkMarks(part,path,invalid) {
  if(!part.marks) return;
  if(part.print) invalid(path+'/marks','Use a print or painted marks on this surface.');
  for(const [i,mark] of part.marks.entries()) if (!valid(mark))
    invalid(path+'/marks/'+i,'Use normalized coordinates -1..1 and positive dimensions. '+
      'oval(color,x,y,w,h), ink(color,width,x,y,x,y,...), eyes(color,spread,y,w,h[,tilt]) mouth(color,y,w,bend[,opening]), fill(color,x,y,x,y,x,y,...) or border(color,width,inset) with width + inset up to 0.5.');
  if(new Set(part.marks.map(m=>full(m.color))).size>6)
    invalid(path+'/marks','Use up to six ink colors per surface.');
}

const full=hex=>(hex.length===4?'#'+[...hex.slice(1)].map(c=>c+c).join(''):hex).toLowerCase();
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
function mix(hex,other,t) {
  return '#'+rgb(hex).map((v,i)=>Math.round(v+(other[i]-v)*t).toString(16).padStart(2,'0')).join('');
}

function segment(x,y,u,v,a,b) {
  const dx=a-u,dy=b-v;
  const t=Math.max(0,Math.min(1,((x-u)*dx+(y-v)*dy)/(dx*dx+dy*dy || 1)));
  return (x-u-dx*t)**2+(y-v-dy*t)**2;
}

// Symmetric primitives can reuse the same mesh after reflection, but
// the paint needs the original handedness of the author's drawing.
export function reflectedMarks(marks) {
  return marks.map(mark=>{
    const {op,points}=mark;
    if(!['oval','ink','fill'].includes(op))return mark;
    return {...mark,points:points.map((v,i)=>
      (op==='oval'?i===0:i%2===(op==='ink'?1:0))?-v:v)};
  });
}

function pen({op,color,points:p},index,outline) {
  const shade=index(full(color));
  if(op==='border'){
    const [width,inset]=p;
    return (x,y)=>{
      const d=outline?.(x,y);
      return d>=inset&&d<=inset+width?shade:-1;
    };
  }
  if(op==='fill'){
    return (x,y)=>{
      let inside=false;
      for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){
        const u=p[i],v=p[i+1],b=p[j+1];
        if((v>y)!==(b>y)&&x<u+(y-v)*(p[j]-u)/(b-v))inside=!inside;
      }
      return inside?shade:-1;
    };
  }
  if (op==='oval') {
    const [u,v,w,h]=p;
    return (x,y)=>((x-u)/w)**2+((y-v)/h)**2<=.25 ? shade : -1;
  }
  if (op==='ink') {
    const r=p[0]**2/4;
    return (x,y)=>{
      for(let i=1;i<p.length-2;i+=2)
        if(segment(x,y,p[i],p[i+1],p[i+2],p[i+3])<=r) return shade;
      return -1;
    };
  }
  const white=index('#fff8e9');
  if(op==='mouth') {
    const [v,w,bend,open=0]=p;
    const lip=index(mix(full(color),[242,115,91],.61));
    const thickness=Math.max(.022,Math.min(.045,w*.082));
    return (x,y)=>{
      const u=x*2/w;
      if(Math.abs(u)>1.05) return -1;
      const t=1-u*u;
      const dy=y-v-bend*u*u;
      if (dy>thickness || dy<-open*t-thickness) return -1;
      if (open>.075 && dy<-thickness*.42 && t>.2 && dy>-open*.39*t) return white;
      if (open>.12 && dy<-.6*open && dy>-open*t) return lip;
      return shade;
    };
  }
  // An almond-shaped lid with adjustable slant. Iris, lower reflection,
  // catchlight and eyebrows are part of the same low-resolution chart.
  const [spread,v,w,h,tilt=0]=p;
  const line=index('#281c32');
  const shine=index(mix(full(color),[176,233,238],.56));
  return (x,y)=>{
    const u=(Math.abs(x)-spread)*2/w;
    if(Math.abs(u)>1.12) return -1;
    const t=(y-v)*2/h-u*tilt*.46;
    const arch=1-u*u;
    const upper=.26+.68*arch,lower=-.08-.72*arch;
    const brow=1.48-.2*(u-.14)**2+.17*tilt*u;
    if (t>upper+.33) return Math.abs(t-brow)<.17 && u<.96 ? line : -1;
    if (t<lower-.11 || t>upper+.24 || arch<-.1) return -1;
    if (t>upper-.09 || t<lower-.025) return line;
    const iris=(u+.06)*Math.max(1.45,w/h*1.14);
    const r=iris*iris+t*t;
    if(r>1) return white;
    if ((iris+Math.sign(x)*.32)**2+(t-.39)**2<.073) return white;
    if(r<.21 || t>.6 || r>.83) return line;
    if(t<-.44) return shine;
    return shade;
  };
}

// Tiny shadows around the actual eye and lip coordinates. In particular
// there is no stock face texture. An eye higher or farther apart moves its
// crease and cheek with it. All explicit pen marks take precedence.
function modeling(marks,base,index) {
  const eyes=marks.filter(m=>m.op==='eyes'),lips=marks.filter(m=>m.op==='mouth');
  if(eyes.length!==1||lips.length!==1)return;
  const [s,y,w,h,tilt=0]=eyes[0].points,[v,width,,open=0]=lips[0].points;
  if(y-v<.22 || s<.2 || w>.83 || h>.76 || width>1.3)return;
  const cheek=index(mix(base[7],[199,74,63],.252));
  const bridge=y-.63*(y-v);
  return (x,b,under,tones,inks)=>{
    const ax=Math.abs(x),u=(ax-s)*2/w,t=(b-y)*2/h-u*tilt*.46;
    const plane=Math.max(0,1.08-u*u);
    if(Math.abs(u)<1.02&&t<1.38 && t>1-.21*u*u && under>4)
      return tones[under>7?6:5];
    if(plane>0 && t<-.62*plane && t>-.62*plane-.43 && under>5)
      return tones[6];
    const blush=((ax-s-w*.265)/(.53*w))**2+((b-y+h*.694)/(.26*h))**2;
    if(blush<1 && under>=5)return inks[cheek];
    if(blush<1.6 && under>6)return tones[6];
    const mask=Math.max(.052,Math.min(.123,w*.22));
    if(ax<mask && b>bridge-.064 && b<bridge+.052 && under>4){
      if(b<bridge-.012+ax*.125)return tones[ax<mask*.7?4:5];
      return tones[x<.01?10:7];
    }
    const a=2*x/width;
    if(Math.abs(a)<.52 && Math.abs(b-v+open+.094)<.024 && under>4)return tones[9];
    return tones[under];
  };
}

// The same pens without a palette, for a painter that works at any size.
export function markColor(marks,outline){
  const colors=[],index=hex=>{if(!colors.includes(hex))colors.push(hex);return colors.indexOf(hex);};
  const pens=marks.map(mark=>pen(mark,index,outline)),inks=colors.map(rgb);
  return (x,y)=>{for(let j=pens.length-1;j>=0;j--){const id=pens[j](x,y);if(id>=0)return inks[id];}};
}

export function inkLayer(marks,base,skin=false,outline,ramps) {
  const colors=[];
  function index(hex) {
    if (!colors.includes(hex)) colors.push(hex);
    return colors.indexOf(hex);
  }
  // Reserve exact author colors before secondary eye/lip shades.
  for(const mark of marks) index(full(mark.color));
  const pens=marks.map(mark=>pen(mark,index,outline));
  if(ramps && marks.every(m=>m.op!=='eyes'&&m.op!=='mouth')){
    const {palette,step,ink}=ramps;
    const first=palette.length;
    for(const color of colors)palette.push(...ink(color));
    return {palette,wide:true,base:7*step,pixel(x,y,z,normalZ,under){
      if(normalZ>.025)for(let j=pens.length-1;j>=0;j--){
        const id=pens[j](x,y);
        if(id>=0)return first+id*16+Math.round(under);
      }
      return Math.round(under*step);
    }};
  }
  const detail=skin && modeling(marks,base,index);
  const slots=[7,0,4,10,2,9,5,12,6,8,1,3,11,13,14,15].slice(0,Math.max(5,16-colors.length));
  const palette=slots.map(k=>base[k]);
  while(palette.length<16) palette.push(colors[palette.length-slots.length]);
  function closest(hex) {
    const [r,g,b]=rgb(hex);
    let at=0,best=Infinity;
    for (const [i,color] of palette.entries()) {
      const [x,y,z]=rgb(color);
      const d=(r-x)**2+2*(g-y)**2+(b-z)**2;
      if(d<best){ best=d; at=i; }
    }
    return at;
  }
  const tones=base.map(closest);
  const variants=colors.map(closest);
  return {palette,base:tones[7],pixel(x,y,z,normalZ,under){
    if(normalZ>.05 && z>-.5) for(let j=pens.length-1;j>=0;j--) {
      const id=pens[j](x,y);
      if(id>=0) return variants[id];
    }
    if(detail && normalZ>.21 && z>0)return detail(x,y,under,tones,variants);
    return tones[under];
  }};
}
