import { Euler, Vector3 } from 'three';
import { compileWorkshop } from '../objects/workshop.js';
import { repair, repairRules } from '../objects/object-fix.js';

const loose=new Set(['DISCONNECTED','MESH_GAP','MOUNT_GAP','ROW_OUTSIDE']);
const defect=new Set([...loose,'COINCIDENT','ENCLOSED','COPLANAR_SKIN','BAND_EMBEDDED']);
const number=n=>+n.toFixed(6);
const axisName='xyz';
const single=p=>p && !p.mirror && !p.radial && !p.repeat;

// Compact measurements are useful to a model even when the image hides
// the defect. Ignore advisory style budgets when comparing two assemblies.
export function geometryNotes(issues) {
  const notes=new Map();
  for (const {code,piece,related,measure} of issues) {
    if (!piece || !defect.has(code)) continue;
    const k=code+' '+piece;
    if (notes.has(k)) { notes.get(k).count++; continue; }
    notes.set(k,{part:piece,code,count:1,...(related?{near:related}:{}),
      ...(measure?.delta && Array.isArray(measure.delta)?{offset:measure.delta.map(number)}:{})});
  }
  return [...notes.values()];
}

const total=notes=>notes?.reduce((n,r)=>n+r.count,0) || 0;
const detached=notes=>total(notes?.filter(row=>loose.has(row.code)));

function separatesGroups(previous,next) {
  const a=previous.unattached?.groups, b=next.unattached?.groups;
  return a!==undefined && b!==undefined && b>a;
}

export function regression(previous, next) {
  if (!previous?.design || !next?.design) return;
  if (separatesGroups(previous,next))
    return 'La revisión separa el montaje en más grupos sin apoyo. Puedes probar la propuesta con «Construir en local».';
  const more=detached(next.warnings)>detached(previous.warnings) ||
    (next.unattached?.meshes ?? 0)>(previous.unattached?.meshes ?? 0);
  if (!more && total(next.warnings)<=total(previous.warnings)) return;
  const parts=next.warnings.filter(row=>!more || loose.has(row.code)).map(row=>row.part);
  return 'La revisión añade '+(more?'piezas sin apoyo':'problemas de montaje')+' ('+
    [...new Set(parts)].slice(0,4).join(', ')+'). Puedes probar la propuesta con «Construir en local».';
}

