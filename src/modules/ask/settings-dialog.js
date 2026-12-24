// The only dialog of the editor where a model and its key are set.
import './settings-dialog.css';
import { DEEPSEEK_ENDPOINT, DEEPSEEK_MODEL, MUSE_MODEL, NAN_ENDPOINT, NAN_MODEL, directTarget, privateEndpoint, resemblesSecret } from '../agent/direct-target.js';
import { loopback } from '../agent/key-document.mjs';
import { getLang } from '../shared/i18n.js';
import { inEnglish } from './english.js';
import { connectModel, forgetModelKeys, hasDevice, keepPicturesKey, modelReady, useDevice, usesDevice } from './model.js';
import { readSettings, validKey } from './settings.js';

// Where each provider gives its keys.
const KEYS = { deepseek: 'https://platform.deepseek.com/api_keys', nan: 'https://nan.builders/docs/api' };
const SERVERS = {
  deepseek: ['DeepSeek', DEEPSEEK_ENDPOINT, DEEPSEEK_MODEL],
  nan: ['nan.builders', NAN_ENDPOINT, NAN_MODEL],
  local: ['', 'http://127.0.0.1:8080/v1', MUSE_MODEL],
};

/** Resolves to whether there is a model to ask when the dialog closes. */
export function openModelSettings({ pictures = false } = {}) {
  document.getElementById('ai-settings')?.close();
  const es = getLang() === 'es', lang = (a, b) => es ? a : b, box = document.createElement('dialog');
  box.id = 'ai-settings';
  box.setAttribute('aria-labelledby', 'ai-settings-title');
  box.innerHTML = `<form novalidate><header><h2 id="ai-settings-title">${lang('Tu modelo de IA', 'Your AI model')}</h2><button type="button" data-close aria-label="${lang('Cerrar', 'Close')}">✕</button></header>
    <p>${lang('Se configura una vez y sirve para todo Retrovisor.', 'Set it up once and all of Retrovisor uses it.')} <a href="/help.html?lang=${es ? 'es' : 'en'}#tutorial" target="_blank" rel="noopener">${lang('¿Primera vez? Sigue el tutorial', 'First time? Follow the tutorial')}</a></p>
    <div class="ai-set-row" data-servers><button type="button" data-device hidden>${lang('Mi perfil local', 'My local profile')}</button><button type="button" data-server="deepseek">DeepSeek</button><button type="button" data-server="nan">nan.builders</button><button type="button" data-server="local" hidden>${lang('En mi equipo o red', 'On my computer or network')}</button><button type="button" data-server="other">${lang('Otro servidor', 'Another server')}</button></div>
    <p data-device-note hidden>${lang('Tu equipo lee la clave de .retrovisor/.env y hace las peticiones.', 'Your computer reads the key from .retrovisor/.env and makes the requests.')}</p>
    <div data-form>
      <label>${lang('Clave API', 'API key')} <span data-host></span><input data-key type="password" maxlength="2048" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-1p-ignore data-lpignore="true"></label>
      <p data-get hidden><a target="_blank" rel="noopener noreferrer"></a> <span></span></p>
      <label>${lang('Dirección (URL) compatible con OpenAI', 'OpenAI-compatible address (URL)')}<input data-url inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="512" placeholder="https://…/v1"></label>
      <label>${lang('Modelo', 'Model')}<input data-model autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="200"></label>
      <label class="ai-set-check" data-trust-label hidden><input type="checkbox" data-trust><span>${lang('Es un servidor de mi red y acepto enviar la clave por HTTP, sin cifrar.', 'It is a server in my network and I accept sending the key over HTTP, unencrypted.')}</span></label>
    </div>
    <details><summary>${lang('Texturas con IA (opcional)', 'AI textures (optional)')}</summary>
      <label>${lang('Clave de OpenAI para imágenes', 'OpenAI key for pictures')}<input data-pictures type="password" maxlength="256" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" data-1p-ignore data-lpignore="true"></label>
      <p>${lang('DeepSeek no hace imágenes. Esta clave solo se usa para pintar texturas con OpenAI.', 'DeepSeek does not make pictures. This key is only used to paint textures with OpenAI.')}</p></details>
    <label class="ai-set-check"><input type="checkbox" data-remember><span>${lang('Recordar la clave en este navegador', 'Remember the key in this browser')}</span></label>
    <p>${lang('Se guarda sin cifrar en este navegador, y solo se envía a la dirección de arriba. No lo marques en un ordenador compartido. Cada petición gasta saldo de tu cuenta.', 'It is stored unencrypted in this browser and sent only to the address above. Leave it off on a shared computer. Every request spends credit from your account.')}</p>
    <p data-problem role="alert"></p>
    <div class="ai-set-row"><button data-save>${lang('Guardar', 'Save')}</button><button type="button" data-forget>${lang('Borrar mis claves', 'Delete my keys')}</button></div></form>`;
  document.body.append(box);
  const find = s => box.querySelector(s), key = find('[data-key]'), url = find('[data-url]'), model = find('[data-model]'), trust = find('[data-trust]');
  const pics = find('[data-pictures]'), remember = find('[data-remember]'), problem = find('[data-problem]');
  const saved = readSettings();
  let onDevice = usesDevice();

  const address = () => { try { return directTarget(url.value, model.value || 'x', undefined, undefined, privateEndpoint(url.value)); } catch { return undefined; } };
  function refresh() {
    const { key: old, images, url: home } = readSettings(), target = address(), known = Object.keys(SERVERS).find(id => SERVERS[id][1] === url.value);
    const here = target && !['deepseek', 'nan'].includes(known) && (target.lan || target.local) ? 'local' : known ?? 'other';
    for (const b of find('[data-servers]').children) b.setAttribute('aria-pressed', String(b.dataset.server ? !onDevice && b.dataset.server === here : onDevice));
    find('[data-form]').hidden = onDevice;
    find('[data-device-note]').hidden = !onDevice;
    find('[data-host]').textContent = target ? '· ' + target.host : '';
    const same = old && target?.endpoint === home;
    key.placeholder = same ? lang('Clave guardada', 'Key saved') : target?.local ? lang('Opcional en tu equipo', 'Optional on your computer') : target?.official ? 'sk-…' : '';
    pics.placeholder = images ? lang('Clave guardada', 'Key saved') : 'sk-…';
    find('[data-forget]').disabled = !old && !images;
    find('[data-trust-label]').hidden = !privateEndpoint(url.value);
    const page = KEYS[known], get = find('[data-get]');
    get.hidden = !page;
    if (!page) return;
    get.firstElementChild.href = page;
    get.firstElementChild.textContent = lang('Conseguir una clave de ', 'Get a key from ') + SERVERS[known][0];
    get.lastElementChild.textContent = known === 'deepseek' ? lang('La cuenta necesita saldo: sin él la clave no funciona.', 'The account needs credit: without it the key does not work.') : '';
  }
  // Closed when the person did not give an address, or gave one that is not valid.
  const fail = (text, input) => { problem.textContent = text; input?.setAttribute('aria-invalid', 'true'); input?.focus(); };
  function calm() { problem.textContent = ''; for (const input of box.querySelectorAll('[aria-invalid]')) input.removeAttribute('aria-invalid'); }

  for (const b of box.querySelectorAll('[data-server]')) b.onclick = () => {
    const [, to, name] = SERVERS[b.dataset.server] ?? ['', '', ''];
    // A key typed for one server is not meant for the next one.
    if (url.value !== to) key.value = '';
    onDevice = trust.checked = false;
    url.value = to;
    model.value = name;
    calm();
    refresh();
    (to && b.dataset.server !== 'local' ? key : url).focus();
  };
  find('[data-server=local]').hidden = !loopback(location.hostname);
  find('[data-device]').hidden = !hasDevice();
  find('[data-device]').onclick = () => { onDevice = true; calm(); refresh(); };
  url.oninput = () => { trust.checked = false; key.value = ''; };
  for (const input of [url, model]) input.addEventListener('input', () => {
    calm();
    if (resemblesSecret(input.value)) { input.value = ''; fail(lang('Eso parece una clave. Va en «Clave API».', 'That looks like a key. It goes in “API key”.')); }
    refresh();
  });
  key.oninput = pics.oninput = calm;

  find('form').onsubmit = event => {
    event.preventDefault();
    calm();
    const images = pics.value.trim() || readSettings().images;
    if (images && !validKey(images, true)) return fail(lang('Revisa la clave de OpenAI: empieza por sk-.', 'Check the OpenAI key: it starts with sk-.'), pics);
    const typed = key.value.trim(), blank = !typed && !readSettings().key;
    if (onDevice) useDevice();
    // Someone who only came for the textures does not need a language model.
    else if (!(pics.value && blank && !address()?.local)) {
      const { key: old, url: home } = readSettings(), lan = privateEndpoint(url.value);
      if (lan && !trust.checked) return fail(lang('Confirma que confías en ese servidor de tu red.', 'Confirm that you trust that server in your network.'), trust);
      let target;
      try { target = directTarget(url.value, model.value, undefined, undefined, lan); }
      catch (error) { return fail(es ? error.message : inEnglish(error), error.field === 'model' ? model : url); }
      const secret = typed || (target.endpoint === home ? old : '') || '';
      if (!validKey(secret, target.official) && (secret || !target.local))
        return fail(!secret ? lang('Pega tu clave de ', 'Paste your key from ') + target.provider + '.' : target.official ? lang('Revisa la clave: las de DeepSeek empiezan por sk-.', 'Check the key: those of DeepSeek start with sk-.') : lang('Revisa la clave: no puede llevar espacios.', 'Check the key: it cannot contain spaces.'), key);
      connectModel({ url: url.value, model: model.value, key: secret, trust: lan, remember: remember.checked });
    }
    keepPicturesKey(images, remember.checked);
    box.close();
  };
  find('[data-forget]').onclick = () => {
    forgetModelKeys();
    key.value = pics.value = '';
    problem.textContent = lang('Claves borradas de este navegador.', 'Keys deleted from this browser.');
    refresh();
  };
  find('[data-close]').onclick = () => box.close();
  box.onkeydown = event => event.stopPropagation();

  url.value = saved.url ?? DEEPSEEK_ENDPOINT;
  model.value = saved.model ?? DEEPSEEK_MODEL;
  trust.checked = Boolean(saved.trust && saved.trust === privateEndpoint(url.value));
  remember.checked = saved.remember;
  find('details').open = pictures;
  refresh();
  box.showModal();
  if (!onDevice) (pictures ? pics : key).focus();
  return new Promise(done => { box.onclose = () => { box.remove(); done(modelReady()); }; });
}
