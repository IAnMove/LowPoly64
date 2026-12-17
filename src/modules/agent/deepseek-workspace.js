import { realms } from '../retro/realms.js';
import { artSelector } from './art-selector.js';
import { initialFinish, staged, withShot, surfaceLabels, portraitTrials, paintTrials, sceneTrials, realmTrials, stageTrials, realmPrompt, withHorizon, withRealm } from './direct-appearance.js';
import { checkFoldReply } from './direct-motion.js';
import { reconnectReview } from './direct-remount.js';
import { recoverAssembly } from './direct-rescue.js';
import { supportChoices } from './direct-support.js';
import { readDirectJSON } from './direct-json.js';
import { regression } from './direct-fit.js';
import { mountKeyBox, directError } from './deepseek-box.js';
import { mountReview, previewControls } from './direct-improve.js';
import { retainPrevious, reviewInstructions, revisedInput } from './direct-review.js';
import { directInstructions, prepareDirect, sceneChoices } from './deepseek-plan.js';
import { DEEPSEEK_ENDPOINT, DEEPSEEK_MODEL, NAN_ENDPOINT, NAN_MODEL, directTarget, keyHint, resemblesSecret } from './direct-target.js';

export const directControls = `
  ${realmPrompt}
  <section class="ai-direct" hidden>
    <div class="ai-key-info">
      <label for="ai-endpoint">Endpoint</label>
      <span class="ai-presets">
        <button type="button" data-reset-api title="DeepSeek oficial · deepseek-flash">DeepSeek</button>
        <button type="button" data-nan-api title="api.nan.builders · deepseek-v4-flash">NaN Flash</button>
      </span>
    </div>
    <input id="ai-endpoint" type="text" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false"
      aria-describedby="ai-target-note" maxlength="512" placeholder="https://…/v1/chat/completions">
    <div class="ai-key-info">
      <label for="ai-model">Modelo</label>
      <select id="ai-reasoning" aria-label="Razonamiento" hidden>
        <option value="none">Sin razonamiento</option>
        <option value="low">Razonamiento bajo</option>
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
    ${previewControls}
    <p class="ai-direct-cost"><span data-request-cost></span><a data-api-cost target="_blank" rel="noopener noreferrer" href="https://api-docs.deepseek.com/quick_start/pricing"> · Tarifas ↗</a></p>
    <div class="ai-key-slot"></div>
    <details class="ai-private">
      <summary>Conexión y privacidad</summary>
      <p>Acepta la URL base o completa de una API compatible con OpenAI Chat Completions. Por ejemplo, a una base que termine en /v1 se le añade /chat/completions. El proveedor debe permitir peticiones desde el navegador mediante CORS.</p>
      <p>El navegador envía al destino indicado tu clave, el modelo, la descripción y la guía de construcción. Solo al confirmar «Enviar imagen y mejorar» se incluyen la vista 3D que ves en la previsualización y el plano del resultado. El historial y el archivo de proyecto no se envían. La clave se envía directamente al proveedor. Retrovisor no la escribe en el almacenamiento del navegador.</p>
      <p>Usa una clave independiente y revocable, solo en una copia de confianza. Comprueba el dominio antes de pegarla. «Recordar en pestaña» conserva la clave en memoria al cambiar de modo o de modelo en el mismo endpoint. Se borra al cambiar de destino, recargar, salir de la página o pulsar «Borrar». Desmarca la casilla antes de pegarla para usarla una sola vez. Una extensión o una página modificada podrían capturarla.</p>
    </details>
  </section>
  <details class="ai-paste" hidden>
    <summary>Usar otro chat sin clave</summary>
    <p>Copia las instrucciones con tu idea, envíalas al chat que prefieras y pega su respuesta aquí.</p>
    <button type="button" data-copy-brief>Copiar encargo</button>
    <textarea data-copy-source hidden readonly aria-label="Encargo para copiar" spellcheck="false"></textarea>
    <label for="ai-paste-json">Respuesta del modelo</label>
    <textarea id="ai-paste-json" placeholder="Pega aquí el JSON" rows="4" maxlength="65536" autocomplete="off" spellcheck="false"></textarea>
    <button type="button" data-apply-json>Construir en local</button>
    <p role="status" data-paste-status></p>
  </details>
  <div class="ai-try-row" hidden>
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
  </div>`;

