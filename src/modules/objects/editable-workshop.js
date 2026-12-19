import { workshopProgram } from './finish-program.js';
import { compileWorkshop } from './workshop.js';

// The workshop uses decimal literals. Very small displacements can appear
// as exponents after measuring a mesh in floating point.
const decimal=n=>String(n).replace(/^(-?)(\d)(?:\.(\d+))?e-(\d+)$/,
  (_,sign,head,tail='',exp)=>sign+'0.'+'0'.repeat(+exp-1)+head+tail);
const vec=v=>v.map(decimal).join(',');
export {vec as workshopVector};
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

// A geometric repair may have edited the JSON after the program was read.
// Freeze those measured positions only in the local copy. Preserve the
// unedited answer for comparisons and keep the provider request short.
export function editableWorkshop(program,design) {
  const local=workshopProgram(program,design?.finish);
  if(!local || !design?.origin || design.modules?.length) return local;
  try {
    const source=compileWorkshop(local);
    if(source.parts.length!==design.parts.length) return local;
    const lines=local.trimEnd().split(/\r?\n/);
    if(!equal(source.origin,design.origin)) lines.push('origin('+vec(design.origin)+')');
    for(const [i,p] of design.parts.entries()){
      const prior=source.parts[i];
      if(p.name!==prior.name)return local;
      const changes=[];
      for(const field of ['at','size']) if(p[field] && !equal(prior[field],p[field]))
        changes.push([field,field+'('+vec(p[field])+')']);
      if(p.path && prior.path && !equal(p.path,prior.path)) {
        const d=p.path[0].slice(0,3).map((v,k)=>v-prior.path[0][k]);
        changes.push(['move','move('+vec(d)+')']);
      }
      if(!changes.length)continue;
      // Replace the visible position in place. A second assignment at
      // the bottom would silently override the user's next edit.
      const k=lines.findIndex(line=>line.split('=')[0].trim()===p.name);
      if(k<0)return local;
      const [code,...comment]=lines[k].split('//');
      const calls=code.trimEnd().split('|');
      for(const [field,statement] of changes) {
        // A fitted sweep rounds every stop independently. A single move
        // cannot always reproduce those coordinates exactly.
        if(field==='move' && /=\s*(?:sweep|brush|ribbon(?:xz|yz)?)\(/.test(calls[0]) &&
            !calls.slice(1).some(c=>/^\s*(move|scale)\(/.test(c))) {
          const rows=p.brush?.depths?p.path.map((v,i)=>[...v,p.brush.depths[i]]):p.path;
          calls[0]=calls[0].replace(/\([^)]*\)/,'('+vec(rows.flat())+')');
          continue;
        }
        const at=field==='move'?-1:calls.findLastIndex(c=>c.trim().startsWith(field+'('));
        if(at>=0) calls[at]=' '+statement+' ';
        else calls.push(' '+statement);
      }
      lines[k]=calls.join('|').trimEnd()+(comment.length?' //'+comment.join('//'):'');
    }
    const next=lines.join('\n');
    if(next===local)return local;
    const check=compileWorkshop(next);
    return equal(check.parts,design.parts) && equal(check.origin,design.origin) ? next : local;
  } catch (issue) {
    // At the workshop limits, keep the short program and the exact JSON.
    if(issue.code!=='INVALID_OBJECT_RECIPE') throw issue;
    return local;
  }
}
