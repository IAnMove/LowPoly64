import { mountKeyBox, directError } from './deepseek-box.js';
import { directInstructions, prepareDirect } from './deepseek-plan.js';
import { DEEPSEEK_ENDPOINT, DEEPSEEK_MODEL, directTarget, keyHint, resemblesSecret } from './direct-target.js';

export const directControls = `
  <section class="ai-direct" hidden>
    <div class="ai-key-info">
      <label for="ai-endpoint">Endpoint</label>
      <button type="button" data-reset-api>Restablecer DeepSeek</button>
    </div>
    <input id="ai-endpoint" type="text" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false"
      aria-describedby="ai-target-note" maxlength="512" placeholder="https://…/v1/chat/completions">
    <div class="ai-key-info">
      <label for="ai-model">Modelo</label>
      <a data-api-keys target="_blank" rel="noopener noreferrer" href="https://platform.deepseek.com/api_keys">Obtener clave ↗</a>
    </div>
    <input id="ai-model" type="text" list="ai-model-options" maxlength="200" placeholder="ID exacto del modelo"
      aria-describedby="ai-target-note" autocomplete="off" autocapitalize="off" spellcheck="false">
    <datalist id="ai-model-options">
      <option value="deepseek-flash">Flash</option>
      <option value="deepseek-v4-pro">V4 Pro</option>
    </datalist>
    <p id="ai-target-note" role="status"></p>
    <div class="ai-key-slot"></div>
    <p class="ai-direct-cost"><span data-request-cost></span><a data-api-cost target="_blank" rel="noopener noreferrer" href="https://api-docs.deepseek.com/quick_start/pricing"> · Tarifas ↗</a></p>
    <details class="ai-private">
      <summary>Conexión y privacidad</summary>
      <p>Acepta la URL base o completa de una API compatible con OpenAI Chat Completions. Por ejemplo, a una base que termine en /v1 se le añade /chat/completions. El proveedor debe permitir peticiones desde el navegador mediante CORS.</p>
      <p>El navegador envía al destino indicado tu clave, el modelo, la descripción y la guía de construcción. El proyecto, las imágenes y el historial quedan en este navegador. Retrovisor no almacena la clave ni la reenvía desde su servidor.</p>
      <p>Usa una clave independiente y revocable, solo en una copia de confianza. Comprueba el dominio antes de pegarla. La clave se borra al enviar, cambiar los datos de conexión o salir del panel. Una extensión o una página modificada podrían capturarla.</p>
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
  </details>`;

const parseReply = text => JSON.parse(text.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,''));

export function showDirectUsage(el, used, target) {
  el.hidden = !used || !used.input && !used.output;
  if (el.hidden) return;
  const format = n=>n.toLocaleString('es-ES',{useGrouping:'always'});
  el.querySelector('summary').textContent = format(used.input+used.output)+' tokens · 1 petición a '+target.provider;
  el.querySelector('p').textContent = format(used.input)+' de entrada ('+format(used.cached)+' de caché) · '+
    format(used.output)+' de salida ('+format(used.reasoning)+' de razonamiento).';
  el.open = false;
}