export function showDirectUsage(el, used, target) {
  el.hidden = !used || !used.input && !used.output;
  if (el.hidden) return;
  const format = n=>n.toLocaleString('es-ES',{useGrouping:'always'});
  el.querySelector('summary').textContent = format(used.input+used.output)+' tokens · 1 petición a '+target.provider;
  el.querySelector('p').textContent = format(used.input)+' de entrada ('+format(used.cached)+' de caché) · '+
    format(used.output)+' de salida ('+format(used.reasoning)+' de razonamiento'+(used.reasoningOnly?' · 0 para el plano':'')+').';
  el.open = Boolean(used.reasoningOnly);
}

// Keep exactly one opaque frame per destination. Switching tools or models
// does not move the key. Editing the URL invalidates it on the first input.
function connectionForm(el, submit) {
  const endpoint=el('#ai-endpoint'), name=el('#ai-model'), effort=el('#ai-reasoning');
  const reset=el('[data-reset-api]'), nan=el('[data-nan-api]');
  const slot=el('.ai-key-slot'), note=el('#ai-target-note'), cost=el('[data-request-cost]');
  const keys=el('[data-api-keys]'), prices=el('[data-api-cost]');
  let current, frame, bound, profile, timer, reviewId, enabled=false, mounted=false;
  endpoint.value=DEEPSEEK_ENDPOINT;
  name.value=DEEPSEEK_MODEL;

  function discard() {
    clearTimeout(timer);
    frame?.destroy();
    frame=bound=current=null;
    slot.replaceChildren();
  }
  function sync() {
    frame?.update(profile,Boolean(mounted && enabled && current),reviewId);
    el('[data-recipient]').textContent=reviewId && current ? current.model+' · '+current.host : '';
    slot.hidden=!current;
    for (const [button,selected] of [[reset,current?.official && current.model===DEEPSEEK_MODEL],[nan,current?.nanFlash]]) {
      button.setAttribute('aria-pressed',String(Boolean(selected)));
      button.disabled=Boolean(selected);
    }
  }
  function confirm() {
    if (!mounted || !current || !enabled) return;
    let actual;
    try { actual=directTarget(endpoint.value,name.value,undefined,effort.value); } catch { /* fail closed */ }
    if (actual?.endpoint!==bound || actual.model!==current.model || actual.reasoning!==current.reasoning) {
      changed();
      return;
    }
    submit(current,frame);
  }
  function connect() {
    clearTimeout(timer);
    if (!mounted || current) return;
    let target;
    try {
      target=directTarget(endpoint.value,name.value);
    } catch (issue) {
      note.dataset.invalid='true';
      note.textContent=issue.message;
      (issue.field==='model'?name:endpoint).setAttribute('aria-invalid','true');
      return;
    }
    if (frame && target.endpoint!==bound) discard();
    current=target;
    keys.hidden=prices.hidden=!target.official;
    if (target.official) name.setAttribute('list','ai-model-options');
    else if (target.endpoint===NAN_ENDPOINT) name.setAttribute('list','ai-nan-options');
    else name.removeAttribute('list');
    effort.hidden=!target.reasoning;
    if (target.reasoning) effort.value=target.reasoning;
    note.textContent = target.local ? 'Conexión local. Puedes dejar la clave vacía.' :
      target.official ? 'Envío directo. Cambiar de endpoint borra la clave.' :
      'Usa solo una clave de '+target.host+'. Cambiar de endpoint la borra.';
    cost.textContent=(target.official?'1 petición de pago':'1 petición')+' · hasta 8.192 tokens de salida';
    if (!frame) {
      bound=target.endpoint;
      frame=mountKeyBox(slot,target,confirm);
    }
    sync();
  }
  function changed(event) {
    clearTimeout(timer);
    if (event?.target===name) {
      frame?.park();
      current=null;
    } else discard();
    keys.hidden=prices.hidden=effort.hidden=true;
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
  effort.onchange=()=>{
    if (!current?.reasoning) return;
    current=directTarget(current.endpoint,current.model,undefined,effort.value);
  };
  function preset(url,model) {
    endpoint.value=url;
    name.value=model;
    changed(bound===url?{target:name}:undefined);
    connect();
  }
  reset.onclick=()=>preset(DEEPSEEK_ENDPOINT,DEEPSEEK_MODEL);
  nan.onclick=()=>preset(NAN_ENDPOINT,NAN_MODEL);
  window.addEventListener('pagehide',discard);
  window.addEventListener('pageshow',event=>{
    if (event.persisted) preset(DEEPSEEK_ENDPOINT,DEEPSEEK_MODEL);
  });
  return {
    park() { frame?.park(); },
    update(next,mode,ready,review) {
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
  const prompt = el('#ai-brief'), json = el('#ai-paste-json'), note = el('[data-paste-status]');
  const copy = el('[data-copy-brief]'), source = el('[data-copy-source]'), build = el('[data-apply-json]');
  let mode, canStart = false, mounted = false, busy=false;
  const trialButton=el('[data-try-flash]'), extraButton=el('[data-try-extra]'), suggestions=el('.ai-support-choices');
  const artButton=el('[data-try-art]'), secondButton=el('[data-try-second]');
  const directing=artSelector(el,()=>{
    source.value='';
    source.hidden=true;
  });
  const paintings={
    actor:[['fox','Zorro cartero'],['explorer','Exploradora']],
    object:[['camera','Cámara · elegir soporte'],['camper','Recuperar camper']],
    set:[['stall','Ramen en Tokio'],['harbor','Puerto del cielo']],
  };
  const trialSelect=el('[data-realm-trial]'), realmButton=el('[data-try-realm]');
  function clearSuggestions() {
    suggestions.replaceChildren();
    suggestions.hidden=true;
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
  const connection=connectionForm(el,(target,frame)=>void run({local:false,target,frame}));
  const hasBrief = ()=>Boolean(prompt.value.trim()) && !resemblesSecret(prompt.value);
  const ready = ()=>canStart && (review.pending
    ? !review.pending.joining && Boolean(review.pending.loaded && review.pending.text) && review.current()
    : hasBrief());

  function inputState() {
    review.update(mode,mounted,canStart,busy);
    paste.hidden=section.hidden || Boolean(review.pending);
    directing.update(mode,!paste.hidden,canStart);
    prompt.readOnly=Boolean(review.pending);
    copy.disabled = !ready() || Boolean(review.pending);
    trialButton.parentElement.hidden=section.hidden || Boolean(review.pending);
    trialButton.hidden=extraButton.hidden=mode==='set';
    realmButton.parentElement.hidden=mode==='object';
    if(mode!=='object'&&trialSelect.dataset.kind!==mode){
      const picks=mode==='actor'?portraitTrials:sceneTrials;
      trialSelect.replaceChildren(...Object.entries(picks).map(([id,title])=>new Option(title,id)));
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
    build.disabled = !canStart || !json.value.trim();
    connection.update(mounted,mode,ready(),review.pending?.id);
  }
  prompt.addEventListener('input',()=>{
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
    clearSuggestions();
    if (resemblesSecret(json.value)) {
      json.value = '';
      note.textContent = keyHint;
    } else note.textContent = '';
    inputState();
  };
  copy.onclick = async ()=>{
    if (!ready() || review.pending) return;
    const text = directInstructions(mode,false,prompt.value.trim(),directing.themeId(),directing.options())+'\n\n'+prompt.value.trim();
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

  paste.addEventListener('toggle',()=>{ if (paste.open) connection.park(); });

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
      end({local:true,appearance:view.appearance,link:!view.appearance,message,edits:plan.localVariant==='raw'?[]:edits,profile});
    }
  }

  async function run({local=true,target,frame,trial,recording=trial,view=review.pending,adjustment,override,recovery,corrected}={}) {
    if (!canStart || (!local && !ready())) return;
    const profile = mode;
    if(!view&&!recording)override??=directing.request(prompt.value.trim(),local);
    const requestedTheme=override?.requested;
    if (local && review.pending) return;
    const brief=recording?.brief ?? view?.base.brief ?? (local ? '' : prompt.value.trim());
    if (local) connection.park();
    const job = begin(local,target,Boolean(view));
    if (!job) return;
    clearSuggestions();
    if (view) review.close();
    let used, value, message, adjusted, base=view?.base.plan;
    const edits=adjustment?[adjustment]:[];
    try {
      if (trial) {
        if (trial.raw) ({value,adjusted}=readDirectJSON(trial.raw,{describe:true}));
        else value=trial.reply;
      } else if(corrected) {
        value=corrected;
      } else if(recovery) {
        value=recovery.input;
      } else if (local) {
        if (resemblesSecret(json.value)) throw Error(keyHint);
        ({value,adjusted}=readDirectJSON(json.value,{describe:true}));
        if (value && typeof value==='object' && (Object.hasOwn(value,'edits') || Object.hasOwn(value,'remove'))) {
          if (!review.source?.program) throw Error('Primero abre el montaje al que se refieren estos cambios.');
          base=review.plan;
          value=revisedInput(review.source,value,edits);
        }
      } else {
        const instructions=view ? reviewInstructions(profile,view.base.source,view.keepParts,view.folds) : directInstructions(profile,false,brief,requestedTheme,directing.options());
        const answer=await frame.request(instructions,view ? view.text : brief,job.signal,target,view);
        used = answer.usage;
        if (answer.error) throw Error(directError(answer.error,target,Boolean(view)));
        ({value,adjusted}=answer);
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
          decimal:'decimales', closing:'cierres de corchetes', dsml:'cierres sobrantes del modelo',
        };
        const fixes = [adjusted].flat().filter(id=>Object.hasOwn(labels,id)).map(id=>labels[id]);
        edits.push('JSON · '+(fixes.join(', ') || 'puntuación'));
      }
      let plan=prepareDirect(profile,value,edits);
      if (view?.keepParts && plan.design) {
        const kept=new Set(plan.design.parts.map(part=>part.name));
        const lost=view.base.plan.design.parts.filter(part=>!kept.has(part.name));
        if (lost.length) throw Error('La revisión retira piezas protegidas ('+
          lost.slice(0,4).map(part=>part.name).join(', ')+'). Puedes probarla con «Construir en local».');
      }
      if (view) plan=reconnectReview(view.base.plan,plan,edits);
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
      paste.open = false;
      if(recovery) note.textContent='Respuesta completa de Flash. Piezas pendientes · '+recovery.omitted.join(', ');
      else if(corrected) note.textContent='Respuesta original. El ajuste se aplicó al plano del editor.';
      else if (!trial) json.value = note.textContent = '';
      source.value = '';
      source.hidden = true;
    } catch (error) {
      if (job.signal.aborted) {
        message = 'Generación detenida. El proveedor puede facturar una petición ya enviada.';
      } else {
        message = error instanceof SyntaxError ? 'Pega la respuesta completa en formato JSON.' :
          String(error?.message || 'Revisa el plano.').slice(0,340);
        if (local || value !== undefined) {
          if (trial?.raw) json.value=trial.raw;
          else if ((!local || trial) && value !== undefined) {
            const pretty=JSON.stringify(value,null,2);
            json.value = pretty.length<=json.maxLength ? pretty : JSON.stringify(value);
          }
          paste.open = true;
          const prompt=suggest(value,error,view,recording,override);
          note.textContent = message;
          if (prompt) message=prompt;
          else if (!message.includes('Construir en local')) message += ' Puedes corregir el JSON y construirlo en local sin otra petición.';
        }
      }
    } finally {
      end({local, target, used, message, edits, profile, visual:Boolean(view), trial:recording});
    }
  }
  build.onclick = ()=>void run();

  // Local replays are isolated from the instructions sent to a new model.
  // Import them only if selected. URL parameters cannot start a paid call.
  async function tryFlash(initial=false,id=mode==='actor'?'frog':'radio') {
    try {
      const trials=Object.hasOwn(portraitTrials,id)? await import('../../data/psx/flash-portraits.json')
        : Object.hasOwn(stageTrials,id) ? await import('../../data/psx/flash-stages.json')
        : Object.hasOwn(realmTrials,id) ? await import('../../data/psx/flash-realms.json')
        : Object.hasOwn(paintTrials,id) ? await import('../../data/psx/flash-finishes.json')
        : await import('../../data/psx/flash-assemblies.json');
      const trial=trials.default[id];
      if (!canStart || review.pending || trial.profile!==mode || (initial && !initial())) return;
      if(Object.hasOwn(sceneTrials,id)||Object.hasOwn(portraitTrials,id))trialSelect.value=id;
      if (initial) prompt.value=trial.brief;
      const params=new URLSearchParams(location.search);
      const override=initial?{finish:params.get('finish'),theme:params.get('theme'),horizon:params.get('horizon'),shot:params.get('shot')}:
        directing.example(mode);
      await run({trial,override});
    } catch {
      paste.open=true;
      note.textContent='No se pudo cargar el ejemplo local.';
    }
  }
  realmButton.onclick=()=>void tryFlash(false,trialSelect.value);
  artButton.onclick=()=>void tryFlash(false,paintings[mode][0][0]);
  secondButton.onclick=()=>void tryFlash(false,paintings[mode][1][0]);
  trialButton.onclick=()=>void tryFlash();
  extraButton.onclick=()=>void tryFlash(false,mode==='actor'?'mouse':'lamp');

  return {
    tryFlash,
    switchLocal:review.switchLocal,
    remember(profile, plan, brief='') {
      review.success({profile,plan,brief,edits:[]});
    },
    update({show,profile,available,running,visible}) {
      busy=running;
      section.hidden = !show || running;
      mounted = show && visible;
      canStart = mounted && available && !running;
      if (mode !== profile || !show) clearSuggestions();
      if (mode !== profile) {
        if (mode) connection.park();
        source.hidden = true;
        source.value = '';
        note.textContent = '';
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
