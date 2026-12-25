import { numberLocale } from '../shared/english.js';
// The per-result receipt disappears on local undo, recovery or a new scene.
// Keep only numeric counters in this workspace, never keys, hosts, model IDs,
// prompts or replies. Count a response before geometry validation.
const amount=n=>n.toLocaleString(numberLocale(),{useGrouping:'always'});
const label={simple:'Simple',drafts:'Bocetos',finish:'Acabado',review:'Revisiones',other:'Otros encargos'};
const count=n=>Number.isSafeInteger(n)&&n>=0?n:0;
const empty=()=>({input:0,output:0,answers:0});
function breakdown(tally){
  const n=tally.answers;
  return amount(n)+(n===1?' respuesta':' respuestas')+' · '+amount(tally.input)+' de entrada y '+amount(tally.output)+' de salida';
}

export function sessionUsage(details){
  const total=empty(),groups=new Map();
  return function record(usage,stage){
    const input=count(usage?.input),output=count(usage?.output);
    if(!(input||output))return;
    if(!Object.hasOwn(label,stage))stage='other';
    if(!groups.has(stage))groups.set(stage,empty());
    for(const tally of [total,groups.get(stage)]){
      tally.input+=input;
      tally.output+=output;
      tally.answers++;
    }
    details.hidden=false;
    details.querySelector('summary').textContent='Uso de la pestaña · '+amount(total.input+total.output)+' tokens';
    const rows=[...groups].map(([key,tally])=>{
      const row=document.createElement('p');
      row.textContent=label[key]+' · '+amount(tally.input+tally.output)+' tokens en '+breakdown(tally)+'.';
      return row;
    });
    details.querySelector('div').replaceChildren(...rows);
  };
}