// Bind the credential frame to an immutable destination. Discard it on the
// very first keystroke, even when the new address isn't a valid URL yet.
function connectionForm(el, submit) {
  const endpoint=el('#ai-endpoint'), name=el('#ai-model'), reset=el('[data-reset-api]');
  const slot=el('.ai-key-slot'), note=el('#ai-target-note'), cost=el('[data-request-cost]');
  const keys=el('[data-api-keys]'), prices=el('[data-api-cost]');
  let current, frame, profile, timer, enabled=false, mounted=false;
  endpoint.value=DEEPSEEK_ENDPOINT;
  name.value=DEEPSEEK_MODEL;

  function discard() {
    clearTimeout(timer);
    frame?.destroy();
    frame=null;
    current=null;
    slot.replaceChildren();
  }
  function connect() {
    clearTimeout(timer);
    if (!mounted || frame) return;
    let target;
    try {
      target=directTarget(endpoint.value,name.value);
    } catch (issue) {
      note.dataset.invalid='true';
      note.textContent=issue.message;
      (issue.field==='model'?name:endpoint).setAttribute('aria-invalid','true');
      return;
    }
    current=target;
    keys.hidden=prices.hidden=!target.official;
    if (target.official) name.setAttribute('list','ai-model-options');
    else name.removeAttribute('list');
    note.textContent = target.local ? 'Conexión local. Puedes dejar la clave vacía.' :
      target.official ? 'Envío directo. La clave se borra al enviar.' :
      'Usa solo una clave de '+target.host+'. Comprueba el destino antes de pegarla.';
    cost.textContent=(target.official?'1 petición de pago':'1 petición')+' · hasta 8.192 tokens de salida';
    frame=mountKeyBox(slot,target,()=>{
      // Ignore late clicks from an old frame and changes made without events.
      if (!mounted || current!==target || !enabled) return;
      let actual;
      try { actual=directTarget(endpoint.value,name.value); } catch { /* fail closed */ }
      if (actual?.endpoint!==target.endpoint || actual?.model!==target.model) {
        changed();
        return;
      }
      submit(target,frame);
    });
    frame?.update(profile,enabled);
  }
  function changed(event) {
    discard();
    keys.hidden=prices.hidden=true;
    if (event?.target!==name) name.removeAttribute('list');
    endpoint.removeAttribute('aria-invalid');
    name.removeAttribute('aria-invalid');
    delete note.dataset.invalid;
    note.textContent=cost.textContent='';
    if (event?.target && resemblesSecret(event.target.value)) {
      event.target.value='';
      note.dataset.invalid='true';
      note.textContent=keyHint;
      event.target.setAttribute('aria-invalid','true');
    } else if (mounted) timer=setTimeout(connect,180);
    reset.disabled=endpoint.value===DEEPSEEK_ENDPOINT && name.value===DEEPSEEK_MODEL;
  }
  function complete() {
    connect();
    if (current) {
      endpoint.value=current.endpoint;
      name.value=current.model;
      reset.disabled=endpoint.value===DEEPSEEK_ENDPOINT && name.value===DEEPSEEK_MODEL;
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
  reset.onclick=()=>{
    endpoint.value=DEEPSEEK_ENDPOINT;
    name.value=DEEPSEEK_MODEL;
    changed();
    connect();
  };
  return {
    forget() { frame?.forget(); },
    update(next,mode,ready) {
      profile=mode;
      enabled=ready;
      if (mounted!==next) {
        mounted=next;
        if (mounted) {
          reset.disabled=endpoint.value===DEEPSEEK_ENDPOINT && name.value===DEEPSEEK_MODEL;
          connect();
        } else discard();
      }
      frame?.update(profile,enabled);
    },
  };
}

// Only the kind of brief and a boolean are sent to the sandbox while typing.
// Sending the public prompt requires a trusted click inside the sandbox.
export function directWorkspace(el, { begin, apply, end }) {
  const section = el('.ai-direct'), paste = el('.ai-paste');
  const prompt = el('#ai-brief'), json = el('#ai-paste-json'), note = el('[data-paste-status]');
  const copy = el('[data-copy-brief]'), source = el('[data-copy-source]'), build = el('[data-apply-json]');
  let mode, canStart = false, mounted = false;
  const connection=connectionForm(el,(target,frame)=>void run(false,target,frame));
  const hasBrief = ()=>Boolean(prompt.value.trim()) && !resemblesSecret(prompt.value);
  const ready = ()=>canStart && hasBrief();

  function inputState() {
    copy.disabled = !ready();
    build.disabled = !canStart || !json.value.trim();
    connection.update(mounted,mode,ready());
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
    if (resemblesSecret(json.value)) {
      json.value = '';
      note.textContent = keyHint;
    } else note.textContent = '';
    inputState();
  };
  copy.onclick = async ()=>{
    if (!ready()) return;
    const text = directInstructions(mode)+'\n\n'+prompt.value.trim();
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

  paste.addEventListener('toggle',()=>{ if (paste.open) connection.forget(); });

  async function run(local,target,frame) {
    if (!canStart || (!local && !ready())) return;
    const profile = mode;
    if (local) connection.forget();
    const job = begin(local,target);
    if (!job) return;
    let used, value, message;
    const edits=[];
    try {
      if (local) {
        if (resemblesSecret(json.value)) throw Error(keyHint);
        value = parseReply(json.value);
      } else {
        const answer = await frame.request(directInstructions(profile),prompt.value.trim(),job.signal);
        used = answer.usage;
        if (answer.error) throw Error(directError(answer.error,target));
        value = answer.value;
      }
      job.signal.throwIfAborted();
      const plan = prepareDirect(profile, value, edits);
      await apply(profile, plan, job);
      paste.open = false;
      json.value = note.textContent = '';
      source.value = '';
      source.hidden = true;
    } catch (error) {
      if (job.signal.aborted) {
        message = 'Generación detenida. El proveedor puede facturar una petición ya enviada.';
      } else {
        message = error instanceof SyntaxError ? 'Pega la respuesta completa en formato JSON.' :
          String(error?.message || 'Revisa el plano.').slice(0,340);
        if (local || value !== undefined) {
          if (!local) {
            const pretty=JSON.stringify(value,null,2);
            json.value = pretty.length<=json.maxLength ? pretty : JSON.stringify(value);
          }
          paste.open = true;
          note.textContent = message;
          message += ' Puedes corregir el JSON y construirlo en local sin otra petición.';
        }
      }
    } finally {
      end({local, target, used, message, edits});
    }
  }
  build.onclick = ()=>void run(true);

  return {
    update({show,profile,available,running,visible}) {
      section.hidden = paste.hidden = !show || running;
      mounted = show && visible;
      canStart = mounted && available && !running;
      if (mode !== profile) {
        if (mode) connection.forget();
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
