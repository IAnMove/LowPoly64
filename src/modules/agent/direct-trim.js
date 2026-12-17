import { compileWorkshop } from '../objects/workshop.js';
import { repair } from '../objects/object-fix.js';
import { geometryNotes, regression } from './direct-fit.js';

const round=v=>+v.toFixed(5);
const trim=/\b(belt|waistband|stripe|trim|edging|hem|band|cinturon|faja|franja|banda|ribete)s?\b/i;
const simple=p=>p.size && !p.mirror && !p.repeat && !p.radial && !p.rotation;
const words=s=>s.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[_\d-]+/g,' ');

// A narrow rectangular trim around a round body can leave four long
// projecting corners. Only follow an unambiguous waist with the same
// outline, known height and matching center. Platforms are not trim.
function wrap(p,earlier,layout,calls) {
  if(!['box','bevel'].includes(p.shape) || !trim.test(words(p.name)) || !p.at ||
     p.attach || !simple(p) || p.print || p.marks || !/=\s*(?:bevel|box)\(/.test(calls[0]) ||
     calls.slice(1).some(s=>!/^(?:at|paint|material)\(/.test(s)) ||
     calls.filter(s=>s.startsWith('at(')).length!==1) return;
  const [x,y,z]=p.at,[w,h,d]=p.size;
  if(h>Math.min(w,d)*.22) return;
  const options=[];
  for(const body of earlier) {
    if(!simple(body) || !['loft','lathe','sphere','cylinder','taper','bevel'].includes(body.shape)) continue;
    const {size:[a,b,c],center:[u,v,t]}=layout.get(body.name);
    if(w<a*.985 || w>a*1.1 || d<c*.985 || d>c*1.1 || h>b*.19 ||
       Math.abs(x-u)>a*.03 || Math.abs(z-t)>c*.03) continue;
    const low=round(.5+(y-v-h/2)/b),high=round(.5+(y-v+h/2)/b);
    if(low<.005 || high>.995 || high-low<.002) continue;
    const thickness=round(Math.min(h*.28,Math.max(.003,(w-a+d-c)/4)));
    options.push({to:body.name,low,high,thickness});
  }
  if(options.length!==1) return;
  const {to,low,high,thickness}=options[0];
  const modifiers=calls.slice(1).filter(s=>!s.startsWith('at('));
  const code=[p.name+'=band('+[to,low,high,thickness].join(',')+')',...modifiers].join(' | ');
  return {code,info:'Banda ajustada al contorno de '+to};
}

// A thin overlay on an inset disc should share its actual center. Both
// statements already request the same u,v, the same base and the same
// side. Align the two faces only for a nearly identical thickness.
function concentric(p,earlier,calls) {
  const a=p.attach;
  if(a?.pad!=='disc' || a.center || a.gap || !a.align?.some(Boolean) || p.at || p.repeat || p.radial ||
     !/=\s*disc\(/.test(calls[0]) || calls.slice(1).some(s=>!/^(?:pair|paint|material)\(/.test(s))) return;
  const [width,depth]=p.size;
  const found=earlier.filter(base=>{
    const f=base.attach;
    return f?.pad==='disc' && f.center && f.to===a.to && f.face===a.face &&
      !base.at && !base.repeat && !base.radial && p.mirror===base.mirror &&
      p.mirrorAbout===base.mirrorAbout && f.align?.every((v,i)=>v===a.align[i]) &&
      width<base.size[0]*.85 && depth>base.size[1] && depth<=base.size[1]*1.24;
  });
  if(found.length!==1) return;
  const to=found[0].name;
  return {code:[calls[0],'inset()',...calls.slice(1)].join(' | '),info:'Disco concéntrico con '+to,to};
}

// An unsupported ring and a single, slightly smaller disc asking for
// the same face coordinates define a common axis. Use the actual cap as
// the mount. A plate can be much further in than its parent's bounds.
function bezelOnDisc(p,earlier,calls,pending,parts) {
  const a=p.attach;
  if(p.shape!=='ring' || p.at || p.rotation || p.radial || p.repeat || !a?.align ||
     !/=\s*ring\(/.test(calls[0]) || Object.keys(a).length!==3 ||
     calls.filter(c=>c.startsWith(a.face+'(')).length!==1 ||
     calls.slice(1).some(c=>!c.startsWith(a.face+'(') && !/^(?:pair|paint|material)\(/.test(c)) ||
     !pending.some(i=>i.piece===p.name && ['DISCONNECTED','MESH_GAP','MOUNT_GAP'].includes(i.code)) ||
     parts.some(q=>q.attach?.to===p.name || q.on===p.name || q.from?.to===p.name || q.to?.to===p.name)) return;
  const [depth,d,wide]=[...p.size].sort((a,b)=>a-b);
  if(wide!==d || depth>d*.35) return;
  const bases=earlier.filter(base=>{
    const f=base.attach;
    return f?.pad==='disc' && !f.gap && !f.center && f.to===a.to && f.face===a.face &&
      !base.at && !base.repeat && !base.radial && base.mirror===p.mirror && base.mirrorAbout===p.mirrorAbout &&
      f.align?.every((v,i)=>v===a.align[i]) && d>=base.size[0] && d<=base.size[0]*1.3;
  });
  if(bases.length!==1) return;
  const to=bases[0].name,axis={front:2,back:2,left:0,right:0,top:1,bottom:1}[a.face];
  const mods=calls.slice(1).filter(c=>!c.startsWith(a.face+'('));
  if(axis!==2) mods.unshift(axis===0?'rotate(0,90,0)':'rotate(90,0,0)');
  const code=[p.name+'=ring('+[d,depth].join(',')+')',a.face+'('+to+')','inset()',...mods].join(' | ');
  return {code,info:'Aro centrado en '+to,to,axis,over:d-bases[0].size[0]};
}

// A repeated control is sometimes dimensioned in panel coordinates and
// then turned a quarter turn, leaving its thickness across the visible face.
// Only swap axes for matching, independent, explicitly named round controls.
// Single controls, oval names and hand-built assemblies retain their shape.
const control=/^(?:btn|button|dial|knob|boton|perilla)(?:[-_]?(?:[a-z]|\d+|left|right|izq|der))?$/i;
function faceControls(recipe,lines) {
  const groups=new Map(),edits=new Map(),uses=new Map();
  // Count whole identifiers to exclude children, copies and named rod ends.
  for(const token of lines.join('\n').match(/[\w-]+/g)??[]) uses.set(token,(uses.get(token)??0)+1);
  for(const [i,line] of lines.entries()) {
    const calls=line.split('|').map(s=>s.trim());
    const m=/^([\w-]+)\s*=\s*cylinder\(([^()]*)\)$/.exec(calls[0]);
    if(!m || !control.test(m[1]) || uses.get(m[1])!==1 || m[2].split(',').length!==3 ||
       calls.slice(1).some(call=>!/^(?:rotate|front|back|left|right|paint|material)\([^()]*\)$/.test(call))) continue;
    const p=recipe.parts.find(part=>part.name===m[1]),a=p?.attach;
    if(!a?.align || a.pad || !p.rotation || p.at || p.mirror || p.repeat || p.radial) continue;
    const base=recipe.parts.find(part=>part.name===a.to);
    if(!base || !simple(base) || !['box','bevel'].includes(base.shape)) continue;
    const axis=['front','back'].includes(a.face)?2:0,turn=2-axis;
    const diameter=p.size[1],thickness=p.size[axis];
    if(Math.abs(p.rotation[turn])!==90 || p.rotation[axis] || p.rotation[1] ||
       diameter!==p.size[turn] || thickness>diameter*.55 || thickness<diameter*.08 ||
       diameter>Math.min(base.size[1],base.size[turn])*.36) continue;
    const key=[a.to,a.face,...p.size,...p.rotation].join(':');
    if(!groups.has(key)) groups.set(key,[]);
    const code=[p.name+'=cylinder('+[diameter,thickness,diameter].join(',')+')',...calls.slice(1)].join(' | ');
    groups.get(key).push({i,code,name:p.name,plate:a.to,info:'Medidas del botón en el plano del panel'});
  }
  for(const rows of groups.values()) if(rows.length>=2) for(const row of rows) edits.set(row.i,row);
  return edits;
}

// Reject the entire axis correction if even one cap would touch its
// neighbour. Use the proposed world-aligned extents, including siblings
// mounted via a different support.
function controlsClear(controls,layout) {
  for(const {name,plate} of controls.values()) {
    const row=layout.find(part=>part.name===name);
    if(!row || layout.some(part=>part.name!==name && part.name!==plate &&
      row.center.every((v,k)=>Math.abs(v-part.center[k])<(row.size[k]+part.size[k])*.5+.001))) return false;
  }
  return true;
}

export function contourDetails(program,recipe,result) {
  if(recipe.motion || recipe.modules?.length || !recipe.parts.some(p=>
    p.attach?.pad==='disc' || (p.at && trim.test(words(p.name))) || (p.shape==='cylinder' && control.test(p.name)))) return;
  const lines=program.split(/\r?\n/);
  const controls=faceControls(recipe,lines);
  const layout=new Map(result.layout.map(l=>[l.name,l]));
  const fixes=[],names=[],checks=[];
  for(const [i,line] of lines.entries()) {
    const m=/^\s*([a-zA-Z][\w-]*)\s*=/.exec(line);
    if(!m || line.includes('//')) continue;
    const index=recipe.parts.findIndex(p=>p.name===m[1]);
    if(index<=0) continue;
    const p=recipe.parts[index],prior=recipe.parts.slice(0,index);
    const calls=line.split('|').map(s=>s.trim());
    const edit=controls.get(i) || wrap(p,prior,layout,calls) || concentric(p,prior,calls) ||
      bezelOnDisc(p,prior,calls,result.pending,recipe.parts);
    if(!edit) continue;
    lines[i]=edit.code;
    names.push(p.name);
    fixes.push('Línea '+(i+1)+' · '+p.name+' · '+edit.info);
    if(edit.to) checks.push({index,...edit});
  }
  if(!names.length || names.length>8) return;
  try {
    const next=lines.join('\n');
    const proposed=compileWorkshop(next);
    if(proposed.parts.length!==recipe.parts.length || proposed.parts.some((p,i)=>p.name!==recipe.parts[i].name)) return;
    const revised=repair({...recipe,parts:proposed.parts});
    if(!revised.ok || revised.pieceCount!==result.pieceCount ||
       regression({...result,warnings:geometryNotes(result.pending)},
          {...revised,warnings:geometryNotes(revised.pending)})) return;
    if(controls.size && !controlsClear(controls,revised.layout)) return;
    for(const {index,to,axis,over} of checks) {
      const current=revised.layout[index],base=revised.layout.find(p=>p.name===to);
      if(axis===undefined) {
        if(Math.hypot(...base.center.map((v,i)=>v-current.center[i]))>.005) return;
      } else if(!base || current.pieces!==base.pieces ||
          revised.pending.some(issue=>issue.piece===current.name) ||
          base.center.some((v,i)=>i!==axis && (Math.abs(v-current.center[i])>.001 ||
            Math.abs(current.size[i]-base.size[i]-over)>.001))) return;
    }
    return {program:next,fixes,names,result:revised};
  } catch (issue) {
    if(issue.code!=='INVALID_OBJECT_RECIPE') throw issue;
  }
}
