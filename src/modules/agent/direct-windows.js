import { compileWorkshop } from '../objects/workshop.js';
import { repair } from '../objects/object-fix.js';
import { geometryNotes, regression } from './direct-fit.js';

const round=v=>+v.toFixed(5);
const body=p=>p.size&&!p.repeat&&!p.radial&&!p.rotation&&!p.mirror&&['box','bevel'].includes(p.shape);
const mounted=(p,base)=>p.attach?.to===base.name&&!p.at&&!p.attach.gap&&!p.attach.pin&&
  !p.attach.copy&&!p.attach.tip&&!p.repeat&&!p.radial;
const wheel=p=>p.attach?.pad==='disc'&&p.mirror==='x'&&p.attach.center&&
  ['left','right'].includes(p.attach.face)&&p.attach.align?.[1]<-.47;
const glass=p=>p.attach?.pad==='tile'&&!p.mirror&&!p.print&&
  (p.material==='glass'||/glass|window|windshield|windscreen|parabrisas|luneta|ventana/i.test(p.name));

// Detect a lower body by its two distinct wheel axes, not by the model's
// title. A printer with knobs, a helmet and a hand-built robot keep their
// faces. Require an actual intersection with an upper glazing panel.
function chassis(parts){
  const bases=parts.filter(p=>{
    if(!body(p)||p.size[2]<p.size[0]*1.18||p.size[0]<p.size[1]*1.14)return false;
    const axles=parts.filter(q=>mounted(q,p)&&wheel(q));
    return axles.some(a=>axles.some(b=>a.attach.face===b.attach.face&&
      a.attach.align[0]-b.attach.align[0]>.58));
  });
  if(bases.length!==1)return;
  const [base]=bases;
  const cabs=parts.filter(p=>body(p)&&mounted(p,base)&&p.attach.face==='top'&&!p.attach.align?.some(Boolean)&&
    p.size[0]<=base.size[0]*1.04&&p.size[0]>.54*base.size[0]&&p.size[2]<=base.size[2]*1.04&&
    parts.some(g=>glass(g)&&mounted(g,p)));
  if(cabs.length===1)return {base,top:cabs[0]};
}

