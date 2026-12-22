import { getLang } from '../shared/i18n.js';
import { showToast } from '../shared/ui-helpers.js';
import template from './texture-key.html?raw';

// The OpenAI key for textures lives in a sandboxed frame, in memory, like the
// one of «Mi clave». The editor can ask it for a picture but never read the key.
const OLD_KEY = 'lp64_openai_key';
const lang = (es, en) => getLang() === 'es' ? es : en;
const waiting = new Map();
let box = null;

const encode = (value) => btoa(Array.from(new TextEncoder().encode(JSON.stringify(value)), (byte) => String.fromCharCode(byte)).join(''));

function mount() {
  if (box) return box;
  const slot = document.getElementById('cfg-openai-key-slot');
  if (!slot || !window.isSecureContext || window !== window.top) return null;
  const nonce = crypto.randomUUID();
  const frame = document.createElement('iframe');
  frame.title = lang('Clave de OpenAI para texturas', 'OpenAI key for textures');
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.setAttribute('referrerpolicy', 'no-referrer');
  frame.style.cssText = 'width:100%;height:70px;border:0;display:block';
  const { port1, port2 } = new MessageChannel();
  let started;
  const ready = new Promise((resolve) => { started = resolve; });
  box = { port: port1, ready, hasKey: false };
  port1.onmessage = ({ data }) => {
    if (data?.type === 'state') {
      box.hasKey = data.ready === true;
      started();
    } else if (data?.type === 'result') {
      waiting.get(data.id)?.(data);
      waiting.delete(data.id);
    }
  };
  frame.addEventListener('load', () => frame.contentWindow.postMessage('retrovisor-texture-key', '*', [port2]), { once: true });
  const words = {
    label: lang('Clave de OpenAI', 'OpenAI key'), use: lang('Usar', 'Use'), clear: lang('Borrar', 'Clear'),
    ready: lang('Clave lista en esta ventana', 'Key ready in this tab'),
  };
  frame.srcdoc = template.replaceAll('__NONCE__', nonce).replace('__WORDS__', () => encode(words));
  slot.replaceChildren(frame);
  return box;
}

export const prepareKeyBox = () => { if (!mount()) showToast(lang('Para usar una clave, abre Retrovisor por HTTPS o en localhost.', 'To use a key, open Retrovisor over HTTPS or on localhost.')); };

export async function requestPicture(fields, image) {
  const { port, ready } = mount() ?? {};
  if (!port) throw new Error(lang('Para usar una clave, abre Retrovisor por HTTPS o en localhost.', 'To use a key, open Retrovisor over HTTPS or on localhost.'));
  await ready;
  const id = crypto.randomUUID();
  const result = await new Promise((resolve) => {
    waiting.set(id, resolve);
    port.postMessage({ type: 'run', id, fields, image });
  });
  if (result.image) return result.image;
  if (result.error === 'key') throw new Error(lang('Falta la clave de OpenAI. Escríbela en Ajustes.', 'The OpenAI key is missing. Type it in Settings.'));
  if (result.error === 'network') throw new Error(lang('No se pudo conectar con OpenAI.', 'Could not connect to OpenAI.'));
  throw new Error(result.detail || `OpenAI ${result.error}`);
}

/** Older versions wrote the key in the browser storage. Take it out of there. */
export async function moveOldKey() {
  const key = localStorage.getItem(OLD_KEY);
  if (!key) return;
  const { port, ready } = mount() ?? {};
  if (port) {
    await ready;
    port.postMessage({ type: 'move', key });
  }
  localStorage.removeItem(OLD_KEY);
  showToast(lang('Tu clave de OpenAI para texturas ya no se guarda en el navegador. Sigue lista en esta ventana hasta que la cierres.',
    'Your OpenAI key for textures is no longer kept in the browser. It stays ready in this tab until you close it.'), 9000);
}
