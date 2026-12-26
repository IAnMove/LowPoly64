// The cards that a person keeps in this browser.
import { readCard } from './card.js';

const KEY = 'retrovisor.puppets.v1', MOST = 40;

export function ownCards(storage = localStorage) {
  let list = [];
  try { list = JSON.parse(storage.getItem(KEY)).filter(c => typeof c?.id === 'string' && c.card && typeof c.card === 'object').slice(-MOST); }
  catch { /* Nothing kept yet, or something unreadable. */ }
  const save = () => { try { storage.setItem(KEY, JSON.stringify(list)); return true; } catch { return false; } };
  return {
    list: () => list.slice(),
    get: id => list.find(c => c.id === id)?.card,
    // The oldest leaves when there is no room.
    add(text) {
      const card = readCard(text);
      if (!(card.head && typeof card.head === 'object') && !card.heads?.length) throw Error('NO_CARD');
      const id = 'own-' + (1 + Math.max(0, ...list.map(c => Number(c.id.slice(4)) || 0)));
      list = [...list, { id, card }].slice(-MOST);
      return { id, card, saved: save() };
    },
    remove(id) { list = list.filter(c => c.id !== id); save(); },
  };
}