function relocate(parts,layout,{base,top},face) {
  const lower=parts.filter(p=>mounted(p,base)&&p.attach.face===face);
  const upper=parts.filter(p=>mounted(p,top)&&p.attach.face===face);
  const panes=upper.filter(p=>glass(p)&&p.size[0]>=top.size[0]*.58);
  if(panes.length!==1)return;
  const pane=layout.get(panes[0].name);
  const lamps=upper.filter(p=>{
    if(p.attach.pad!=='disc'||p.attach.center||p.attach.align[1]>=0||p.marks)return false;
    const row=layout.get(p.name),r=p.size[0]/2;
    const dx=Math.abs(row.center[0]-pane.center[0]);
    const dy=Math.abs(row.center[1]-pane.center[1]);
    return dy<r*.8+pane.size[1]/2&&dx<pane.size[0]/2+r*.8;
  });
  const pairs=lamps.filter(p=>p.mirror==='x');
  // Require a concentric pair or a declared headlight. Independent
  // controls, handles and offset displays have no unique alternative.
  if(!pairs.length||lamps.length>6||
    !pairs.some(p=>p.material==='light'||/lights?|faro|lamp/i.test(p.name)||
      pairs.some(q=>q!==p&&q.attach.align.every((a,i)=>a===p.attach.align[i])&&q.size[0]!==p.size[0])))return;
  const [w,h]=base.size,back=layout.get(base.name),margin=h*.043;
  const rails=lower.filter(p=>body(p)&&!p.print&&p.size[0]>=w*.83&&p.size[1]<h*.36&&!p.attach.pad);
  const plates=lower.filter(p=>p.attach.pad==='tile'&&p.print&&p.size[1]<h*.33);
  if(rails.length>1||plates.length>1||lower.length!==rails.length+plates.length)return;
  const edits=[],rail=rails[0],plate=plates[0];
  let bottom=-h*.5;
  if(rail){
    const limit=(h-rail.size[1])/2;
    const y=layout.get(rail.name).center[1]-back.center[1];
    if(Math.abs(y)<margin){
      edits.push({p:rail,find:new RegExp('\\b'+face+'\\([^()]*\\)'),to:face+'('+base.name+',0,-.87)'});
      bottom=-.87*limit+rail.size[1]/2;
    }else if(y<0)bottom=y+rail.size[1]/2;
    else return;
  }
  if(plate){
    const y=layout.get(plate.name).center[1]-back.center[1];
    if(rail&&y-plate.size[1]/2<bottom&&plate.size[0]<rail.size[0]&&
      plate.size[1]<=rail.size[1]*1.04&&parts.indexOf(plate)>parts.indexOf(rail)){
      edits.push({p:plate,find:/\btile\([^,]*,[^,]*,[^,]*,[^,]*,/,to:'tile('+rail.name+','+face+',0,0,'});
    }else bottom=Math.max(bottom,y+plate.size[1]/2);
  }
  const span=h/2-bottom;
  const diameter=Math.max(...lamps.map(p=>p.size[0]));
  if(span<diameter+margin*2)return;
  const y=(bottom+h/2)/2,centers=[];
  for(const p of lamps){
    if(parts.some(q=>q.from?.to===p.name||q.to?.to===p.name))return;
    const r=p.size[0]/2;
    const x=p.mirror?Math.sign(p.attach.align[0])*Math.min(Math.abs(p.attach.align[0])*w/2,(w-diameter)/2-margin):
      layout.get(p.name).center[0]-back.center[0];
    const u=round(x/(w/2-r)),v=round(y/(h/2-r));
    if(!Number.isFinite(u)||Math.max(Math.abs(u),Math.abs(v))>1)return;
    for(const pos of p.mirror?[x,-x]:[x]){
      if(centers.some(c=>Math.abs(pos-c.x)>.0001&&Math.abs(pos-c.x)<c.r+r))return;
      centers.push({x:pos,r});
    }
    edits.push({p,find:/\bdisc\([^,]*,[^,]*,[^,]*,[^,]*,/,to:'disc('+[base.name,face,u,v].join(',')+','});
  }
  return edits;
}

export function clearWindows(program,recipe,result) {
  const {parts}=recipe;
  if(recipe.motion||recipe.modules?.length||parts.filter(wheel).length<2||!parts.some(glass))return;
  const frame=chassis(parts);
  if(!frame)return;
  const layout=new Map(result.layout.map(l=>[l.name,l]));
  const edits=['front','back'].flatMap(face=>relocate(parts,layout,frame,face)??[]);
  if(!edits.length)return;
  const lines=program.split(/\r?\n/),fixes=[],names=[];
  for(const {p,find,to} of edits) {
    const i=lines.findIndex(l=>l.split('=')[0].trim()===p.name);
    if(i<0||!find.test(lines[i])||lines[i].includes('//'))return;
    lines[i]=lines[i].replace(find,to);
    names.push(p.name);
    fixes.push('Línea '+(i+1)+' · '+p.name+' · Dejar el cristal libre y alinear sobre la carrocería');
  }
  try{
    const next=lines.join('\n'),proposed=compileWorkshop(next);
    if(proposed.parts.length!==parts.length||proposed.parts.some((p,i)=>p.name!==parts[i].name))return;
    const revised=repair({...recipe,parts:proposed.parts});
    if(!revised.ok||revised.pieceCount!==result.pieceCount||
       regression({...result,warnings:geometryNotes(result.pending)},
        {...revised,warnings:geometryNotes(revised.pending)}))return;
    return {program:next,fixes,names,result:revised};
  }catch(error){if(error.code!=='INVALID_OBJECT_RECIPE')throw error;}
}
