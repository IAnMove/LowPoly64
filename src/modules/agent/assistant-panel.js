
import { normalizeOllamaEndpoint } from './ollama-endpoint.js';
import { localAgentEnabled } from './agent-origin.js';
import { CONFIG_URL, askForPairing, companionConfig, companionHeaders } from './companion-link.js';
import { mountFlashWorkspace } from './flash-workspace.js';
import { inEnglish } from '../shared/english.js';

const OLLAMA_SETTINGS = 'retrovisor.agent.ollama.v1';

function element(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function injectStyles() {
  if (document.getElementById('retrovisor-agent-styles')) return;
  const style = document.createElement('style');
  style.id = 'retrovisor-agent-styles';
  style.textContent = [
    '.rv-agent-generators:not([hidden]){display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:10px 12px 0}.rv-agent-generators button.rv-agent-create,.rv-agent-cast{padding:10px 4px;margin:0;font:700 13px system-ui;cursor:pointer}.rv-agent-cast{background:#ffda54;color:#201c24;border:1px solid #ffeb9e}.rv-agent-cast:hover{background:#ffe893}',
    'body>.rv-agent-launcher{position:fixed;right:16px;bottom:16px;z-index:70;border:2px solid #ffcc00;background:#18181b;color:#ffcc00;padding:9px 13px;font:700 12px monospace;box-shadow:4px 4px 0 #000}',
    '.rv-agent-panel{position:fixed;right:16px;bottom:62px;z-index:70;width:min(430px,calc(100vw - 32px));height:min(680px,calc(100vh - 90px));display:flex;flex-direction:column;background:#18181b;border:2px solid #ffcc00;color:#e4e4e7;box-shadow:8px 8px 0 rgba(0,0,0,.65);font:12px/1.45 monospace}',
    '.rv-agent-hidden{display:none!important}.rv-agent-header,.rv-agent-config,.rv-agent-actions{display:flex;align-items:center;gap:7px;padding:8px;border-bottom:1px solid #3f3f46}',
    '.rv-agent-create{margin:10px 10px 0;padding:9px;border:1px solid #9de8d2;background:#9de8d2;color:#10191e;font:bold 13px monospace;cursor:pointer}.rv-agent-create:disabled{opacity:.5}.rv-agent-create:hover{background:#c1fbe9}.rv-agent-create[hidden]{display:none}.rv-agent-panel{overflow:auto}',
    '.rv-agent-header strong{color:#ffcc00;flex:1}.rv-agent-status{font-size:10px;color:#a1a1aa}.rv-agent-config select,.rv-agent-config input,.rv-agent-input{min-width:0;background:#09090b;color:#f4f4f5;border:1px solid #52525b;padding:6px;font:12px monospace}',
    '.rv-agent-config{display:grid;grid-template-columns:minmax(0,1fr) 84px;gap:6px 8px;overflow:auto;max-height:52%}.rv-agent-config [hidden]{display:none!important}.rv-agent-config button{background:#3f3f46;color:#fff;border:0;padding:7px 8px;font:700 11px monospace;cursor:pointer}.rv-agent-capabilities{grid-column:1/-1;color:#d4d4d8;font-size:11px}',
    '.rv-agent-config label{font-weight:bold}.rv-agent-provider-row{grid-column:1/-1;display:flex;align-items:center;gap:12px}.rv-agent-provider{flex:1}.rv-agent-server{display:contents}.rv-agent-config button.rv-agent-reset{background:transparent;text-decoration:underline;color:#a1a1aa;padding:2px}.rv-agent-config button:disabled{opacity:.55;cursor:default}.rv-agent-note{grid-column:1/-1;color:#a1a1aa;font-size:11px;overflow-wrap:anywhere}.rv-agent-note[data-error=true]{color:#fca5a5}.rv-agent-config :focus-visible{outline:2px solid #ffcc00;outline-offset:1px}',
    '.rv-agent-messages{flex:1;min-height:0;overflow:auto;padding:9px;display:flex;flex-direction:column;gap:8px}.rv-agent-message{white-space:pre-wrap;word-break:break-word;padding:7px 8px;border-left:3px solid #52525b;background:#27272a}.rv-agent-user{border-color:#4488ff}.rv-agent-assistant{border-color:#ffcc00}',
    '.rv-agent-tool{padding:6px 8px;background:#09090b;border:1px solid #3f3f46;color:#a1a1aa}.rv-agent-tool b{color:#67e8f9}.rv-agent-error{border-color:#ef4444;color:#fecaca}.rv-agent-approval{padding:8px;border:2px solid #ef4444;background:#2b1010}.rv-agent-approval strong{display:block;color:#fca5a5;margin-bottom:5px}',
    '.rv-agent-approval button,.rv-agent-actions button,.rv-agent-header button{background:#3f3f46;color:#fff;border:0;padding:6px 9px;font:700 11px monospace;cursor:pointer}.rv-agent-approval .approve{background:#b91c1c}',
    '.rv-agent-actions{border-top:1px solid #3f3f46;border-bottom:0;align-items:flex-end}.rv-agent-input{flex:1;resize:none;min-height:52px}.rv-agent-send{background:#ffcc00!important;color:#000!important}.rv-agent-artifact{padding:7px 8px;background:#0f172a;border:1px solid #2563eb}.rv-agent-artifact a{color:#93c5fd}.rv-agent-artifact img{display:block;max-width:100%;max-height:160px;margin-top:5px}',
    '.rv-agent-panel{font:13px/1.48 system-ui,sans-serif;background:#15171e;color:#f5f6fa}.rv-agent-header{padding:10px 12px;background:#1e2029;gap:10px}.rv-agent-header strong{font-size:14px;letter-spacing:.4px}.rv-agent-header button{background:#333641;padding:6px 9px}.rv-agent-header .rv-agent-status{font:10px monospace}.rv-agent-header .rv-agent-close{font:18px/1 system-ui;padding:4px 8px}',
    '.rv-agent-config{padding:12px;gap:8px;grid-template-columns:minmax(0,1fr) 96px;background:#1e2029}.rv-agent-config label{font-size:12px}.rv-agent-config button{font:600 11px system-ui}.rv-agent-config input,.rv-agent-config select{font:13px system-ui;padding:7px 8px;border-color:#424655;background:#111319}.rv-agent-config button.rv-agent-reset{font-size:12px}.rv-agent-note,.rv-agent-capabilities{font-size:12px;color:#c2c6d2}.rv-agent-capabilities{font-family:monospace}.rv-agent-create{margin:12px 12px 0;padding:11px;font:700 14px system-ui}',
    '.rv-agent-messages{padding:12px;gap:10px}.rv-agent-assistant:empty:before{content:"Generando…";color:#c2c6d2}html[lang=en] .rv-agent-assistant:empty:before{content:"Working…"}.rv-agent-user{align-self:flex-end;max-width:92%;background:#252f47}.rv-agent-tool{font-size:12px}.rv-agent-log summary{cursor:pointer;font-size:12px;color:#c2c6d2}.rv-agent-log .rv-agent-tool{font-family:monospace;font-size:11px}.rv-agent-input{font:14px/1.4 system-ui;background:#101117;padding:10px;min-height:66px}.rv-agent-actions{display:grid;grid-template-columns:auto 1fr auto;padding:12px}.rv-agent-input{grid-column:1/-1;width:100%;box-sizing:border-box}.rv-agent-actions button{font:600 12px system-ui;padding:8px 14px}.rv-agent-actions button:disabled{opacity:.45}.rv-agent-actions button:nth-child(3){justify-self:start}.rv-agent-intro{padding:8px 4px;color:#b8bfce;line-height:1.6}.rv-agent-intro b{display:block;color:#f4f4f5;font-size:14px;margin-bottom:4px}.rv-agent-intro button{background:#242732;color:#e9eefb;text-align:left;padding:7px 10px;font:13px system-ui;border:1px solid #404452;margin:8px 6px 0 0;cursor:pointer}.rv-agent-intro button:hover{border-color:#ffcc00}.rv-agent-panel button:focus-visible{outline:2px solid #ffcc00;outline-offset:1px}',
  ].join('');
  document.head.appendChild(style);
}

function capabilityMark(value) {
  return value === true ? '✓' : value === false ? '✗' : '?';
}

function capabilityText(capabilities) {
  const value = capabilities || {};
  return 'tools ' + capabilityMark(value.tools)
    + ' · visión ' + capabilityMark(value.vision)
    + ' · JSON ' + capabilityMark(value.structuredJson);
}

function errorMessage(body, fallback) {
  return body?.error?.message || body?.message || fallback;
}

export function initAssistantPanel(options = {}) {
  if (!localAgentEnabled()) {
    const host = document.getElementById('ai-workspace');
    if (host) mountFlashWorkspace(host, null, { webOnly:true });
    return;
  }
  injectStyles();
  const history = [];
  let objectContext = '';
  let assistantBase = null;
  let controller = null;
  let probeController = null;
  let providerStatus = null;
  let checked = null;
  let conversationServer = null;
  let initialized = false;

  const launcher = element('button', 'rv-agent-launcher', 'AGENT');
  const panel = element('section', 'rv-agent-panel rv-agent-hidden');
  panel.setAttribute('aria-label', 'Asistente de Retrovisor');

  const header = element('div', 'rv-agent-header');
  header.append(element('strong', '', 'Asistente 3D'));
  const status = element('span', 'rv-agent-status', 'DESCONECTADO');
  const settings = element('button', '', 'Conexión');
  settings.setAttribute('aria-expanded', 'true');
  const close = element('button', 'rv-agent-close', '×');
  close.setAttribute('aria-label', 'Cerrar asistente');
  header.append(status, settings, close);

  const config = element('div', 'rv-agent-config');
  const expandSettings = expanded => {
    config.classList.toggle('rv-agent-hidden', !expanded);
    settings.setAttribute('aria-expanded', String(expanded));
  };
  settings.onclick = () => expandSettings(config.classList.contains('rv-agent-hidden'));
  const providerRow = element('label', 'rv-agent-provider-row', 'Proveedor');
  const provider = element('select', 'rv-agent-provider');
  providerRow.append(provider);
  provider.append(
    new Option('OpenAI', 'openai'),
    new Option('xAI / Grok', 'xai'),
    new Option('Ollama · local', 'ollama'),
    new Option('LM Studio · local', 'lmstudio'),
  );
  const model = element('input');
  model.placeholder = 'Nombre del modelo';
  model.setAttribute('aria-label', 'Modelo');
  model.maxLength = 300;
  const picker = element('select', 'rv-agent-picker');
  picker.setAttribute('aria-label', 'Modelos instalados');
  picker.hidden = true;
  const server = element('div', 'rv-agent-server');
  server.hidden = true;
  const label = element('label', '', 'IP o URL de Ollama');
  const address = element('input', 'rv-agent-address');
  address.id = label.htmlFor = 'rv-agent-ollama-address';
  address.maxLength = 256;
  address.spellcheck = false;
  address.autocomplete = 'off';
  const reset = element('button', 'rv-agent-reset', 'Restablecer');
  reset.title = 'Olvidar la conexión guardada y usar la dirección predeterminada';
  const list = element('button', '', 'MODELOS');
  list.title = 'Consultar los modelos instalados en este servidor de Ollama';
  const note = element('div', 'rv-agent-note');
  note.setAttribute('role', 'status');
  server.append(label, reset, address, list);
  const probe = element('button', '', 'COMPROBAR');
  probe.title = 'Prueba conexión, herramientas, JSON Schema y visión con este modelo.';
  const capabilities = element('span', 'rv-agent-capabilities', capabilityText(null));
  capabilities.hidden = true;
  config.append(providerRow, server, model, picker, probe, capabilities, note);

  const create = element('button', 'rv-agent-create', 'Crear objeto 3D');
  const cast = element('button', 'rv-agent-cast', 'Crear personaje');
  cast.title = 'Reparto retro · usa el modelo seleccionado con recetas cortas.';
  const generators = element('div', 'rv-agent-generators');
  generators.append(create, cast);
  create.hidden = true;
  create.title = 'Abre el estudio con el modelo elegido. No requiere herramientas ni visión.';
  const messages = element('div', 'rv-agent-messages');
  const intro = element('div', 'rv-agent-intro');
  messages.append(intro);
  const actions = element('div', 'rv-agent-actions');
  const input = element('textarea', 'rv-agent-input');
  input.placeholder = 'Pide un cambio en la escena…';
  input.setAttribute('aria-label', 'Mensaje para el asistente');
  const stop = element('button', '', 'PARAR');
  stop.disabled = true;
  const clear = element('button', '', 'LIMPIAR');
  const send = element('button', 'rv-agent-send', 'ENVIAR');
  actions.append(input, stop, clear, send);
  panel.append(header, config, generators, messages, actions);
  const host = document.getElementById('ai-workspace');
  const dock = host && mountFlashWorkspace(host, panel, {
    connect: (ask) => connect(ask), chatBusy: () => Boolean(controller || probeController),
  });
  if (!dock) document.body.append(panel, launcher);
  const closePanel = () => {
    if (dock) void window.openSceneWorkspace();
    else panel.classList.add('rv-agent-hidden');
  };
  const showIntro = () => {
    const local = provider.value === 'ollama';
    intro.replaceChildren(element('b', '', 'Chat con la escena'));
    intro.append(local
      ? 'Para cambiar la escena por chat, pulsa COMPROBAR. Para crear objetos o personajes basta con elegir el modelo.'
      : 'Describe qué quieres cambiar o empieza con una de estas preguntas.');
    intro.append(element('div'));
    for (const prompt of ['¿Qué hay en la escena?', 'Revisa la escena y corrige el contacto con el suelo y la luz. Conserva el encuadre.', 'Revisa la selección antes de exportar.']) {
      const example = element('button', '', prompt);
      example.onclick = () => { input.value = inEnglish(prompt); input.focus(); };
      intro.append(example);
    }
  };
  let log;
  function logOperation(name, description, running) {
    if (!log) {
      log = element('details', 'rv-agent-log');
      log.append(element('summary'));
      messages.append(log);
    }
    log.firstChild.textContent = running ? 'Ejecutando · ' + name : 'Ver operaciones del editor';
    const item = element('div', 'rv-agent-tool');
    item.append(element('b', '', name), document.createTextNode(' — ' + description));
    log.append(item);
    messages.scrollTop = messages.scrollHeight;
  }

  const addMessage = (role, text = '') => {
    const node = element('div', 'rv-agent-message rv-agent-' + role, text);
    messages.appendChild(node);
    messages.scrollTop = messages.scrollHeight;
    return node;
  };

  const addTool = (name, stateText) => {
    const node = element('div', 'rv-agent-tool');
    const title = element('b', '', name);
    node.append(title, document.createTextNode(' — ' + stateText));
    messages.appendChild(node);
    messages.scrollTop = messages.scrollHeight;
    return node;
  };

  const addArtifact = (event) => {
    const artifact = event.artifact || event.data || {};
    const node = element('div', 'rv-agent-artifact');
    const label = artifact.name || artifact.filename || event.name || 'artefacto';
    node.append(element('strong', '', label));
    let rawUrl = artifact.url || artifact.downloadUrl || artifact.href || null;
    if (!rawUrl && artifact.data !== undefined && artifact.mimeType) {
      if (artifact.encoding === 'base64') rawUrl = 'data:' + artifact.mimeType + ';base64,' + artifact.data;
      else {
        const textData = artifact.encoding === 'json' && typeof artifact.data !== 'string'
          ? JSON.stringify(artifact.data)
          : String(artifact.data);
        rawUrl = 'data:' + artifact.mimeType + ';charset=utf-8,' + encodeURIComponent(textData);
      }
    }
    if (rawUrl) {
      const link = element('a', '', 'Descargar / abrir');
      link.href = rawUrl;
      if (artifact.filename || artifact.name) link.download = artifact.filename || artifact.name;
      link.target = '_blank';
      link.rel = 'noopener';
      node.append(document.createTextNode(' '), link);
      if (String(artifact.mimeType || '').startsWith('image/') || String(rawUrl).startsWith('data:image/')) {
        const image = element('img');
        image.src = rawUrl;
        image.alt = label;
        node.append(image);
      }
    } else if (artifact.summary || event.summary) {
      node.append(element('div', '', artifact.summary || event.summary));
    }
    messages.appendChild(node);
    messages.scrollTop = messages.scrollHeight;
  };

  const showNote = (text, error = false) => {
    note.textContent = text;
    note.dataset.error = String(error);
  };
  const manualModel = () => {
    picker.hidden = true;
    picker.replaceChildren();
    model.hidden = false;
  };
  const showModels = (names) => {
    if (!names?.length) return;
    picker.replaceChildren(...names.map(name => new Option(name, name)), new Option('Escribir otro modelo…', ''));
    if (!names.includes(model.value)) model.value = names[0];
    picker.value = model.value;
    picker.hidden = false;
    model.hidden = true;
  };
  const defaultHint = 'Escribe la IP y pulsa MODELOS. El puerto predeterminado es 11434.';
  let ollamaModel = '';
  try {
    const saved = JSON.parse(localStorage.getItem(OLLAMA_SETTINGS));
    if (typeof saved?.model === 'string' && saved.model) {
      if (saved.baseUrl) address.value = normalizeOllamaEndpoint(saved.baseUrl);
      ollamaModel = saved.model;
      provider.value = 'ollama';
    }
  } catch { /* Optional browser storage. */ }
  const selectProvider = () => {
    manualModel();
    checked = null;
    server.hidden = note.hidden = provider.value !== 'ollama';
    generators.hidden = create.hidden = server.hidden;
    address.placeholder = providerStatus?.ollama?.baseUrl || 'http://127.0.0.1:11434';
    model.value = (!server.hidden && (ollamaModel || address.value))
      ? ollamaModel : providerStatus?.[provider.value]?.defaultModel || '';
    showNote(defaultHint);
    showIntro();
  };
  const endpointOptions = () => {
    if (provider.value !== 'ollama' || !address.value.trim()) return {};
    return { baseUrl: normalizeOllamaEndpoint(address.value) };
  };
  const setBusy = () => {
    const busy = Boolean(probeController || controller);
    for (const control of [address, list, reset, provider, model, picker, send, create, cast]) control.disabled = busy;
    probe.disabled = Boolean(controller);
    stop.disabled = !controller;
  };

  const renderCapabilities = (shown) => {
    capabilities.hidden = !shown;
    capabilities.textContent = capabilityText(shown);
    capabilities.title = shown
      ? '✓ confirmado por /assistant/probe'
      : 'Las capacidades se desconocen hasta comprobar el modelo.';
    if (shown?.vision === false) capabilities.title += ' Revisión visual manual pendiente: este modelo no confirmó visión.';
  };

  const invalidateCheck = () => {
    checked = null;
    renderCapabilities(null);
    status.textContent = 'SIN COMPROBAR';
    status.title = 'Pulsa COMPROBAR para probar la conexión y el modelo.';
    showNote(defaultHint);
  };

  // Ask for the code only after the user presses something that needs it.
  const connect = async (ask = false) => {
    try {
      const configUrl = options.configUrl || CONFIG_URL;
      const localConfig = await companionConfig({ configUrl });
      if (localConfig.paired === false && !(ask && await askForPairing(configUrl))) {
        assistantBase = null;
        dock?.setStatus(null, { unpaired: true });
        probe.disabled = false;
        status.textContent = 'SIN VINCULAR';
        status.title = 'Pulsa COMPROBAR y escribe el código que aparece en la terminal.';
        checked = null;
        renderCapabilities(null);
        return;
      }
      assistantBase = localConfig.assistantUrl;
      const statusResponse = await fetch(assistantBase + '/status', { cache: 'no-store', headers: companionHeaders() });
      if (!statusResponse.ok) throw new Error('estado del asistente no disponible');
      const body = await statusResponse.json();
      dock?.setStatus(assistantBase, body.flash);
      providerStatus = body.providers || {};
      const configured = Object.entries(providerStatus).filter(([, value]) => value.configured);
      if (!initialized) {
        initialized = true;
        if (!providerStatus[provider.value]?.configured && configured.length) provider.value = configured[0][0];
        selectProvider();
      }
      if (!checked && !probeController) {
        status.textContent = configured.length ? 'LISTO · ' + provider.value.toUpperCase() : 'SIN CREDENCIALES';
        status.title = body.instructions || 'Comprueba un proveedor para conocer sus capacidades.';
      }
      setBusy();
    } catch (error) {
      assistantBase = null;
      dock?.setStatus(null);
      probe.disabled = true;
      status.textContent = 'INICIA npm run agent:dev';
      status.title = error.message || 'El editor funciona sin el asistente. Inicia el compañero local para conectar agentes.';
      checked = null;
      renderCapabilities(null);
    }
  };

  const checkProvider = async (listOnly = false) => {
    if (controller) return;
    if (probeController) {
      probeController.abort();
      return;
    }
    if (!assistantBase) await connect(true);
    if (!assistantBase) return;
    let endpoint;
    try { endpoint = endpointOptions(); }
    catch (error) {
      showNote(error.message, true);
      address.focus();
      return;
    }
    const selectedProvider = provider.value;
    const selectedModel = model.value.trim() || null;
    const localController = new AbortController();
    probeController = localController;
    const timeoutMs = listOnly ? 10000 : 60000;
    const timer = setTimeout(() => localController.abort('timeout'), timeoutMs + 2000);
    setBusy();
    probe.textContent = 'CANCELAR';
    status.textContent = listOnly ? 'BUSCANDO MODELOS' : 'COMPROBANDO · ' + selectedProvider.toUpperCase();
    showNote(listOnly ? 'Consultando el servidor…' : 'Probando el modelo…');
    try {
      const response = await fetch(assistantBase + '/probe', {
        method: 'POST',
        headers: companionHeaders({ 'content-type': 'application/json' }),
        body: JSON.stringify({ provider: selectedProvider, model: selectedModel, timeoutMs, ...endpoint,
          ...(listOnly ? { checks: ['connection'] } : {}) }),
        signal: localController.signal,
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(errorMessage(body, 'La comprobación no pudo completarse.'));
      if (body.error) throw new Error(body.error.message);
      if (endpoint.baseUrl && body.endpoint !== endpoint.baseUrl) {
        throw new Error('El asistente no confirmó esta dirección. Reinicia npm run agent:dev.');
      }
      if (endpoint.baseUrl) address.value = endpoint.baseUrl;
      if (listOnly) {
        const names = body.checks?.connection?.models || [];
        invalidateCheck();
        manualModel();
        if (!names.length) {
          status.textContent = 'SIN MODELOS';
          showNote('Ollama responde, pero no hay modelos instalados.', true);
          return;
        }
        showModels(names);
        ollamaModel = model.value;
        status.textContent = 'CONECTADO · OLLAMA';
        showNote('Modelos disponibles · ' + names.length + '. Elige uno para crear un objeto. Para usar el chat, pulsa COMPROBAR.');
        return;
      }
      if (body.model && !model.value.trim()) model.value = body.model;
      checked = body.capabilities;
      renderCapabilities(body.capabilities);
      status.textContent = body.ok
        ? 'COMPROBADO · ' + selectedProvider.toUpperCase()
        : 'REVISAR · ' + selectedProvider.toUpperCase();
      const failedCheck = Object.values(body.checks || {}).find((check) => check?.ok === false);
      status.title = body.error?.message || (body.manualReviewRequired
        ? 'La visión no está confirmada. Revisión visual manual pendiente.'
        : (failedCheck?.message || body.checks?.connection?.message || 'La comprobación terminó con resultados detallados.'));
      if (body.manualReviewRequired) capabilities.title += ' Revisión manual pendiente.';
      if (selectedProvider === 'ollama') {
        ollamaModel = model.value.trim();
        if (checked?.tools) {
          status.textContent = 'CONECTADO · OLLAMA';
          let saved = 'Conexión guardada.';
          try { localStorage.setItem(OLLAMA_SETTINGS, JSON.stringify({ ...endpoint, model: ollamaModel })); }
          catch { saved = 'Conectado solo para esta sesión.'; }
          showNote(saved + (body.manualReviewRequired ? ' Revisa tú las vistas 3D.' : ''));
        } else {
          showNote('Elige Crear objeto 3D o Crear personaje. El chat necesita un modelo con herramientas.');
        }
      }
    } catch (error) {
      checked = null;
      renderCapabilities(null);
      if (localController.signal.aborted && localController.signal.reason !== 'timeout') {
        status.textContent = 'COMPROBACIÓN CANCELADA';
        showNote(defaultHint);
      } else {
        status.textContent = 'ERROR · ' + selectedProvider.toUpperCase();
        status.title = error.message || 'No se pudo comprobar el proveedor.';
        showNote(localController.signal.aborted || /fetch failed|aborted|timed out/i.test(status.title)
          ? 'No se pudo conectar. Revisa la IP, el puerto y que Ollama acepte conexiones desde este equipo.'
          : status.title, true);
      }
    } finally {
      clearTimeout(timer);
      probeController = null;
      probe.textContent = 'COMPROBAR';
      setBusy();
    }
  };

  const resolveApproval = async (approvalId, approved, container) => {
    const response = await fetch(assistantBase + '/approvals/' + encodeURIComponent(approvalId), {
      method: 'POST',
      headers: companionHeaders({ 'content-type': 'application/json' }),
      body: JSON.stringify({ approved }),
    });
    container.textContent = approved ? 'Acción destructiva aprobada.' : 'Acción destructiva rechazada.';
    if (!response.ok) container.classList.add('rv-agent-error');
  };

  const handleEvent = (event, activeAssistant) => {
    if (event.type === 'text_delta') {
      activeAssistant.textContent += event.delta;
    } else if (event.type === 'completed') {
      activeAssistant.textContent = event.text || activeAssistant.textContent;
      if (event.status === 'no_actions') addTool('Editor', 'No se ejecutaron operaciones ni se generaron archivos en este turno.');
    } else if (event.type === 'workflow_continuation' || event.type === 'draft_pending') {
      addTool(event.type === 'draft_pending' ? 'Personaje' : 'Editor', event.message);
    } else if (event.type === 'tool_started') {
      logOperation(event.name, 'ejecutando', true);
    } else if (event.type === 'tool_completed') {
      if (log) log.firstChild.textContent = 'Ver operaciones del editor';
      const data = event.result?.data;
      if (event.ok && event.name === 'preview_object' && /^preview_[a-z0-9-]{36}$/i.test(data?.previewId)) {
        objectContext = 'Pending object outside the scene. previewId=' + data.previewId;
        const issues = data.issues?.length || 0;
        addTool('Vista previa fuera de escena', data.pieces + ' piezas · ' + data.triangles
          + ' triángulos' + (issues ? ' · avisos: ' + issues : ''));
      } else if (event.ok && event.name === 'commit_object') {
        const id = event.result.changedIds?.[0];
        objectContext = /^rv_[a-z0-9_-]{8,80}$/i.test(id) ? 'Placed object id=' + id : '';
        addTool('Objeto añadido a la escena', data.totalParts + ' piezas');
      } else if (event.ok) {
        logOperation(event.name, 'completada', false);
      } else {
        addTool(event.name, event.result?.error?.message || 'falló');
      }
      if (Array.isArray(event.artifacts)) {
        event.artifacts.forEach((artifact) => addArtifact({ type: 'artifact', artifact }));
      }
    } else if (event.type === 'approval_required') {
      const approval = element('div', 'rv-agent-approval');
      approval.append(element('strong', '', 'Confirmar ' + event.name));
      approval.append(element('div', '', JSON.stringify(event.arguments)));
      const approve = element('button', 'approve', 'APROBAR');
      const deny = element('button', '', 'RECHAZAR');
      approve.addEventListener('click', () => void resolveApproval(event.approvalId, true, approval));
      deny.addEventListener('click', () => void resolveApproval(event.approvalId, false, approval));
      approval.append(approve, deny);
      messages.appendChild(approval);
    } else if (event.type === 'artifact' || event.type === 'image') {
      addArtifact(event);

    } else if (event.type === 'visual_review_required') {
      const review = element('div', 'rv-agent-tool rv-agent-error', 'Revisión visual manual pendiente: ' + (event.message || 'comprueba las vistas del personaje.'));
      messages.appendChild(review);
      messages.scrollTop = messages.scrollHeight;
    } else if (event.type === 'error') {
      activeAssistant.classList.add('rv-agent-error');
      activeAssistant.textContent += '\n' + (event.message || 'El asistente falló.');
    }
  };

  const submit = async () => {
    if (!input.value.trim() || controller || probeController) return;
    if (!assistantBase) await connect(true);
    const text = input.value.trim();
    if (!assistantBase || !text || controller) return;
    let endpoint;
    try { endpoint = endpointOptions(); }
    catch (error) {
      showNote(error.message, true);
      address.focus();
      return;
    }
    if (provider.value === 'ollama' && !checked?.tools) {
      expandSettings(true);
      showNote('Pulsa COMPROBAR para confirmar que este modelo admite herramientas.', true);
      return;
    }
    // Never forward the previous server's conversation when switching hosts.
    const destination = JSON.stringify([provider.value, endpoint.baseUrl || providerStatus?.[provider.value]?.baseUrl]);
    if (conversationServer && conversationServer !== destination) {
      history.length = 0;
      objectContext = '';
      addTool('Nuevo servidor', 'La conversación anterior no se enviará a este servidor.');
    }
    conversationServer = destination;
    intro.remove();
    log = null;
    history.push({ role: 'user', content: text });
    addMessage('user', text);
    input.value = '';
    const activeAssistant = addMessage('assistant');
    controller = new AbortController();
    setBusy();
    try {
      const response = await fetch(assistantBase + '/chat', {
        method: 'POST',
        headers: companionHeaders({ 'content-type': 'application/json' }),
        body: JSON.stringify({
          provider: provider.value,
          model: model.value.trim() || null,
          ...endpoint,
          sessionId: document.documentElement.dataset.editorTarget || null,
          // Keep the latest ID across turns even if the answer only describes
          // the design. Replacing it removes stale IDs after placement.
          messages: objectContext
            ? [...history.slice(0, -1), { role: 'assistant', content: objectContext }, history.at(-1)]
            : history,
        }),
        signal: controller.signal,
      });
      if (!response.ok || !response.body) throw new Error('HTTP ' + response.status);
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffered = '';
      while (true) {
        const { value, done } = await reader.read();
        buffered += decoder.decode(value || new Uint8Array(), { stream: !done });
        const lines = buffered.split('\n');
        buffered = done ? '' : lines.pop();
        lines.filter(Boolean).forEach((line) => handleEvent(JSON.parse(line), activeAssistant));
        if (done) break;
      }
      if (activeAssistant.textContent.trim()) {
        history.push({ role: 'assistant', content: activeAssistant.textContent.trim() });
      }
    } catch (error) {
      if (error.name !== 'AbortError') {
        activeAssistant.classList.add('rv-agent-error');
        activeAssistant.textContent = 'No se pudo completar: ' + error.message;
      }
    } finally {
      controller = null;
      setBusy();
    }
  };

  launcher.addEventListener('click', () => {
    panel.classList.toggle('rv-agent-hidden');
    if (!panel.classList.contains('rv-agent-hidden')) void connect();
  });
  window.addEventListener('retrovisor:configure-ollama', () => {
    if (controller || probeController) return;
    if (dock) { void window.openAIWorkspace(); dock.showChat(); }
    panel.classList.remove('rv-agent-hidden');
    expandSettings(true);
    provider.value = 'ollama';
    selectProvider();
    invalidateCheck();
    address.focus();
    void connect();
  });
  cast.addEventListener('click', async () => {
    try {
      const { openCastStudio } = await import('../character-studio/cast/studio.js');
      openCastStudio({ connection: { ...endpointOptions(), model: model.value.trim() }, brief: input.value.trim(), assistant: true });
      closePanel();
    } catch (error) { showNote(error.message, true); }
  });
  create.addEventListener('click', async () => {
    if (!model.value.trim()) {
      expandSettings(true);
      showNote('Pulsa MODELOS y selecciona uno para crear objetos.');
      list.focus();
      return;
    }
    try {
      const connection = { ...endpointOptions(), model: model.value.trim() };
      const { openObjectStudio } = await import('../objects/object-studio.js');
      openObjectStudio({ connection, brief: input.value.trim() });
      closePanel();
    } catch (error) { showNote(error.message, true); }
  });
  close.addEventListener('click', closePanel);
  provider.addEventListener('change', () => {
    selectProvider();
    invalidateCheck();
  });
  address.addEventListener('input', () => {
    manualModel();
    model.value = ollamaModel = '';
    invalidateCheck();
  });
  address.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      void checkProvider(true);
    }
  });
  reset.addEventListener('click', () => {
    address.value = ollamaModel = '';
    selectProvider();
    invalidateCheck();
    try { localStorage.removeItem(OLLAMA_SETTINGS); }
    catch { showNote('No se pudo borrar la conexión guardada en el navegador.', true); }
  });
  picker.addEventListener('change', () => {
    model.value = ollamaModel = picker.value;
    if (!picker.value) {
      manualModel();
      model.focus();
    }
    invalidateCheck();
    if (picker.value) {
      status.textContent = 'CONECTADO · OLLAMA';
      showNote('Listo para crear objetos. Se guardará la conexión al generar el primero.');
    }
  });
  model.addEventListener('input', () => {
    if (provider.value === 'ollama') ollamaModel = model.value.trim();
    invalidateCheck();
  });
  list.addEventListener('click', () => void checkProvider(true));
  probe.addEventListener('click', () => void checkProvider());
  send.addEventListener('click', () => void submit());
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void submit();
    }
  });
  stop.addEventListener('click', () => controller?.abort());
  clear.addEventListener('click', () => {
    history.length = 0;
    objectContext = '';
    conversationServer = null;
    messages.replaceChildren(intro);
  });
  window.addEventListener('retrovisor:agent-status', (event) => {
    if (event.detail?.connected) void connect();
  });
  window.addEventListener('retrovisor:paired', () => void connect());
  void connect();
}
