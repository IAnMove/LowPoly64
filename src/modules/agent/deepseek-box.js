import { keyDocument } from './key-document.mjs';
import template from './deepseek-box.html?raw';
import reader from './direct-json.js?raw';
import { getLang, onLangChange } from '../shared/i18n.js';

// The buttons in the frame are written there, in both languages.
const frames = new Set();
onLangChange(() => frames.forEach(relabel => relabel()));

export function directError(code,target,visual=false) {
  if (visual && ['400','415','422'].includes(String(code)))
    return 'El proveedor rechazó la revisión con imagen. Comprueba que el modelo admita imágenes JPEG en Chat Completions. No se ha reenviado la petición.';
  const who=target.provider;
  const advice=target.lan || target.local ? 'Baja el razonamiento o aumenta el límite de salida si tu servidor lo permite.' :
    target.efforts?.includes('none') && target.reasoning!=='none'?'Selecciona «Sin razonamiento» y vuelve a enviar el encargo.':
    target.reasoning==='none'?'El proveedor recibió la opción de desactivarlo. Prueba con otro modelo.':
    'Elige un modelo sin razonamiento o desactívalo en tu proveedor.';
  const messages = {
    400:'Petición rechazada. Comprueba el modelo y que admita Chat Completions.',
    401:who+' rechazó la clave. Usa la clave API de ese servicio.',
    402:'La cuenta de '+who+' no tiene saldo suficiente.',
    403:'El proveedor ha denegado el acceso a la API o al modelo.',
    404:'No se encontró el endpoint o el modelo. Revisa los dos campos.',
    405:'El endpoint debe aceptar POST de Chat Completions.',
    422:'El proveedor no pudo validar la petición. Revisa la descripción y el modelo.',
    429:'Se ha alcanzado el límite de peticiones. Espera antes de volver a intentarlo.',
    500:'Hay un problema temporal en '+who+'.',
    503:'El proveedor está ocupado. Vuelve a intentarlo más tarde.',
    timeout:'La solicitud ha tardado más de '+(target.maxTokens>8192?'ocho':'tres')+' minutos. La petición podría haberse facturado.',
    empty_length:'Se agotó el límite de salida sin recibir un plano. '+advice,
    input:'Revisa tu descripción. Evita incluir claves o datos privados en el encargo.',
    reasoning_length:'El modelo agotó toda la salida en razonamiento y no llegó a escribir el plano. '+advice,
    length:'El modelo agotó el límite de salida antes de terminar el plano. Prueba con menos elementos.',
    invalid:'El modelo no devolvió un plano JSON completo y válido.',
    profile:'El perfil local ha cambiado. Recarga la página para usar la nueva configuración.',
    network:target.device?'Tu equipo no pudo conectar con '+target.host+'. Comprueba la red y el servidor local.':
      'No se pudo conectar directamente con '+target.host+'. Revisa el endpoint y los permisos CORS del proveedor. También puedes copiar y pegar el JSON sin clave.',
  };
  return Object.hasOwn(messages, code) ? messages[code] : 'El proveedor no pudo completar la petición.';
}

// The button and the authenticated fetch live in an opaque sandbox.
// Transfer a single private channel. No document-wide result/credential events.
export function mountKeyBox(slot, target, submit, showModels) {
  if (!window.isSecureContext || window !== window.top) {
    slot.textContent = 'Para usar una clave, abre Retrovisor directamente por HTTPS o en localhost.';
    return null;
  }
  const frame = document.createElement('iframe');
  frame.title = 'Envío directo a '+target.provider;
  frame.setAttribute('sandbox','allow-scripts');
  frame.setAttribute('referrerpolicy','no-referrer');
  frame.setAttribute('allow',"camera 'none'; microphone 'none'; geolocation 'none'; payment 'none'");
  const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24))));
  const {port1, port2} = new MessageChannel();
  let active, prepared = false, disposed = false;
  let state = { type:'state',profile:'set',enabled:false,lang:getLang() };
  const failed = () => {
    if (disposed || prepared) return;
    destroy();
    slot.textContent = 'No se pudo aislar el campo de la clave. Recarga la página para volver a intentarlo.';
  };
  const timer = setTimeout(failed, 15000);
  frame.addEventListener('load',()=>{
    if (!disposed) frame.contentWindow.postMessage('retrovisor-key-port','*',[port2]);
  },{once:true});
  port1.onmessage = ({data})=>{
    if (disposed) return;
    if (data?.type === 'ready') {
      clearTimeout(timer);
      prepared = true;
      port1.postMessage(state);
    } else if (data?.type==='models' && (target.local || target.lan) && Array.isArray(data.ids)) {
      showModels?.(target.endpoint,data.ids,data.status);
    } else if (data?.type === 'submit') {
      if (!active && state.enabled && data.review===state.review && data.profile===state.profile &&
          (data.patch===undefined || data.patch===state.patch)) submit(data.patch);
      if (!active) port1.postMessage({type:'cancel'});
    } else if (data?.type === 'result') {
      active?.finish(data);
    }
  };
  // The frame is bound to one exact URL. Only model options can change.
  // The key goes in through the port and never comes back.
  // Embed the same static JSON reader used for local paste. Only bundled
  // source is inserted here, never a reply, prompt or model-supplied code.
  if(target.lan && document.querySelector('meta[name=retrovisor-local-frame]')) {
    // The local package keeps its strict parent connect-src. A separate
    // opaque document receives a CSP for only the approved private URL.
    frame.src='/__retrovisor_lan/'+target.endpoint.split('/')[2];
  } else frame.srcdoc=keyDocument(template,reader,target,nonce);
  slot.replaceChildren(frame);
  const relabel = () => {
    state = {...state,lang:getLang()};
    if (prepared && !disposed) port1.postMessage(state);
  };
  frames.add(relabel);

  function cancel() {
    port1.postMessage({type:'cancel'});
    active?.finish({error:'cancel'});
  }
  function destroy() {
    if (disposed) return;
    disposed = true;
    frames.delete(relabel);
    clearTimeout(timer);
    cancel();
    port1.close();
    frame.remove();
  }
  return {
    destroy,
    // The frame opens its port when it is ready. Until then this waits in it.
    setKey(key,keeper=false) {
      if (!disposed) port1.postMessage({type:'key',key,keeper});
    },
    update(profile,enabled,review,patch) {
      state = {type:'state',profile,enabled,review,patch,lang:getLang()};
      if (prepared && !disposed) port1.postMessage(state);
    },
    request(instructions,brief,signal,selection,view,patch) {
      if (disposed || active || signal.aborted || selection.endpoint!==target.endpoint) return Promise.resolve({error:'cancel'});
      return new Promise(resolve=>{
        const finish = (data)=>{
          clearTimeout(watchdog);
          signal.removeEventListener('abort',cancel);
          active = null;
          resolve(data);
        };
        const watchdog = setTimeout(()=>{
          port1.postMessage({type:'cancel'});
          finish({error:'timeout'});
        },selection.maxTokens>8192?485000:185000);
        active = {finish};
        signal.addEventListener('abort',cancel,{once:true});
        const {model,reasoning,nanFlash,maxTokens,deep}=selection;
        port1.postMessage({type:'run',instructions,brief,model,reasoning,nanFlash,maxTokens,deep,patch,review:view?.id,image:view?.image});
      });
    },
  };
}
