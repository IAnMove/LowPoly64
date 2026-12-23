// The key that pairs this browser with the companion on the same computer.
// It opens the editor routes only and says nothing about any AI provider.
import { getLang } from '../shared/i18n.js';

const STORAGE_KEY = 'retrovisor.companion.key.v1';
const HASH = /^#vincular=([A-Z0-9-]{8,12})$/i;
export const CONFIG_URL = import.meta.env?.VITE_RETROVISOR_AGENT_URL
  || 'http://127.0.0.1:47831/agent/config';

const lang = (es, en) => getLang() === 'es' ? es : en;
let sessionKey = null;
let dialog = null;

export function companionKey() {
  try { return localStorage.getItem(STORAGE_KEY) ?? sessionKey; }
  catch { return sessionKey; }
}

export function companionHeaders(headers = {}) {
  const key = companionKey();
  return key ? { ...headers, authorization: 'Bearer ' + key } : headers;
}

export async function companionConfig({ configUrl = CONFIG_URL, signal } = {}) {
  const response = await fetch(configUrl, { cache: 'no-store', signal, headers: companionHeaders() });
  if (!response.ok) throw new Error('Local companion returned HTTP ' + response.status + '.');
  return response.json();
}

export function openEditorSocket(url) {
  const key = companionKey();
  return new WebSocket(url, key ? ['retrovisor.v1', 'key.' + key] : ['retrovisor.v1']);
}

async function sendCode(code, configUrl) {
  const response = await fetch(configUrl.replace(/\/config$/, '/pair'), {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.key) return false;
  sessionKey = body.key;
  try { localStorage.setItem(STORAGE_KEY, body.key); } catch { /* Paired until this tab closes. */ }
  window.dispatchEvent(new CustomEvent('retrovisor:paired'));
  return true;
}

// The terminal prints a link with the code. Take it out of the address before
// anything else reads or shares it.
export async function pairFromAddress(configUrl = CONFIG_URL) {
  const code = HASH.exec(location.hash)?.[1];
  if (!code) return false;
  history.replaceState(history.state, '', location.pathname + location.search);
  try { return await sendCode(code, configUrl); }
  catch { return false; }
}

export function askForPairing(configUrl = CONFIG_URL) {
  dialog ??= import('../shared/ask-dialog.js').then(({ askDialog }) => askDialog({
    title: lang('Vincula este navegador', 'Pair this browser'),
    body: lang('Escribe el código que aparece en la terminal donde arrancaste npm run agent:dev. Solo hace falta una vez y evita que otro programa use tus claves de IA.',
      'Type the code shown in the terminal where you started npm run agent:dev. You only do this once. It stops other programs from using your AI keys.'),
    field: { label: lang('Código', 'Code'), maxLength: 12 },
    ok: lang('Vincular', 'Pair'),
    cancel: lang('Ahora no', 'Not now'),
    submit: async (code) => {
      try {
        if (await sendCode(code, configUrl)) return '';
        return lang('Ese código no es válido. Mira el último que aparece en la terminal.', 'That code is not valid. Check the latest one in the terminal.');
      } catch {
        return lang('No responde el programa local. Comprueba que sigue abierto.', 'The local program is not answering. Check that it is still running.');
      }
    },
  })).then(Boolean).finally(() => { dialog = null; });
  return dialog;
}
