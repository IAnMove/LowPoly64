// Asks the model of the local profile for a figure plan. It exists only in the
// development server: every caller stands behind import.meta.env.DEV, and the
// key stays in Node, as in the assistant.
import { figureGuide } from './figure-plan.js';

const reasons={
  401:['El servidor rechazó la clave de .retrovisor/.env.','The server rejected the key in .retrovisor/.env.'],
  429:['Ya hay una petición en marcha. Espera a que termine.','A request is already running. Wait for it to finish.'],
  input:['Revisa la descripción. No incluyas claves.','Check the description. Leave out any keys.'],
  invalid:['La respuesta no era un plan completo. Vuelve a intentarlo.','The reply was not a complete plan. Try again.'],
  length:['El modelo agotó su límite de salida. Vuelve a intentarlo.','The model ran out of output. Try again.'],
  profile:['El perfil local ha cambiado. Recarga la página.','The local profile has changed. Reload the page.'],
  network:['Tu equipo no pudo conectar con el modelo. Comprueba que esté encendido.','Your computer could not reach the model. Check that it is running.'],
  timeout:['El modelo tardó demasiado.','The model took too long.'],
};
export function requestError(code,es=true){
  const key=/length$/.test(code)?'length':code;
  return (reasons[key]??['El modelo no pudo responder ('+code+').','The model could not answer ('+code+').'])[es?0:1];
}

// One question to the model of the local profile. The answer is plain data.
export async function askDevice(device,instructions,brief,{signal,send=fetch}={}){
  try{
    const response=await send('/__retrovisor_device/generate',{
      method:'POST',mode:'same-origin',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal,
      headers:{'Content-Type':'application/json','X-Retrovisor-Device':device.ticket},
      body:JSON.stringify({model:device.model,instructions,brief,reasoning:device.reasoning,maxTokens:device.maxTokens}),
    });
    return response.ok?await response.json():{error:'profile'};
  }catch{return {error:signal?.aborted?'cancel':'network'};}
}

export async function requestFigure(device,brief,{language='Spanish',...options}={}){
  const prompt=figureGuide(brief,undefined,language),cut=prompt.lastIndexOf('\n');
  const data=await askDevice(device,prompt.slice(0,cut),prompt.slice(cut+1),options);
  // A reply cut short still holds its complete lines.
  const value=data.value??data.partial,figure=Array.isArray(value)?value:value?.figure;
  return figure?.length?{figure}:{error:data.error??'invalid'};
}
