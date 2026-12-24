// The one place of the browser that remembers how to reach a language model.
// The key is kept only if the person leaves «Recordar» on, and one button
// deletes it. Everything here is plain text that this browser can read.
const KEY = 'retrovisor.ai.v1', OLD = 'retrovisor.ask.v1';
const FIELDS = ['url', 'model', 'key', 'images'];
const kept = { read: () => { try { return globalThis.localStorage; } catch { return undefined; } } };
let session;

const parse = raw => { try { return JSON.parse(raw) ?? {}; } catch { return {}; } };
function clean(data) {
  const settings = { remember: data.remember !== false };
  for (const name of FIELDS) if (typeof data[name] === 'string' && data[name].length <= 2048) settings[name] = data[name];
  // Which private address the person accepted for sending a key unencrypted.
  if (typeof data.trust === 'string') settings.trust = data.trust;
  // With a local profile at hand, this says that the person chose their own key.
  if (data.own === true) settings.own = true;
  return settings;
}

export const validKey = (key, official) => (official ? /^sk-[A-Za-z0-9._-]{8,250}$/ : /^[\x21-\x7E]{1,2048}$/).test(key);

export function readSettings(storage = kept.read()) {
  if (session) return session;
  try {
    const raw = storage?.getItem(KEY);
    // The first version of the ask box remembered the address and the model.
    return clean(parse(raw ?? storage?.getItem(OLD)));
  } catch { return clean({}); }
}

/** Saves the changes. Without «remember», the keys last until the page closes. */
export function writeSettings(changes, storage = kept.read()) {
  const next = clean({ ...readSettings(storage), ...changes }), { key: _key, images: _images, ...open } = next;
  session = next.remember ? undefined : next;
  try {
    storage.setItem(KEY, JSON.stringify(next.remember ? next : open));
    storage.removeItem(OLD);
  } catch { session = next; }
  return next;
}

export function forgetKeys(storage) {
  return writeSettings({ key: undefined, images: undefined }, storage);
}

/** Another tab changed the settings. */
export function watchSettings(tell) {
  globalThis.addEventListener?.('storage', event => { if (event.key === KEY || event.key === null) { session = undefined; tell(); } });
}
