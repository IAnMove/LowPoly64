// A name addresses one placed object, never all rows in a definition.
// A zero-based row index also works for unnamed or repeated placements.
export function heroRow(items,hero){
  if(hero==null||!Array.isArray(items))return;
  if(Number.isInteger(hero)){
    const row=items[hero];
    if(row&&!row.def)return row;
    return;
  }
  const exact=items.filter(o=>o&&!o.def&&o.label===hero);
  const hits=exact.length?exact:items.filter(o=>o&&!o.def&&o.kind==='copy'&&o.of===hero);
  return hits.length===1?hits[0]:undefined;
}
