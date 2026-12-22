import index from '../../data/template-index.json';

// What the list, the search and the agent need to know about every template:
// a few kilobytes instead of all their pieces. `npm run templates:index`
// writes it, and tests/template-index.test.js checks that it is up to date.
const asked = new URLSearchParams(globalThis.location?.search).get('catalog');
const listeners = new Set();
export let TEMPLATE_EDITION = ['studio', 'workshop'].includes(asked) ? asked : 'retro';

export function setTemplateEdition(edition) {
  if (!['retro', 'workshop', 'studio'].includes(edition)) throw new RangeError('Unknown template edition');
  TEMPLATE_EDITION = edition;
  for (const listener of listeners) listener(edition);
}
export const onTemplateEdition = (listener) => listeners.add(listener);

/** Entries `{ id, name, category, pieces, role?, figure? }` by category. */
export function getCategories() {
  const categories = new Map();
  for (const { studio, ...entry } of index) {
    const shown = TEMPLATE_EDITION === 'studio' ? { ...entry, ...studio } : entry;
    if (!categories.has(shown.category)) categories.set(shown.category, []);
    categories.get(shown.category).push(shown);
  }
  return categories;
}

export const figureLooks = [['psx', 'PSX', '900 △ · 256 px'], ['ps2', 'PS2', '2800 △ · 512 px'], ['ps3', 'PS3', '9000 △ · 1024 px']];
let look = 'ps2';
export const figureLook = () => look;
export const setFigureLook = (id) => { if (figureLooks.some(([known]) => known === id)) look = id; };
