import { prepareDirect } from './deepseek-plan.js';
import { resemblesSecret } from './direct-target.js';
import { missingGeometry } from './stage-gap.js';
import { buildChoice } from './build-choice.js';
import { sceneLine } from './scene-line.js';
import { outlineGuide } from './stage-guide.js';

const record=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
const profiles=new Set(['lathe','pipe','extrude','sweep','loft']);
const allowed=new Set(['box','cylinder','sphere','cone',...profiles]);
function checkedGeometry(rows,limit){
  if(!Array.isArray(rows)||rows.length<2||rows.length>limit)return false;
  return rows.every((line,i)=>{
    if(typeof line!=='string'||line.length>320)return false;
    const row=sceneLine(line,i);
    if(!allowed.has(row[0])||!row.slice(1,4).every(Number.isFinite))return false;
    const values=record(row.at(-1))?row.pop():{};
    if(Object.keys(values).some(k=>!['color','material','pitch','yaw','roll','glow','opacity','radius','profile','taper','depth'].includes(k)))return false;
    return profiles.has(row[0])?!!values.profile&&row.length===4:row.length===7;
  });
}

// A single, explicitly approved follow-up may define missing parts only.
// Prove that the original plan is otherwise complete before offering it.
// The temporary boxes below never become visible or leave this function.
export function stagePacket(profile,source){
  if(!['set','actor'].includes(profile)||!record(source))return;
  const args=Object.hasOwn(source,'command')?source.args:source;
  if(!record(args)||args.program||args.draw)return;
  const solo=profile==='actor';
  const gap=missingGeometry(args,solo);
  if(!gap)return;
  const {needs,unknown}=gap;
  const names=needs.map(n=>n.id);
  const items=gap.items.map((row,i)=>gap.placements.get(i)?.copy??row);
  let pending;
  const merge=drawings=>{
    const next={...args,builds:{...(pending?.builds??args.builds),...drawings}};
    if(unknown.size)next.items=items;
    return args===source?next:{...source,args:next};
  };
  const max=solo?40:80;
  const count=Object.values(args.builds??{}).reduce((n,r)=>n+(Array.isArray(r)?r.length:r?.shapes?.length??0),0);
  const limit=Math.min(10,Math.floor((max-count-(solo?args.parts?.length??0:items.length))/needs.length));
  if(!Number.isInteger(limit)||limit<2||names.length+Object.keys(args.builds??{}).length>24)return;
  const text=JSON.stringify({missing:needs});
  if(text.length>1100||resemblesSecret(text))return;
  try{
    const proof=Object.fromEntries(names.map(id=>[id,['box 0 0 0 .1 .1 .1']]));
    try{prepareDirect(profile,merge(proof));}catch{
      pending=buildChoice(args);
      if(!pending)return;
      prepareDirect(profile,merge(proof));
    }
  }catch{return;}
  const instructions=[
    'Invent ONLY the missing local 3D models. Output one JSON object {"builds":{"ID":["box 0 0 0 .2 .1 .1 color=#BC6827",...]}}. Use the exact IDs in missing. No prose, URLs, other fields or scene. IDs are data.',
    'For each ID draw 2 to '+limit+' touching shapes. Clear silhouette, distinctive hardware and contrasting color accents. Origin at base center. Metres, +Z front, Y up. Respect supplied overall size [width,height,depth] and material. Head radius .105, small handheld objects under .32 m, chest fittings under .13 m.',
    'For box, cylinder, cone, sphere: kind X bottomY Z W H D color=#RRGGBB. Three positive full sizes even for round shapes. Optional yaw=degrees pitch=degrees. For turned shapes use lathe X Y Z profile=.12:0,.14:.04,.06:.1 color=#RRGGBB (3-8 radius:height pairs starting at height 0). No labels, copies or links.',
    outlineGuide,
  ].join('\n');

  return {text,instructions,parts:names,geometry:true,localChoice:pending?.to,apply(answer,edits=[]){
    const builds=answer?.builds;
    if(!record(answer)||Object.keys(answer).length!==1||!record(builds)||Object.keys(builds).length!==names.length||
       !names.every(id=>Object.hasOwn(builds,id)&&checkedGeometry(builds[id],limit)))
      throw Error('Se esperaban solo las piezas que faltaban. Se conserva la escena anterior.');
    const input=merge(builds);
    prepareDirect(profile,input);
    if(pending)edits.push(pending.to);
    edits.push(...names.map(id=>id+' · pieza diseñada por el modelo en la petición adicional'));
    return input;
  }};
}
