import { getLang, onLangChange } from './i18n.js';

// Some panels are written in Spanish (AI, Speech & voice, the notes of a plan).
// While the editor is in English this keeps them translated: it watches their
// texts and swaps each one for its English in phrases-en.js. The Spanish page
// is never touched, and does not load the phrases.

const ATTRIBUTES = ['title', 'placeholder', 'aria-label', 'alt', 'label'];
// What people and models write stays as they wrote it.
const LEAVE = 'script,style,textarea,[contenteditable],[translate=no],.rv-agent-user,.rv-agent-assistant';

const NUMBER = '(-?\\d[\\d.,]*)';
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// A panel can also write one sentence of a known text next to another text.
function bySentence(phrases) {
  const sentences = {}, split = (text) => text.split(/(?<=[.?!]) /), values = (text) => (text.match(/\{n?\}/g) ?? []).join();
  for (const [text, english] of Object.entries(phrases)) {
    const from = split(text), to = split(english);
    if (from.length < 2 || from.length !== to.length || from.some((sentence, i) => values(sentence) !== values(to[i]))) continue;
    from.forEach((sentence, i) => { if (/\p{L}{3}.*\s.*\p{L}{3}/u.test(sentence.replace(/\{n?\}/g, ''))) sentences[sentence] = to[i]; });
  }
  return sentences;
}

/** A function that puts Spanish texts into English. Unknown texts come back as they are. */
export function translator(phrases) {
  phrases = { ...bySentence(phrases), ...phrases };
  const patterns = Object.entries(phrases).filter(([text]) => /\{n?\}/.test(text)).map(([text, english]) => ({
    test: new RegExp(`^${text.split(/(\{n?\})/).map((part) => part === '{}' ? '(.+?)' : part === '{n}' ? NUMBER : escaped(part)).join('')}$`, 's'),
    english, fixed: text.replace(/\{n?\}/g, '').length, loose: (text.replace(/\{n?\}/g, '').match(/\p{L}+/gu) ?? []).length < 2 && !text.includes(' · '),
  // The most specific text wins.
  })).sort((a, b) => b.fixed - a.fixed);
  const known = new Map();
  const complete = (text) => Object.hasOwn(phrases, text) || patterns.some((pattern) => !pattern.loose && pattern.test.test(text));
  // Some known texts have a " · " inside: the longest ones stay together.
  const pieces = (parts) => {
    const whole = [];
    for (let i = 0; i < parts.length;) {
      let end = parts.length;
      while (end > i + 1 && (!(end - i & 1) || !complete(parts.slice(i, end).join('')))) end--;
      whole.push(parts.slice(i, end).join(''));
      i = end;
    }
    return whole;
  };
  const find = (text) => {
    if (Object.hasOwn(phrases, text)) return phrases[text];
    if (!/\p{L}/u.test(text)) return text;
    const fits = (loose) => {
      for (const pattern of patterns) {
        const values = pattern.loose === loose && pattern.test.exec(text)?.slice(1);
        if (values) return pattern.english.replace(/\{n?\}/g, () => translate(values.shift()));
      }
    };
    const exact = fits(false);
    if (exact) return exact;
    if (text.startsWith('· ')) return '· ' + translate(text.slice(2));
    // Lines are often put together from short texts.
    for (const mark of [/(?<=[.?!]) /, /( · )/, /( → )/, /(?<=:) /, /(, )/]) {
      const parts = mark.source === '( · )' ? pieces(text.split(mark)) : text.split(mark);
      if (parts.length > 1) {
        const english = parts.map(translate);
        // A sentence of the person or of a model with one known bit stays whole.
        if (mark.source === '(, )' && parts.some((part, i) => /\p{L}/u.test(part) && part === english[i])) continue;
        const joined = english.join(mark.source.startsWith('(?') ? ' ' : '');
        if (joined !== text) return joined;
      }
    }
    if (/[^.]\.$/.test(text)) {
      const open = text.slice(0, -1), english = translate(open);
      if (english !== open) return english + '.';
    }
    // One word and a value fits many texts, so it comes last.
    return fits(true) ?? text;
  };
  function translate(text) {
    if (!known.has(text)) {
      if (known.size > 5000) known.clear(); // Counters make new texts all the time.
      known.set(text, find(text));
    }
    return known.get(text);
  }
  return translate;
}

let translate; // Ready once the phrases have loaded.
let loading;
function load() {
  loading ??= import('./phrases-en.js').then((module) => { translate = translator(module.default); })
    .catch(() => { loading = undefined; }); // Offline: the panels stay in Spanish.
  return loading;
}

const written = new WeakMap(); // node → what the panel wrote and what is shown, by attribute
function swap(node, name) {
  const now = name ? node.getAttribute(name) : node.data;
  if (!now) return;
  const texts = written.get(node) ?? {};
  // The panel wrote something else since: that is the new original.
  const original = texts[name]?.shown === now ? texts[name].original : now;
  const clean = original.replace(/\s+/g, ' ').trim();
  const english = getLang() === 'en' ? translate(clean) : clean;
  const shown = english === clean ? original : original.match(/^\s*/)[0] + english + original.match(/\s*$/)[0];
  if (shown === now) return;
  // An option without a value uses its text as the value.
  const option = name ? null : node.parentElement.closest('option:not([value])');
  if (option) option.value = clean;
  texts[name] = { original, shown };
  written.set(node, texts);
  if (name) node.setAttribute(name, shown);
  else node.data = shown;
}

function swapAll(node) {
  if (node.nodeType === Node.TEXT_NODE) {
    if (node.parentElement && !node.parentElement.closest(LEAVE)) swap(node, '');
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return;
  const texts = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) if (!texts.currentNode.parentElement.closest(LEAVE)) swap(texts.currentNode, '');
  for (const name of ATTRIBUTES) {
    if (node.hasAttribute(name)) swap(node, name);
    for (const element of node.querySelectorAll(`[${name}]`)) swap(element, name);
  }
}

const roots = new Set();
let observer, observing = false;
function update() {
  for (const root of roots) if (root.deref() === undefined) roots.delete(root);
  observer?.disconnect();
  if (getLang() === 'en' && !translate) return void load().then(() => { if (translate) update(); });
  for (const root of roots) {
    if (translate) swapAll(root.deref());
    if (getLang() === 'en') watch(root.deref());
  }
}
function watch(root) {
  observer ??= new MutationObserver((changes) => {
    for (const { type, target, attributeName, addedNodes } of changes) {
      if (type === 'attributes') swap(target, attributeName);
      else if (type === 'characterData') swapAll(target);
      else for (const node of addedNodes) if (node.isConnected) swapAll(node);
    }
  });
  observer.observe(root, { subtree: true, childList: true, characterData: true, attributeFilter: ATTRIBUTES });
}

/** Keep a panel that is written in Spanish in the language of the editor. */
export function speakEnglish(root) {
  if (!observing) { observing = true; onLangChange(update); }
  roots.add(new WeakRef(root));
  if (getLang() === 'en') update();
}

/** A Spanish text in the language of the editor, for what goes in a text box. */
export const inEnglish = (text) => getLang() === 'en' && translate ? translate(text) : text;

/** Fill a text box with an example, also when the phrases are still on their way. */
export function fillExample(input, text) {
  input.value = inEnglish(text);
  if (getLang() === 'en' && !translate) void load().then(() => { if (input.value === text) input.value = inEnglish(text); });
}

/** How the numbers of a panel are written: 1.024 in Spanish and 1,024 in English. */
export const numberLocale = () => getLang() === 'es' ? 'es-ES' : 'en-US';
