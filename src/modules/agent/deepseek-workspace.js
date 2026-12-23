import { loopback } from './key-document.mjs';
import { deviceProfile, mountDevice } from './dev-local.js';
import { assetExamples } from '../objects/game-examples.js';
import { realms } from '../retro/realms.js';
import { sessionUsage } from './direct-usage.js';
import { focalCamera, sketchFeatures } from './sketch-previews.js';
import { sketchControls, sketchBoard } from './sketch-board.js';
import { sketchInstructions, compileSketches, finishInstructions, finishText, mergeFinish, checkFinish } from './sketch-pass.js';
import { checkDrawingCopies } from './drawing-pairs.js';
import { artSelector } from './art-selector.js';
import { initialFinish, staged, withShot, surfaceLabels, shotTrials, portraitTrials, paintTrials, sceneTrials, realmTrials, stageTrials, realmPrompt, withHorizon, withRealm } from './direct-appearance.js';
import { checkFoldReply } from './direct-motion.js';
import { reconnectReview } from './direct-remount.js';
import { recoverAssembly } from './direct-rescue.js';
import { recoverDrawing } from './drawing-rescue.js';
import { stagePacket } from './stage-retry.js';
import { repairPacket } from './direct-retry.js';
import { supportChoices } from './direct-support.js';
import { readDirectJSON } from './direct-json.js';
import { regression } from './direct-fit.js';
import { mountKeyBox, directError } from './deepseek-box.js';
import { mountReview, previewControls } from './direct-improve.js';
import { retainPrevious, reviewInstructions, revisedInput } from './direct-review.js';
import { directInstructions, prepareDirect, sceneChoices } from './deepseek-plan.js';
import { DEEPSEEK_ENDPOINT, DEEPSEEK_MODEL, NAN_ENDPOINT, NAN_MODEL, MUSE_MODEL, MISTRAL_MODEL, outputLimits, directTarget, privateEndpoint, keyHint, resemblesSecret } from './direct-target.js';

// Keep all free examples before the credential frame in both visual and
// keyboard order. Scrolling to a free trial must not cross the send button.
export const directControls = `
  ${realmPrompt}
  ${sketchControls}
  <div class="ai-try-row" role="group" aria-label="Ejemplos guardados sin coste" hidden>
    <button type="button" class="ai-trial" data-try-art></button>
    <button type="button" class="ai-trial" data-try-second></button>
    <button type="button" class="ai-trial" data-try-flash></button>
    <button type="button" class="ai-trial" data-try-extra></button>
    <div class="ai-realm-try" hidden>
      <select aria-label="Ejemplo de Flash" data-realm-trial>
        ${Object.entries(sceneTrials).map(([id,title])=>'<option value="'+id+'">'+title+'</option>').join('')}
      </select>
      <button type="button" class="ai-trial" data-try-realm>Probar · 0 tokens</button>
    </div>
  </div>
  <details class="ai-paste" hidden>
    <summary><span>Usar otro chat sin clave</span><span>Modo local · Volver a la API</span></summary>
    <div class="ai-paste-header">
      <label for="ai-paste-json">Respuesta del modelo</label>
      <input type="file" accept=".json,application/json" hidden data-file-input aria-label="Archivo de trazos JSON">
      <button type="button" data-import-strokes hidden>Abrir trazos JSON</button>
      <button type="button" data-copy-brief title="Copia tu idea con las instrucciones de Retrovisor para enviarla a otro chat">Copiar encargo</button>
    </div>
    <textarea data-copy-source hidden readonly aria-label="Encargo para copiar" spellcheck="false"></textarea>
    <textarea id="ai-paste-json" placeholder="Pega aquí el JSON que te devuelva tu chat" rows="4" maxlength="65536" autocomplete="off" spellcheck="false"></textarea>
    <button type="button" data-apply-json>Construir en local</button>
    <p role="status" data-paste-status></p>
  </details>
  <section class="ai-direct" hidden>
    <div class="ai-key-info">
      <label for="ai-endpoint">Endpoint</label>
      <span class="ai-presets">
        <button type="button" data-reset-api title="DeepSeek oficial · deepseek-flash">DeepSeek</button>
        <button type="button" data-nan-api title="api.nan.builders · deepseek-v4-flash">NaN Flash</button>
        <button type="button" data-local-api hidden title="Servidor compatible en este equipo o en tu red privada">Local</button>
      </span>
    </div>
    <input id="ai-endpoint" type="text" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false"
      aria-describedby="ai-target-note" maxlength="512" placeholder="https://…/v1/chat/completions">
    <div class="ai-lan" hidden>
      <label><input type="checkbox" data-allow-lan autocomplete="off">
        <span>Confío en <strong data-lan-address></strong> y acepto enviar por HTTP sin cifrar.</span>
      </label>
      <span>Usa una clave exclusiva de este servidor en una red privada de confianza.</span>
    </div>
    <div class="ai-local-models" hidden>
      <button type="button" data-use-muse>Elegir Muse Glimmer 1.5</button>
      <button type="button" data-use-mistral>Mistral 5 Nano</button>
    </div>
    <div class="ai-key-info">
      <label for="ai-model">Modelo</label>
      <select id="ai-reasoning" aria-label="Razonamiento" hidden>
        <option value="none">Sin razonamiento</option>
        <option value="minimal">Razonamiento mínimo</option>
        <option value="low">Razonamiento bajo</option>
        <option value="medium">Razonamiento medio</option>
        <option value="high">Razonamiento alto</option>
        <option value="xhigh">Razonamiento muy alto</option>
        <option value="max">Razonamiento máximo</option>
        <option value="default" hidden>Según servidor</option>
      </select>
      <a data-api-keys target="_blank" rel="noopener noreferrer" href="https://platform.deepseek.com/api_keys">Obtener clave ↗</a>
    </div>
    <input id="ai-model" type="text" list="ai-model-options" maxlength="200" placeholder="ID exacto del modelo"
      aria-describedby="ai-target-note" autocomplete="off" autocapitalize="off" spellcheck="false">
    <datalist id="ai-model-options">
      <option value="deepseek-flash">Flash</option>
      <option value="deepseek-v4-pro">V4 Pro</option>
    </datalist>
    <datalist id="ai-nan-options"><option value="deepseek-v4-flash">Flash</option></datalist>
    <p id="ai-target-note" role="status"></p>
    <div class="ai-local-list" hidden>
      <label for="ai-server-models" role="status" data-discovery-status></label>
      <select id="ai-server-models" hidden></select>
    </div>
    ${previewControls}
    <p class="ai-direct-cost"><span data-request-cost></span>
      <select id="ai-output" aria-label="Límite de tokens de salida" hidden>
        ${outputLimits.map(n=>'<option value="'+n+'">'+n.toLocaleString('es-ES',{useGrouping:'always'})+' tokens</option>').join('')}
      </select>
      <a data-api-cost target="_blank" rel="noopener noreferrer" href="https://api-docs.deepseek.com/quick_start/pricing"> · Tarifas ↗</a></p>
    <p class="ai-process-cost" hidden></p>
    <p class="ai-reasoning-note" hidden>El razonamiento y el plano comparten el límite. Aumentarlo puede subir el coste y el tiempo de espera.</p>
    <p class="ai-repair-note" hidden></p>
    <div class="ai-key-slot"></div>
    <details class="ai-session-tokens" hidden>
      <summary>Uso de la pestaña</summary>
      <div></div>
      <p>Suma el consumo comunicado por los proveedores desde la última recarga, incluso si falla el montaje. No incluye los envíos sin datos de uso. El razonamiento ya cuenta en la salida.</p>
    </details>
    <details class="ai-private">
      <summary>Conexión y privacidad</summary>
      <p>Acepta la URL base o completa de una API compatible con OpenAI Chat Completions. Por ejemplo, a una base que termine en /v1 se le añade /chat/completions. Para el envío directo con una clave manual, el proveedor debe permitir peticiones desde el navegador mediante CORS.</p>
      <p>Si escribes la clave aquí, el navegador envía al destino indicado tu clave, el modelo, la descripción y la guía de construcción. «Máxima calidad» solicita tres bocetos juntos. «Desarrollar boceto» envía tu idea, el dibujo elegido y sus diagnósticos en otra petición de texto. «Corregir» envía las líneas con errores, los identificadores y el diagnóstico al mismo modelo en una petición adicional. «Mejorar sin imagen» envía el plano, las medidas y tus indicaciones. Solo se adjunta la vista 3D al confirmar «Enviar imagen y mejorar». El historial y el archivo de proyecto no se envían. La clave se envía directamente al proveedor. Retrovisor no la escribe en el almacenamiento del navegador.</p>
      <p>Con «Local» puedes pegar la URL de tu servidor compatible. «Ver modelos» solo consulta su ruta /v1/models al pulsarlo. Elige un ID de la lista o escríbelo a mano. Los accesos a Muse y Mistral rellenan el nombre y las opciones de razonamiento. El servidor debe ofrecer el modelo.</p>
      <p>Usa una clave independiente y revocable, solo en una copia de confianza. Comprueba el dominio antes de pegarla. «Recordar en pestaña» conserva la clave en memoria al cambiar de modo o de modelo en el mismo endpoint. Se borra al cambiar de destino, recargar, salir de la página o pulsar «Borrar». Desmarca la casilla antes de pegarla para usarla una sola vez. Una extensión o una página modificada podrían capturarla.</p>
    </details>
  </section>`;

