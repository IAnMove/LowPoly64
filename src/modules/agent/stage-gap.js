import { propKinds, retroSchemas } from '../retro/contract.js';
import { sceneLine } from './scene-line.js';

const fields=retroSchemas.compose_set.properties;
const materials=new Set(fields.items.items.properties.material.enum);
const slots=new Set(['scenery',...fields.actors.items.properties.attach.items.properties.slot.enum]);
const tint=new RegExp(fields.items.items.properties.color.pattern);
const known=new Set([...propKinds,'copy','post','posts','pole','stairs','shape','block','tube','kind',
  'pillar_block','wood_block','stone_block']);
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const safeID=id=>typeof id==='string'&&/^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(id)&&
  !/^(?:prototype|constructor|function|eval|script|fetch|url|src|import|template|asset|file|path|code|builds|object|model|def)$/i.test(id);

const kindOf=item=>typeof item==='string'?(item.length<=384?item.trim().split(/\s+/,1)[0]:undefined):
  Array.isArray(item)?item[0]:item?.kind;

// Decode only a positioned reference. Full validation still runs on the
// complete plan before an offer, after a reply and before rendering.
function readPlacement(item,index){
  if(record(item)){
    const {kind,x,y=0,z,size,...options}=item;
    return {xyz:[x,y,z],size,options};
  }
  let row;
  if(typeof item==='string'&&item.length<=384){
    // Use a neutral name so IDs with underscores or dashes work too.
    try{row=sceneLine(item.trim().replace(/^\S+/,'instance'),index);}catch{return;}
  }else if(Array.isArray(item)&&item.length<=8)row=item.slice();
  else return;
  const options=record(row.at(-1))?row.pop():{};
  if(![4,5,7].includes(row.length))return;
  const size=row.length===7?row.slice(4):row[4];
  return {xyz:row.slice(1,4),size,options};
}

function placement(item,index){
  const id=kindOf(item);
  if(!safeID(id)||known.has(id)&&id!=='copy')return;
  const input=readPlacement(item,index);
  if(!input||!input.xyz.every(Number.isFinite))return;
  const {xyz,size,options}=input;
  if(id==='copy')return {ref:options.of};
  const {material,...keep}=options;
  if(Object.keys(keep).some(k=>!['label','color','yaw','scale','repeat','step'].includes(k)))return;
  if(size!==undefined&&(!Array.isArray(size)||size.length!==3||!size.every(n=>Number.isFinite(n)&&n>=.01&&n<=110)))return;
  // Do not leak arbitrary text through a value removed from the copy.
  if(material!==undefined&&!materials.has(material))return;
  if(keep.color!==undefined&&(typeof keep.color!=='string'||!tint.test(keep.color)))return;
  const spec={...(size?{size}:{}),...(keep.color?{color:keep.color}:{}),...(material?{material}:{})};
  return {id,spec,copy:['copy',...xyz,{...keep,of:id}],volume:kind=>[kind,...xyz,size,options]};
}

// "wheel_1 X Y Z" is an unambiguous local copy when the definition
// exists. Never reinterpret a built-in or discard authored dimensions.
export function namedCopy(item,index,builds,edits){
  const name=kindOf(item);
  if(typeof name!=='string'||!Object.hasOwn(builds,name))return item;
  const part=placement(item,index);
  if(!part?.id||part.spec.size||part.spec.material)return item;
  edits.push('/items/'+index+' · copia de '+part.id);
  return part.copy;
}

// Send missing labels and dimensions only. Exclude positions, actor details,
// captions, user prompts and any private context of the original request.
export function missingGeometry(args,solo=false){
  if(!record(args)||args.builds!==undefined&&!record(args.builds))return;
  const items=solo?[]:args.items??[];
  const cast=solo?[args]:args.actors??[];
  if(!Array.isArray(items)||items.length>80||!Array.isArray(cast)||cast.length>16)return;
  const existing=new Set(Object.keys(args.builds??{}));
  for(const item of items){
    const value=Array.isArray(item)?item.at(-1):item;
    if(record(value)&&value.def)existing.add(value.def);
  }
  const names=new Map(),unknown=new Map(),placements=new Map();
  function requirePart(id,use,spec={}){
    if(!safeID(id)||existing.has(id)||!slots.has(use))return;
    if(!names.has(id))names.set(id,{id,uses:[]});
    const need=names.get(id);
    Object.assign(need,spec);
    if(!need.uses.includes(use))need.uses.push(use);
  }
  for(const [index,item] of items.entries()){
    const part=placement(item,index);
    if(!part)continue;
    const {id,ref,spec}=part;
    if(!id){requirePart(ref,'scenery');continue;}
    if(existing.has(id))continue;
    if(unknown.has(id)&&JSON.stringify(spec)!==JSON.stringify(unknown.get(id)))return;
    placements.set(index,part);
    unknown.set(id,spec);
    requirePart(id,'scenery',spec);
  }
  for(const actor of cast){
    if(record(actor?.wear))for(const [slot,id] of Object.entries(actor.wear))requirePart(id,slot);
    if(Array.isArray(actor?.attach))for(const pin of actor.attach)requirePart(pin?.of,pin?.slot);
  }
  if(!names.size||names.size>3)return;
  return {needs:[...names.values()],unknown,items,placements};
}

// A low-detail placeholder is always optional. Keep positions, sizes,
// repetitions, labels and colours. Never silently omit a missing shape.
export function volumeChoice(args){
  const gap=missingGeometry(args);
  if(!gap?.unknown.size||gap.unknown.size!==gap.needs.length)return;
  const forms=new Map();
  for(const [id,{size}] of gap.unknown){
    if(!size)return;
    forms.set(id,size[0]===size[2]&&size[1]!==size[0]?'cylinder':'box');
  }
  const items=gap.items.map((row,i)=>{
    const part=gap.placements.get(i);
    return part?part.volume(forms.get(part.id)):row;
  });
  const to='Usar volúmenes provisionales · '+[...forms].map(([key,v])=>key+' → '+(v==='box'?'caja':'cilindro')).join(', ');
  return {items,to};
}
