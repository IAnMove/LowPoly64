import test from 'node:test';
import assert from 'node:assert/strict';
import phrases from '../src/modules/shared/phrases-en.js';
import { translator } from '../src/modules/shared/english.js';
import englishNames from '../src/modules/viewport/template-names-en.js';
import templates from '../src/data/template-index.json' with { type: 'json' };
import words from '../src/modules/characters/words-en.js';
import { PARTS } from '../src/modules/characters/plan.js';

const english = translator(phrases);
const spanish = /[áéíóúñ¿¡«»]|\b(?:el|la|los|las|una?|que|con|sin|para|de|del|se|por|pieza|escena)\b/i;

test('Spanish texts of the panels have their English, values included', () => {
  assert.equal(english('Crear escena'), 'Create scene');
  assert.equal(english('Boceto 2'), 'Sketch 2');
  assert.equal(english('Plano local · 14 piezas'), 'Local plan · 14 parts');
  assert.equal(english('1,024 de entrada y 38 de salida.'), '1,024 in and 38 out.');
  assert.equal(english('Respuesta incompleta · 3 trazos recuperados'), 'Incomplete reply · 3 strokes recovered');
});

test('a line made of several texts is translated piece by piece, and names stay', () => {
  assert.equal(english('Línea 3 · Cuerpo · Las medidas deben tener al menos 1 cm.'), 'Line 3 · Cuerpo · The measurements must be at least 1 cm.');
  assert.equal(english('Se conserva el encuadre. Ctrl+Z recupera la vista anterior.'), 'The framing is kept. Ctrl+Z brings back the previous view.');
  assert.equal(english('Pieza adicional incluida · 80 tokens'), 'Extra part included · 80 tokens');
  assert.equal(english('2 personajes con cuerpo ajustable. 3 formas definidas en el plano · 4 conjuntos reutilizables.'), '2 characters with adjustable bodies. 3 shapes defined in the plan · 4 reusable groups.');
  assert.equal(english('Línea 18 · ant · Contacto con body · 0.005 m'), 'Line 18 · ant · Contact with body · 0.005 m');
  assert.equal(english('Cambiar de versión reemplaza la escena.'), 'Changing version replaces the scene.');
  // What a person asked for stays whole.
  assert.equal(english('Una alfarera en su taller, con estantes de cerámica detrás.'), 'Una alfarera en su taller, con estantes de cerámica detrás.');
  assert.equal(english('TORRE DE LUIS'), 'TORRE DE LUIS');
  assert.equal(english('A dragon with three heads.'), 'A dragon with three heads.');
});

test('every English text keeps the values of its Spanish and has no Spanish left', () => {
  const values = (text) => (text.match(/\{n?\}/g) ?? []).join();
  // Names, and words of the drawing language of the models.
  const allowed = /^.*(?:Atocha|DJ|Hong Kong).*$/;
  for (const [text, translation] of Object.entries(phrases)) {
    assert.equal(values(translation), values(text), text);
    if (!allowed.test(translation)) assert.doesNotMatch(translation, spanish, text);
  }
});

test('every template and every part of a character has an English name', () => {
  const ids = new Set(templates.map(({ id }) => id));
  for (const [id, name] of Object.entries(englishNames)) {
    assert.ok(ids.has(id), id);
    assert.doesNotMatch(name, spanish, id);
  }
  for (const word of PARTS.flatMap((part) => part.words)) assert.ok(words[word], word);
});
