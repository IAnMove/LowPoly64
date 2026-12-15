import { randomBytes } from 'node:crypto';
import { mkdtemp, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { MAX_SET_REJECTIONS, FLASH_MODEL, flashExecutable, launchFlash } from './opencode-flash.js';
import { CompanionError } from './session-registry.js';
import { objectIntent } from './object-profile.js';
import { retroTools } from '../../src/modules/agent/tool-catalog.js';

const fail = (code, message) => new CompanionError(code, message);
const edits = new Set(['commit_object', 'add_terrain', 'update_object_transform', 'update_object_appearance',
  'polish_scene', 'set_lighting', 'set_camera', 'undo', 'redo']);

const count = n => Number.isSafeInteger(n) && n >= 0 ? n : undefined;
const add = (a, b) => Math.min(Number.MAX_SAFE_INTEGER, a + b);

function stepTokens(tokens) {
  if (!tokens) return;
  const parts = {
    input: count(tokens.input), output: count(tokens.output), reasoning: count(tokens.reasoning),
    cacheRead: count(tokens.cache?.read), cacheWrite: count(tokens.cache?.write),
  };
  const values = Object.values(parts).filter(n => n !== undefined);
  const total = count(tokens.total);
  if (total === undefined && !values.length) return;
  // Providers differ in whether cached and reasoning tokens are included.
  return { ...parts, total: total ?? values.reduce(add, 0) };
}

function duplicate(seen, id) {
  if (typeof id !== 'string' || !id) return false;
  if (seen.has(id)) return true;
  seen.add(id);
  return false;
}

export function createFlashScenes(registry, launch = launchFlash) {
  const tickets = new Map();
  const running = new Map();
  const status = () => ({ model: FLASH_MODEL, installed: Boolean(flashExecutable()), psx: true, retro: true, object: true });
  async function generate({ sessionId, prompt, mode, generationId }, url, signal, notify) {
    if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 4000 || prompt.includes('\0')
        || !['new', 'edit', 'psx', 'actor', 'set', 'object'].includes(mode) || typeof sessionId !== 'string' || !sessionId
        || typeof generationId !== 'string' || !/^[a-zA-Z0-9_-]{8,64}$/.test(generationId))
      throw fail('INVALID_SCENE_REQUEST', 'Indica la escena y la pestaña del editor.');
    const session = registry.select(sessionId);
    if (running.has(sessionId)) throw fail('SCENE_BUSY', 'Ya hay una generación en esta pestaña.');
    if (launch === launchFlash && !flashExecutable()) throw fail('FLASH_UNAVAILABLE', 'Instala OpenCode e inicia sesión en OpenCode Go para usar DeepSeek Flash.');
    const token = randomBytes(32).toString('base64url');
    const retro = retroTools.get(mode);
    const profile = retro || mode === 'psx' || mode === 'object' ? mode : 'scene';
    const cancel = new AbortController();
    const timeout = setTimeout(() => cancel.abort('timeout'), 30 * 60 * 1000);
    const stop = () => cancel.abort('stopped');
    const disconnect = () => cancel.abort('disconnect');
    let child, cwd, changes = 0, calls = 0, created = 0;
    let message = '', cliError = false, exhausted = false, lines, rejections = 0;
    const steps = new Set(), tools = new Set();
    const usage = { input: 0, output: 0, reasoning: 0, cacheRead: 0, cacheWrite: 0, total: 0, tools: 0 };
    let hasUsage = false, streetPlan, retroPlan, objectPlan, composing = false, pendingPreview;
    const stopChild = () => { tickets.delete(token); child?.kill(); };
    running.set(sessionId, cancel);
    signal.addEventListener('abort', stop, { once: true });
    session.socket.once('close', disconnect);
    cancel.signal.addEventListener('abort', stopChild, { once: true });
    const check = () => {
      if (cancel.signal.reason === 'invalid-plan')
        throw fail('FLASH_LIMIT','Se ha detenido Flash tras '+MAX_SET_REJECTIONS+' intentos de montaje rechazados. El editor conserva la escena anterior.');
      if (cancel.signal.reason === 'timeout') throw fail('FLASH_TIMEOUT', 'DeepSeek ha superado los 30 minutos.');
      if (cancel.signal.aborted || signal.aborted || running.get(sessionId) !== cancel || registry.sessions.get(sessionId) !== session)
        throw fail('FLASH_CANCELLED', 'Se ha detenido la generación.');
    };
    try {
      check();
      cwd = await mkdtemp(join(tmpdir(), 'retrovisor-scene-'));
      check();
      // One-use capability for this run. An old ticket can never fall back to the
      // most recently used editor, even if its tab is closed or replaced.
      const route = async (name, args) => {
        check();
        if (profile === 'object') {
          if (composing || objectPlan || created || !['preview_object','commit_object'].includes(name) ||
              (name === 'commit_object' && (!pendingPreview || args.preview_id !== pendingPreview)))
            throw fail('FLASH_LIMIT','Este taller solo puede insertar su propio borrador una vez.');
          composing = true;
        }
        if (retro && (retro.name !== name || composing || retroPlan))
          throw fail('FLASH_LIMIT','El plano ya está en el editor.');
        if (profile === 'psx' && name === 'set_lighting' && calls)
          throw fail('FLASH_LIMIT','El boceto ya se ha enviado.');
        if (++calls > 180) throw fail('FLASH_LIMIT', 'Se alcanzó el límite de operaciones.');
        if (retro) composing = true;
        const result = await registry.routeCommand(name, args, sessionId, generationId)
          .finally(()=>{ composing = false; });
        check();
        if (profile === 'object' && name === 'preview_object') pendingPreview = result.ok ? result.data.previewId : null;
        if (result.ok && retro) {
          retroPlan = {command:name, args};
          changes++;
          created += result.data?.objects ?? 1;
        }
        if (result.ok && edits.has(name)) changes++;
        if (result.ok && (name === 'commit_object' || name === 'add_terrain')) created++;
        if (name !== 'preview_object') notify({
          type: 'step', command: name, ok: result.ok, created,
          name: typeof result.data?.name === 'string' ? result.data.name.slice(0, 80) : undefined,
          issues: result.data?.issueCount, visible: result.data?.visible,
        });
        return result;
      };
      // Only a successful, validated MCP plan can enable local variations.
      // Provider text and CLI tool logs are never treated as scene data.
      if (profile === 'set') route.onSetReview = ({request,issues}) => {
        check();
        notify({type:'step',command:'review_view',ok:!request,created,issues});
      };
      if (profile === 'psx') route.onStreetPlan = plan => { check(); streetPlan = plan; };
      if (profile === 'object') {
        route.objectIntent=objectIntent(prompt);
        route.onObjectPlan = (plan) => { check(); if (created) objectPlan = plan; };
        route.onObjectDraft = (details) => {
          check();
          notify({type:'step', command:'draft_object', ok:!details.error, created,
            issues:details.error ? 1 : details.warnings?.length ?? 0});
        };
      }
      tickets.set(token,{profile,route});
      const intent = mode === 'new'
        ? 'Crea desde cero una escena 3D completa y editable en este editor vacío.'
        : 'Modifica la escena abierta en esta pestaña. Conserva lo que no se ha pedido cambiar.';
      const endpoint = new URL(url);
      endpoint.searchParams.set('profile', profile);
      child = launch({ cwd, token, url:endpoint.href, prompt: profile === 'object' ? prompt.trim() : retro
        ? 'Usa '+retro.name+' una vez y responde en una frase.\n'+prompt
        : mode === 'psx'
        ? 'Llama una vez a compose_psx y responde en una frase.\n' + prompt
        : 'Conéctate a Retrovisor por MCP. ' + intent
          + ' Revisa el resultado y corrige los fallos antes de terminar. Encargo del usuario:\n' + prompt.trim() });
      notify({ type: 'started', model: FLASH_MODEL });
      child.stderr.resume();
      const done = new Promise((resolve, reject) => {
        child.once('error', () => reject(fail('FLASH_START', 'No se pudo iniciar OpenCode. Comprueba la instalación.')));
        child.once('close', resolve);
      });
      lines = createInterface({ input: child.stdout });
      lines.on('line', line => {
        let event;
        try { event = JSON.parse(line); } catch { return; }
        if (!event) return;
        const part = event.part;
        // A single MCP call can expand into many editor commands.
        if (event.type === 'tool_use' && typeof part?.tool === 'string' && part.tool.startsWith('retrovisor_')
            && (!part.state?.status || ['completed', 'error'].includes(part.state.status))
            && !duplicate(tools, part.callID || part.id || event.id)) {
          usage.tools = add(usage.tools, 1);
          if (profile === 'set' && part.tool === 'retrovisor_compose_set' &&
              part.state?.status === 'error' && !retroPlan && ++rejections >= MAX_SET_REJECTIONS)
            cancel.abort('invalid-plan');
        }
        if (event.type === 'step_finish') {
          exhausted = part?.reason === 'length';
          const tokens = stepTokens(part?.tokens);
          if (!tokens || duplicate(steps, part.id || event.id || part.messageID)) return;
          for (const [key, value] of Object.entries(tokens)) usage[key] = add(usage[key], value ?? 0);
          hasUsage = true;
          notify({ type: 'usage', usage: { ...usage } });
        }
        if (event.type === 'error') cliError = true;
        if (event.type === 'text' && typeof event.part?.text === 'string') {
          message = event.part.text.replaceAll(token, '[…]').replace(/Bearer [\w.-]+/gi, '[…]').trim().slice(0, 1600);
        }
      });
      const code = await done;
      check();
      if (cliError || code !== 0)
        throw fail('FLASH_PROVIDER', 'OpenCode no pudo completar la petición. Comprueba la sesión de OpenCode Go, la conexión y la cuota de Flash.');
      if (exhausted && !changes)
        throw fail('FLASH_RESPONSE_LIMIT', 'DeepSeek agotó el límite de respuesta sin aplicar cambios. Prueba primero con el protagonista y añade el entorno en otro paso.');
      if (!changes || (mode !== 'edit' && !created))
        throw fail('FLASH_NO_CHANGES', 'DeepSeek terminó sin crear ni modificar la escena. Prueba con un encargo más concreto.');
      notify({ type: 'completed', created, changes, message, ...(hasUsage && { usage: { ...usage } }),
        ...(streetPlan && { streetPlan }), ...(retroPlan && {retroPlan}), ...(objectPlan && {objectPlan}) });
    } finally {
      clearTimeout(timeout);
      tickets.delete(token);
      running.delete(sessionId);
      signal.removeEventListener('abort', stop);
      session.socket.off('close', disconnect);
      cancel.signal.removeEventListener('abort', stopChild);
      lines?.close();
      if (cwd) await rmdir(cwd).catch(() => {});
    }
  }
  return {
    status, generate,
    resolve(token, profile='scene') {
      const ticket = tickets.get(token);
      if (ticket?.profile === profile) return ticket.route;
    },
    close: () => { for (const controller of running.values()) controller.abort('closed'); },
  };
}
