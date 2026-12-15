import { targetPath } from './assembly.js';
import { primitiveSize } from './solid-fields.js';

// Restrict automatic print to stacks of small, pale sheets in a pack.
// An explicit material or print always takes precedence.
function sheet(row){
  if(row.kind!=='box'||!row.size||row.fit===false||row.material||row.finish)return false;
  const [w,h,d]=row.size;
  if(w<.09||w>.36||w/h<1.12||w/h>2.45||d>h*.118)return false;
  const hex=(row.color??'#f3e5cb').slice(1);
  const c=hex.length===3?[...hex].map(v=>parseInt(v+v,16)):hex.match(/../g).map(v=>parseInt(v,16));
  return Math.min(...c)>=180&&Math.max(...c)-Math.min(...c)<=48;
}

export function surfaceHints(plan,defs){
  const handles=new Set();
  for(const a of plan.actors??[])for(const [limb,goal] of Object.entries(a.targets??{})){
    if(!limb.endsWith('Hand')||typeof goal!=='string')continue;
    const path=targetPath(plan.items,goal);
    const row=path?.at(-1);
    if(row?.kind!=='sphere'||path.some(o=>o.fit===false))continue;
    const [x,y,z]=primitiveSize(row);
    const width=path.reduce((s,o)=>s*(o.scale??1),x)/(a.scale??1);
    if(x===y&&x===z&&width>=.094&&width<=.23)handles.add(row);
  }
  const stacks=new Set();
  for(const [name,rows] of defs){
    if(rows.reduce((n,row)=>n+(sheet(row)?row.repeat??1:0),0)>=2)stacks.add(name);
  }
  return (obj,source,parent)=>{
    if(obj.material||obj.finish||obj.fit===false)return;
    if(handles.has(source))obj.material='enamel';
    else if(parent?.slot==='pack'&&parent.fit!==false&&stacks.has(source.def)&&sheet(obj)){
      obj.material='paper';
      obj.finish={pattern:'fold',ink:'#8f4735',wear:.08};
    }
  };
}

// A single baked map carries all shading. No per-frame shader, external
// resource, extra object or triangle is needed for these surface details.
export function paintSurface(ctx,style,color,low){
  const {width:w,height:h}=ctx.canvas;
  const skin=style==='skin',paper=style==='paper';
  ctx.save();
  ctx.scale(w,h);
  ctx.fillStyle=color;
  ctx.fillRect(0,0,1,1);
  const gradient=ctx.createLinearGradient(0,0,0,1);
  const stops=skin?
    [[0,'#4c1c193d'],[.16,'#732d170e'],[.52,'#ffe7c710'],[.91,'#5723170c'],[1,'#37100c38']]:
    paper?[[0,'#68401d33'],[.17,'#ffeace09'],[.76,'#ffffff14'],[1,'#6f3a1330']]:
      [[0,'#ffffed89'],[.21,'#ffd7af32'],[.53,'#44161605'],[.68,'#270c209c'],[.95,'#21253545'],[1,'#abcad05a']];
  for(const [at,value] of stops)gradient.addColorStop(at,value);
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,1,1);
  if(skin){
    ctx.lineWidth=.014;
    for(const y of [.071,.107,.923]){
      ctx.strokeStyle='#60251926';
      ctx.beginPath();ctx.moveTo(.21,y);ctx.quadraticCurveTo(.47,y+.037,.73,y);ctx.stroke();
    }
  }else if(!paper){
    ctx.save();ctx.translate(.31,.328);ctx.scale(.105,.168);
    const shine=ctx.createRadialGradient(0,0,.03,0,0,1);
    for(const [t,col] of [[0,'#fffadaec'],[.26,'#fffde196'],[.28,'#fff4d63b'],[1,'#fff4d600']])
      shine.addColorStop(t,col);
    ctx.fillStyle=shine;ctx.fillRect(-1,-1,2,2);
    ctx.restore();
    ctx.fillStyle='#ffedbb45';
    ctx.fillRect(0,.71,1,.014);
  }
  ctx.restore();
  const data=ctx.getImageData(0,0,w,h);
  let seed=807;
  for(let i=0;i<data.data.length;i+=4){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const n=seed/4294967296;
    const shift=(n-.5)*(skin?16:9)-(skin&&n<.013?13:0);
    for(let j=0;j<3;j++){
      const v=data.data[i+j]+shift;
      data.data[i+j]=low?Math.round(v/8)*8:v;
    }
  }
  ctx.putImageData(data,0,0);
}
