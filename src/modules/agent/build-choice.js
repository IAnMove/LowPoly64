import { sceneLine } from './scene-line.js';

// Recovery suggestions only. The caller validates the whole candidate and
// the user sees the proposed change before choosing it. Preserve raw rows.
const number=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;
const unfinished=/^[a-zA-Z]+(?:\s+[+\-.\d]+){3}\s+\.{3}$/;
function alternative(row,id,notes){
  const words=row.trim().split(/\s+/);
  const i=words.findIndex(w=>w.startsWith('profile='));
  if(i<4||!words.slice(1,4).every(n=>number.test(n)))return;
  if(['tube','pipe'].includes(words[0])&&i>5&&i<=9&&!words.some(w=>w.startsWith('radius='))){
    const dims=words.slice(4,i);
    if(!dims.every(s=>number.test(s)&&Math.abs(+s)<=110))return;
    const sizes=dims.map(Number).filter(x=>x>0&&x<=.2);
    if(!sizes.length)return;
    const radius=Math.min(...sizes);
    words.splice(4,dims.length,'radius='+radius);
    notes.push(id+' · mantener el recorrido y sustituir las medidas sueltas por radio '+radius+' m');
    return words.join(' ');
  }
  if(words[0]!=='lathe')return;
  const pairs=words[i].slice(8).split(',').map(p=>p.split(':'));
  if(pairs.length<3||pairs.length>16||pairs.some(p=>p.length!==2||
    !p.every(s=>number.test(s)&&+s>=0&&+s<=110)))return;
  const profile=pairs.map(p=>p.map(Number));
  if(!profile.some((p,j)=>j>0&&p[1]<profile[j-1][1]))return;
  const envelope=new Map();
  for(const [r,y] of profile)envelope.set(y,Math.max(r,envelope.get(y)??0));
  if(envelope.size<3||!envelope.has(0))return;
  const outline=[...envelope].sort(([a],[b])=>a-b).map(([y,r])=>r+':'+y);
  words[i]='profile='+outline.join(',');
  notes.push(id+' · usar la silueta exterior ordenada por altura');
  return words.join(' ');
}

// An incomplete numeric face reference can mean a coordinate on a
// support. Only offer this interpretation when a large, simple front is
// available in the same definition. A named label always has priority.
function offerFront(rows,first,notes){
  let support,area=0;
  const labels=new Set(rows.flatMap(s=>s.split(/\s+/).filter(w=>w.startsWith('label=')).map(w=>w.slice(6))));
  return rows.map((row,i)=>{
    const fields=row.trim().split(/\s+/);
    const [kind,anchor,v,depth]=fields;
    if(['box','cylinder'].includes(kind)&&fields.length>=7&&fields.slice(1,7).every(w=>number.test(w))&&
      !fields.some(w=>/^(?:pitch|roll|repeat|mirror)=/.test(w))){
      const next=+fields[4]*fields[5];
      if(next>area){area=next;support=first+i;}
    }
    const u=anchor?.slice(6);
    if(!support||!anchor?.startsWith('front:')||labels.has(u)||labels.has('#'+support)||
       !number.test(u)||Math.abs(+u)>1||!number.test(v)||Math.abs(+v)>1||
       !number.test(depth)||+depth!==0||fields.length<7||!fields.slice(4,7).every(w=>number.test(w)&&+w>0))return row;
    if(!notes.includes('apoyar los detalles frontales sin nombre en la pieza de mayor cara'))
      notes.push('apoyar los detalles frontales sin nombre en la pieza de mayor cara');
    fields.splice(1,3,'front:#'+support,u,v);
    return fields.join(' ');
  });
}

export function buildChoice(args){
  if(!args.builds||typeof args.builds!=='object'||Array.isArray(args.builds))return;
  const definitions=Object.entries(args.builds);
  if(!definitions.length||definitions.length>24)return;
  const builds={...args.builds},notes=[];
  let count=args.items?.length??0;
  for(const [id,value] of definitions){
    const rows=value&&typeof value==='object'&&!Array.isArray(value)&&
      Object.keys(value).length===1&&Object.hasOwn(value,'shapes')?value.shapes:value;
    if(!/^[a-zA-Z][\w-]{0,39}$/.test(id)||!Array.isArray(rows)||!rows.length||
      (count+=rows.length)>80||rows.some(s=>typeof s!=='string'||s.length>384))return;
    if(unfinished.test(rows.at(-1).trim())){
      // Removing an incomplete block is only possible if no live copy
      // or pin refers to it. Revalidate every other line even if unused.
      try{rows.slice(0,-1).forEach((line,i)=>sceneLine(line,i));}catch{return;}
      delete builds[id];
      notes.push('omitir '+id+' (sin terminar y sin usar)');
    }else builds[id]=offerFront(rows,count-rows.length+1,notes).map(line=>alternative(line,id,notes)??line);
    if(notes.length>3)return;
  }
  return notes.length&&Object.keys(builds).length?{builds,to:notes.join(' · ')}:undefined;
}
