export const DEEPSEEK_ENDPOINT = 'https://api.deepseek.com/chat/completions';
export const DEEPSEEK_MODEL = 'deepseek-flash';
export const NAN_ENDPOINT = 'https://api.nan.builders/v1/chat/completions';
export const NAN_MODEL = 'deepseek-v4-flash';
export const MUSE_MODEL = 'muse-glimmer-1.5';
export const MISTRAL_MODEL = 'mistral-5-nano';

// Capabilities are bound to an exact model and provider. An arbitrary server
// cannot change the cost or grant itself new options through /v1/models.
export const outputLimits=Object.freeze([1024,2048,4096,8192,16384,32768]);
const modes = {
  nan:Object.freeze(['none','minimal','low','medium','high','xhigh','max']),
  native:Object.freeze(['none','low','high','max']),
  muse:Object.freeze(['default','low','medium','high','xhigh']),
  mistral:Object.freeze(['default','low','high','max']),
  other:Object.freeze([]),
};

import { loopback, privateEndpoint } from './key-document.mjs';
export { privateEndpoint };
export const resemblesSecret = text => /\b(?:sk[-_]|gsk_|hf_|AIza|Bearer\s+)[a-zA-Z0-9._+-]{8,}/i.test(text);
// For whole files, where short words with these prefixes are ordinary code.
const credentials=/(?<![a-zA-Z0-9_-])(?:sk[-_][a-zA-Z0-9_-]{18,}|gsk_[a-zA-Z0-9]{20,}|hf_[a-zA-Z0-9]{20,}|AIza[a-zA-Z0-9_-]{30,}|xai-[a-zA-Z0-9]{20,}|gh[opsur]_[a-zA-Z0-9]{30,}|github_pat_[a-zA-Z0-9_]{30,}|glpat-[a-zA-Z0-9_-]{18,}|(?:AKIA|ASIA)[A-Z0-9]{16}|Bearer [a-zA-Z0-9._-]{18,})|BEGIN (?:[A-Z]+ )?PRIVATE KEY/;
export const containsCredential = text => credentials.test(text);
export const keyHint = 'Parece una clave API. Pégala solo en el campo de clave.';

/** The effort with which this exact model thinks before it answers, when it can. */
export const DEEP_TOKENS = 65536;
export const deepEffort = target => target?.nanFlash ? 'medium' : target?.official && target.efforts?.includes('high') ? 'high' : undefined;

function problem(field,message) {
  throw Object.assign(new Error(message), {field});
}

// Only the visible controls can choose a target. Nothing is taken from URL
// parameters, local storage, the model's answer or another editor session.
export function directTarget(address, name, page=globalThis.location, effort, consent, budget) {
  const raw=address.trim(), model=name.trim();
  if (resemblesSecret(raw)) problem('endpoint',keyHint);
  if (resemblesSecret(model)) problem('model',keyHint);
  const invalid='Indica la URL base o la ruta completa de Chat Completions.';
  if (!raw || raw.length>512 || !/^https?:\/\/[^/]/i.test(raw)) problem('endpoint',invalid);
  // Keep the address unambiguous in both the password label and the frame CSP.
  // Never accept credentials, query strings, escapes or path traversal.
  if (!/^[a-zA-Z0-9:./_~\[\]-]+$/.test(raw) || /\/\.{1,2}(?:\/|$)/.test(raw))
    problem('endpoint','Usa una URL sin credenciales, parámetros, fragmentos ni espacios.');
  let url;
  try { url=new URL(raw); }
  catch { problem('endpoint',invalid); }
  const local=loopback(url.hostname);
  if (local && !loopback(page?.hostname))
    problem('endpoint','Para conectar con un modelo de este equipo abre Retrovisor en localhost.');
  if (url.hostname==='[::1]')
    problem('endpoint','El campo aislado necesita localhost o 127.0.0.1 en lugar de [::1].');
  const lan=privateEndpoint(raw,page);
  if (url.protocol!=='https:' && !local && (!lan || lan!==consent))
    problem('endpoint','Usa HTTPS para enviar una clave a otro equipo.');
  const sameLoopback=local && loopback(page?.hostname) && url.protocol===page.protocol && url.port===page.port;
  if (sameLoopback || url.origin===page?.origin || (!local && url.hostname===page?.hostname))
    problem('endpoint','Usa el servidor de tu proveedor. No envíes credenciales al sitio de Retrovisor.');
  if (url.hostname.endsWith('.') || !/^[a-z0-9.-]+$/.test(url.hostname))
    problem('endpoint',invalid);
  let path=url.pathname.replace(/\/+$/,'');
  if (path.includes('//') || (/\/(?:messages|responses|generate|chat|models|completions)$/i.test(path) && !path.endsWith('/chat/completions')))
    problem('endpoint','Este panel usa la API compatible con OpenAI Chat Completions. Indica la base o termina en /chat/completions.');
  if (!path && (local || url.hostname==='api.openai.com' || url.origin==='https://api.nan.builders')) path='/v1';
  if (!path.endsWith('/chat/completions')) path+='/chat/completions';
  url.pathname=path;
  if (!/^[a-zA-Z0-9@_][a-zA-Z0-9_.:@+/-]{0,199}$/.test(model) || model.includes('//'))
    problem('model','Escribe el identificador de modelo que indica tu proveedor, sin espacios.');
  const official=url.origin==='https://api.deepseek.com';
  const openai=url.origin==='https://api.openai.com';
  const provider=official?'DeepSeek':openai?'OpenAI':url.host;
  const label=official && model===DEEPSEEK_MODEL ? 'DeepSeek Flash'
    : official && model==='deepseek-v4-pro' ? 'DeepSeek V4 Pro' : model;
  // NaN Flash defaults to high reasoning, which can consume the whole
  // completion before the model writes a single byte of the scene.
  const nanFlash=url.href===NAN_ENDPOINT && model===NAN_MODEL;
  const nativeThinking=official && [DEEPSEEK_MODEL,'deepseek-v4-pro','deepseek-v4.1-flash'].includes(model);
  const localModel=local || Boolean(lan);
  const muse=localModel && model===MUSE_MODEL;
  const mistral=localModel && model===MISTRAL_MODEL;
  const efforts=nanFlash?modes.nan:nativeThinking?modes.native:muse?modes.muse:mistral?modes.mistral:modes.other;
  const reasoning=efforts.includes(effort)?effort:nanFlash?'none':efforts.length?'low':null;
  const maxTokens=outputLimits.includes(budget) && (budget<=8192 || efforts.length || localModel) ? budget : 8192;
  return Object.freeze({endpoint:lan??url.href,model,host:url.host,provider,label,official,openai,local,nanFlash,
    reasoning,efforts,maxTokens,...(lan?{lan:true}:{}),...(muse?{muse:true}:{}),...(mistral?{mistral:true}:{})});
}
