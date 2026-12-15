import template from './deepseek-box.html?raw';

export function directError(code,target) {
  const who=target.provider;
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
    timeout:'La solicitud ha tardado más de tres minutos. La petición podría haberse facturado.',
    input:'Revisa tu descripción. Evita incluir claves o datos privados en el encargo.',
    length:'El modelo agotó los tokens disponibles. Prueba con menos elementos.',
    invalid:'El modelo no devolvió un plano JSON completo y válido.',
    network:'No se pudo conectar directamente con '+target.host+'. Revisa el endpoint y los permisos CORS del proveedor. También puedes copiar y pegar el JSON sin clave.',
  };
  return Object.hasOwn(messages, code) ? messages[code] : 'El proveedor no pudo completar la petición.';
}

// The button, password and authenticated fetch all live in an opaque sandbox.
// Transfer a single private channel. No document-wide result/credential events.
export function mountKeyBox(slot, target, submit) {
  if (!window.isSecureContext || window !== window.top) {
    slot.textContent = 'Para usar una clave, abre Retrovisor directamente por HTTPS o en localhost.';
    return null;
  }
  const frame = document.createElement('iframe');
  frame.title = 'Clave y envío directo a '+target.provider;
  frame.setAttribute('sandbox','allow-scripts');
  frame.setAttribute('referrerpolicy','no-referrer');
  frame.setAttribute('allow',"camera 'none'; microphone 'none'; geolocation 'none'; payment 'none'");
  const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24))));
  const {port1, port2} = new MessageChannel();
  let active, prepared = false, disposed = false;
  let state = { type:'state',profile:'set',enabled:false };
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
    } else if (data?.type === 'submit') {
      if (!active && state.enabled) submit();
      if (!active) port1.postMessage({type:'cancel'});
    } else if (data?.type === 'result') {
      active?.finish(data);
    }
  };
  // Bind destination, model and credentials to one frame. A change discards
  // the entire frame. The channel cannot override its target or its CSP.
  frame.srcdoc = template.replaceAll('__NONCE__',nonce)
    .replace('__ENDPOINT__',()=>target.endpoint)
    .replace('__CONFIG__',()=>btoa(JSON.stringify(target)));
  slot.replaceChildren(frame);

  function cancel() {
    port1.postMessage({type:'cancel'});
    active?.finish({error:'cancel'});
  }
  function destroy() {
    if (disposed) return;
    disposed = true;
    clearTimeout(timer);
    cancel();
    port1.close();
    frame.remove();
  }
  return {
    destroy,
    forget() {
      if (prepared && !disposed && !active) port1.postMessage({type:'clear'});
    },
    update(profile,enabled) {
      state = {type:'state',profile,enabled};
      if (prepared && !disposed) port1.postMessage(state);
    },
    request(instructions,brief,signal) {
      if (disposed || active || signal.aborted) return Promise.resolve({error:'cancel'});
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
        },185000);
        active = {finish};
        signal.addEventListener('abort',cancel,{once:true});
        port1.postMessage({type:'run',instructions,brief});
      });
    },
  };
}
