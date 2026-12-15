import { inspect, repair } from '../../src/modules/objects/object-api.js';

// A large radial array can make the nearest-support report list half the
// stationary model before the misplaced copies. Try one named mounting edit
// in memory. Suggest it only when the actual compiler clears the complaints.
// This never changes the user's draft or the editor.
const placement = new Set(['MESH_GAP','MOUNT_GAP','DISCONNECTED']);
const actionable = (i) => i.severity !== 'info' &&
  !['TRIANGLES_OVER_BUDGET','PALETTE_OVER_BUDGET'].includes(i.code);

export function radialHint(design, audit, program, locations, options) {
  const before = audit.issues.filter(actionable);
  const lost = new Set(before.filter(i=>placement.has(i.code)).map(i=>i.piece));
  const part = design.parts.find(p=>p.radial && lost.has(p.name) &&
    !p.attach?.gap && !p.attach?.pin && !p.attach?.copy && !p.attach?.surface && !p.mirror);
  if (!part) return;
  const { name, radial:{axis,count,pivot}, attach } = part;
  if (attach && pivot && attach.to !== pivot) return;
  const hub = pivot || attach?.to;
  const line = locations.get(name);
  if (!line) return;
  const code = before.find(i=>i.piece===name && placement.has(i.code)).code;
  const detail = { code, piece:name, line };
  if (!hub) return { ...detail, hint:'This array rotates about the origin. To mount on a hub, append '+name+' | around(parent,'+count+','+axis+') with its name.' };
  const path = name+' | around('+hub+','+count+','+axis+')';
  let edit = path;
  const m = design.motion;
  // The new mount can share a spinning hub's fixed axle. Preserve any existing drive.
  if (m?.target===hub && m.kind==='spin' && m.axis===axis && !m.pivot && !m.pivotFace &&
      !m.independent && !m.followers?.some(f=>f.target===name)) {
    edit += ' | spin('+(m.seconds ?? 2)+'s,'+axis+(m.amount<0?','+hub+',-360':'')+')';
  }
  const candidate = repair({program:program+'\n'+edit},options);
  if (!candidate.ok) return;
  const after = candidate.issues.filter(actionable);
  if (after.length >= before.length || after.some(i=>i.piece===name ||
    !before.some(prev=>prev.piece===i.piece && prev.code===i.code))) return;
  return { ...detail, related:hub, fix:{program:edit}, remaining:after.length };
}

// Try a label on its stated support, or on an earlier solid that fully
// obscures it. Keep the chosen printed face and prefer the existing center.
// A suggestion is returned only after checking the actual letter strokes.
export function labelHint(design, audit, program, issue, options) {
  const name=issue.piece, part=design.parts.find(p=>p.name===name);
  if (!part || part.shape!=='box' || part.print?.pattern!=='sign' ||
      part.mirror || part.repeat || part.radial || part.rotation || part.attach?.gap ||
      part.attach?.pin || part.attach?.copy || part.attach?.surface) return;
  const face=part.print.face ?? 'front';
  if (part.attach && part.attach.face!==face) return;
  const parent=part.attach?.to ?? (issue.measure.value===100 && issue.related);
  if (!parent || design.parts.findIndex(p=>p.name===parent)>=design.parts.indexOf(part)) return;
  const label=audit.layout.find(p=>p.name===name);
  const support=audit.layout.find(p=>p.name===parent);
  if (!label || !support) return;
  const plane=['top','bottom'].includes(face)?[0,2]:['left','right'].includes(face)?[2,1]:[0,1];
  if (plane.some(k=>label.size[k]>support.size[k]+1e-5)) return;
  const [u,v]=plane.map(k=>{
    const margin=(support.size[k]-label.size[k])/2;
    const value=margin>1e-4 ? (label.center[k]-support.center[k])/margin : 0;
    return +Math.max(-1,Math.min(1,value)).toFixed(3);
  });
  const targets=[[u,v],[u,.93],[u,-.93],[-.93,v],[.93,v]];
  const attempts = new Set();
  for (const [x,y] of targets) {
    const edit=name+' | '+face+'('+parent+','+x+','+y+') | at(0,0,0)';
    if (attempts.has(edit)) continue;
    attempts.add(edit);
    const trial=repair({program:program+'\n'+edit},options);
    if (!trial.ok || trial.issues.some(i=>actionable(i) &&
       (i.piece===name || !audit.issues.some(q=>q.code===i.code && q.piece===i.piece)))) continue;
    const check=inspect(trial.design,{lettering:true,compact:true});
    if (check.ok && !check.issues.some(i=>i.code==='LETTERING_BLOCKED')) return {program:edit};
  }
}

// Multiple face alignments outside [-1,1] are common in one generation.
// Preserve validation and require an explicit choice to use the proposal.
export function draftHint(program, details, intent, options) {
  if (!details.length || details.some(d=>!d.adjust)) return;
  let edit=details.map(d=>d.adjust).join('\n');
  const joined=program+'\n'+edit;
  const trial=repair({program:joined},options);
  if (!trial.ok) return;
  if (intent?.lettering) {
    const check=inspect(trial.design,{lettering:true,compact:true});
    const blocked=check.issues.find(i=>i.code==='LETTERING_BLOCKED');
    if (blocked) {
      const label=labelHint(trial.design,trial,joined,blocked,options);
      if (label) edit+='\n'+label.program;
    }
  }
  return {program:edit};
}
