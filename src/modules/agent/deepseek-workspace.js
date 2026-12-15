import { mountKeyBox, directError } from './deepseek-box.js';
import { directInstructions, prepareDirect } from './deepseek-plan.js';

export const directControls = `
  <section class="ai-direct" hidden>
    <div class="ai-key-info">
      <strong>Tu cuenta de DeepSeek</strong>
      <a target="_blank" rel="noopener noreferrer" href="https://platform.deepseek.com/api_keys">Obtener clave ↗</a>
    </div>
    <p>La petición va de tu navegador a DeepSeek. La clave se borra al enviar y Retrovisor no la guarda.</p>
    <div class="ai-key-slot"></div>
    <p class="ai-direct-cost">1 petición de pago · hasta 8.192 tokens de salida · <a target="_blank" rel="noopener noreferrer" href="https://api-docs.deepseek.com/quick_start/pricing">Tarifas ↗</a></p>
    <details class="ai-private">
      <summary>Qué se envía y cómo proteger tu clave</summary>
      <p>DeepSeek recibe tu clave API, el texto que escribas y las instrucciones de construcción. La escena, las imágenes y el historial quedan en este navegador. El servidor de Retrovisor no recibe la clave.</p>
      <p>Usa una clave independiente y revocable, solo en una copia de confianza. Una extensión o una página modificada podrían capturarla. La suscripción de chat y la API son servicios distintos.</p>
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

const resemblesSecret = text => /\bsk-[a-zA-Z0-9._-]{8,}/i.test(text);
const keyHint = 'Parece una clave API. Pégala solo en el campo de clave.';
const parseReply = text => JSON.parse(text.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,''));

export function showDirectUsage(el, used) {
  el.hidden = !used || !used.input && !used.output;
  if (el.hidden) return;
  const format = n=>n.toLocaleString('es-ES',{useGrouping:'always'});
  el.querySelector('summary').textContent = format(used.input+used.output)+' tokens · 1 petición a DeepSeek';
  el.querySelector('p').textContent = format(used.input)+' de entrada ('+format(used.cached)+' de caché) · '+
    format(used.output)+' de salida ('+format(used.reasoning)+' de razonamiento).';
  el.open = false;
}

// Only the kind of brief and a boolean are sent to the sandbox while typing.
// Sending the public prompt requires a trusted click inside the sandbox.
export function directWorkspace(el, { begin, apply, end }) {
  const section = el('.ai-direct'), slot = el('.ai-key-slot'), paste = el('.ai-paste');
  const prompt = el('#ai-brief'), json = el('#ai-paste-json'), note = el('[data-paste-status]');
  const copy = el('[data-copy-brief]'), source = el('[data-copy-source]'), build = el('[data-apply-json]');
  let box, mode, canStart = false, mounted = false;
  const hasBrief = ()=>Boolean(prompt.value.trim()) && !resemblesSecret(prompt.value);
  const ready = ()=>canStart && hasBrief();

  function inputState() {
    copy.disabled = !ready();
    build.disabled = !canStart || !json.value.trim();
    box?.update(mode,ready());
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

  paste.addEventListener('toggle',()=>{ if (paste.open) box?.forget(); });

  async function run(local) {
    if (!canStart || (!local && !ready())) return;
    const profile = mode;
    const job = begin(local);
    if (!job) return;
    let used, value, message;
    const edits=[];
    try {
      if (local) {
        if (resemblesSecret(json.value)) throw Error(keyHint);
        value = parseReply(json.value);
      } else {
        const answer = await box.request(directInstructions(profile),prompt.value.trim(),job.signal);
        used = answer.usage;
        if (answer.error) throw Error(directError(answer.error));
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
        message = 'Generación detenida. DeepSeek puede facturar una petición ya enviada.';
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
      end({local, used, message, edits});
    }
  }
  build.onclick = ()=>void run(true);

  return {
    update({show,profile,available,running,visible}) {
      section.hidden = paste.hidden = !show || running;
      mounted = show && visible;
      canStart = mounted && available && !running;
      if (mode !== profile) {
        if (mode) box?.forget();
        source.hidden = true;
        source.value = '';
        note.textContent = '';
      }
      mode = profile;
      if (mounted && !box) {
        box = mountKeyBox(slot,()=>void run(false));
      } else if (!mounted && box) {
        box.destroy();
        box = null;
        prompt.setCustomValidity('');
      }
      if (!mounted) {
        source.value='';
        source.hidden=true;
      }
      inputState();
    },
  };
}
