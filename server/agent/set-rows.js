// Structural repairs only affect an uncommitted draft. A path into a
// previously submitted item can stand for one row or a bounded row list.
// Match all positions before splicing so edits are order-independent.
export function rowEdits(plan,fields,invalid){
  const paths=new Map(),normal=[];
  let count=0;
  function json(value,depth=0){
    if(depth>6)return false;
    if(value===null||typeof value==='boolean')return true;
    if(typeof value==='number')return Number.isFinite(value);
    if(typeof value==='string')return value.length<=256;
    if(Array.isArray(value))return value.length<=32&&value.every(v=>json(v,depth+1));
    if(typeof value!=='object'||Object.getPrototypeOf(value)!==Object.prototype)return false;
    const entries=Object.entries(value);
    return entries.length<=48&&entries.every(([key,v])=>!['constructor','prototype','__proto__'].includes(key)&&json(v,depth+1));
  }
  const check=row=>{
    if(!json(row)||typeof row?.kind!=='string'||!Number.isFinite(row.x)||!Number.isFinite(row.z))
      invalid('Use complete JSON item rows with kind, x and z. A list of rows can replace one item.');
  };
  // Some clients expand a draft by returning the entire item list. Keep
  // nearby field edits only if their addressed rows still identify the same
  // placement. A reordered numeric focus needs an explicit new selection.
  const replacement=fields.find(([path,value])=>path==='/items'&&Array.isArray(value))?.[1];
  if(replacement){
    if(!replacement.length||replacement.length>80)invalid('Use 1 to 80 complete items.');
    for(const row of replacement)check(row);
    const same=i=>replacement[i]&&plan.items?.[i]&&['kind','x','z','def','of','label'].every(k=>
      plan.items[i][k]===replacement[i][k]);
    if(Number.isInteger(plan.hero)&&!same(plan.hero)&&!fields.some(([key])=>key==='/hero'))
      invalid('Change /hero too when replacing its selected item.');
    for(const [key,value] of fields){
      if(key.startsWith('/items/')){
        const match=key.match(/^\/items\/(0|[1-9]\d?)\//);
        if(!match||!same(match[1]))invalid('Use /items alone when changing item indices.');
      }
      if(value==='items'&&/^\/(actors|paths)\/\d+$/.test(key))
        invalid('Move rows between lists in a separate correction.');
    }
  }
  for(const entry of fields){
    const [path,value]=entry;
    if(path==='/items'&&replacement)continue;
    const match=path.match(/^\/items\/(0|[1-9]\d?|-)$/);
    if(!match||!value||typeof value!=='object'){
      normal.push(entry);
      continue;
    }
    const rows=Array.isArray(value)?value:[value];
    if((count+=rows.length)>16)invalid('Send at most 16 new item rows in a correction.');
    const at=match[1];
    if(at==='-'?!rows.length||plan.items!=null&&!Array.isArray(plan.items):
      !Array.isArray(plan.items)||+at>=plan.items.length)
      invalid('Use /items/N for existing rows or /items/- to append items.');
    for(const row of rows)check(row);
    if(fields.some(([key])=>key==='/items'||key.startsWith(path+'/')))
      invalid('Replace a row or change its fields, never both.');
    paths.set(at,structuredClone(rows));
  }
  return {normal,replacement,finish(next,moves){
    if(!paths.size)return;
    if(moves.length)invalid('Move rows between lists in a separate correction.');
    const items=[];
    for(const [index,row] of (next.items??[]).entries()){
      const changed=paths.get(String(index))??[row];
      if(index===plan.hero&&!normal.some(([k])=>k==='/hero')){
        if(!changed.length)invalid('Change /hero too when removing the selected item.');
        next.hero=items.length;
      }
      items.push(...changed);
    }
    items.push(...(paths.get('-')??[]));
    if(items.length>80)invalid('Use at most 80 item rows after corrections.');
    if(items.length)next.items=items;
    else delete next.items;
  }};
}

// A definition is a property of the objects it contains. Explain the
// difference from a heading before the model recursively copies itself.
export function definitionHints(input){
  if(!Array.isArray(input.items)||input.items.length>80)return [];
  const hints=[];
  for(const [i,row] of input.items.entries()){
    if(!row||typeof row.def!=='string'||row.def.length>40)continue;
    const loop=row.kind==='copy'&&row.of===row.def;
    if(row.kind!=='def'&&!loop)continue;
    const path='/items/'+i;
    const member=input.items.some(other=>other!==row&&other?.def===row.def&&other.kind!=='def'&&other.of!==row.def);
    const used=input.items.some(other=>other!==row&&other?.kind==='copy'&&other.of===row.def&&other.def!==row.def);
    const message=!member?'Empty definition. Replace this row with a list of real item rows sharing def in local coordinates'+(used?'.':' AND a placed copy without def.') :
      used?'Redundant header or self-copy. Remove this row with [].':
        'The part exists. Replace this row with one placed copy using of, without def.';
    hints.push({path,keyword:'definition',message,...(member&&used?{changes:{[path]:[]}}:{})});
  }
  return hints.slice(0,8);
}

// A damaged placement may contain a primitive kind and even a second
// profile. If an identical member already exists, preserve that geometry,
// and suggest one plain copy. Never generate new content on the caller's behalf.
export function placementHints(input){
  const rows=input.items;
  if(!Array.isArray(rows)||rows.length>80)return [];
  const hints=[];
  for(const [i,row] of rows.entries()){
    if(!row||row.kind==='copy'||typeof row.of!=='string'||row.of.length>40)continue;
    const path='/items/'+i;
    const duplicate=!row.def&&rows.some(r=>r?.def===row.of&&r.kind===row.kind&&
      ['x','y','z','label','color'].every(k=>r[k]===row[k])&&
      JSON.stringify(row.profile)===JSON.stringify(r.profile));
    const label=row.label;
    const plain=duplicate&&typeof label==='string'&&label.length<=40&&
      !rows.some(r=>r&&r!==row&&!r.def&&(r.label===label||r.of===row.of));
    hints.push({path,keyword:'placement',message:plain?
      'Duplicate member at its own position. Use a copy at zero to keep the placed coordinates.':
      'Only kind copy takes of. Place a defined group with one copy or remove of on a standalone shape.',
      ...(plain?{changes:{[path]:{kind:'copy',of:row.of,label,x:0,y:0,z:0}}}:{})});
    if(hints.length===6)break;
  }
  return hints;
}

// A local definition only becomes visible when it has a parent. Report
// roots once, ignoring nested modules, filled contents and worn pieces.
// The native editor can still load libraries. This check is for assisted
// composition of a world, including a slightly overlong rejected draft.
export function unplacedParts(input){
  if(!input?.world||input.snap===false||!Array.isArray(input.items)||input.items.length>100)return [];
  const roots=new Map(),used=new Set();
  for(const [index,row] of input.items.entries()){
    if(!row||typeof row!=='object')continue;
    if(row.kind==='copy')used.add(row.of);
    if(row.fill)used.add(row.fill.of);
    if(typeof row.def!=='string'||row.def.length>40||row.kind==='def')continue;
    const root=roots.get(row.def)??{index,count:0};
    root.count++;roots.set(row.def,root);
  }
  if(Array.isArray(input.actors))for(const actor of input.actors.slice(0,16))
    if(Array.isArray(actor?.attach))for(const pin of actor.attach.slice(0,4))used.add(pin?.of);
  const issues=[];
  for(const [name,{index,count}] of roots){
    if(used.has(name))continue;
    issues.push({path:'/items/'+index+'/def',keyword:'unplaced',count,
      message:'No placed copy of the definition starting at this row. Its '+count+
        ' rows are invisible. Use its def value as of on a copy in world coordinates.'});
    if(issues.length===6)break;
  }
  return issues;
}