// These adjustments are deliberately narrower than a general auto-layout.
// They require an explicit parent, a measured defect, no intentional air
// gap, and a simple, named statement. Keep the final program replayable.
function fitStrip(part,parent,calls) {
  const {repeat,attach,size}=part;
  if (!repeat?.centered || repeat.rows || repeat.count<3 || part.mirror || part.radial || !size ||
      part.rotation?.some(Boolean) || parent.shape!=='box' || parent.rotation?.some(Boolean)) return;
  const axes=repeat.step.map((v,i)=>v?i:-1).filter(i=>i>=0);
  const plane={front:'xy',back:'xy',top:'xz',bottom:'xz',right:'zy',left:'zy'}[attach.face];
  const axis=axes[0], k=plane.indexOf(axisName[axis]);
  if (axes.length!==1 || k<0) return;
  const span=parent.size[axis], spacing=Math.abs(repeat.step[axis]);
  if (size[axis]+(repeat.count-1)*spacing<=span || size[axis]*repeat.count>=span) return;
  const fit=number(span/repeat.count);
  if (fit<.2*spacing || fit<=size[axis]) return;
  const row=calls.findIndex(s=>/^row\(/.test(s));
  if (row<0) return;
  const align=[...(attach.align ?? [0,0])];
  align[k]=0;
  if (!replaceMount(calls,attach.face+'('+parent.name+','+align.join(',')+')')) return;
  calls[row]='row('+repeat.count+','+axisName[axis]+','+(Math.sign(repeat.step[axis])*fit)+')';
  return 'Fila encajada en '+parent.name+' · paso '+spacing+' → '+fit;
}

function replaceMount(calls,next) {
  const i=calls.findIndex(s=>/^(?:on|under|front|back|left|right|top|bottom|attach)\(/.test(s));
  if (i<0) return false;
  calls[i]=next;
  return true;
}

function fitTip(part,parent,calls) {
  if (part.shape!=='sphere' || !['top','bottom'].includes(part.attach.face) ||
      !['cylinder','cone','hex','rod','beam'].includes(parent.shape)) return;
  const axis=new Vector3(0,1,0);
  let length, diameter;
  if (parent.from) {
    if (!Array.isArray(parent.from) || !Array.isArray(parent.to)) return;
    axis.fromArray(parent.to).sub(new Vector3(...parent.from));
    length=axis.length();
    axis.normalize();
    diameter=parent.width;
  } else {
    if (!parent.rotation) return;
    axis.applyEuler(new Euler(...parent.rotation.map(v=>v*Math.PI/180)));
    length=parent.size[1];
    diameter=Math.max(parent.size[0],parent.size[2]);
  }
  // Match a small end cap to a slender, tilted shaft. Avoid relocating
  // ornaments on large bodies or choosing a side of a horizontal support.
  const shift=Math.hypot(axis.x,axis.z)*length/2;
  if (diameter*4>length || Math.max(...part.size)>.22*length || Math.abs(axis.y)<.5 ||
      shift<diameter || shift>.35) return;
  const end=(part.attach.face==='top')===(axis.y>0)?'top':'bottom';
  if (!replaceMount(calls,'tip('+parent.name+','+end+')')) return;
  return 'Centro fijado al extremo de '+parent.name;
}

function fitContact(part,parent,issue,calls,parts) {
  const {code,measure,related}=issue;
  if (code!=='MESH_GAP' || !Array.isArray(measure?.delta)) return;
  // A contour band is part of the declared mounting surface. Its skin
  // can be the nearest triangle on a sloped or rotated panel.
  const skin=parts.get(related);
  const wrapped=skin?.shape==='band' && skin.on===parent.name && single(skin);
  // A flush plaque can be the actual skin between the switch and its
  // parent. Only close a measured, small gap normal to the same face.
  const pad=skin?.attach;
  const axis={left:0,right:0,top:1,bottom:1,front:2,back:2}[part.attach.face];
  const plated=pad?.pad && pad.surface && !pad.gap && single(skin) && pad.to===parent.name &&
    pad.face===part.attach.face && measure.value<=.01 &&
    Math.abs(measure.delta[axis])>=.99*measure.value;
  if (parent.name!==related && !wrapped && !plated) return;
  const curved=part.attach?.align?.some(Boolean) && part.size &&
    ['lathe','sphere','cone','loft','cylinder','taper','pyramid'].includes(parent.shape);
  const limit=curved ? Math.max(.025,Math.min(.06,.5*Math.min(...part.size))) :
    wrapped && part.size ? Math.min(repairRules.MESH_GAP.default,.3*Math.max(...part.size)) : .025;
  if (measure.value>limit || measure.value<1e-5) return;
  if (measure.together) {
    // All parts of a floating island need the same translation. Apply
    // it once to its outside mounts, never twice to their descendants.
    const island=new Set(measure.together);
    const valid=measure.together.every(id=>{
      const member=parts.get(id);
      if (plated && member?.from && single(member)) {
        // A connector whose two endpoints follow this island follows it
        // exactly once. Never move a link tied to an outside support.
        return [member.from,member.to].every(end=>island.has(end?.to) ||
          island.has(parts.get(end?.to)?.attach?.to));
      }
      const target=member?.attach?.to ?? member?.on;
      return island.has(target) || (target===parent.name && !member.at && single(member) &&
        !member.attach?.gap && !member.attach?.surface && !member.attach?.tip);
    });
    if (!valid || island.has(parent.name)) return;
  }
  calls.push('move('+measure.delta.map(number).join(',')+')');
  return 'Contacto con '+parent.name+' · '+number(measure.value)+' m';
}

// If a smaller support is already resting on the ground, its curved
// parent may be the island reported as loose. Close only the measured
// gap along the declared mount normal. Projecting on that normal keeps
// mirrored supports symmetric whichever copy produced the nearest hit.
function fitUnderParent(part,parent,issue,calls) {
  if (issue.code!=='MESH_GAP' || issue.piece!==parent.name || issue.related!==part.name ||
      !part.size || part.repeat || part.radial || !Array.isArray(issue.measure?.delta)) return;
  const [i,sign]={left:[0,-1],right:[0,1],bottom:[1,-1],top:[1,1],back:[2,-1],front:[2,1]}[part.attach.face];
  const {delta,value}=issue.measure;
  const along=sign*delta[i];
  if (value<1e-5 || along<=0 || along<value*.3) return;
  // A tiny overlap covers rounding of the supporting triangles near a
  // seam. Never move beyond the absolute or proportional limits below.
  const step=number(value*value/along+Math.min(.0004,part.size[i]*.002));
  if (step>Math.min(.025,part.size[i]*.15)) return;
  const move=[0,0,0];
  move[i]=-sign*step;
  calls.push('move('+move.join(',')+')');
  return 'Apoyo en '+parent.name+' · '+step+' m';
}

function fitCurvedSupport(part,parent,issue,calls) {
  if (issue.code!=='MESH_GAP' || !part.size || part.repeat || part.radial ||
      !['lathe','sphere','cone','loft','cylinder','taper','pyramid'].includes(parent.shape) ||
      !part.attach.align?.some(Boolean) || issue.measure?.value>.08) return;
  const direct=issue.piece===part.name && issue.related===parent.name;
  // Sometimes the child (e.g. a pair of feet) is the grounded side.
  const reverse=issue.piece===parent.name && issue.related===part.name;
  if (!direct && !reverse) return;
  calls.push('surface()');
  return 'Anclaje sobre el contorno de '+parent.name;
}

// A pair placed in world space may just miss the same broad centered
// support on each side. Move both towards the plane of symmetry by the
// measured clearance. The full assembly must lose defects afterwards.
function fitSymmetricPair(part,parts,result,calls) {
  if (!part?.at || !part.size || part.attach || part.mirror!=='x' || part.mirrorAbout ||
      part.radial || part.repeat || part.rotation?.some(Boolean) ||
      !result.pending.some(p=>p.piece===part.name && loose.has(p.code) ||
        p.code==='MESH_GAP' && p.related===part.name)) return;
  const [x,y,z]=part.at, [w,h,d]=part.size;
  if (!x || Math.abs(x)<w) return;
  const limit=Math.min(.025,w*.15);
  let nearest;
  for (const [i,support] of parts.entries()) {
    if (support===part) break;
    if (!single(support) || !support.size || support.attach?.gap || support.rotation?.some(Boolean) ||
        !['box','bevel','sphere','lathe','cylinder','loft','taper'].includes(support.shape)) continue;
    const {center:[cx,cy,cz],size:[sx,sy,sz]}=result.layout[i];
    if (Math.abs(cx)>.00001 || sx<2*w || Math.abs(y-cy)>=(h+sy)/2 || Math.abs(z-cz)>=(d+sz)/2) continue;
    const gap=Math.abs(x)-(sx+w)/2;
    if (gap<.0001 || gap>limit || (nearest && nearest.gap<=gap)) continue;
    nearest={gap,name:support.name};
  }
  if (!nearest) return;
  const step=number(Math.min(limit,nearest.gap+.0004));
  calls.push('move('+(-Math.sign(x)*step)+',0,0)');
  return 'Contacto simétrico con '+nearest.name+' · '+step+' m';
}

function safeShift(before,after,part) {
  const center=before.center.map((v,i)=>v-after.center[i]);
  const radius=before.size.map((v,i)=>(v-after.size[i])/2);
  return Math.hypot(...center)+Math.hypot(...radius)<=Math.min(.08,Math.min(...part.size)*.5);
}

export function fitDirect(program,recipe,result,pass=1) {
  if (recipe.modules?.length) return;
  const parts=new Map(recipe.parts.map(p=>[p.name,p]));
  const prior=geometryNotes(result.pending);
  // When the two feet are grounded, the general repair can move the
  // central body towards just one of them. Try the symmetric correction
  // from the original measurements first. An inspection has no changes,
  // so this branch cannot recurse again on the same input.
  if (pass===1 && !recipe.motion && result.changes.some(c=>{
    const pair=parts.get(c.related);
    return c.code==='MESH_GAP' && pair?.at && pair.mirror==='x' &&
      !c.before?.[0] && c.value?.[0] && Math.abs(c.value[0])<=.025;
  })) {
    const raw=repair(recipe,{parts:[]});
    const symmetric=raw.ok && fitDirect(program,recipe,raw,1);
    if (symmetric && !regression({...result,warnings:prior},
        {...symmetric.result,warnings:geometryNotes(symmetric.result.pending)})) return symmetric;
  }
  if (!detached(prior)) return;
  const fixes=[], names=[], projected=[];
  const lines=program.split(/\r?\n/);
  const next=lines.map((raw,i)=>{
    const sep=raw.indexOf('//');
    const code=sep===-1?raw:raw.slice(0,sep);
    const calls=code.split('|').map(s=>s.trim());
    const id=calls[0].match(/^([a-zA-Z][\w-]{0,47})\s*=/)?.[1];
    if (!id) return raw;
    const part=parts.get(id), ref=part?.attach;
    let fix;
    if (!ref) {
      if (!recipe.motion) fix=fitSymmetricPair(part,recipe.parts,result,calls);
      if (fix) projected.push(id);
    } else {
      const parent=parts.get(ref.to);
      if (!single(parent) || ref.pin || ref.copy || ref.gap || ref.tip || ref.center ||
          ref.surface || ref.self || part.at || part.on || part.from || part.path) return raw;
      const issue=result.pending.find(q=>q.piece===id && loose.has(q.code)) ??
        result.pending.find(q=>q.piece===parent.name && q.code==='MESH_GAP' && q.related===id);
      if (!issue) return raw;
      fix=part.repeat ? fitStrip(part,parent,calls) :
        single(part) && issue.piece===id && (fitTip(part,parent,calls) || fitContact(part,parent,issue,calls,parts));
      if (!fix) {
        fix=fitUnderParent(part,parent,issue,calls) || fitCurvedSupport(part,parent,issue,calls);
        if (fix) projected.push(id);
      }
    }
    if (!fix) return raw;
    fixes.push('Línea '+(i+1)+' · '+id+' · '+fix);
    names.push(id);
    return calls.join(' | ')+(sep===-1?'':' '+raw.slice(sep));
  }).join('\n');
  if (!fixes.length) return;
  try {
    const proposed=compileWorkshop(next);
    if (proposed.parts.length!==recipe.parts.length || proposed.parts.some((p,i)=>p.name!==recipe.parts[i].name)) return;
    const fitted=repair({...recipe,parts:proposed.parts});
    if (!fitted.ok || fitted.pieceCount!==result.pieceCount) return;
    for (const id of projected) {
      const i=recipe.parts.findIndex(p=>p.name===id);
      if (!safeShift(result.layout[i],fitted.layout[i],recipe.parts[i])) return;
    }
    const notes=geometryNotes(fitted.pending);
    if (separatesGroups(result,fitted) || (fitted.unattached?.meshes ?? 0)>(result.unattached?.meshes ?? 0) ||
        detached(notes)>=detached(prior) || notes.some(q=>!prior.some(p=>p.part===q.part &&
          (p.code===q.code || (loose.has(p.code) && loose.has(q.code))) && p.count>=q.count))) return;
    // Once a grounded mount is restored, the closest support for an arm
    // or an accessory can change. One extra measured pass is sufficient.
    const extra=pass===1 && projected.length && fitDirect(next,{...recipe,parts:proposed.parts},fitted,2);
    return extra ? {...extra,names:names.concat(extra.names),fixes:fixes.concat(extra.fixes)} :
      {program:next,fixes,names,result:fitted};
  } catch (issue) {
    if (issue.code!=='INVALID_OBJECT_RECIPE') throw issue;
  }
}

// An off-axis decoration on a curved body may be far from its surface
// even when its declared box mount is correct. Keep its two coordinates
// exactly and use the workshop's ray cast for depth. Only touch small,
// isolated leaves after the normal close-contact repairs have finished.
export function seatDetails(program,recipe,result) {
  if(recipe.modules?.length || !result.pending.some(p=>p.code==='MESH_GAP'))return;
  const lines=program.split(/\r?\n/);
  const uses=new Map(),parts=new Map(recipe.parts.map(p=>[p.name,p]));
  for(const token of program.match(/[\w-]+/g)??[])uses.set(token,(uses.get(token)??0)+1);
  const candidates=[],fixes=[];
  for(const [index,line] of lines.entries()) {
    const [head,...ops]=line.split('|').map(s=>s.trim());
    const key=/^([a-zA-Z][\w-]{0,47})\s*=/.exec(head)?.[1];
    if(!key || uses.get(key)!==1 || line.includes('//') || line.length>499 ||
        !ops.every(op=>/^(?:paint|material|detail|front|back|left|right|top|bottom|on|under)\(/.test(op)))continue;
    const piece=parts.get(key),ref=piece?.attach;
    if(!ref || !ref.align?.some(Boolean) || !single(piece) || !piece.size ||
        !['sphere','box','cylinder','hex'].includes(piece.shape) ||
        Object.keys(ref).some(k=>!['to','face','align'].includes(k)))continue;
    const parent=parts.get(ref.to);
    if(!single(parent) || !parent.size || parent.rotation?.some(Boolean) ||
        !['lathe','sphere','cone','loft','cylinder','taper'].includes(parent.shape) ||
        piece.size.some((v,i)=>v>parent.size[i]*.25))continue;
    const miss=result.pending.find(q=>q.code==='MESH_GAP' && q.piece===key && q.related===ref.to);
    const axis={left:0,right:0,bottom:1,top:1,back:2,front:2}[ref.face];
    const max=Math.min(.25,parent.size[axis]*.2);
    if(!miss || miss.measure?.together || !(miss.measure?.value>0 && miss.measure.value<=max) ||
        Math.abs(miss.measure.delta?.[axis]??0)<.85*miss.measure.value)continue;
    lines[index]=line.trimEnd()+' | surface()';
    candidates.push({name:key,axis,max});
    fixes.push('Línea '+(index+1)+' · '+key+' · detalle sobre el contorno de '+ref.to);
    if(candidates.length>=8)break;
  }
  if(!candidates.length)return;
  const next=lines.join('\n');
  if(next.length>16000)return;
  try {
    const updated=compileWorkshop(next);
    const fitted=repair({...recipe,parts:updated.parts});
    if(!fitted.ok || fitted.pieceCount!==result.pieceCount || separatesGroups(result,fitted) ||
       (fitted.unattached?.meshes??0)>(result.unattached?.meshes??0))return;
    const prior=geometryNotes(result.pending),notes=geometryNotes(fitted.pending);
    if(detached(notes)>=detached(prior) || notes.some(q=>!prior.some(p=>
        p.part===q.part && p.code===q.code && q.count<=p.count)))return;
    for(const {name,axis,max} of candidates) {
      if(notes.some(q=>q.part===name))return;
      const a=result.layout.find(r=>r.name===name),b=fitted.layout.find(r=>r.name===name);
      if(!a || !b || a.center.some((v,i)=>Math.abs(v-b.center[i])>(i===axis?max:1e-6)))return;
    }
    return {program:next,result:fitted,fixes,names:candidates.map(c=>c.name)};
  } catch(error) {
    if(error.code!=='INVALID_OBJECT_RECIPE')throw error;
  }
}

// "right=left | pair()" copies an existing mount as well as its
// reflection, leaving one coincident mesh. Keep both names, one each,
// only if the duplicate was measured and the reflected mount is safe.
export function separateCopies(program,recipe,result) {
  if(recipe.motion || recipe.modules?.length || !program.includes('pair(') ||
      !result.pending.some(p=>p.code==='COINCIDENT') || /@\d|\bcopy\(/.test(program)) return;
  const parts=new Map(recipe.parts.map(p=>[p.name,p]));
  const lines=program.split(/\r?\n/),mirrors=new Map(),fixes=[],names=[];
  for(const [i,line] of lines.entries()) {
    const m=/^\s*([a-zA-Z][\w-]*)\s*=\s*([a-zA-Z][\w-]*)\s*\|\s*pair\(\)\s*$/.exec(line);
    if(!m) continue;
    const [,id,original]=m, p=parts.get(original),q=parts.get(id),a=p?.attach;
    if(!a || !single(p) || p.at || p.rotation || !p.size || q?.mirror!=='x' || q.mirrorAbout!==a.to ||
        !single(parts.get(a.to)) || mirrors.has(original) || !a.align?.[0] ||
        !['top','front','back','bottom'].includes(a.face) ||
        Object.keys(a).some(k=>!['to','face','align','center','surface'].includes(k)) ||
        !result.pending.some(w=>w.code==='COINCIDENT' && w.piece===original && w.related===id)) continue;
    const parent=mirrors.get(a.to)??a.to;
    if(!mirrors.has(a.to) && Math.abs(a.align[0])<.15) continue;
    const ref=a.face+'('+[parent,-a.align[0],a.align[1]].join(',')+')';
    lines[i]=id+'='+original+' | '+ref+(a.center?' | inset()':a.surface?' | surface()':'');
    mirrors.set(original,id);
    fixes.push('Línea '+(i+1)+' · '+id+' · reflejo de '+original+' sin duplicar la pieza');
    names.push(id);
  }
  if(!names.length || names.length>12) return;
  try {
    const next=lines.join('\n');
    const proposed=compileWorkshop(next);
    if(proposed.parts.length!==recipe.parts.length || proposed.parts.some((p,i)=>p.name!==recipe.parts[i].name)) return;
    const fitted=repair({...recipe,parts:proposed.parts});
    if(!fitted.ok || fitted.pieceCount!==result.pieceCount-names.length) return;
    const prior=geometryNotes(result.pending),notes=geometryNotes(fitted.pending);
    if(regression({...result,warnings:prior},{...fitted,warnings:notes}) ||
       total(prior)-total(notes)<names.length || notes.some(q=>
         !prior.some(p=>p.part===q.part && p.code===q.code && p.count>=q.count))) return;
    const centers=new Map(fitted.layout.map(row=>[row.name,row.center]));
    for(const [original,id] of mirrors) {
      let support=parts.get(original).attach.to;
      while(mirrors.has(support)) support=parts.get(support).attach.to;
      const [x,y,z]=centers.get(original),[u,v,w]=centers.get(id);
      if(Math.hypot(u+x-2*centers.get(support)[0],v-y,w-z)>.002 || Math.abs(u-x)<.01) return;
    }
    return {program:next,fixes,names,result:fitted};
  } catch (issue) {
    if (issue.code!=='INVALID_OBJECT_RECIPE') throw issue;
  }
}
