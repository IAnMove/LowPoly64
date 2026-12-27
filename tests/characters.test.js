import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { resemblesSecret } from '../src/modules/agent/direct-target.js';
import { characterPrompt, CHARACTER_STYLES, readCharacter } from '../src/modules/characters/api.js';
import { armar } from '../src/modules/characters/engine/armar.js';
import { COUNTS, countOf, PARTS, partWord, SIZES, withCount } from '../src/modules/characters/plan.js';
import { leer } from '../src/modules/characters/engine/leer.js';
import { medir } from '../src/modules/characters/engine/formas.js';

const EXAMPLES = JSON.parse(await readFile(new URL('../src/modules/characters/examples.json', import.meta.url), 'utf8'));
const finite = value => {
  if (typeof value === 'number') assert.ok(Number.isFinite(value));
  else if (value && typeof value === 'object' && !ArrayBuffer.isView(value)) Object.values(value).forEach(finite);
};
const child = EXAMPLES.find(p => p.nombre === 'Leo');

test('every example is understood and joined in every style', () => {
  assert.deepEqual(CHARACTER_STYLES.filter(s => !s.puppet).map(s => s.id), ['dibujo', 'espuma', 'cripta', 'cute']);
  for (const plan of EXAMPLES) for (const { id } of CHARACTER_STYLES.filter(s => !s.puppet)) {
    const built = armar(plan, id);
    assert.deepEqual(built.avisos, [], plan.nombre);
    finite([built.piezas, built.miembros.map(m => [m.nace, m.reposo, m.largo]), built.cabezas.map(c => c.en)]);
  }
});

test('each number of heads, eyes, arms and legs is the one built', () => {
  for (const [what, { min, max }] of Object.entries(COUNTS)) for (let n = min; n <= max; n++) assert.equal(countOf(withCount(child, what, n), what), n, what + n);
  const limbs = (what, n, pick) => armar(withCount(child, what, n), 'dibujo').miembros.filter(pick).reduce((sum, m) => sum + (m.espejo ? 2 : 1), 0);
  for (let n = 0; n <= 12; n++) assert.equal(limbs('legs', n, m => m.pierna), n, 'legs ' + n);
  for (let n = 0; n <= 8; n++) assert.equal(limbs('arms', n, m => !m.pata && !m.cola), n, 'arms ' + n);
  const dog = EXAMPLES.find(p => p.nombre === 'Trufa');
  for (let n = 0; n <= 12; n++) assert.equal(armar(withCount(dog, 'legs', n), 'dibujo').miembros.filter(m => m.pierna).reduce((sum, m) => sum + (m.espejo ? 2 : 1), 0), n, 'dog legs ' + n);
  assert.equal(countOf(child, 'legs'), 2, 'the original stays');
  assert.equal(countOf(withCount({ piernas: { tipo: 'serpiente' } }, 'legs', 4), 'legs'), 4);
  assert.equal(leer(withCount({ cabezas: [{ forma: 'cono' }, { forma: 'pera' }] }, 'heads', 3)).cabezas[2].forma, 'pera');
});

test('every pair of arms rests apart from the others, and one hammer is one hammer', () => {
  for (const pose of ['relajados', 'adelante', 'jarras', 'saluda', 'arriba', 'abiertos']) {
    const plan = { nombre: 'Ogro', cuerpo: { forma: 'barril' }, cabeza: {}, brazos: { cuantos: 6, pose, lleva: ['martillo', null] }, piernas: { cuantas: 2 } };
    const arms = armar(plan, 'dibujo').miembros.filter(m => m.lado);
    assert.equal(arms.length, 6, pose);
    assert.equal(arms.filter(m => m.lleva).length, 1, pose);
    for (const a of arms) for (const b of arms) if (a !== b && a.lado === b.lado) assert.ok(Math.hypot(...a.reposo.map((v, i) => v - b.reposo[i])) > 0.12, pose);
  }
});

