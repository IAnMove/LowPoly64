import { getLang } from '../shared/i18n.js';
import { keepPicturesKey, openModelSettings, picturesKey, watchModel } from '../ask/model.js';
import { validKey } from '../ask/settings.js';
import template from './texture-key.html?raw';

// Pictures are asked from a sandboxed frame that can only connect to OpenAI.
// Its key is set in the dialog that the whole editor shares.
const OLD_KEY = 'lp64_openai_key';
const lang = (es, en) => getLang() === 'es' ? es : en;
const waiting = new Map();
let box = null;

function mount() {
  if (box) return box;
  if (!window.isSecureContext || window !== window.top) return null;
  const nonce = crypto.randomUUID();
  const frame = document.createElement('iframe');
  frame.title = 'OpenAI';
  frame.hidden = true;
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.setAttribute('referrerpolicy', 'no-referrer');
  const { port1, port2 } = new MessageChannel();
  box = { port: port1 };
  port1.onmessage = ({ data }) => {
    if (data?.type !== 'result') return;
    waiting.get(data.id)?.(data);
    waiting.delete(data.id);
  };
  frame.addEventListener('load', () => frame.contentWindow.postMessage('retrovisor-texture-key', '*', [port2]), { once: true });
  frame.srcdoc = template.replaceAll('__NONCE__', nonce);
  document.body.append(frame);
  return box;
}

/** Says in the settings of textures whether there is a key, with the button of the shared dialog. */
export function prepareKeyBox() {
  const slot = document.getElementById('cfg-openai-key-slot'), name = document.createElement('span'), button = document.createElement('button');
  button.type = 'button';
  button.dataset.aiSettings = '';
  button.onclick = () => openModelSettings({ pictures: true });
  slot.className = 'ai-link';
  slot.replaceChildren(name, button);
  const render = () => {
    const ready = Boolean(picturesKey());
    slot.dataset.connected = String(ready);
    name.textContent = ready ? lang('Clave de OpenAI lista.', 'OpenAI key ready.') : lang('Falta la clave de OpenAI.', 'The OpenAI key is missing.');
    button.textContent = ready ? lang('Cambiar', 'Change') : lang('Configurar API key', 'Set up API key');
  };
  const stop = watchModel(() => { if (name.isConnected) render(); else stop(); });
  render();
}

export async function requestPicture(fields, image) {
  const key = picturesKey();
  if (!key) {
    void openModelSettings({ pictures: true });
    throw new Error(lang('Falta la clave de OpenAI. Pulsa «Configurar API key».', 'The OpenAI key is missing. Press “Set up API key”.'));
  }
  const { port } = mount() ?? {};
  if (!port) throw new Error(lang('Para usar una clave, abre Retrovisor por HTTPS o en localhost.', 'To use a key, open Retrovisor over HTTPS or on localhost.'));
  const id = crypto.randomUUID();
  const result = await new Promise((resolve) => {
    waiting.set(id, resolve);
    port.postMessage({ type: 'run', id, key, fields, image });
  });
  if (result.image) return result.image;
  if (result.error === 'network') throw new Error(lang('No se pudo conectar con OpenAI.', 'Could not connect to OpenAI.'));
  throw new Error(result.detail || `OpenAI ${result.error}`);
}

/** Older versions had their own place for this key. */
export function moveOldKey() {
  const key = localStorage.getItem(OLD_KEY);
  if (key && validKey(key, true) && !picturesKey()) keepPicturesKey(key);
  localStorage.removeItem(OLD_KEY);
}
