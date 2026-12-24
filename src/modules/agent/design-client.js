import { localAgentEnabled } from './agent-origin.js';
import { askForPairing, companionConfig, companionHeaders } from './companion-link.js';
import { normalizeOllamaEndpoint } from './ollama-endpoint.js';
import { constrainCast, finishCastPlan } from '../character-studio/cast/planner.js';
import { askModel, modelName, modelReady } from '../ask/model.js';

const storageKey = 'retrovisor.agent.ollama.v1';
export function savedOllama() {
  if (!localAgentEnabled()) return null;
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    return typeof saved?.model === 'string' && saved.model.trim() ? saved : null;
  } catch {
    return null;
  }
}
/** The model that the studios ask: the one of the shared settings or, without it, Ollama through the companion. */
export const studioModel = () => modelReady() ? { shared: true, model: modelName() } : savedOllama();

// The companion makes Ollama follow the schema. Here the model has to read it.
async function requestCast(brief, signal) {
  const character = constrainCast(brief), { instructions, schema, fixed } = character;
  const { value, usage } = await askModel({
    instructions: instructions + '\nReply with one JSON object that follows this JSON Schema, with every required key and no other: ' + JSON.stringify(schema),
    brief,
  }, { signal, short: true });
  return { kind: 'cast', plan: finishCastPlan(value, character), choices: value, fixed: Object.keys(fixed), outputTokens: usage?.output };
}

export async function requestStudioDesign(connection, brief, signal, kind = 'object') {
  if (connection.shared) return requestCast(brief, signal);
  if (!localAgentEnabled()) throw Error('Ollama necesita la edición local de Retrovisor.');
  const { assistantUrl, paired } = await companionConfig({ signal });
  if (paired === false && !await askForPairing())
    throw Error('Vincula este navegador para usar el modelo local. / Pair this browser to use the local model.');
  const settings = { model: connection.model };
  if (connection.baseUrl) settings.baseUrl = normalizeOllamaEndpoint(connection.baseUrl);
  const response = await fetch(assistantUrl + '/design', {
    method: 'POST',
    signal,
    headers: companionHeaders({ 'content-type': 'application/json' }),
    body: JSON.stringify({ ...settings, brief, ...(kind === 'cast' ? { kind } : {}) }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || 'Ollama');
  if (kind === 'cast' && data.kind !== 'cast')
    throw new Error('Reinicia npm run agent:dev para activar Reparto / Restart npm run agent:dev.');
  if (!signal.aborted)
    try {
      localStorage.setItem(storageKey, JSON.stringify(settings));
    } catch {
      /* Optional storage. */
    }
  return data;
}