test('a part or a size changes alone and keeps the rest', () => {
  for (const field of PARTS) for (const word of field.words) {
    const plan = structuredClone(child);
    field.set(plan, word);
    assert.equal(partWord(plan, field), word, field.label[0] + ' ' + word);
    assert.deepEqual(leer(plan).avisos, []);
    assert.equal(plan.nombre, child.nombre);
  }
  for (const { get, set, min, max, label } of SIZES) for (const v of [min, 1, max]) {
    const plan = structuredClone(child);
    set(plan, v);
    assert.equal(get(leer(plan)), v, label[0]);
  }
});

test('an answer is read from text or data, and a bad one is explained', () => {
  const plan = { nombre: 'Ana', cabeza: { forma: 'zzzzzz' }, piernas: 3 };
  assert.deepEqual(readCharacter('Claro:\n```json\n' + JSON.stringify(plan).replace(/}$/, ',}') + '\n```').plan, plan);
  assert.match(readCharacter(plan).notices.join(), /zzzzzz/);
  for (const bad of ['No puedo.', '{"nombre": ', '{"a": }', null, [1]]) assert.throws(() => readCharacter(bad), /ficha/);
});

test('the instructions fit in one request and hold no key', () => {
  const { instructions, brief } = characterPrompt('  una jirafa  ');
  assert.equal(brief, 'una jirafa');
  assert.ok(instructions.length < 12000);
  assert.equal(resemblesSecret(instructions), false);
});

test('hands close on what they hold, one or two of them, and know how to use it', () => {
  const built = arms => armar({ ...child, brazos: { cuantos: 2, ...arms } }, 'dibujo'), hands = f => f.miembros.filter(m => !m.pata && !m.cola);
  const one = built({ lleva: 'espada' });
  assert.deepEqual(hands(one).map(m => [!!m.lleva, m.usa]), [[true, 'golpea'], [false, undefined]]);
  assert.equal(one.usa, 3);
  assert.equal(armar(child, 'dibujo').usa, 0);
  // A broom, a guitar and whatever the plan says take both.
  for (const arms of [{ lleva: 'escoba' }, { lleva: 'guitarra' }, { lleva: 'lanza', manos: 2 }, { lleva: 'libro', manos: 2 }]) {
    const both = hands(built(arms));
    assert.ok(both.every(m => m.firme), arms.lleva);
    assert.ok(Math.abs(both[0].reposo[0] - both[1].reposo[0]) + Math.abs(both[0].reposo[1] - both[1].reposo[1]) > 0.1, arms.lleva);
  }
  // A basket hangs from its handle, wherever the model put it.
  const basket = { asa: [0, 0.4, 0], formas: [{ t: 'copa', p: [0, -0.6, 0], r: [0.5, 0.7], alto: 0.7 }, { t: 'anillo', p: [0, -0.2, 0], R: 0.6, r: 0.06, eje: 'z' }] };
  const { formas } = hands(built({ lleva: basket }))[0].lleva;
  assert.ok(formas[0].M.o[1] < -0.05);
  finite(one.miembros.map(m => [m.nace, m.reposo, m.largo]));
});

test('whoever rides sits on it, with a leg on each side or both in front', () => {
  const bike = { que: 'moto', mide: 1.1, asiento: [0, 0.15, -0.2], manillar: [0.35, 0.5, 0.35], formas: [{ t: 'caja', p: [0, 0, 0], r: [0.12, 0.14, 0.7] }, { t: 'hueso', a: [-0.4, 0.5, 0.35], b: [0.4, 0.5, 0.35], r: [0.03, 0.03] }] };
  for (const { id } of CHARACTER_STYLES.filter(s => !s.puppet)) for (const monta of ['escoba', 'silla', 'taburete', 'alfombra', 'tabla', 'nube', bike]) for (const legs of [0, 1, 2, 5]) {
    const f = armar({ ...withCount(child, 'legs', legs), monta }, id);
    assert.deepEqual(f.avisos, []);
    finite([f.fijas.map(q => q.formas.map(s => s.M)), f.miembros.map(m => [m.nace, m.reposo, m.codo, m.largo]), f.suelo]);
    assert.ok(f.miembros.every(m => m.reposo[1] > 0), id + ' ' + (monta.que ?? monta));
  }
  const legsOf = monta => armar({ ...child, monta }, 'dibujo').miembros.find(m => m.pierna), broom = legsOf('escoba'), chair = legsOf('silla');
  assert.ok(chair.reposo[2] - chair.nace[2] > broom.reposo[2] - broom.nace[2]);
  assert.equal(armar({ ...child, monta: 'escoba' }, 'dibujo').miembros.filter(m => m.firme).length, 2);
  assert.ok(armar({ ...child, cuerpo: { ...child.cuerpo, postura: 'sentado' } }, 'dibujo').sienta);
});

