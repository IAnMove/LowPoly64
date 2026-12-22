// Small projects keep the original synchronous localStorage representation.
// When a textured scene exceeds that quota, commit the same JSON in IndexedDB
// before replacing the old value with a small pointer. Only scene data enters
// this slot. AI connection settings and credentials are never part of it.
const key = 'lowpoly64-scene';
const prefix = 'retrovisor-scene-idb-v1:';
const isPointer = value => value?.startsWith(prefix);
let pending;

function record(mode, operation) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('retrovisor-projects', 1);
    let blocked = false;
    open.onupgradeneeded = () => open.result.createObjectStore('scenes');
    open.onblocked = () => {
      blocked = true;
      reject(new Error('IndexedDB blocked'));
    };
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        if (blocked) return;
        const tx = db.transaction('scenes', mode);
        const request = operation(tx.objectStore('scenes'));
        tx.oncomplete = () => resolve(request.result);
        tx.onabort = () => reject(tx.error ?? new Error('IndexedDB aborted'));
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}

// Deleting a previous large snapshot is best-effort. The new save has
// already succeeded and other tabs may have written a different snapshot.
const discard = id => record('readwrite', store => store.delete(id)).catch(() => {});

async function write(raw) {
  const prior = localStorage.getItem(key);
  try {
    localStorage.setItem(key, raw);
  } catch (error) {
    if (!['QuotaExceededError','NS_ERROR_DOM_QUOTA_REACHED'].includes(error.name) ||
        typeof indexedDB === 'undefined') throw error;
    const id = prefix + crypto.getRandomValues(new Uint32Array(4)).join('-');
    await record('readwrite', store => store.put(raw, id));
    try {
      localStorage.setItem(key, id);
    } catch (failure) {
      await discard(id);
      throw failure;
    }
  }
  if (isPointer(prior)) await discard(prior);
}

async function clear() {
  const prior = localStorage.getItem(key);
  localStorage.removeItem(key);
  if (isPointer(prior)) await discard(prior);
}

export const storeScene = raw => enqueue(() => write(raw));
export const clearScene = () => enqueue(clear);

function enqueue(work) {
  // A slow large write must not overtake a later save of a small scene.
  const next = pending ? pending.then(work) : work();
  const done = next.then(clean, clean);
  pending = done;
  function clean() {
    if (pending === done) pending = undefined;
  }
  return next;
}

export async function savedScene() {
  if (pending) await pending;
  const raw = localStorage.getItem(key);
  if (!isPointer(raw)) return raw;
  const data = await record('readonly', store => store.get(raw));
  if (typeof data !== 'string') throw new Error('IndexedDB · ' + key);
  return data;
}