export function showDirectUsage(el, used, target, previous) {
  el.hidden = !used?.input && !used?.output && !previous?.input && !previous?.output;
  if (el.hidden) return;
  const format = n=>(n??0).toLocaleString('es-ES',{useGrouping:'always'});
  used??={};
  el.querySelector('summary').textContent = format((used.input??0)+(used.output??0))+' tokens · 1 petición a '+target.provider;
  el.querySelector('p').textContent = format(used.input)+' de entrada ('+format(used.cached)+' de caché) · '+
    format(used.output)+' de salida ('+(used.reasoning==null?'razonamiento sin desglose':
      format(used.reasoning)+' de razonamiento'+(used.reasoningOnly?' · 0 para el plano':''))+').';
  if(previous?.calls){
    const sum=(previous.input??0)+(previous.output??0)+(used.input??0)+(used.output??0);
    const heading=el.querySelector('summary'),details=el.querySelector('p');
    const reported=Boolean(used.input||used.output);
    const missing=previous.missing+(reported?0:1);
    heading.textContent=format(sum)+(missing?' tokens comunicados':' tokens')+' · bocetos y acabado · '+(previous.calls+1)+' peticiones';
    details.textContent=(previous.calls===1?'Bocetos':'Peticiones anteriores')+' · '+format(previous.input)+' de entrada y '+format(previous.output)+' de salida. '+
      'Último intento en '+target.provider+' · '+(reported?details.textContent:'sin datos de uso.')+
      (missing?' El total solo incluye el consumo comunicado por el proveedor.':'');
  }
  el.open = Boolean(used.reasoningOnly);
}

