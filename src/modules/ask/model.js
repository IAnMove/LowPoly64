// One connection to a language model for the whole editor. Whoever needs a
// reply calls askModel: with the key of the person, from the browser, or with
// the private profile of `npm run dev`, from their own computer. The address,
// the model and the key are set in one dialog, settings-dialog.js.
import './model.css';
import { deviceProfile } from '../agent/dev-local.js';
import { directError, mountKeyBox } from '../agent/deepseek-box.js';
import { DEEP_TOKENS, deepEffort, directTarget } from '../agent/direct-target.js';
import { getLang } from '../shared/i18n.js';
import { askDevice, requestError } from '../objects/figure-request.js';
import { inEnglish } from './english.js';
import { forgetKeys, readSettings, validKey, watchSettings, writeSettings } from './settings.js';

const device = import.meta.env.DEV ? deviceProfile() : undefined;
let target, frame, bound, queue = Promise.resolve();
const watchers = new Set();

function load() {
  const { url, model, trust } = readSettings();
  target = undefined;
  if (url && model) try { target = directTarget(url, model, undefined, undefined, trust); } catch { /* It has to be typed again. */ }
}
function changed() {
  load();
  for (const tell of [...watchers]) tell();
}
load();
watchSettings(changed);

export const watchModel = tell => { watchers.add(tell); return () => watchers.delete(tell); };
export const hasDevice = () => Boolean(device);
export const usesDevice = () => Boolean(device) && !readSettings().own;
export const modelKey = () => readSettings().key ?? '';
export const modelReady = () => usesDevice() || Boolean(target && (target.local || validKey(modelKey(), target.official)));
export const modelTarget = () => usesDevice() ? device : modelReady() ? target : undefined;
export const modelName = () => modelTarget()?.model;
/** The key for pictures. An account of OpenAI needs no second one. */
export const picturesKey = () => readSettings().images || (target?.openai ? modelKey() : '');

export function connectModel({ url, model, key, trust, ...rest }) {
  const next = directTarget(url, model, undefined, undefined, trust);
  writeSettings({ ...rest, url: next.endpoint, model: next.model, key, trust: next.lan ? trust : undefined, own: true });
  changed();
  return target;
}
export function changeModel(model) {
  const { url, trust } = readSettings();
  writeSettings({ model: directTarget(url, model, undefined, undefined, trust).model });
  changed();
}
export function keepPicturesKey(images, remember = readSettings().remember) { writeSettings({ images, remember }); changed(); }
export function useDevice() { writeSettings({ own: false }); changed(); }
export function forgetModelKeys() { forgetKeys(); changed(); }

// Requests leave from a hidden frame that may only connect to one address, so
// a key never follows to a server it was not typed for.
function sender() {
  if (!frame || bound !== target.endpoint) {
    frame?.destroy();
    const slot = document.getElementById('ai-sender') ?? Object.assign(document.createElement('div'), { id: 'ai-sender', hidden: true });
    document.body.append(slot);
    frame = mountKeyBox(slot, target);
    bound = target.endpoint;
  }
  frame?.setKey(modelKey(), true);
  return frame;
}

export const noModel = () => Object.assign(Error('Falta conectar un modelo. Pulsa «Configurar API key».'), { code: 'connect' });
/** What went wrong, in the language of the editor. */
export const modelError = error => getLang() === 'es' ? error.message : inEnglish(error, modelTarget());

// The small limit only fits a model that is not going to reason.
const thrifty = (quick, full) => quick.reasoning && quick.reasoning !== 'none' ? full : { ...full, reasoning: quick.reasoning, maxTokens: quick.maxTokens };

/** Whether the connected model can think before it answers. */
export const canThink = () => { try { return Boolean(deepEffort(fullTarget(modelTarget()))); } catch { return false; } };
const fullTarget = asked => asked && directTarget(asked.endpoint, asked.model, undefined, undefined, asked.endpoint);
// Reasoning is written in the same answer: it needs far more room.
function thinking(asked) {
  const effort = deepEffort(fullTarget(asked)), target = effort && directTarget(asked.endpoint, asked.model, undefined, effort, asked.endpoint);
  return target ? { reasoning: target.reasoning, maxTokens: DEEP_TOKENS, deep: true } : {};
}

async function send({ instructions, brief }, { signal = new AbortController().signal, short = false, deep = false } = {}) {
  signal.throwIfAborted();
  if (!modelReady()) throw noModel();
  let reply, explain;
  if (import.meta.env.DEV && usesDevice()) {
    const quick = short ? directTarget(device.endpoint, device.model, undefined, 'none', device.endpoint, 2048) : device;
    reply = await askDevice({ ...device, ...thrifty(quick, device), ...(deep && thinking(device)) }, instructions, brief, { signal });
    explain = requestError;
  } else {
    const asked = target, box = sender();
    if (!box) throw Error('Para usar una clave, abre Retrovisor directamente por HTTPS o en localhost.');
    // A short question gains nothing from reasoning and could spend it all there.
    const quick = short ? directTarget(asked.endpoint, asked.model, undefined, 'none', asked.endpoint, 2048) : asked;
    reply = await box.request(instructions, brief, signal, { ...thrifty(quick, asked), ...(deep && thinking(asked)) });
    explain = code => directError(code, asked);
  }
  signal.throwIfAborted();
  const value = reply.value ?? reply.partial;
  if (!value) throw Object.assign(Error(explain(reply.error ?? 'invalid')), { code: reply.error, usage: reply.usage });
  return { value, partial: reply.value === undefined, usage: reply.usage };
}

// One request at a time: neither the frame nor the local profile takes two.
export function askModel(question, options) {
  const turn = queue.then(() => send(question, options));
  queue = turn.catch(() => {});
  return turn;
}

export const openModelSettings = async options => (await import('./settings-dialog.js')).openModelSettings(options);

/** The same line in every place that asks a model: which one answers, or the button to set it up. */
export function modelLine(slot, { tell, other } = {}) {
  const es = getLang() === 'es', name = document.createElement('span'), button = document.createElement('button');
  name.dataset.aiModel = '';
  button.type = 'button';
  button.dataset.aiSettings = '';
  button.onclick = () => openModelSettings();
  slot.classList.add('ai-link');
  slot.replaceChildren(name, button);
  const render = () => {
    // Some studios can also use the Ollama of the local companion.
    const answers = modelName() ?? other?.(), ready = Boolean(answers);
    slot.dataset.connected = String(ready);
    name.textContent = ready ? (es ? 'Modelo: ' : 'Model: ') + answers : es ? 'Para crear con IA hace falta tu clave.' : 'Creating with AI needs your key.';
    button.textContent = ready ? (es ? 'Cambiar' : 'Change') : es ? 'Configurar API key' : 'Set up API key';
    tell?.(ready);
  };
  const stop = watchModel(() => { if (slot.isConnected) render(); else stop(); });
  render();
}