test('something big to use stands on the floor in front, within reach of both hands', () => {
  const table = { pieza: 'libre', que: 'mesa', en: 'delante', formas: [{ t: 'caja', p: [0, 0.4, 0], r: [1, 0.05, 0.5], color: '#8a5a2a' }, { t: 'caja', p: [0.85, -0.1, 0], r: [0.06, 0.5, 0.3], color: '#8a5a2a', espejo: true }] };
  for (const extra of [table, { ...table, en: 'suelo' }]) {
    const body = armar(leer({ ...child, brazos: { cuantos: 2 }, monta: undefined, extras: [extra] })), arms = body.miembros.filter(m => m.brazo && !m.pata);
    finite(body.fijas);
    assert.equal(body.fijas.length, 1);
    for (const arm of arms) assert.ok(arm.reposo[2] > arm.nace[2] + 0.1 && Math.hypot(...arm.reposo.map((v, i) => v - arm.nace[i])) <= arm.largo * 1.05);
  }
  // A lamp left on the floor stays beside it.
  assert.equal(armar(leer({ ...child, brazos: { cuantos: 2 }, extras: [{ ...table, que: 'cubo de arena', en: 'suelo' }] })).fijas.length, 0);
});

test('a wooden leg is one of the two legs, also when it comes as a part of its own', () => {
  const legs = plan => armar(readCharacter(JSON.stringify({ nombre: 'Ana', cuerpo: { forma: 'pera' }, cabeza: { forma: 'redonda' }, ...plan })).plan, 'dibujo').miembros.filter(one => one.pierna);
  assert.equal(legs({ piernas: { cuantas: 2, pie: ['bota', 'palo'] } }).length, 2);
  const mended = legs({ piernas: { cuantas: 1, pie: 'bota' }, extras: [{ pieza: 'libre', que: 'pata de palo', en: 'suelo', formas: [{ t: 'hueso', a: [0, 0, 0], b: [0, 1, 0], r: [0.1, 0.1] }] }] });
  assert.equal(mended.length, 2);
  assert.ok(mended.some(leg => leg.formasMano.some(shape => shape.mat === 'madera')));
});

test('a cap modelled for one character goes round its head and the ears make room for it', () => {
  const plan = que => ({ nombre: 'Ana', cuerpo: { forma: 'pera' }, cabeza: { forma: 'redonda', orejas: { tipo: 'punta', tamano: 1.6 } }, extras: [{ pieza: 'libre', que, en: 'cabeza', formas: [{ t: 'anillo', p: [0, -0.2, 0], R: 0.8, r: 0.1, eje: 'y' }, { t: 'copa', p: [0, 0.2, 0], r: [0.8, 0.5], alto: 0.8 }] }] });
  const piece = que => armar(readCharacter(JSON.stringify(plan(que))).plan, 'dibujo').cabezas[0].piezas.find(one => one.fijo && one.t === 'formas');
  const cap = piece('gorro de cuero'), lamp = piece('linterna del faro');
  assert.ok(cap.formas[0].M.s > lamp.formas[0].M.s, 'as wide as the head');
  assert.ok(cap.en[1] < lamp.en[1], 'on the forehead, not on top');
});