// Keep exactly one opaque frame per destination. Switching tools or models
// does not move the key. Editing the URL invalidates it on the first input.
function connectionForm(el, localPage, device, submit) {
  const endpoint=el('#ai-endpoint'), name=el('#ai-model'), effort=el('#ai-reasoning');
  const reset=el('[data-reset-api]'), nan=el('[data-nan-api]'), local=el('[data-local-api]');
  const shortcuts=el('.ai-local-models'), list=el('.ai-local-list'), models=el('#ai-server-models');
  const budget=el('#ai-output'), warning=el('.ai-reasoning-note');
  const repairNote=el('.ai-repair-note'),stagePrice=el('.ai-process-cost');
  let repair;
  local.hidden=!localPage;
  let usingDevice=false;
  const settings=new Map();
  const slot=el('.ai-key-slot'), note=el('#ai-target-note'), cost=el('[data-request-cost]');
  const lan=el('.ai-lan'), trust=el('[data-allow-lan]'), address=el('[data-lan-address]');
  const privateURL=()=>window===window.top ? privateEndpoint(endpoint.value) : undefined;
  let consent;
  const keys=el('[data-api-keys]'), prices=el('[data-api-cost]');
  let current, frame, bound, profile, timer, reviewId, enabled=false, mounted=false;
  endpoint.value=DEEPSEEK_ENDPOINT;
  name.value=DEEPSEEK_MODEL;

  function discard() {
    clearTimeout(timer);
    frame?.destroy();
    frame=bound=current=null;
    usingDevice=false;
    slot.replaceChildren();
    settings.clear();
    models.replaceChildren();
    list.hidden=true;
  }
  function selectDiscovered(id) {
    if(list.hidden || models.hidden)return;
    const count=models.options.length-1;
    const present=[...models.options].some(o=>o.value===id);
    models.value=present?id:'';
    const label=el('[data-discovery-status]');
    label.toggleAttribute('data-missing',!present);
    label.textContent=(count===1?'1 modelo disponible':count+' modelos disponibles')+
      (present?'':'. El ID escrito no aparece en la lista. Puedes probarlo si es un alias.');
  }
  function showModels(url,ids,status) {
    if(url!==bound) return;
    list.hidden=false;
    const label=el('[data-discovery-status]');
    models.hidden=!ids.length;
    models.replaceChildren(new Option('Elegir del servidor…',''),...ids.map(id=>new Option(id,id)));
    if(ids.length) return selectDiscovered(name.value.trim());
    label.removeAttribute('data-missing');
    label.textContent=status===401||status===403?'El servidor rechazó la clave.':
      status===200?'El servidor no indica modelos. Puedes escribir el ID.':
      'No se pudo consultar /v1/models. Puedes escribir el ID.';
  }
  function showLimit() {
    const larger=current && (current.reasoning || current.lan || current.local);
    budget.hidden=!current;
    for(const option of budget.options)option.hidden=option.disabled=!larger && +option.value>8192;
    budget.value=String(current?.maxTokens ?? 8192);
    cost.textContent=current?(current.official?'1 petición de pago':'1 petición')+' · salida hasta':'';
    warning.hidden=!current?.reasoning || current.reasoning==='none' ||
      (current.maxTokens>=8192&&!['medium','high','xhigh','max'].includes(current.reasoning));
    warning.textContent=current?.maxTokens===1024?
      'Con 1.024 tokens el razonamiento puede dejar el dibujo a medias. Si te ocurre, prueba 2.048 o baja el razonamiento.':
      'El razonamiento y el plano comparten el límite. Aumentarlo puede subir el coste y el tiempo de espera.';
    const first=reviewId?.startsWith('text:sketches:'),second=reviewId?.startsWith('text:finish:');
    stagePrice.hidden=!current||(!first&&!second);
    if(!stagePrice.hidden)stagePrice.textContent=first?
      'Paso 1 · El límite cubre los 3 bocetos juntos. El acabado se autoriza aparte.':
      'Paso 2 · El límite se aplica a este acabado. La entrada se cuenta aparte.';
  }
  function sync() {
    showLimit();
    const offer=current && enabled && !reviewId && repair?.target.endpoint===current.endpoint &&
      repair.target.model===current.model?repair:undefined;
    repairNote.hidden=!offer;
    repairNote.textContent=offer?.geometry?'«Corregir» pide a '+current.model+' que dibuje '+offer.parts.join(', ')+
      '. Solo se envían los nombres, usos y medidas o materiales disponibles.'+
      (offer.localChoice?' También se aplicará este ajuste local · '+offer.localChoice+'.':''):
      offer?'«Corregir» envía a '+current.model+' solo las líneas con problemas ('+
      offer.parts.join(', ')+'), los nombres de las piezas y el diagnóstico.':'';
    frame?.update(profile,Boolean(mounted && enabled && current),reviewId,offer?.token);
    el('[data-recipient]').textContent=reviewId && current ? current.model+' · '+current.host : '';
    slot.hidden=!current;
    for (const [button,selected] of [[reset,current?.official && current.model===DEEPSEEK_MODEL],[nan,current?.nanFlash],
      [local,device?usingDevice:current?.lan || current?.local]]) {
      button.setAttribute('aria-pressed',String(Boolean(selected)));
      button.disabled=Boolean(selected);
    }
  }
  function confirm(patch) {
    if (!mounted || !current || !enabled) return;
    let actual;
    try { actual=directTarget(endpoint.value,name.value,undefined,effort.value,trust.checked?consent:undefined,+budget.value); } catch { /* fail closed */ }
    if (actual?.endpoint!==bound || actual.model!==current.model || actual.reasoning!==current.reasoning || actual.maxTokens!==current.maxTokens) {
      changed();
      return;
    }
    if(patch!==undefined && (!repair || patch!==repair.token || repairNote.hidden ||
       current.endpoint!==repair.target.endpoint || current.model!==repair.target.model))return;
    submit(usingDevice?{...current,device:true}:current,frame,patch===undefined?undefined:repair);
  }
  function connect() {
    clearTimeout(timer);
    if (!mounted || current) return;
    const candidate=privateURL();
    let sameDevice=false;
    try { sameDevice=localPage && loopback(new URL(endpoint.value).hostname); } catch { /* still typing */ }
    shortcuts.hidden=!(candidate || sameDevice);
    lan.hidden=!candidate;
    if(candidate) {
      address.textContent=new URL(candidate).host;
      if(!trust.checked || candidate!==consent) {
        note.textContent='Confirma esta IP antes de introducir una clave.';
        return;
      }
    }
    let target;
    try {
      const saved=settings.get(name.value.trim());
      target=directTarget(endpoint.value,name.value,undefined,saved?.reasoning,consent,saved?.maxTokens);
    } catch (issue) {
      note.dataset.invalid='true';
      note.textContent=issue.message;
      (issue.field==='model'?name:endpoint).setAttribute('aria-invalid','true');
      return;
    }
    if ((frame && target.endpoint!==bound) || (usingDevice && target.endpoint!==device.endpoint)) discard();
    current=target;
    keys.hidden=prices.hidden=!target.official;
    if (target.official) name.setAttribute('list','ai-model-options');
    else if (target.endpoint===NAN_ENDPOINT) name.setAttribute('list','ai-nan-options');
    else name.removeAttribute('list');
    effort.hidden=!target.reasoning;
    for(const option of effort.options) option.hidden=option.disabled=!target.efforts.includes(option.value);
    selectDiscovered(target.model);
    if (target.reasoning) effort.value=target.reasoning;
    note.textContent = usingDevice ? 'Tu equipo conecta con '+target.host+'. Cambiar el endpoint desactiva el perfil local.' :
      target.lan ? 'Envío directo a '+target.host+'. Cambiar de destino borra la clave.' :
      target.local ? 'Conexión local. Puedes dejar la clave vacía.' :
      target.official ? 'Envío directo. Cambiar de endpoint borra la clave.' :
      'Usa solo una clave de '+target.host+'. Cambiar de endpoint la borra.';
    if (!frame) {
      bound=target.endpoint;
      frame=import.meta.env.DEV && usingDevice
        ? mountDevice(slot,device,confirm,showModels,()=>{discard();connect();})
        : mountKeyBox(slot,target,confirm,showModels);
    }
    sync();
  }
  function changed(event) {
    clearTimeout(timer);
    if (event?.target===name) {
      frame?.park();
      current=null;
    } else {
      consent=undefined;
      trust.checked=false;
      lan.hidden=shortcuts.hidden=true;
      discard();
    }
    keys.hidden=prices.hidden=effort.hidden=budget.hidden=warning.hidden=true;
    if (event?.target!==name) name.removeAttribute('list');
    endpoint.removeAttribute('aria-invalid');
    name.removeAttribute('aria-invalid');
    delete note.dataset.invalid;
    note.textContent=cost.textContent='';
    sync();
    if (event?.target && resemblesSecret(event.target.value)) {
      event.target.value='';
      note.dataset.invalid='true';
      note.textContent=keyHint;
      event.target.setAttribute('aria-invalid','true');
    } else if (mounted) timer=setTimeout(connect,180);
  }
  function complete() {
    connect();
    if (current) {
      endpoint.value=current.endpoint;
      name.value=current.model;
    }
  }
  for (const input of [endpoint,name]) {
    input.addEventListener('input',changed);
    input.addEventListener('blur',complete);
    input.addEventListener('keydown',event=>{
      if (event.key!=='Enter' || event.isComposing) return;
      event.preventDefault();
      input.blur();
      if (input===endpoint) name.focus();
    });
  }
  trust.onchange=()=>{
    discard();
    consent=trust.checked?privateURL():undefined;
    keys.hidden=prices.hidden=effort.hidden=budget.hidden=warning.hidden=true;
    cost.textContent='';
    sync();
    connect();
  };
  function chooseLocal(id) {
    if(!id || shortcuts.hidden)return;
    name.value=id;
    changed({target:name});
    connect();
    if(!lan.hidden && !trust.checked) trust.focus();
  }
  el('[data-use-muse]').onclick=()=>chooseLocal(MUSE_MODEL);
  el('[data-use-mistral]').onclick=()=>chooseLocal(MISTRAL_MODEL);
  models.onchange=()=>chooseLocal(models.value);
  budget.onchange=effort.onchange=()=>{
    if (!current) return;
    current=directTarget(current.endpoint,current.model,undefined,effort.value,consent,+budget.value);
    if(settings.size>=64)settings.delete(settings.keys().next().value);
    settings.set(current.model,{reasoning:current.reasoning,maxTokens:current.maxTokens});
    showLimit();
  };
  function preset(url,model) {
    endpoint.value=url;
    name.value=model;
    changed(bound===url?{target:name}:undefined);
    connect();
  }
  function loadDevice() {
    endpoint.value=device.endpoint;
    name.value=device.model;
    changed();
    consent=privateURL();
    trust.checked=Boolean(consent);
    usingDevice=true;
    settings.set(device.model,{reasoning:device.reasoning,maxTokens:device.maxTokens});
    connect();
  }
  if(device)loadDevice();
  local.onclick=()=>{
    if(!localPage)return;
    if(device)return loadDevice();
    preset('http://127.0.0.1:8080/v1',MUSE_MODEL);
    endpoint.focus();
    endpoint.select();
    note.textContent='Pega la URL base de tu equipo o de tu red. Puedes elegir otro modelo con «Ver modelos».';
  };
  reset.onclick=()=>preset(DEEPSEEK_ENDPOINT,DEEPSEEK_MODEL);
  nan.onclick=()=>preset(NAN_ENDPOINT,NAN_MODEL);
  window.addEventListener('pagehide',discard);
  window.addEventListener('pageshow',event=>{
    if (event.persisted) device?loadDevice():preset(DEEPSEEK_ENDPOINT,DEEPSEEK_MODEL);
  });
  return {
    get maxTokens(){return current?.maxTokens??8192;},
    park() { frame?.park(); },
    update(next,mode,ready,review,proposal) {
      repair=proposal;
      profile=mode;
      reviewId=review;
      enabled=ready;
      if (mounted!==next) {
        mounted=next;
        if (mounted) connect();
        else frame?.park();
      }
      sync();
    },
  };
}

