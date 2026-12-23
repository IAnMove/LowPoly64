import { solidKinds } from './solid-fields.js';

const volumes=new Set(['box','sphere','cylinder','cone','beam',...solidKinds]);
const counted=(n,singular,plural)=>n+' '+(n===1?singular:plural);

// Count authoring decisions, not draw calls. A definition used by a crowd
// counts once. Copies and repeated rows are not new designs.
export function planBreakdown(args,solo=false){
  const rows=args[solo?'parts':'items']??[];
  const cast=solo?[args]:args.actors??[];
  const definitions=new Map();
  const standard=new Set();
  let forms=0,placed=0;
  for(const row of rows){
    if(!row||typeof row!=='object')continue;
    const kind=Array.isArray(row)?row[0]:row.kind;
    if(row.def)definitions.set(row.def,1+(definitions.get(row.def)??0));
    if(volumes.has(kind))forms++;
    else if(kind&&kind!=='copy')standard.add(kind);
    if(!row.def)placed++;
  }
  const people=cast.reduce((sum,p)=>sum+(Number.isInteger(p?.repeat)?p.repeat:1),0);
  const gear=cast.reduce((sum,p)=>sum+(Array.isArray(p?.attach)?p.attach.length:0),0);
  return {definitions,forms,placed,standard:[...standard],people,gear};
}

export function describePlan(args,solo){
  const {definitions,forms,standard,people,gear}=planBreakdown(args,solo);
  const lines=[];
  if(people)lines.push(counted(people,'personaje con cuerpo ajustable','personajes con cuerpo ajustable')+
    (gear?', '+counted(gear,'accesorio anclado','accesorios anclados'):'')+'.');
  if(forms)lines.push(counted(forms,'forma definida en el plano','formas definidas en el plano')+
    (definitions.size?' · '+counted(definitions.size,'conjunto reutilizable','conjuntos reutilizables'):'')+'.');
  if(standard.length)lines.push('Piezas del editor · '+standard.slice(0,9).join(', ')+(standard.length>9?'…':'.'));
  if(args.dialogue)lines.push('Retrovisor calcula las miradas, los gestos y las cámaras del diálogo.');
  if(!lines.length)lines.push('Plano por composición · Revisa sus piezas y posiciones en el JSON.');
  return lines.join(' ');
}