test('long hair falls on the other side of what sits on a shoulder', () => {
  const hair = extras => JSON.stringify(armar(readCharacter(JSON.stringify({ nombre: 'Ana', cuerpo: { forma: 'pera' }, cabeza: { forma: 'redonda', pelo: { tipo: 'coletas' } }, extras })).plan, 'dibujo').cabezas);
  const parrot = [{ pieza: 'libre', que: 'loro', en: 'hombro', formas: [{ t: 'bola', p: [0, 0, 0], r: [0.4, 0.5, 0.4] }] }];
  assert.notEqual(hair(parrot), hair([]));
});

test('asleep on four legs the body lies on the floor with the head low and the paws in front', () => {
  const cat = postura => armar(readCharacter(JSON.stringify({ nombre: 'Miga', cuerpo: { forma: 'huevo', postura }, cabeza: { forma: 'redonda', hocico: { tipo: 'corto' } }, brazos: { cuantos: 0 }, piernas: { cuantas: 4, pie: 'pata' }, cola: { tipo: 'peluda' } })).plan, 'dibujo');
  const up = cat('a cuatro patas'), down = cat('tumbado'), front = body => body.miembros.filter(one => one.pierna).sort((a, b) => b.nace[2] - a.nace[2])[0];
  assert.ok(down.cabezas[0].en[1] < up.cabezas[0].en[1] - 0.2);
  assert.ok(front(down).reposo[2] - front(down).nace[2] > 0.15);
  assert.ok(down.miembros.find(one => one.cola).reposo[1] < 0.2);
});

test('the mouth of an elephant does not cut its trunk', () => {
  const head = tipo => armar(readCharacter(JSON.stringify({ nombre: 'Bimba', cuerpo: { forma: 'barril' }, cabeza: { forma: 'redonda', hocico: { tipo, largo: 1.6 }, boca: { gesto: 'sonrisa' } } })).plan, 'dibujo').cabezas[0];
  assert.ok(head('trompa').boca.hasta > 0);
  assert.equal(head('largo').boca.hasta, undefined);
});

test('many tentacles without legs are an octopus that walks on them', () => {
  const plan = brazos => readCharacter(JSON.stringify({ nombre: 'Tinta', cuerpo: { forma: 'saco' }, cabeza: { forma: 'redonda', hocico: { tipo: 'pico' } }, brazos: { cuantos: 8, mano: 'tentaculo', ...brazos }, piernas: { cuantas: 0 } })).plan;
  const bare = leer(plan({})), juggler = leer(plan({ lleva: ['taza', 'taza'] }));
  assert.equal(bare.cuerpo.postura, 'solo cabeza');
  assert.equal(bare.piernas.cuantas, 8);
  assert.equal(bare.cabezas[0].hocico, null);
  assert.equal(bare.brazos.length, 0);
  assert.equal(juggler.piernas.cuantas, 6);
  assert.equal(juggler.brazos[0].pares, 1);
});

test('a guitar drawn by the model is played with both hands, and a crab has its claws', () => {
  const formas = [{ t: 'bola', p: [0, -0.45, 0], r: [0.5, 0.45, 0.22] }, { t: 'hueso', a: [0, 0.3, 0.05], b: [0, 0.9, 0.05], r: [0.09, 0.08] }];
  const arms = armar(leer({ nombre: 'Braulio', piel: { tipo: 'caparazon' }, brazos: { cuantos: 2, mano: 'pinza', hace: 'toca', lleva: { que: 'guitarra de madera', formas } } }), 'dibujo').miembros.filter(m => m.codo && !m.pierna);
  assert.equal(arms.length, 2);
  // Both hands are in front of the belly, at the instrument.
  for (const arm of arms) assert.ok(arm.nace[2] + arm.reposo[2] > 0.2, JSON.stringify(arm.reposo));
});

