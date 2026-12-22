import test from 'node:test';
import assert from 'node:assert/strict';
import phrases from '../src/modules/shared/phrases-es.js';
import { say, setLang } from '../src/modules/shared/i18n.js';

test('texts of the panels are translated by their English text, values included', () => {
  globalThis.document = { querySelectorAll: () => [], createTreeWalker: () => ({ nextNode: () => false }), documentElement: {}, getElementById: () => null };
  globalThis.NodeFilter = { SHOW_TEXT: 4 };
  try {
    setLang('es');
    assert.equal(say('Config saved'), 'Ajustes guardados');
    assert.equal(say('Found 3 Ollama model(s)'), 'Modelos de Ollama encontrados: 3');
    assert.equal(say('FRAME 2/9 @ 0.50s'), 'FOTOGRAMA 2/9 · 0.50 s');
    assert.equal(say('MY KNIGHT'), 'MY KNIGHT');
    assert.equal(say(undefined), undefined);
    setLang('en');
    assert.equal(say('Config saved'), 'Config saved');
  } finally {
    delete globalThis.document;
    delete globalThis.NodeFilter;
  }
});

test('every translation keeps the values of its text', () => {
  const count = (text) => text.split('{}').length;
  for (const [english, spanish] of Object.entries(phrases)) assert.equal(count(spanish), count(english), english);
});
