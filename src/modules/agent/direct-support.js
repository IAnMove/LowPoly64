// Offer alternatives only for names already declared by the same plan.
// Suggestions never choose a support silently or submit another request.
const assignment=/^\s*([a-zA-Z][\w-]{0,47})\s*=/;
const choice=/(\|\s*(?:on|under|top|bottom|front|back|left|right|mark|tip|attach)\s*\(\s*)([a-zA-Z][\w-]{0,47})(\s*(?:,[\s+.\w,-]+)?\))\s*\/\s*([a-zA-Z][\w-]{0,47})\?(?=\s*(?:\||$))/;
const firstArg=new Set(['on','under','top','bottom','front','back','left','right','mark','tip','attach','mount','around','pair']);

// The dependency sorter and the repair buttons must agree on exactly
// which arguments are part names. Never rewrite a label, color, axis,
// face or comment that happens to contain the same text.
export function supportRefs(statement) {
  const refs=[];
  let offset=0;
  for (const [k,part] of statement.split('|').entries()) {
    const m=/^(\s*([a-zA-Z][\w-]*)\s*\()([^()]*)(\)\s*)$/.exec(part);
    if (!m) return;
    const [,prefix,op,body]=m, args=body.split(',');
    function add(i,connector=false) {
      const arg=args[i], name=connector?arg.trim().replace(/@[1-9]\d{0,2}$/,''):arg.trim();
      const start=offset+prefix.length+args.slice(0,i).reduce((n,s)=>n+s.length+1,0)+arg.indexOf(name);
      refs.push({name,start});
    }
    if (!k) {
      if (['band','spot','mark','stroke','disc','tile','drape'].includes(op)) add(0);
      else if ((['beam','rod'].includes(op) && [3,5].includes(args.length)) ||
          (op==='rod' && [4,6].includes(args.length))) {
        add(0,true);
        add(args.length<=4?1:2,true);
      }
    } else if (firstArg.has(op) && body.trim()) add(0);
    else if (op==='mirror' && args.length===2) add(1);
    else if (op==='radial' && args.length===3) add(2);
    offset+=part.length+1;
  }
  return refs;
}

function nearby(a,b) {
  // A descriptive prefix can be dropped on a later reference (e.g.
  // frontWheel vs wheel). Offer a choice, never attach automatically.
  if (b.length>=3 && a.split(/(?=[A-Z])|[_-]/).at(-1).toLowerCase()===b.toLowerCase()) return true;
  a=a.toLowerCase();
  b=b.toLowerCase();
  if (Math.abs(a.length-b.length)>1 || Math.min(a.length,b.length)<3) return false;
  let i=0;
  while (i<a.length && a[i]===b[i]) i++;
  if (a.length!==b.length)
    return a.length>b.length ? a.slice(i+1)===b.slice(i) : a.slice(i)===b.slice(i+1);
  return a.slice(i+1)===b.slice(i+1) ||
    (a[i]===b[i+1] && a[i+1]===b[i] && a.slice(i+2)===b.slice(i+2));
}

export function supportChoices(input,error) {
  const issue=error?.cause?.details?.[0];
  const row=issue?.path?.match(/^\/program\/(\d+)$/)?.[1];
  let program=input?.program;
  if (Array.isArray(program) && program.every(s=>typeof s==='string')) program=program.join('\n');
  if (!row || typeof program!=='string' || program.length>16000) return;
  const lines=program.replace(/\\(?:r\\)?n/g,'\n').split(/\r?\n/);
  const i=Number(row)-1;
  const line=lines[i], match=line?.match(assignment);
  if (!match || match[1]!==issue.part || line.length>512) return;
  const part=match[1], code=line.split('//',1)[0];
  const names=lines.map(s=>s.match(assignment)?.[1]);
  const earlier=new Set(names.slice(0,i).filter(Boolean));
  if (earlier.has(part)) return;
  const other=code.match(choice);
  let targets, replace;
  if (other) {
    const [,prefix,target,end,alt]=other;
    targets=[...new Set([target,alt])].filter(id=>earlier.has(id));
    replace=to=>line.replace(choice,()=>prefix+to+end);
  } else {
    const offset=match[0].length;
    const refs=supportRefs(code.slice(offset));
    const missing=refs?.filter(r=>!names.includes(r.name));
    if (!missing?.length || missing.some(r=>r.name!==missing[0].name)) return;
    const target=missing[0].name;
    if (!/^[a-zA-Z][\w-]{0,47}$/.test(target)) return;
    targets=[...earlier].filter(id=>nearby(id,target));
    replace=to=>missing.reduceRight((s,{start})=>
      s.slice(0,offset+start)+to+s.slice(offset+start+target.length),line);
  }
  if (!targets.length || targets.length>3) return;
  return {part,choices:targets.map(to=>{
    const fixed=lines.slice();
    fixed[i]=replace(to);
    return {to,input:{...input,program:fixed.join('\n')}};
  })};
}
