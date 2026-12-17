import { prepareDirect } from './deepseek-plan.js';
import { supportRefs } from './direct-support.js';

// Opt-in partial recovery for an otherwise valid parts list. Only remove
// named, diagnosed rows and their dependants. The UI keeps the original
// text. Never loosen the compiler, guess an endpoint or retry the model.
export function recoverAssembly(profile,source,error) {
  if(!['object','actor'].includes(profile) || !source || typeof source!=='object' ||
     Object.keys(source).some(k=>!['name','program'].includes(k))) return;
  let input=source.program;
  if(Array.isArray(input) && input.every(s=>typeof s==='string')) input=input.join('\n');
  if(typeof input!=='string' || input.length>12000 || /[\u0000-\u0008]|[^A-Za-z0-9_@#.,+\s%=|()-]/.test(input) ||
     /\b(?:module|build|hinge|swing|spin|fold|carry|motion)\b/i.test(input)) return;
  const lines=input.split(/\r?\n/);
  const names=new Map(),edges=new Map();
  if(lines.length>64) return;
  for(const [i,row] of lines.entries()) {
    if(!row.trim() || !names.size && /^\s*(?:finish|style)\([\w-]+\)\s*$/.test(row)) continue;
    const m=/^\s*([a-zA-Z][\w-]{0,47})\s*=\s*(.+)$/.exec(row);
    if(!m || row.length>512 || names.has(m[1])) return;
    const references=supportRefs(m[2]);
    if(!references) return;
    names.set(m[1],i);
    edges.set(m[1],references.map(r=>r.name));
  }
  if(names.size<6 || names.size>48) return;
  const missing=new Set();
  for(let n=0;n<4;n++) {
    const cause=error?.cause;
    if(cause?.code!=='INVALID_OBJECT_RECIPE' || cause.issueCode!=='INVALID_DESIGN' ||
       !cause.details?.length) return;
    const earlier=missing.size;
    for(const {part,path} of cause.details) {
      if(!names.has(part) || !/^\/program\/\d+$/.test(path)) return;
      missing.add(part);
    }
    if(missing.size===earlier) return;
    // Iteration over the Set includes newly removed dependent rows.
    for(const id of missing)
      for(const [child,refs] of edges) if(refs.includes(id)) missing.add(child);
    if(missing.has(names.keys().next().value) || missing.size>5 || missing.size*5>names.size) return;
    const excluded=new Set([...missing].map(id=>names.get(id)));
    const program=lines.filter((_,i)=>!excluded.has(i)).join('\n');
    const candidate={...source,program};
    try {
      const plan=prepareDirect(profile,candidate);
      if(!plan.design || plan.design.motion || plan.design.parts.length!==names.size-missing.size ||
          plan.warnings.some(w=>['DISCONNECTED','MESH_GAP','MOUNT_GAP'].includes(w.code))) return;
      return {input:candidate,omitted:[...missing],total:names.size,kept:plan.design.parts.length};
    } catch (issue) { error=issue; }
  }
}