test('who sleeps in a hammock lies on it, and a mermaid hangs her tail over the rock', () => {
  const formas = [{ t: 'caja', p: [0, 0, 0], r: [0.9, 0.08, 0.5] }];
  const sleeper = leer({ nombre: 'Nando', cuerpo: { postura: 'tumbado' }, extras: [{ que: 'hamaca tejida', en: 'espalda', formas }, { que: 'parche', en: 'pecho', formas }] });
  assert.equal(sleeper.monta.que, 'hamaca tejida');
  assert.deepEqual(sleeper.extras.map(extra => extra.en), ['pecho']);
  const rock = [{ t: 'bola', p: [0, -0.2, 0], r: [0.9, 0.6, 0.8] }], mermaid = armar(leer({ nombre: 'Maren', cuerpo: { postura: 'sentado' }, piernas: { cuantas: 0, tipo: 'pez' }, monta: { que: 'roca', formas: rock, mide: 1, asiento: [0, 0.4, 0] } }), 'dibujo');
  const tail = mermaid.tronco.formas.filter(f => f.t === 'lomo').map(f => f.P.at(-1)).filter(end => end[1] < 0.4);
  assert.ok(tail.length && tail.every(end => end[2] > 0.3), JSON.stringify(tail));
});

test('a turtle is not swallowed by its shell', () => {
  const built = armar(leer({ nombre: 'Tula', cuerpo: { postura: 'a cuatro patas', forma: 'huevo', ancho: 1.1, largo: 1.15 }, piernas: { cuantas: 4 }, extras: [{ pieza: 'caparazon', en: 'espalda', tamano: 1.4 }] }), 'dibujo');
  const spine = built.tronco.formas.find(f => f.t === 'lomo').P, long = spine.at(-1)[2] - spine[0][2];
  const shell = medir(built.piezas.find(p => p.t === 'formas' && medir(p.formas)[2][1] - medir(p.formas)[2][0] > 0.6).formas);
  assert.ok(shell[2][1] - shell[2][0] < long * 1.5, `${shell[2]} on ${long}`);
});

test('a hood holds the head and keeps the hair in, and empty sockets are deep', () => {
  const formas = [{ t: 'bola', p: [0, 0.05, -0.05], r: [0.92, 0.95, 0.88] }, { t: 'bola', p: [0, 0.02, 0.5], r: [0.64, 0.7, 0.5], hueco: true }];
  const plan = leer({ nombre: 'Abuela', cabeza: { forma: 'redonda', pelo: { tipo: 'rizado', largo: 1.2 }, orejas: { tipo: 'humanas' } }, extras: [{ pieza: 'libre', que: 'capucha morada', en: 'cabeza', formas }] });
  const [head] = armar(plan, 'dibujo').cabezas, hood = head.piezas.find(p => p.t === 'formas' && p.formas.some(f => f.hueco));
  const [wide, tall] = medir(hood.formas.filter(f => !f.hueco)), skull = medir(head.formas.filter(f => !f.hueco));
  assert.ok(wide[1] > skull[0][1] * 0.9 && tall[0] + hood.en[1] < skull[1][0] + 0.2, `${wide} ${tall} ${skull}`);
  assert.equal(plan.cabezas[0].pelo.largo, 0.3);
  const eye = tipo => armar(leer({ nombre: 'Hueso', cabeza: { forma: 'calavera', ojos: { tipo } } }), 'dibujo').cabezas[0].ojos[0];
  assert.ok(eye('vacios').r < eye('normal').r && eye('vacios').p[2] < eye('normal').p[2]);
});

test('a violin goes under the chin with its bow, and who sleeps on a hoard has it below', () => {
  const formas = [{ t: 'bola', p: [0, -0.4, 0], r: [0.4, 0.3, 0.1] }, { t: 'hueso', a: [0, 0, 0], b: [0, 0.8, 0], r: [0.05, 0.04] }], bow = [{ t: 'hueso', a: [0, -0.8, 0], b: [0, 0.8, 0], r: [0.03, 0.03] }];
  for (const j of [{ brazos: { cuantos: 2, hace: 'toca', lleva: { que: 'arco largo', formas: bow } }, extras: [{ que: 'violín', en: 'hombro', formas }] }, { brazos: { cuantos: 2, lleva: [{ que: 'arco', formas: bow, hace: 'toca' }, { que: 'violín viejo', formas }] } }]) {
    const plan = leer({ nombre: 'Rosco', ...j });
    assert.ok(plan.brazos[0].violin.arco);
    assert.equal(plan.extras.length, 0);
    const built = armar(plan, 'dibujo'), [fiddle] = built.fijas, box = medir(fiddle.formas), arms = built.miembros.filter(m => !m.pierna);
    assert.ok(box[2][1] > 0.3 && box[1][1] - box[1][0] < 1.6, JSON.stringify(box));
    assert.ok(arms.every(arm => arm.firme));
  }
  const coins = leer({ nombre: 'Ascua', cuerpo: { postura: 'tumbado' }, extras: [{ que: 'montón de monedas', en: 'suelo', formas }] });
  assert.equal(coins.monta.que, 'montón de monedas');
});

