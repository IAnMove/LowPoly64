import { absolutePrint } from './fabric-path.js';
import { sceneLine } from './scene-line.js';
import { wantsDialogue } from './stage-guide.js';
import { namedCopy } from './stage-gap.js';

const record=o=>o&&typeof o==='object'&&!Array.isArray(o);
const name=/^[A-Za-z][A-Za-z0-9_-]{0,39}$/;
const fail=message=>{throw Error('Revisa '+message);};
const shots=['duo','first','second'];

// "builds" and "wear" exist only at the input boundary. A saved plan contains
// ordinary local def rows and typed pins. IDs are data, never property paths.
function wardrobe(actor,path,edits){
  if(!record(actor))return actor;
  const art=absolutePrint(actor.fabric?.art);
  if(art){
    actor={...actor,fabric:{...actor.fabric,art}};
    edits.push(path+'/fabric/art · coordenadas absolutas');
  }
  if(!Object.hasOwn(actor,'wear'))return actor;
  const {wear,...rest}=actor;
  if(!record(wear)||rest.attach||!Object.keys(wear).length)fail(path+'/wear · Usa un objeto de anclajes o attach.');
  const attach=Object.entries(wear).map(([slot,of])=>{
    if(typeof of!=='string'||!name.test(of))fail(path+'/wear/'+slot+' · Indica un identificador de builds.');
    return {slot,of,fit:true};
  });
  return {...rest,attach};
}

export function expandBuilds(input,edits,solo=false) {
  if(!record(input))return input;
  const out=solo?wardrobe(input,'',edits):{...input};
  if(!solo&&Array.isArray(out.actors))out.actors=out.actors.map((a,i)=>wardrobe(a,'/actors/'+i,edits));
  if(!Object.hasOwn(out,'builds'))return out;
  const {builds,...next}=out;
  const key=solo?'parts':'items';
  if(!record(builds)||!Object.keys(builds).length||Object.keys(builds).length>24)
    fail('/builds · Usa de 1 a 24 conjuntos con nombre.');
  if(key in next&&!Array.isArray(next[key]))fail('/'+key+' · Se esperaba una lista.');
  const rows=(next[key]??[]).map((row,i)=>solo?row:namedCopy(row,i,builds,edits));
  for(const [id,lines] of Object.entries(builds)){
    const indexed=record(lines)&&Object.keys(lines).every((key,i)=>String(i)===key);
    const wrapped=record(lines)&&Object.keys(lines).length===1&&Array.isArray(lines.shapes);
    const pieces=indexed?Object.values(lines):wrapped?lines.shapes:lines;
    if(wrapped)edits.push('/builds/'+id+'/shapes · lista de piezas');
    if(indexed)edits.push('/builds/'+id+' · filas numeradas');
    if(!name.test(id)||!Array.isArray(pieces)||!pieces.length||rows.length+pieces.length>(solo?40:80))
      fail('/builds/'+id+' · Usa un nombre corto y respeta el máximo de '+(solo?40:80)+' piezas en total.');
    const radial=pieces.some(line=>typeof line==='string'&&/^sphere(?:\s+[+\-.\d]+){4}(?:\s+\w+=|$)/.test(line.trim()));
    for(const [i,piece] of pieces.entries()){
      if(typeof piece!=='string')fail('/builds/'+id+'/'+i+' · Usa una línea de geometría.');
      let row;
      try{row=sceneLine(piece,rows.length,edits,radial);}
      catch(error){throw Error('/builds/'+id+'/'+i+' · '+error.message);}
      if(record(row.at(-1)))row.at(-1).def=id;
      else row.push({def:id});
      rows.push(row);
    }
  }
  return {...next,[key]:rows};
}

export function staging(out,edits,brief=''){
  if(out.worldNote===''){delete out.worldNote;edits.push('/worldNote · nota vacía');}
  const pair=Array.isArray(out.actors)&&out.actors.length>=2;
  const marks=pair?out.actors.flatMap((actor,i)=>actor?.dialogue===true?[i]:[]):[];
  if(marks.length===2&&out.dialogue===undefined){
    out.dialogue={actors:marks};
    out.actors=out.actors.map((a,i)=>{
      if(!marks.includes(i))return a;
      const {dialogue,...rest}=a;
      return rest;
    });
    edits.push('/actors → /dialogue');
  }
  if(out.dialogue===false){delete out.dialogue;return;}
  if(out.dialogue===undefined&&pair&&(shots.includes(out.framing)||
     (wantsDialogue(brief)&&!out.actors.slice(0,2).some(a=>!record(a)||a.targets||a.repeat>1)))){
    out.dialogue=true;
    edits.push('/dialogue · turnos de conversación');
  }
  if(pair&&out.actors.every(a=>a?.framing==='duo')&&(!out.framing||out.framing==='duo')){
    out.framing='duo';
    out.actors=out.actors.map(({framing,...actor})=>actor);
    edits.push('/actors/framing → /framing');
  }
  if(out.dialogue===true)out.dialogue={actors:[0,1]};
  if(Array.isArray(out.dialogue))out.dialogue=out.dialogue.length===2&&out.dialogue.every(s=>typeof s==='string')?
    {actors:[0,1],lines:out.dialogue}:{actors:out.dialogue};
  if(pair&&record(out.dialogue)&&Array.isArray(out.dialogue.lines)&&!Object.hasOwn(out.dialogue,'actors')){
    out.dialogue={...out.dialogue,actors:[0,1]};
    edits.push('/dialogue/actors · primeros dos personajes');
  }
  if(pair&&record(out.dialogue)&&!Object.hasOwn(out.dialogue,'lines')&&Array.isArray(out.lines)){
    out.dialogue={...out.dialogue,lines:out.lines};
    delete out.lines;
    edits.push('/lines → /dialogue/lines');
  }
  if(out.dialogue&&out.framing==null&&!out.camera)out.framing='duo';
  if(record(out.world)&&['day','dusk','night','warm'].includes(out.world.weather)&&
     (out.light===undefined||out.light===out.world.weather)){
    out.light=out.world.weather;
    out.world={...out.world,weather:'clear'};
    edits.push('/world/weather → /light');
  }
  return out;
}
