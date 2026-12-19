// An LLM can express a free end as a solid instead of a second ID. Expand
// just this finite shorthand to ordinary workshop lines. Never evaluate a
// nested expression, change a valid connector or create a missing parent.
const id=/^[a-zA-Z][\w-]{0,47}$/;
const decimal=/^[+-]?(?:\d+\.?\d*|\.\d+)$/;
const metric=v=>decimal.test(v) && +v>=.01 && +v<=100;
const placement=/^(front|back|left|right|top|bottom|on|under)\(\s*([a-zA-Z][\w-]{0,47})\s*(,[^()]*)?\)$/;
const terminal=/^(rod|beam)\(\s*([\w-]+)\s*,\s*(sphere|ball|box|bevel|cylinder|cone|hex)\(([^()]*)\)\s*,\s*([^(),]+?)\s*(?:,\s*([^(),]+?)\s*)?\)$/;
const args=s=>s.split(',').map(a=>a.trim());

function endpoint(form,ops,faces) {
  const match=terminal.exec(form);
  if(!match)return;
  const [,kind,parent,solid,body,width,end]=match;
  const size=args(body);
  if(!id.test(parent) || !metric(width) || (end && (kind!=='rod'||!metric(end))) ||
      !(size.length===3 || (size.length===1 && ['sphere','ball','box'].includes(solid))) || !size.every(metric))return;
  const paint=[],mounts=[],gaps=[];
  for(const op of ops) {
    const face=placement.exec(op);
    if(face && face[2]===parent) mounts.push(op);
    else if(/^at\([^()]+\)$/.test(op)) mounts.push(op);
    else if(/^gap\([^()]+\)$/.test(op)) gaps.push(op);
    else if(/^(?:paint|colou?r|material)\([^()]+\)$/.test(op))paint.push(op);
    else return;
  }
  if(mounts.length>1 || gaps.length>1 || (gaps.length && mounts[0]?.startsWith('at(')))return;
  // Extend along the support's own outward face if no face was repeated.
  // Leave a directionless free-standing base to the author.
  const mount=mounts[0] ?? (faces.has(parent) && faces.get(parent)+'('+parent+')');
  if(!mount)return;
  const diameter=end ?? width;
  const gap=mount.startsWith('at(')?'':gaps[0] ?? 'gap('+Number((2*diameter).toFixed(6))+')';
  return {parent,mount,gap,kind,solid:(solid==='ball'?'sphere':solid)+'('+size.join(',')+')',
    widths:[width,end].filter(Boolean).join(','),paint};
}

function freeName(part,reserved) {
  for(let n=0;n<200;n++) {
    const suffix='End'+(n||'');
    const key=part.slice(0,48-suffix.length)+suffix;
    if(!reserved.has(key)) { reserved.add(key); return key; }
  }
}

export function expandLinks(lines,changes) {
  if(!lines.some(s=>/=\s*(?:rod|beam)\([^|]*\(/.test(s)))return lines;
  const reserved=new Set(lines.join('\n').match(/[\w-]+/g)??[]);
  const parsed=[],faces=new Map(),names=new Set();
  for(const [index,line] of lines.entries()) {
    const [code,...comment]=line.split('//');
    const [first,...ops]=code.split('|').map(s=>s.trim());
    const m=/^([a-zA-Z][\w-]{0,47})\s*=\s*(.*)$/.exec(first);
    if(!m){parsed.push({line});continue;}
    const [,part,form]=m;
    if(names.has(part))return lines;
    names.add(part);
    const mounts=ops.map(op=>placement.exec(op)?.[1]).filter(Boolean);
    const flush=/^(?:disc|tile)\([^,]+,\s*(front|back|left|right|top|bottom)\s*,/.exec(form);
    if(flush)mounts.push(flush[1]);
    if(mounts.length===1)faces.set(part,mounts[0]);
    parsed.push({part,form,ops,line,index,comment:comment.length?' //'+comment.join('//'):''});
  }
  const ends=new Map();
  for(const row of parsed) {
    if(!row.part)continue;
    const link=endpoint(row.form,row.ops,faces);
    if(!link || !names.has(link.parent) || link.parent===row.part)continue;
    const name=freeName(row.part,reserved);
    if(!name)return lines;
    ends.set(row.part,name);
    row.link=link;
  }
  if(!ends.size || ends.size>16 || lines.length+ends.size>192)return lines;
  // A chained shorthand starts at the preceding end. A face-mounted
  // accessory sits on the terminal solid rather than halfway down a shaft.
  const anchored=op=>{
    const m=placement.exec(op);
    return m && ends.has(m[2])?m[1]+'('+ends.get(m[2])+(m[3]??'')+')':op;
  };
  const notes=[],out=[];
  for(const {part,form,ops,line,index,comment,link} of parsed) {
    if(!part) {out.push(line);continue;}
    if(link) {
      const end=ends.get(part),start=ends.get(link.parent)??link.parent;
      const mount=anchored(link.mount);
      out.push([end+'='+link.solid,mount,link.gap,...link.paint].filter(Boolean).join(' | '));
      out.push([part+'='+link.kind+'('+start+','+end+','+link.widths+')',...link.paint].join(' | ')+comment);
      notes.push('Línea '+(index+1)+' · '+part+' · extremo '+end+' en '+mount+(link.gap?' · '+link.gap:''));
    } else {
      const next=ops.map(anchored);
      const shift=next.findIndex((op,i)=>op!==ops[i]);
      if(shift<0)out.push(line);
      else {
        out.push([part+'='+form,...next].join(' | ')+comment);
        notes.push('Línea '+(index+1)+' · '+part+' · '+ops[shift]+' → '+next[shift]);
      }
    }
  }
  if(out.some(line=>line.length>512) || out.join('\n').length>16000)return lines;
  changes.push(...notes);
  return out;
}