test('a cat has whiskers and a bear has not', () => {
  const of = nombre => armar(readCharacter(JSON.stringify({ nombre, que: nombre, cuerpo: { forma: 'huevo' }, cabeza: { forma: 'redonda', hocico: { tipo: 'corto' }, nariz: { tipo: 'gato' }, pelo: { tipo: 'corto' } }, piernas: { cuantas: 2 } })).plan, 'dibujo');
  const whiskers = plan => JSON.stringify(plan).split('0.013,0.008').length - 1;
  assert.ok(whiskers(of('Gato negro')) >= 3);
  assert.equal(whiskers(of('Oso pardo')), 0);
  assert.equal(whiskers(of('Bruja con su gato')), 0);
});

test('a granddaughter is not bald on top, and an old man may be', () => {
  const hair = que => leer({ nombre: 'Lola', que, cuerpo: { forma: 'huevo' }, cabeza: { forma: 'redonda', pelo: { tipo: 'lados' } } }).cabezas[0].pelo.tipo;
  assert.deepEqual(['Nieta que teje', 'Abuelo sabio'].map(hair), ['corto', 'lados']);
});

test('a drummer gets a stool, a dressed granny a blouse and a girl with a bow her hair', () => {
  const drums = { que: 'batería roja', en: 'delante', formas: [{ t: 'copa', p: [0, 0, 0], r: [0.5, 0.5], alto: 0.6 }, { t: 'bola', p: [0.6, 0.2, 0], r: [0.3, 0.2, 0.3] }] };
  const drummer = leer({ nombre: 'Tito', que: 'Baterista', cuerpo: { postura: 'sentado' }, cabeza: {}, extras: [drums] });
  assert.equal(drummer.monta?.tipo, 'taburete');
  const dressed = (que, ropa) => leer({ nombre: 'Lola', que, cuerpo: { postura: 'sentado' }, cabeza: { orejas: { tipo: 'humanas' } }, piel: { tipo: 'lisa' }, ropa }).ropa.map(({ tipo }) => tipo);
  assert.deepEqual(dressed('Abuela tejedora', ['falda', 'capa']), ['camiseta', 'falda', 'capa']);
  assert.deepEqual(dressed('Boxeador', ['bermudas']), ['bermudas']);
  assert.deepEqual(dressed('Abuela tejedora', ['vestido']), ['vestido']);
  const hair = sombrero => JSON.stringify(armar({ nombre: 'Lola', que: 'Niña', cuerpo: { forma: 'palo' }, cabeza: { forma: 'redonda', pelo: { tipo: 'coletas' }, sombrero } }, 'dibujo').cabezas[0].piezas);
  assert.notEqual(hair('lazo'), hair('chistera'));
});

