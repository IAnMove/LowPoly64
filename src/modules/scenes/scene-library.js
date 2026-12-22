import { clearScene, savedScene, storeScene } from '../viewport/scene-slot.js';

// Named scenes and recovery copies. Everything stays in this browser.
// The scene saved before the library existed keeps its place under `main`, so
// an older version of the editor can still open it.
export const MAIN = 'main';
const CARDS = 'cards';
const DATA = 'data';
let opening = null;

const answer = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

function database() {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('retrovisor-library', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(CARDS, { keyPath: 'id' });
      request.result.createObjectStore(DATA);
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); opening = null; };
      db.onclose = () => { opening = null; };
      resolve(db);
    };
  }).catch((error) => { opening = null; throw error; });
  return opening;
}

async function change(work) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([CARDS, DATA], 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB'));
    work(tx.objectStore(CARDS), tx.objectStore(DATA));
  });
}

async function read(store, method, ...args) {
  const db = await database();
  return answer(db.transaction(store).objectStore(store)[method](...args));
}

const mainExists = () => localStorage.getItem('lowpoly64-scene') !== null;

/** Every card, newest first. Recovery copies carry `draft: true`. */
export async function listCards() {
  const cards = await read(CARDS, 'getAll').catch(() => []);
  const list = cards.filter((card) => card.id !== MAIN || mainExists());
  if (mainExists() && !list.some((card) => card.id === MAIN)) list.push({ id: MAIN, name: '', updatedAt: 0 });
  return list.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function findCard(id) {
  return (await listCards()).find((card) => card.id === id) ?? null;
}

export async function readScene(id) {
  const raw = id === MAIN ? await savedScene() : await read(DATA, 'get', id);
  return raw ?? null;
}

export async function writeScene(card, raw) {
  if (card.id === MAIN) {
    await storeScene(raw);
    // The scene is safe by now. Its card only adds the name and the picture.
    await change((cards) => cards.put(card)).catch(() => {});
    return;
  }
  // Card and contents in one transaction: never one without the other.
  await change((cards, data) => { cards.put(card); data.put(raw, card.id); });
}

export async function updateCard(id, values) {
  const card = await findCard(id);
  if (card) await change((cards) => cards.put({ ...card, ...values }));
}

export async function deleteScene(id) {
  if (id === MAIN) await clearScene();
  await change((cards, data) => { cards.delete(id); data.delete(id); });
}
