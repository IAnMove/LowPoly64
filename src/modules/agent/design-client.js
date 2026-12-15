import { localAgentEnabled } from './agent-origin.js';
import { normalizeOllamaEndpoint } from './ollama-endpoint.js';

const storageKey = 'retrovisor.agent.ollama.v1';
const configUrl = import.meta.env.VITE_RETROVISOR_AGENT_URL || 'http://127.0.0.1:47831/agent/config';
export function savedOllama() {
  if (!localAgentEnabled()) return null;
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    return typeof saved?.model === 'string' && saved.model.trim() ? saved : null;
  } catch {
    return null;
  }
}
export async function requestStudioDesign(connection, brief, signal, kind = 'object') {
  if (!localAgentEnabled()) throw Error('Ollama necesita la edición local de Retrovisor.');
  const { assistantUrl } = await (await fetch(configUrl, { signal, cache: 'no-store' })).json();
  const settings = { model: connection.model };
  if (connection.baseUrl) settings.baseUrl = normalizeOllamaEndpoint(connection.baseUrl);
  const response = await fetch(assistantUrl + '/design', {
    method: 'POST',
    signal,
    headers: { 'content-type': 'application/json' },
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
