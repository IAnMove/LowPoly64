// One connection to a language model for the whole editor. Whoever needs a
// reply calls askModel: with the key that the person typed, from the browser,
// or with the private profile of `npm run dev`, from their own computer.
import { deviceProfile } from '../agent/dev-local.js';
import { directError, mountKeyBox } from '../agent/deepseek-box.js';
import { directTarget } from '../agent/direct-target.js';
import { getLang } from '../shared/i18n.js';
import { askDevice, requestError } from '../objects/figure-request.js';

const device = import.meta.env.DEV ? deviceProfile() : undefined;
let target, frame, held = false, own = false, queue = Promise.resolve();
const watchers = new Set();
const changed = () => { for (const tell of watchers) tell(); };

export const watchModel = tell => { watchers.add(tell); return () => watchers.delete(tell); };
export const hasDevice = () => Boolean(device);
export const usesDevice = () => Boolean(device) && !own;
export const modelReady = () => usesDevice() || Boolean(frame && target && (held || target.local));
export const modelTarget = () => usesDevice() ? device : target;
export const modelName = () => usesDevice() ? device.model : target?.model;

// The frame that keeps the key lives in `slot`. Another address starts a new
// frame, so a key never follows to a server it was not typed for.
export function connectModel(slot, { url, model, consent, foreign = true }) {
  own = foreign;
  let next;
  try { next = directTarget(url, model, undefined, undefined, consent); }
  catch (error) { disconnectModel(); throw error; }
  if (target?.endpoint !== next.endpoint || !frame) {
    frame?.destroy();
    held = false;
    frame = mountKeyBox(slot, { ...next, keeper: true, english: getLang() !== 'es' }, now => { held = now; changed(); }, () => {});
  }
  target = next;
  changed();
  return target;
}

export function disconnectModel() {
  frame?.destroy();
  frame = target = undefined;
  held = false;
  changed();
}

export function useDevice() {
  own = false;
  disconnectModel();
}

// The small limit only fits a model that is not going to reason.
const thrifty = (quick, full) => quick.reasoning && quick.reasoning !== 'none' ? full : { ...full, reasoning: quick.reasoning, maxTokens: quick.maxTokens };

async function send({ instructions, brief }, { signal = new AbortController().signal, short = false } = {}) {
  signal.throwIfAborted();
  if (!modelReady()) throw Error('Falta conectar un modelo. Escribe tu clave en «Pide lo que quieras».');
  let reply, explain;
  if (import.meta.env.DEV && usesDevice()) {
    const quick = short ? directTarget(device.endpoint, device.model, undefined, 'none', device.endpoint, 2048) : device;
    reply = await askDevice({ ...device, ...thrifty(quick, device) }, instructions, brief, { signal });
    explain = requestError;
  } else {
    const asked = target;
    // A short question gains nothing from reasoning and could spend it all there.
    const quick = short ? directTarget(asked.endpoint, asked.model, undefined, 'none', asked.endpoint, 2048) : asked;
    reply = await frame.request(instructions, brief, signal, thrifty(quick, asked));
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

export const openAsk = options => window.openAsk(options);