// Only the kind of brief and a boolean are sent to the sandbox while typing.
// Sending the public prompt requires a trusted click inside the sandbox.
export function directWorkspace(el, { begin, apply, end, restore }) {
  const section = el('.ai-direct'), paste = el('.ai-paste');
  const localLabel = paste.querySelector('summary span'), defaultLabel = localLabel.textContent;
  const drafts = new Map();
  const prompt = el('#ai-brief'), json = el('#ai-paste-json'), note = el('[data-paste-status]');
  const file=el('[data-file-input]'),importStrokes=el('[data-import-strokes]');
  const copy = el('[data-copy-brief]'), source = el('[data-copy-source]'), build = el('[data-apply-json]');
  let mode, canStart = false, mounted = false, busy=false;
  let proposal, sequence=0;
  const trialButton=el('[data-try-flash]'), extraButton=el('[data-try-extra]'), suggestions=el('.ai-support-choices');
  const artButton=el('[data-try-art]'), secondButton=el('[data-try-second]');
  const localPage=window===window.top && loopback(location.hostname);
  const device=import.meta.env.DEV && localPage?deviceProfile():undefined;
  const recordUsage=sessionUsage(el('.ai-session-tokens'));
  const sketches=sketchBoard(el,()=>{
    clearSuggestions();
    source.value='';source.hidden=true;
    proposal=undefined;
    inputState();
  },sketch=>void run({openSketch:sketch}));
  const directing=artSelector(el,()=>{
    source.value='';
    source.hidden=true;
  },()=>{
    proposal=undefined;
    sketches.reset();
    clearSuggestions();
    inputState();
  },Boolean(device));
  const paintings={
    actor:[['fox','Zorro cartero'],['explorer','Exploradora']],
    object:[['camera','Cámara · elegir soporte'],['camper','Recuperar camper']],
    set:[['stall','Ramen en Tokio'],['harbor','Puerto del cielo']],
  };
  const recordings={
    actor:[['frog','Rana de Flash'],['mouse','Ratoncita']],
    object:[['radio','Radio de Flash'],['lamp','Lámpara']],
  };
  const trialSelect=el('[data-realm-trial]'), realmButton=el('[data-try-realm]');
  function clearSuggestions() {
    suggestions.replaceChildren();
    suggestions.hidden=true;
  }
  function suggestPrefix(prefix,picked,override,usage) {
    const rows=prefix.sketches??prefix.edits??prefix.draw;
    const label=document.createElement('p'), button=document.createElement('button');
    const units=prefix.sketches?(rows.length===1?' boceto':' bocetos'):(rows.length===1?' trazo':' trazos');
    label.textContent='Respuesta incompleta. Solo se conservan las entradas terminadas.';
    button.type='button';
    button.dataset.recoverPrefix='';
    button.textContent='Revisar '+rows.length+units+' en local · 0 tokens';
    button.onclick=()=>{
      if(canStart && !review.pending && sketches.choice===picked && directing.options().free)
        void run({prefixUsage:usage,corrected:prefix,override,adjustment:'Respuesta incompleta · '+rows.length+units+' recuperados'});
    };
    suggestions.append(label,button);
    suggestions.hidden=false;
  }
  function suggestDrawing(value,error,picked,override) {
    const recovery=recoverDrawing(value,error,picked?.source);
    if(!recovery)return;
    const label=document.createElement('p'), button=document.createElement('button');
    const adjustment=recovery.notes.join(' · ');
    label.textContent=adjustment+'. Se conserva la respuesta completa.';
    button.type='button';
    button.dataset.recoverDrawing='';
    button.textContent='Probar '+recovery.input.draw.length+' trazos en local · 0 tokens';
    button.onclick=()=>{
      if(canStart && !review.pending && sketches.choice===picked && directing.options().free)
        void run({recovery,override,adjustment});
    };
    suggestions.append(label,button);
    suggestions.hidden=false;
    return 'Hay una propuesta local para este dibujo. Revisa los cambios antes de aceptarlos.';
  }
  function suggest(value,error,view,recording,override) {
    const moves=mode==='set'?sceneChoices(value):undefined;
    const sceneEdit=moves?.[0]?.action==='scene';
    const options=mode==='set'?undefined:supportChoices(value,error);
    const original=view && retainPrevious(view.base.source,value,error);
    const recovery=!view && !options && !moves && recoverAssembly(mode,value,error);
    if (!options && !original && !moves && !recovery) return;
    const label=document.createElement('p');
    label.textContent=recovery?'Montaje parcial sin '+recovery.omitted.join(', ')+'. Se conserva el JSON completo.':
      sceneEdit?'Propuesta para la escena · 0 tokens':moves?'Elige qué pieza animar · 0 tokens':options ? 'Elige un soporte para «'+options.part+'» · 0 tokens' :
      'Puedes volver a usar la pieza que ya funciona · 0 tokens';
    suggestions.append(label);
    function choice(title,input,adjustment) {
      const button=document.createElement('button');
      button.type='button';
      button.textContent=title;
      button.onclick=()=>{
        if (!canStart || review.pending) return;
        if (view && review.source!==view.base.source) {
          clearSuggestions();
          return;
        }
        if(sceneEdit){
          void run({view,adjustment,recording,override,corrected:input});
          return;
        }
        json.value=JSON.stringify(input,null,2);
        void run({view,adjustment,recording,override});
      };
      suggestions.append(button);
    }
    if(recovery) {
      const button=document.createElement('button');
      button.type='button';
      button.dataset.recoverAssembly='';
      button.textContent='Recuperar '+recovery.kept+' de '+recovery.total+' piezas · 0 tokens';
      button.onclick=()=>void run({recovery,recording,override,adjustment:'Montaje parcial · se omiten '+recovery.omitted.join(', ')});
      suggestions.append(button);
    }
    for (const {to,input} of moves ?? [])
      choice(sceneEdit?to:'Animar '+to,input,sceneEdit?to:'Giro elegido · '+to);
    for (const {to,input} of options?.choices ?? [])
      choice('Usar '+to,input,options.part+' · soporte elegido · '+to);
    if (original) choice('Conservar «'+original.part+'» y probar el resto',original.input,
      original.part+' · se conserva la pieza anterior');
    suggestions.hidden=false;
    if(recovery) return 'Hay '+recovery.kept+' piezas que se pueden montar juntas. Revisa cuáles quedarían fuera antes de recuperar el modelo.';
    if(sceneEdit) return 'Revisa la propuesta antes de aplicarla. Se conserva la respuesta original.';
    if(moves) return 'El plano propone varios giros. Elige uno para montar la escena completa en local.';
    return options ? 'El anclaje de «'+options.part+'» necesita confirmación. Elige un soporte para construir en local.' :
      error.message.slice(0,240)+' Puedes probar los demás cambios sin otra petición.';
  }
  const review=mountReview(el,inputState,restore,(trial,view)=>void run({trial,view}),applyLink);
  // A click after scrolling can briefly hit the old bounds of the opaque
  // credential frame. Check the current local mode here as well as inside
  // the frame, including before the asynchronous toggle event arrives.
  const manual = () => paste.open && !paste.hidden;
  const connection=connectionForm(el,localPage,device,(target,frame,patch)=>{
    if (!manual() && (!patch || patch===proposal && !review.pending && patch.profile===mode))
      void run({local:false,target,frame,patch,override:patch?.override});
  });
  const hasBrief = ()=>Boolean(prompt.value.trim()) && !resemblesSecret(prompt.value);
  const quality=()=>!review.pending && directing.options().free && sketches.quality();
  const ready = ()=>canStart && (review.pending
    ? !review.pending.joining && Boolean(review.pending.loaded && review.pending.text) && review.current()
    : hasBrief() && (!quality()||!sketches.batch||Boolean(sketches.choice)));
  function creationRequest(brief,maxTokens){
    const options={...directing.options(),maxTokens};
    if(!quality())return {instructions:directInstructions(mode,false,brief,directing.themeId(),options),text:brief};
    const look=directing.request(brief,false).finish;
    const picked=sketches.choice;
    return {
      instructions:picked?finishInstructions(mode,look,options.technique,maxTokens):sketchInstructions(mode,look,maxTokens),
      text:picked?finishText(picked,brief):brief,
      approval:{id:sketches.token},
    };
  }

  function inputState() {
    review.update(mode,mounted,canStart,busy);
    paste.hidden=section.hidden || Boolean(review.pending);
    localLabel.textContent=json.value && note.textContent ? 'Revisar respuesta en local · 0 tokens' : defaultLabel;
    directing.update(mode,!paste.hidden,canStart);
    sketches.update(directing.options().free&&!paste.hidden,canStart);
    prompt.readOnly=Boolean(review.pending);
    copy.disabled = !ready() || Boolean(review.pending);
    trialButton.parentElement.hidden=section.hidden || Boolean(review.pending) || directing.options().free;
    trialButton.hidden=extraButton.hidden=mode==='set';
    realmButton.parentElement.hidden=false;
    if(trialSelect.dataset.kind!==mode){
      const picks=mode==='object'?Object.fromEntries(Object.entries(assetExamples).map(([id,e])=>[id,'Taller · '+e.label])):
        mode==='actor'?portraitTrials:sceneTrials;
      trialSelect.setAttribute('aria-label',mode==='object'?'Diseño del taller':'Ejemplo de Flash');
      // The compact phone layout has one picker. It includes the same
      // examples as the desktop shortcuts, without reserving extra rows.
      const options=[...Object.entries(shotTrials[mode]??{}),...Object.entries(picks),...(paintings[mode]??[]),...(recordings[mode]??[])];
      trialSelect.replaceChildren(...options.map(([id,title])=>new Option(title,id)));
      trialSelect.dataset.kind=mode;
    }
    realmButton.disabled=trialSelect.disabled=!canStart;
    const examples=paintings[mode] ?? [];
    for (const [i,button] of [artButton,secondButton].entries()) {
      button.disabled=!canStart;
      button.hidden=!examples[i];
      if(examples[i]) button.textContent=examples[i][1]+' · 0 tokens';
    }
    extraButton.textContent=(mode==='actor'?'Ratoncita':'Lámpara')+' · 0 tokens';
    trialButton.disabled=extraButton.disabled=!canStart;
    trialButton.textContent=(mode==='actor'?'Probar rana de Flash':'Probar radio de Flash')+' · 0 tokens';
    importStrokes.hidden=!directing.options().free;
    importStrokes.disabled=!canStart;
    build.disabled = !canStart || !json.value.trim();
    section.inert = manual();
    connection.update(mounted,mode,ready() && !manual(),review.pending?.id??(quality()?sketches.token:undefined),proposal);
  }
  prompt.addEventListener('input',()=>{
    proposal=undefined;
    if (!mounted) return;
    if (resemblesSecret(prompt.value)) {
      prompt.value = '';
      prompt.setCustomValidity(keyHint);
      prompt.reportValidity();
    } else prompt.setCustomValidity('');
    source.hidden = true;
    source.value = '';
    inputState();
  });
  json.oninput = ()=>{
    proposal=undefined;
    clearSuggestions();
    if (resemblesSecret(json.value)) {
      json.value = '';
      note.textContent = keyHint;
    } else note.textContent = '';
    inputState();
  };
  importStrokes.onclick=()=>file.click();
  file.onchange=async()=>{
    const sourceFile=file.files[0];
    file.value='';
    if(!sourceFile||!canStart||!directing.options().free)return;
    const profile=mode,previous=json.value;
    const current=()=>profile===mode && previous===json.value && canStart && directing.options().free && !review.pending;
    if(sourceFile.size>4*json.maxLength){
      note.textContent='El archivo supera el límite de la respuesta.';
      return;
    }
    try{
      const text=await sourceFile.text();
      if(!current())return;
      if(resemblesSecret(text)){note.textContent=keyHint;return;}
      const {value}=readDirectJSON(text);
      if(!Array.isArray(value?.draw)&&!(quality()&&Array.isArray(value?.sketches)))throw Error('draw');
      // Fill the review field without starting a request or replacing the scene.
      json.value=text;
      json.oninput();
      note.textContent='Trazos cargados. Pulsa Construir en local para revisarlos sin gastar cuota.';
    }catch{
      if(current())note.textContent='Elige la respuesta JSON que contiene name y draw.';
    }
  };
  copy.onclick = async ()=>{
    if (!ready() || review.pending) return;
    let text;
    try{
      const {instructions,text:body}=creationRequest(prompt.value.trim(),connection.maxTokens);
      text=instructions+'\n\n'+body;
    }catch(error){note.textContent=error.message;return;}
    try {
      await navigator.clipboard.writeText(text);
      note.textContent = 'Encargo copiado. Pega la respuesta de tu chat abajo.';
    } catch {
      source.hidden = false;
      source.value = text;
      source.focus();
      source.select();
      note.textContent = 'Copia el texto seleccionado.';
    }
  };

  paste.addEventListener('toggle',()=>{
    if (paste.open) connection.park();
    inputState();
  });

  // This action never prepares a model request. It uses the viewport
  // snapshot solely for the same before/after comparison and undo.
  async function applyLink({plan,edits},view) {
    if (!canStart || !review.current() || (!view.joining && !view.appearance) || view!==review.pending) return;
    const profile=mode;
    connection.park();
    const job=begin(true);
    if (!job) return;
    clearSuggestions();
    review.close();
    let message;
    try {
      if (!view.appearance) plan=initialFinish(plan,{base:view.base.plan});
      await apply(profile,plan,job,view.appearance ? view.camera : review.comparisonCamera(view,plan));
      review.success({profile,plan,brief:view.base.brief,edits,trial:view.appearance?view.base.trial:undefined},view);
      paste.open=false;
    } catch (error) {
      message=error.message || 'No se pudo aplicar el cambio local.';
    } finally {
      end({local:true,appearance:view.appearance,link:!view.appearance,message,edits:['raw','rawBare'].includes(plan.localVariant)?[]:edits,profile});
    }
  }

  async function run({local=true,target,frame,patch,trial,recording=trial,view=review.pending,adjustment,override,recovery,corrected,sample,openSketch,prefixUsage}={}) {
    if (!canStart || (!local && !ready())) return;
    const profile = mode;
    // A user picking an archived replay is explicitly leaving the drawing
    // tools. Never silently accept a workshop program from a live free call.
    if(!view&&(trial||sample))directing.select(false);
    const free=view ? Boolean(view.base?.plan?.free) : directing.options().free;
    if(!view&&!recording)override??=directing.request(prompt.value.trim(),local);
    const requestedTheme=override?.requested;
    if (local && review.pending) return;
    const stagedDrawing=quality() && !view && !recording && !patch && !openSketch && !sample;
    const picked=stagedDrawing?sketches.choice:undefined;
    const brief=sample?.brief ?? recording?.brief ?? view?.base.brief ?? (local&&!stagedDrawing&&!openSketch ? '' : prompt.value.trim());
    if (local) connection.park();
    const textReview=Boolean(view?.textOnly);
    const visual=Boolean(view) && !textReview;
    const job = begin(local,target,visual,textReview);
    if (!job) return;
    proposal=undefined;
    clearSuggestions();
    if (view) review.close();
    let used, value, message, adjusted, choices, previousUsage, base=view?.base.plan;
    const edits=adjustment?[adjustment]:[];
    try {
      if (openSketch) {
        value=openSketch.plan.free.input;
      } else if (sample) {
        value={name:sample.name,program:sample.program};
      } else if (trial) {
        if (trial.raw) ({value,adjusted}=readDirectJSON(trial.raw,{describe:true}));
        else value=trial.reply;
        if(trial.extra){
          const packet=stagePacket(profile,value);
          if(!packet)throw Error('Esta toma requiere una pieza adicional.');
          value=packet.apply(readDirectJSON(trial.extra.raw).value,edits);
        }
      } else if(corrected) {
        value=corrected;
      } else if(recovery) {
        value=recovery.input;
      } else if (local) {
        if (resemblesSecret(json.value)) throw Error(keyHint);
        ({value,adjusted}=readDirectJSON(json.value,{describe:true}));
        if (!picked && value && typeof value==='object' && (Object.hasOwn(value,'edits') || Object.hasOwn(value,'remove') ||
          Object.hasOwn(value,'anchors') && !Object.hasOwn(value,'draw') && review.source?.draw)) {
          if (!review.source?.program && !review.source?.draw) throw Error('Primero abre el montaje al que se refieren estos cambios.');
          base=review.plan;
          value=revisedInput(review.source,value,edits);
        }
      } else {
        const request=patch??(view?{
          instructions:reviewInstructions(profile,view.base.source,view.keepParts,view.folds,textReview),
          text:view.text,approval:textReview?{id:view.id}:{id:view.id,image:view.image},
        }:creationRequest(brief,target.maxTokens));
        const answer=await frame.request(request.instructions,request.text,job.signal,target,request.approval,patch?.token);
        used = answer.usage;
        const stage=view||patch?'review':picked?'finish':stagedDrawing?'drafts':free?'simple':'other';
        recordUsage(used,stage);
        if(picked)previousUsage=sketches.account(used);
        if(answer.error==='length' && free && !view && !patch && answer.partial){
          const partial=answer.partial;
          const allowed=picked?(partial.edits||partial.draw):stagedDrawing?partial.sketches:partial.draw;
          if(allowed&&!resemblesSecret(JSON.stringify(partial))){
            const compact=JSON.stringify(partial),pretty=JSON.stringify(partial,null,2);
            if(compact.length<=json.maxLength){
              json.value=pretty.length<=json.maxLength?pretty:compact;
              paste.open=false;
              note.textContent='Se agotó la salida. Este JSON recoge solo las entradas terminadas.';
              suggestPrefix(partial,picked,override,used);
              message='Se alcanzó el límite. Puedes revisar la parte completa sin otra petición.';
              return;
            }
          }
        }
        if (answer.error) throw Error(directError(answer.error,target,visual));
        adjusted=answer.adjusted;
        value=patch?patch.apply(answer.value,edits):answer.value;
      }
      job.signal.throwIfAborted();
      if (view) {
        if (!review.current()) {
          value=undefined;
          throw Error('La escena cambió durante la revisión. Se conserva tu edición.');
        }
        if (view.folds) checkFoldReply(value,view.folds);
        value=revisedInput(view.base.source,value,edits,view.keepParts);
      }
      if (adjusted) {
        const labels = {
          comma:'comas finales', line:'saltos de línea', tab:'tabulaciones', title:'comillas del título',
          decimal:'decimales', closing:'cierres de llaves o corchetes', dsml:'cierres sobrantes del modelo',
        };
        const fixes = [adjusted].flat().filter(id=>Object.hasOwn(labels,id)).map(id=>labels[id]);
        edits.push('JSON · '+(fixes.join(', ') || 'puntuación'));
      }
      if(stagedDrawing && ((!local&&!picked)||value?.sketches)){
        const compiled=compileSketches(profile,value,{art:override?.finish,technique:directing.options().technique});
        sketches.present(compiled,used??prefixUsage,!local||Boolean(prefixUsage));
        choices=compiled.valid.length;
        const pretty=JSON.stringify(value,null,2);
        json.value=pretty.length<=json.maxLength?pretty:JSON.stringify(value);
        note.textContent=(prefixUsage?'Respuesta incompleta. ':'Respuesta original. ')+'Elige un boceto y copia el encargo de acabado o abre el dibujo sin gastar tokens.';
        paste.open=false;
        source.value='';source.hidden=true;
        return;
      }
      if(picked)value=mergeFinish(picked,value,edits);
      let plan=prepareDirect(profile,value,edits,{free,brief:recording?.shotTrial?recording.brief:recording||view?'':local?prompt.value:brief,
        art:base?.design?.finish??override?.finish,
        technique:base?.free?.technique??directing.options().technique});
      if(picked)checkFinish(picked,plan);
      if(picked||openSketch)plan.free.shot=focalCamera(plan,sketchFeatures(picked??openSketch),picked);
      if (view?.keepParts && plan.design) {
        if(view.base.plan.free)checkDrawingCopies(view.base.plan.design.parts,plan.design.parts);
        const kept=new Set(plan.design.parts.map(part=>part.name));
        const lost=view.base.plan.design.parts.filter(part=>!kept.has(part.name));
        if (lost.length) throw Error('La revisión retira piezas protegidas ('+
          lost.slice(0,4).map(part=>part.name).join(', ')+'). Puedes probarla con «Construir en local».');
      }
      if (view && !plan.free) plan=reconnectReview(view.base.plan,plan,edits);
      plan=initialFinish(plan,{base,trial:recording,brief:local?prompt.value:brief,override:override?.finish});
      if (requestedTheme && staged(plan)){
        // Keep authored weather such as rain over the selected pigments.
        if(plan.args.world?.theme!==requestedTheme){
          plan={...plan,args:{...plan.args,world:{...plan.args.world,theme:requestedTheme}}};
          edits.push('Ambientación elegida · '+realms[requestedTheme].title);
        }
      }
      if(override?.shot&&staged(plan)){
        const reframed=withShot(plan,override.shot);
        if(reframed!==plan)edits.push('Encuadre elegido · '+surfaceLabels[override.shot]);
        plan=reframed;
      }
      if (override?.theme)plan=withRealm(plan,override.theme);
      if (override?.horizon)plan=withHorizon(plan,override.horizon);
      if (view?.folds && (!plan.design?.motion ||
          JSON.stringify(plan.design.parts)!==JSON.stringify(view.base.plan.design.parts)))
        throw Error('Se conserva el montaje. El giro alteraba las piezas originales.');
      const risk=view && regression(view.base.plan,plan);
      if (risk) throw Error(risk);
      if (view && JSON.stringify(plan.design ?? plan.args)===JSON.stringify(view.base.plan.design ?? view.base.plan.args)) {
        value=undefined;
        throw Error('El modelo devolvió el mismo plano. Puedes indicar un cambio concreto en «Mejorar».');
      }
      await apply(profile, plan, job, review.comparisonCamera(view,plan));
      review.success({profile,plan,brief,edits,trial:recording},view);
      if(picked)sketches.keep();
      else if(!openSketch)sketches.reset();
      paste.open = false;
      if(plan.free && recovery?.notes) {
        note.textContent='Respuesta completa. Ajuste local aplicado al editor · '+recovery.notes.join(' · ')+'. Puedes descargar el dibujo ajustado en «Descargar trazos JSON».';
      }else if(plan.free) {
        const original=JSON.stringify(plan.free.input,null,2);
        json.value=original.length<=json.maxLength?original:JSON.stringify(plan.free.input);
        note.textContent=(prefixUsage?'Dibujo parcial recuperado al agotar la salida. ':'Dibujo recibido antes de los ajustes del taller. ')+'Puedes editarlo y construirlo otra vez sin gastar tokens.';
      }
      else if(patch) note.textContent='Se conserva la respuesta original. El editor usa la corrección del modelo.';
      else if(recovery) note.textContent='Respuesta completa del modelo. Piezas pendientes · '+recovery.omitted.join(', ');
      else if(corrected) note.textContent='Respuesta original. El ajuste se aplicó al plano del editor.';
      else if(trial?.shotTrial){
        json.value=trial.extra?JSON.stringify(value,null,2):trial.raw;
        note.textContent=(trial.extra?'Plano unido en local con dos respuestas de ':'Respuesta original de ')+trial.model+' · '+trial.inputTokens+' de entrada · '+
          trial.outputTokens+' de salida. Puedes editarla y construir en local.';
      } else if (trial?.benchmark) {
        json.value=trial.raw;
        note.textContent=trial.model+' · '+trial.round+(trial.corrected?' · Programa con los cambios del modelo.':' · Respuesta original.');
      } else if (!trial) json.value = note.textContent = '';
      source.value = '';
      source.hidden = true;
    } catch (error) {
      if (job.signal.aborted) {
        message = 'Generación detenida. El proveedor puede facturar una petición ya enviada.';
      } else {
        message = error instanceof SyntaxError ? 'Pega la respuesta completa en formato JSON.' :
          String(error?.message || 'Revisa el plano.').slice(0,340);
        if (patch) {
          message+=' No se ha aplicado la corrección. Se conserva la respuesta original.';
        } else if (local || value !== undefined) {
          if (trial?.raw) json.value=trial.raw;
          else if ((!local || trial) && value !== undefined) {
            const pretty=JSON.stringify(value,null,2);
            json.value = pretty.length<=json.maxLength ? pretty : JSON.stringify(value);
          }
          // Keep the user's chosen input mode. A remote error offers the
          // returned JSON for local review without hiding the connection.
          paste.open = local;
          if(!free && !view && !local && !trial) {
            const packet=stagePacket(profile,value)??repairPacket(value,error);
            if(packet)proposal={...packet,target,profile,override,token:++sequence};
          }
          const prompt=free?
            (!view&&!recording&&!recovery&&suggestDrawing(value,error,picked,override)):
            suggest(value,error,view,recording,override);
          note.textContent = message;
          if (prompt) message=prompt;
          else if (proposal) message+=' Puedes corregir el JSON en local o pedir al modelo que revise esas líneas.';
          else if (!message.includes('Construir en local')) message += local
            ? ' Puedes corregir el JSON y construirlo en local sin otra petición.'
            : ' Abre «Revisar respuesta en local» para corregir el JSON sin otra petición.';
        }
      }
    } finally {
      end({local, target, used, message, edits, profile, visual, textReview, trial:recording, sample, choices,previousUsage});
      if(choices)sketches.focus();
    }
  }
  build.onclick = ()=>void run();

  // Local replays are isolated from the instructions sent to a new model.
  // Import them only if selected. URL parameters cannot start a paid call.
  async function tryFlash(initial=false,id=mode==='actor'?'frog':'radio') {
    try {
      const shotTrial=Object.hasOwn(shotTrials[mode]??{},id);
      const trials=shotTrial?await import('../../data/psx/flash-shots.json')
        : Object.hasOwn(portraitTrials,id)? await import('../../data/psx/flash-portraits.json')
        : Object.hasOwn(stageTrials,id) ? await import('../../data/psx/flash-stages.json')
        : Object.hasOwn(realmTrials,id) ? await import('../../data/psx/flash-realms.json')
        : Object.hasOwn(paintTrials,id) ? await import('../../data/psx/flash-finishes.json')
        : await import('../../data/psx/flash-assemblies.json');
      const trial=shotTrial?{...trials.default[id],shotTrial}:trials.default[id];
      if (!canStart || review.pending || trial.profile!==mode || (initial && !initial())) return;
      if([...trialSelect.options].some(option=>option.value===id))trialSelect.value=id;
      if(initial||shotTrial&&!prompt.value.trim())prompt.value=trial.brief;
      const params=new URLSearchParams(location.search);
      const override=initial?{finish:params.get('finish'),theme:params.get('theme'),horizon:params.get('horizon'),shot:params.get('shot')}:
        directing.example(mode);
      await run({trial,override});
    } catch {
      paste.open=true;
      note.textContent='No se pudo cargar el ejemplo local.';
    }
  }
  function tryAsset(id, initial) {
    if (!Object.hasOwn(assetExamples,id) || !canStart || review.pending || mode!=='object' || (initial && !initial())) return;
    const sample=assetExamples[id];
    trialSelect.value=id;
    if (initial) prompt.value=sample.brief;
    const override=initial?{finish:new URLSearchParams(location.search).get('finish')}:directing.example(mode);
    void run({sample,override});
  }
  realmButton.onclick=()=>mode==='object' && Object.hasOwn(assetExamples,trialSelect.value)
    ?tryAsset(trialSelect.value):void tryFlash(false,trialSelect.value);
  artButton.onclick=()=>void tryFlash(false,paintings[mode][0][0]);
  secondButton.onclick=()=>void tryFlash(false,paintings[mode][1][0]);
  trialButton.onclick=()=>void tryFlash();
  extraButton.onclick=()=>void tryFlash(false,mode==='actor'?'mouse':'lamp');

  return {
    tryFlash, tryAsset,
    prepareChallenge(item) {
      if(review.pending)review.close();
      clearSuggestions();
      sketches.reset();
      if(item.free) {
        el('#ai-process').value='simple';
        el('#ai-draw-technique').value=item.technique;
      }
      // Changing challenges must not overwrite the user's saved technique.
      directing.select(Boolean(item.free));
    },
    playRecording(trial) {
      if(!canStart || review.pending || trial.profile!==mode || !trial.benchmark)return;
      return run({trial,override:{finish:trial.finish,shot:trial.shot}});
    },
    switchLocal:review.switchLocal,
    isDrawing:()=>directing.options().free,
    remember(profile, plan, brief='') {
      review.success({profile,plan,brief,edits:[]});
    },
    update({show,profile,available,running,visible}) {
      busy=running;
      section.hidden = !show || running;
      mounted = show && visible;
      canStart = mounted && available && !running;
      if (mode !== profile || !show || !visible) {
        clearSuggestions();
        proposal=undefined;
      }
      if (mode !== profile) {
        sketches.reset();
        if (mode) {
          connection.park();
          drafts.set(mode, { value:json.value, message:note.textContent });
        }
        // The local editor belongs to the current kind of plan. Keep each
        // draft in this tab, but don't hide the API in the next profile.
        paste.open = false;
        json.value = drafts.get(profile)?.value ?? '';
        note.textContent = drafts.get(profile)?.message ?? '';
        source.hidden = true;
        source.value = '';
      }
      mode = profile;
      if (!mounted) {
        prompt.setCustomValidity('');
        source.value='';
        source.hidden=true;
      }
      inputState();
    },
  };
}
