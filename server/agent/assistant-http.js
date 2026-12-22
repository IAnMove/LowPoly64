
import { getProviderStatus, probeProvider, requestObjectPlan } from './provider-client.js';
import { runAssistantTurn } from './assistant-runner.js';
import { companionErrorBody, readJsonBody, sendJson } from './http-utils.js';
import { bearerToken, isAllowedOrigin } from './config.js';

function assistantCors(origin) {
  return {
    'access-control-allow-origin': origin,
    vary: 'origin',
  };
}

function writeEvent(response, event) {
  response.write(JSON.stringify(event) + '\n');
}

function boundedProbeInput(body) {
  const provider = typeof body?.provider === 'string' ? body.provider.trim() : '';
  const model = typeof body?.model === 'string' ? body.model.trim().slice(0, 300) : null;
  const checks = Array.isArray(body?.checks)
    ? body.checks.filter((check) => typeof check === 'string').slice(0, 10)
    : undefined;
  const timeoutMs = Number(body?.timeoutMs);
  return {
    provider: provider || 'openai',
    model: model || null,
    baseUrl: body?.baseUrl,
    checks,
    timeoutMs: Number.isFinite(timeoutMs) ? timeoutMs : undefined,
  };
}

export function createAssistantHttpHandler({ config, registry, approvals, flash, isPairedBrowser }) {
  return async function handleAssistant(request, response, url) {
    const origin = request.headers.origin;
    if (!isAllowedOrigin(config, origin)) {
      sendJson(response, 403, { error: 'Origin is not allowed.' });
      return true;
    }
    // These routes can spend the provider keys of this computer.
    if (!isPairedBrowser(bearerToken(request))) {
      sendJson(response, 401, {
        error: { code: 'PAIRING_REQUIRED', message: 'Vincula este navegador con el código que aparece en la terminal. / Pair this browser with the code shown in the terminal.' },
      }, assistantCors(origin));
      return true;
    }

    if (request.method === 'GET' && url.pathname === '/assistant/status') {
      sendJson(response, 200, {
        ok: true,
        connectedEditors: registry.sessions.size,
        providers: getProviderStatus(),
        flash: flash?.status(),
        instructions: 'Para Ollama indica la IP, pulsa MODELOS y elige uno. Usa Crear objeto 3D para diseñar o COMPROBAR para habilitar el chat. Para OpenAI o xAI configura OPENAI_API_KEY o XAI_API_KEY en el servidor.',
      }, assistantCors(origin));
      return true;
    }

    if (request.method === 'POST' && url.pathname === '/assistant/scene') {
      const abort = new AbortController();
      response.once('close', () => { if (!response.writableEnded) abort.abort(); });
      try {
        const body = await readJsonBody(request, 24_000);
        const host = config.host === '::1' ? '[::1]' : config.host;
        const mcp = 'http://' + host + ':' + request.socket.localPort + '/mcp?profile=scene';
        response.writeHead(200, {
          'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', ...assistantCors(origin),
        });
        response.flushHeaders();
        await flash.generate(body, mcp, abort.signal, event => {
          if (!response.destroyed) writeEvent(response, event);
        });
      } catch (error) {
        const message = error?.code?.startsWith('FLASH_') || error?.code === 'SCENE_BUSY'
          ? error.message : 'No se pudo iniciar la generación en esta pestaña. Vuelve a conectar el editor.';
        if (!response.headersSent) sendJson(response, 400, { error: { message } }, assistantCors(origin));
        else if (!response.destroyed) writeEvent(response, { type: 'error', message });
      } finally { if (!response.writableEnded) response.end(); }
      return true;
    }

    if (request.method === 'POST' && url.pathname === '/assistant/design') {
      const abort = new AbortController();
      response.once('close', () => { if (!response.writableEnded) abort.abort(); });
      try {
        const body = await readJsonBody(request, 24_000);
        const result = await requestObjectPlan(body, abort.signal);
        if (!response.destroyed) sendJson(response, 200, result, assistantCors(origin));
      } catch (error) {
        const status = error?.code === 'PAYLOAD_TOO_LARGE' ? 413
          : error instanceof SyntaxError || error?.code?.startsWith('INVALID_') ? 400 : 502;
        if (!response.destroyed) sendJson(response, status, companionErrorBody(error), assistantCors(origin));
      }
      return true;
    }

    if (request.method === 'POST' && url.pathname === '/assistant/probe') {
      const body = await readJsonBody(request, 50_000);
      const probeInput = boundedProbeInput(body);
      const abortController = new AbortController();
      request.once('aborted', () => abortController.abort());
      response.once('close', () => {
        if (!response.writableEnded) abortController.abort();
      });
      try {
        const result = await probeProvider(probeInput.provider, probeInput.model, {
          baseUrl: probeInput.baseUrl,
          checks: probeInput.checks,
          timeoutMs: probeInput.timeoutMs,
          signal: abortController.signal,
        });
        if (!response.destroyed) sendJson(response, 200, result, assistantCors(origin));
      } catch (error) {
        const status = error?.code === 'PROVIDER_NOT_SUPPORTED'
          || error?.code === 'INVALID_PROVIDER_URL'
          || error?.code === 'PROVIDER_NOT_CONFIGURED'
          || error?.code === 'PROVIDER_MODEL_REQUIRED'
          ? 400
          : 503;
        if (!response.destroyed) sendJson(response, status, companionErrorBody(error), assistantCors(origin));
      }
      return true;
    }

    if (request.method === 'POST' && url.pathname.startsWith('/assistant/approvals/')) {
      const id = decodeURIComponent(url.pathname.slice('/assistant/approvals/'.length));
      try {
        const body = await readJsonBody(request, 10_000);
        const result = approvals.resolve(id, body.approved === true);
        sendJson(response, 200, { ok: true, ...result }, assistantCors(origin));
      } catch (error) {
        sendJson(response, 404, companionErrorBody(error), assistantCors(origin));
      }
      return true;
    }

    if (request.method === 'POST' && url.pathname === '/assistant/chat') {
      const body = await readJsonBody(request);
      const abortController = new AbortController();
      request.once('aborted', () => abortController.abort());
      response.once('close', () => {
        if (!response.writableEnded) abortController.abort();
      });
      response.writeHead(200, {
        'content-type': 'application/x-ndjson; charset=utf-8',
        'cache-control': 'no-store',
        connection: 'keep-alive',
        ...assistantCors(origin),
      });
      try {
        const events = runAssistantTurn({
          provider: body.provider || 'openai',
          baseUrl: body.baseUrl,
          model: body.model || null,
          messages: body.messages,
          approvals,
          signal: abortController.signal,
          callCommand: (name, args, options) => registry.routeCommand(name, args, body.sessionId || null, undefined, options),
        });
        for await (const event of events) writeEvent(response, event);
      } catch (error) {
        writeEvent(response, { type: 'error', ...companionErrorBody(error).error });
      } finally {
        response.end();
      }
      return true;
    }
    return false;
  };
}