test('a contrabass stands on the floor, tusks come out of the coat and a black coat keeps its folds', () => {
  const bass = { que: 'contrabajo', formas: [{ t: 'bola', p: [0, -0.5, 0], r: [0.5, 0.45, 0.2] }, { t: 'caja', p: [0, 0.5, 0], r: [0.06, 0.6, 0.05] }] };
  const player = armar({ nombre: 'Beto', que: 'Contrabajista', cuerpo: { forma: 'barril' }, cabeza: {}, brazos: { cuantos: 2, lleva: bass } }, 'dibujo');
  const hands = player.miembros.filter(m => m.firme && !m.pierna);
  assert.equal(hands.length, 2);
  assert.ok(hands.find(m => m.lado > 0).reposo[1] > hands.find(m => m.lado < 0).reposo[1]);
  const mammoth = piel => armar({ nombre: 'Brumo', que: 'Mamut', colores: { piel }, piel: { tipo: 'pelo' }, cuerpo: { postura: 'a cuatro patas' }, cabeza: {}, extras: [{ pieza: 'libre', que: 'colmillos', en: 'cara', formas: [{ t: 'hueso', a: [0.2, -0.4, 0.4], b: [0.5, 0, 0.7], r: [0.3, 0.3], espejo: true }] }] }, 'dibujo');
  const tusk = mammoth('#1a1512').cabezas[0].piezas.find(p => p.t === 'formas' && p.formas.some(f => f.t === 'hueso'));
  assert.ok(tusk.en[2] > 0);
  assert.equal(JSON.stringify(mammoth('#0d0a09').materias.piel), JSON.stringify(mammoth('#1a1412').materias.piel));
  assert.notEqual(JSON.stringify(mammoth('#1a1412').materias.piel), JSON.stringify(mammoth('#8a6a50').materias.piel));
});

test('tusks drawn with a furry head stay out of the coat, and houses rest on the shell that carries them', () => {
  const tusk = { t: 'hueso', a: [0.34, -0.15, 0.35], b: [0.56, 0.3, 0.5], r: [0.07, 0.07], color: '#f2e0b0', tipo: 'hueso', espejo: true };
  const mammoth = leer({ nombre: 'Peluso', que: 'Mamut', piel: { tipo: 'pelo' }, cabeza: { formas: [{ t: 'bola', p: [0, 0, 0], r: [0.5, 0.5, 0.5] }, tusk] } });
  assert.equal(mammoth.cabezas[0].formas.length, 1);
  assert.equal(mammoth.extras[0].que, 'colmillos');
  const town = [{ t: 'bola', p: [0, -0.4, 0], r: [0.9, 0.36, 0.7] }, { t: 'caja', p: [0.6, 0.14, 0], r: [0.1, 0.1, 0.1] }, { t: 'copa', p: [0.6, 0.3, 0], r: [0.14, 0.02], alto: 0.12 }];
  const turtle = armar({ nombre: 'Lenta', que: 'Tortuga', cuerpo: { forma: 'huevo', postura: 'a cuatro patas' }, cabeza: {}, piernas: { cuantas: 4 }, extras: [{ pieza: 'libre', que: 'pueblo sobre caparazón', en: 'espalda', tamano: 2, formas: town }] }, 'dibujo');
  assert.ok(turtle.piezas.some(p => p.t === 'formas' && p.formas.length === 3));
});

test('an elephant that dances in a tutu stands on two legs, and one that walks keeps its four', () => {
  const elephant = que => leer({ nombre: 'Filo', que, cuerpo: { postura: 'a cuatro patas' }, cabeza: {}, piernas: { cuantas: 4 }, extras: [{ pieza: 'libre', que: 'tutú', en: 'cintura', formas: [{ t: 'copa', p: [0, 0, 0], r: [0.9, 0.5], alto: 0.3 }] }] });
  const dancer = elephant('Elefante bailarina');
  assert.deepEqual([dancer.cuerpo.postura, dancer.piernas.cuantas, dancer.brazos[0].pose], ['de pie', 2, 'arriba']);
  assert.equal(elephant('Elefante de circo').piernas.cuantas, 4);
});

test('a wide drawn brim tips back and the eyes stay under it', () => {
  const brim = { t: 'copa', p: [0, -0.5, 0], r: [1, 1], alto: 0.08 }, crown = { t: 'copa', p: [0, -0.1, 0], r: [0.55, 0.3], alto: 0.7 }, band = { t: 'anillo', p: [0, -0.4, 0], R: 0.56, r: 0.06, eje: 'y' };
  const witch = extras => armar({ nombre: 'Lúa', que: 'Bruja', cabeza: { forma: 'redonda', ojos: { cuantos: 2, tamano: 1.2 } }, extras }, 'dibujo').cabezas[0];
  const hatted = witch([{ pieza: 'libre', que: 'sombrero de bruja', en: 'cabeza', formas: [brim, crown, band] }]), bare = witch([]);
  const hat = hatted.piezas.find(p => p.t === 'formas');
  assert.ok(hat.formas[0].M.R[1][2] < -0.2);
  assert.ok(hatted.ojos[0].r < bare.ojos[0].r);
});

