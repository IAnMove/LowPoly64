import { validateToolArguments } from '../agent/tool-validation.js';
import { MAX_COMMAND_BYTES } from '../agent/tool-schema.js';

export function validatedPlan(input){
  if(!input||!['compose_set','design_actor'].includes(input.command)||
    !Object.hasOwn(input,'args')||Object.keys(input).length!==2)
    throw Error('Elige un plano de personaje o de escena con command y args. Para proyectos completos usa LOAD.');
  const {command,args}=input;
  try{
    return {command,args:validateToolArguments(command,args)};
  }catch(error){
    const path=error.details?.[0]?.path;
    throw Error('Revisa los datos del plano'+(path?' en '+path:'')+'.',{cause:error});
  }
}

export async function readPlan(file){
  // Allow pretty-printed JSON but bound memory before reading or parsing it.
  if(file.size>2*MAX_COMMAND_BYTES)throw Error('El plano supera 2 MB. Para proyectos completos usa LOAD.');
  let value;
  try{value=JSON.parse(await file.text());}
  catch{throw Error('No se pudo leer el plano. Elige un archivo JSON válido.');}
  return validatedPlan(value);
}

export function downloadPlan(plan,fitted=false){
  const payload=validatedPlan(plan);
  const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download=fitted?'retrovisor-plano-ajustado.json':'retrovisor-plano.json';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