test('a cow is not a pipe on legs, and a dachshund is', () => {
  const long = (que, piernas) => leer({ nombre: 'Lola', que, cuerpo: { postura: 'a cuatro patas', largo: 2 }, piernas: { cuantas: 4, largo: piernas } }).cuerpo.largo;
  assert.equal(long('Vaca lechera', 0.8), 1.6);
  assert.equal(long('Perro salchicha', 0.8), 2);
  assert.equal(long('Perro bajito', 0.3), 2);
});

test('a braid hangs behind the head, a skirt goes round the waist and flat ice lies under the feet', () => {
  const parts = extras => { const { plan } = readCharacter(JSON.stringify({ nombre: 'Lola', cuerpo: { forma: 'palo' }, cabeza: { forma: 'redonda' }, piernas: { cuantas: 2 }, extras: [{ pieza: 'libre', ...extras }] })); return armar(plan, 'dibujo'); };
  const braid = parts({ que: 'trenza con cintas', en: 'cabeza', formas: [{ t: 'hueso', a: [0, 0.2, 0], b: [0, -0.8, 0], r: [0.1, 0.1] }] }).cabezas[0].piezas.at(-1).formas[0];
  assert.ok(braid.a[2] < -0.5 && braid.b[2] < 0);
  const skirt = parts({ que: 'falda de volantes', en: 'cintura', formas: [{ t: 'copa', p: [0, -0.5, 0], r: [1, 0.35], alto: 1 }] }).piezas.at(-1);
  assert.equal(skirt.en[0], 0);
  const ice = parts({ que: 'pista de hielo', en: 'suelo', formas: [{ t: 'copa', p: [0, 0, 0], r: [1, 1], alto: 0.1 }] }).piezas.at(-1);
  assert.ok(Math.abs(ice.en[0]) < 0.01 && ice.en[1] < 0.05);
});

test('people smile with an even row of teeth and keep a face round their eyes', () => {
  const head = tamano => armar(readCharacter(JSON.stringify({ nombre: 'Eva', cuerpo: { forma: 'pera' }, piel: { tipo: 'lisa' }, cabeza: { forma: 'redonda', nariz: { tipo: 'boton' }, pelo: { tipo: 'coletas' }, ojos: { cuantos: 2, tamano }, boca: { gesto: 'sonrisa', dientes: 'humanos', labios: '#d07080' } }, piernas: { cuantas: 2 } })).plan, 'dibujo').cabezas[0];
  const [row, ...more] = head(1).dientes;
  assert.equal(more.length, 0);
  assert.equal(row.sitios.length, row.n);
  assert.ok(Math.abs(row.sitios[0][2] - row.sitios.at(-1)[2]) < 0.01);
  assert.equal(head(1.6).ojos[0].r, head(1.9).ojos[0].r);
  assert.ok(head(1).ojos[0].pestanas);
});

test('ruffles are not a steering wheel, and a bow drawn lying down keeps its size', () => {
  const stick = (a, b) => ({ t: 'hueso', a, b, r: [0.03, 0.03], color: '#4a2a14' });
  const card = leer({ nombre: 'Nicanor', que: 'Pingüino', brazos: { cuantos: 2, lleva: { que: 'paraguas cerrado con volantes', formas: [stick([0, -0.9, 0], [0, 0.8, 0])] } } });
  assert.equal(card.brazos[0].lleva[0].que, 'paraguas cerrado con volantes');
  assert.notEqual(card.brazos[0].sujeta, 'levanta');
  assert.equal(leer({ brazos: { cuantos: 2, lleva: { que: 'volante', formas: [stick([0, 0, 0], [0, 1, 0])] } } }).brazos[0].lleva[0], null);
});
