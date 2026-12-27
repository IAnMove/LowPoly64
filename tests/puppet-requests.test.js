import test from 'node:test';
import assert from 'node:assert/strict';
import { leer } from '../src/modules/characters/gothic/leer.js';
import { readSheet } from '../src/modules/puppets/tailor/read.js';
import { leer as readGothic } from '../src/modules/characters/gothic/leer.js';
import { leer as readCute } from '../src/modules/characters/cute/leer.js';
import { everybody, readTogether } from '../src/modules/characters/company.js';
import { companyBrief, freshTake, missing, takesQuestion, mountBrief } from '../src/modules/characters/takes.js';

const card = miembros => JSON.stringify({ nombre: 'Pabilo', materias: { piel: { tipo: 'piel' }, llama: { tipo: 'cera' } }, tronco: { formas: [{ t: 'bola', p: [0, -1, 0], r: [0.4, 0.8, 0.3], mat: 'piel' }] }, cabezas: [{ en: [0, 0.1, 0.1], formas: [{ t: 'bola', p: [0, 0.6, 0], r: [0.4, 0.4, 0.4], mat: 'piel' }] }], miembros });

test('two arms from the same shoulder are the right and the left one', () => {
  const { miembros } = leer(card([{ nace: [0.5, -0.2, 0.1], reposo: [0.9, 0, 0.8] }, { nace: [0.5, -0.2, 0.1], reposo: [0.8, -0.9, 0.3] }]));
  assert.deepEqual(miembros.map(m => m.espejo), [false, false]);
  assert.deepEqual(miembros.map(m => Math.sign(m.nace[0])), [1, -1]);
});

test('a candle is held beside the face and its flame burns', () => {
  const { miembros: [arm] } = leer(card([{ nace: [0.3, -0.2, 0.1], reposo: [0, 0, 0.6], lleva: { formas: [{ t: 'hueso', a: [0, -0.3, 0], b: [0, 0.4, 0], r: [0.06, 0.05], mat: 'piel' }, { t: 'bola', p: [0, 0.6, 0], r: [0.05, 0.1, 0.05], mat: 'llama' }] } }]));
  assert.ok(arm.reposo[0] > 0.5);
  assert.equal(arm.lleva.formas.length, 1);
  assert.equal(arm.lleva.piezas[0].t, 'llama');
});

test('what the model understood of the request wins over its words, in any language', async () => {
  const answer = (asks, ...takes) => ({ askModel: async () => ({ value: { asks, takes } }) });
  assert.match(takesQuestion('una herrera').instructions, /"asks".*"count".*"sex".*"rides"/);
  assert.equal(takesQuestion('una herrera').brief, 'The request: una herrera');
  // Languages that no list knows.
  assert.equal(await freshTake(answer({ count: 3, sex: 'any', rides: 'no' }, { sex: 'woman', look: 'Drei Hexen' }), 'drei Hexen'), 'Drei Hexen');
  assert.match(companyBrief('drei Hexen'), /"company"/);
  assert.ok(missing('drei Hexen', { head: {} }) && !missing('eine Hexe', { head: {} }));
  await freshTake(answer({ count: 1, sex: 'woman', rides: 'animal' }, { sex: 'woman', look: 'x' }), 'eine Reiterin');
  assert.match(mountBrief('eine Reiterin'), /"mount"/);
  // What it says beats what the words seem to say.
  await freshTake(answer({ count: 1, sex: 'any', rides: 'no' }, 'x'), 'dos caras, el villano');
  assert.equal(companyBrief('dos caras, el villano'), '');
  await freshTake(answer({ count: 1, sex: 'woman', rides: 'thing' }, { sex: 'woman', look: 'x' }), 'una niña en su caballo de cartón piedra');
  assert.match(mountBrief('una niña en su caballo de cartón piedra'), /"touch"/);
  assert.equal(await freshTake(answer({ sex: 'woman' }, { sex: 'man', look: 'er' }, { sex: 'woman', look: 'sie' }), 'eine Bäckerin', { random: () => 0 }), 'sie');
  // Somebody else may have asked already.
  await freshTake(answer(undefined, 'x'), 'zwei Eulen', { asks: { count: 2, sex: 'none', rides: 'no' } });
  assert.match(companyBrief('zwei Eulen'), /"company"/);
});

test('a thing says where the body touches it, and the body goes there', async () => {
  const { sewPuppet } = await import('../src/modules/puppets/tailor/figure.js');
  const chair = { what: 'x', on: 'ground', forms: [{ t: 'box', p: [0, 1, 0], r: [1, 0.2, 1] }], touch: { seat: [0, 1.2, 0], 'right foot': [-0.4, 0, 1.5], 'left foot': [0.4, 0, 1.5], nose: [1, 1, 1], 'left hand': 'no' } };
  const sheet = readSheet({ v: 2, head: { eyes: { count: 2, mood: 'closed' } }, body: {}, arms: {}, legs: { count: 2 }, pieces: [chair, { what: 'abeja', on: 'air', forms: chair.forms }] });
  assert.deepEqual(Object.keys(sheet.pieces[0].touch), ['seat', 'right foot', 'left foot']);
  assert.deepEqual([sheet.pieces[1].spot, sheet.pieces[1].thrown, sheet.heads[0].eyes.mood], ['air', true, 'asleep']);
  assert.equal(typeof sewPuppet, 'function');
});

test('what is drawn far from the hand comes back to it', () => {
  const { miembros: [arm] } = leer(card([{ nace: [0.5, -0.2, 0.1], reposo: [0.7, -0.9, 0.8], espejo: true, lleva: { formas: [{ t: 'caja', p: [0, -0.9, 0.5], r: [0.5, 0.4, 0.3], mat: 'piel' }] } }]));
  assert.deepEqual(arm.lleva.formas[0].p.map(v => +v.toFixed(2)), [-0.7, 0, 0.15]);
});

test('a family is several whole characters that say only what changes', () => {
  const sheet = { plan: ['x'], head: { color: '#fff', hair: { style: 'bob', color: '#000' } }, legs: { count: 2 }, company: [{ scale: 0.5, name: 'Hijo', head: { hair: { color: '#f00' } } }, 'nada', { scale: 9 }] };
  const [first, child, big] = everybody(sheet);
  assert.ok(!first.company && first.scale === undefined);
  assert.deepEqual([child.head.hair, child.legs, child.scale, big.scale], [{ style: 'bob', color: '#f00' }, { count: 2 }, 0.5, 1.6]);
  const { plan } = readTogether(one => ({ plan: { ...one, read: true }, notices: [] }))(JSON.stringify(sheet));
  assert.deepEqual([plan.company.length, plan.company[0].read, plan.company[0].name], [2, true, 'Hijo']);
  // Kept and opened again, it is the same family.
  assert.deepEqual(readTogether(one => ({ plan: one, notices: [] }))(plan).plan.company.map(one => one.scale), [0.5, 1.6]);
});

test('a couple that comes with one of them is asked for again', () => {
  assert.ok(missing('un dúo de enterradores', { head: {} }));
  assert.ok(!missing('un dúo de enterradores', { head: {}, company: [{}] }) && !missing('un enterrador', { head: {} }));
  const [, she] = everybody({ head: { beard: { style: 'long' }, moustache: {} }, company: [{ head: { eyes: { lashes: '#000' } } }] });
  assert.deepEqual(Object.keys(she.head), ['eyes']);
});

test('only who asks for several characters is told how to write them', () => {
  for (const idea of ['una familia de setas', 'tres cerditos albañiles', 'two twins']) assert.match(companyBrief(idea), /"company"/);
  for (const idea of ['un dragón de tres cabezas', 'una bombera', '']) assert.equal(companyBrief(idea), '');
});

test('"un" never builds a woman when there are men among the takes', async () => {
  const model = { askModel: async () => ({ value: { takes: ['Un sastre: una mujer joven con metro', 'Un sastre: un hombre calvo con tijeras', 'Un sastre: anciana con dedal'] } }) };
  assert.match(await freshTake(model, 'un sastre de prueba', { random: () => 0 }), /hombre/);
  const witches = { askModel: async () => ({ value: { takes: ['Un brujo con barba', 'Una bruja con verruga'] } }) };
  assert.match(await freshTake(witches, 'una bruja de prueba', { random: () => 0 }), /verruga/);
});

test('what was built is remembered for another day, so that the same request brings something else', async () => {
  const kept = new Map(), before = globalThis.localStorage, asked = [];
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: key => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) } });
  try {
    const model = { askModel: async question => { asked.push(question.brief); return { value: { takes: ['Un faro rojo'] } }; } };
    await freshTake(model, 'un faro de prueba', { random: () => 0 });
    const again = await import('../src/modules/characters/takes.js?another-day');
    await again.freshTake(model, 'Un faro  de prueba', { random: () => 0 });
    assert.doesNotMatch(asked[0], /Already made/);
    assert.match(asked[1], /Already made, imagine others: Un faro rojo/);
  } finally { Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: before }); }
});

test('who rides an animal brings a whole animal, and machines stay as pieces', () => {
  for (const idea of ['un caballero montado en su caballo', 'una jinete', 'un duende jinete de caracol', 'a mouse riding a hen']) assert.match(mountBrief(idea), /"mount"/);
  for (const idea of ['un gato montado en bici', 'una bruja montada en su escoba', 'un montañero', '']) assert.equal(mountBrief(idea), '');
  const sheet = readSheet({ v: 2, head: {}, mount: { scale: 9, head: {}, arms: { count: 2 }, body: { build: 'round' }, legs: { count: 4 }, mount: { head: {} } } });
  assert.deepEqual([sheet.mount.body.stance, sheet.mount.scale, sheet.mount.arms, sheet.mount.mount], ['four', 2, undefined, undefined]);
  assert.equal(readSheet({ v: 2, head: {} }).mount, undefined);
});

test('a knight without a head is built without one', () => {
  const { cabezas } = readGothic(JSON.stringify({ nombre: 'Sin', materias: { a: { tipo: 'metal', color: '#333' } }, tronco: { formas: [{ t: 'bola', p: [0, -0.6, 0], r: [0.6, 0.6, 0.5], mat: 'a' }] }, cabezas: [] }));
  assert.ok(cabezas.length === 1 && cabezas[0].oculta && !cabezas[0].ojos.length && !cabezas[0].cuello);
  assert.throws(() => readGothic('{"nombre":"Nada","cabezas":[]}'));
});

test('who sleeps shuts the eyes, and what goes on the face is not lost among the pieces of the body', () => {
  const tear = { what: 'lágrima', on: 'cheek', fabric: 'glass', forms: [{ t: 'ball', p: [0, 0, 0], r: [0.1, 0.1, 0.1] }] };
  const sheet = readSheet({ v: 2, what: 'Abuela dormida', head: { eyes: { count: 2, mood: 'sleepy' } }, body: {}, pieces: [tear] });
  assert.equal(sheet.heads[0].eyes.mood, 'asleep');
  assert.deepEqual([sheet.pieces.length, sheet.heads[0].pieces[0].what, sheet.heads[0].pieces[0].fabric], [0, 'lágrima', 'plastic']);
  assert.equal(readSheet({ v: 2, what: 'Abuela dormilona', head: { eyes: { count: 2, mood: 'sleepy' } } }).heads[0].eyes.mood, 'sleepy');
});

test('a pair drawn at the middle of a cute one keeps both, and a long wing stays long', () => {
  const { cabezas: [head], piezas: [wings] } = readCute(JSON.stringify({
    materias: { a: { tipo: 'fieltro', color: '#333333' } }, tronco: { formas: [{ t: 'bola', p: [0, 0, 0], r: [0.3, 0.3, 0.3], mat: 'a' }] },
    piezas: [{ en: 'espalda', espejo: true, formas: [{ t: 'silueta', fig: 'ala', p: [0.15, 0.3, 0], r: [0.1, 0.4], mat: 'a' }] }],
    cabezas: [{ formas: [{ t: 'bola', p: [0, 0.4, 0], r: [0.4, 0.4, 0.4], mat: 'a' }], piezas: [{ en: 'coronilla', espejo: true, formas: [{ t: 'hueso', a: [0.06, 0, 0], b: [0.14, 0.5, 0], r: [0.04, 0.03], mat: 'a' }] }] }],
  }));
  assert.ok(head.piezas[0].formas[0].espejo && Math.abs(head.piezas[0].formas[0].a[1]) < 0.06);
  assert.ok(wings.espejo && wings.dir[0] > 0 && wings.formas[0].r === 0.4 && wings.formas[0].lados[0] === 0.25);
});

test('the fire of a cute dragon comes out of its mouth, not up over its face', () => {
  const dragon = mat => readCute(JSON.stringify({
    materias: { a: { tipo: 'fieltro', color: '#333333' }, [mat]: { tipo: 'gelatina', color: '#ff8800' } },
    cabezas: [{ formas: [{ t: 'bola', p: [0, 0.4, 0], r: [0.4, 0.4, 0.4], mat: 'a' }], piezas: [{ en: 'morro', formas: [{ t: 'hueso', a: [0, 0, 0], b: [0, 0.6, 0], r: [0.08, 0.02], mat }] }] }],
  })).cabezas[0].piezas[0];
  assert.ok(dragon('fuego').gira?.[0] > 1 && !dragon('trompa').gira);
});

test('what a juggler throws is known to be in the air', () => {
  const ball = { what: 'pelota verde', on: 'chest', forms: [{ t: 'ball', p: [0, 0, 0], r: [0.3, 0.3, 0.3] }] };
  const sheet = what => readSheet({ v: 2, what, head: { eyes: { count: 2 } }, body: {}, arms: { count: 2, pose: ['up', 'up'] }, pieces: [ball, { ...ball, what: 'estrella del pecho' }] }).pieces.map(q => !!q.thrown);
  assert.deepEqual(sheet('Foca malabarista'), [true, false]);
  assert.deepEqual(sheet('Foca'), [false, false]);
});

test('the fire drawn with a cute head is a piece that leaves the mouth', () => {
  const { cabezas: [head] } = readCute(JSON.stringify({
    materias: { a: { tipo: 'fieltro', color: '#333333' }, fuego: { tipo: 'gelatina', color: '#ff8800' } },
    cabezas: [{ formas: [{ t: 'bola', p: [0, 0.4, 0], r: [0.4, 0.4, 0.4], mat: 'a' }, { t: 'bola', p: [0, 0.28, 0.62], r: [0.2, 0.2, 0.2], mat: 'fuego' }] }],
  }));
  assert.equal(head.formas.length, 1);
  assert.equal(head.piezas.at(-1).formas[0].mat, 'fuego');
});

test('knives listed with the head of a juggler are thrown, and what is balanced is not', () => {
  const piece = what => ({ what, on: 'top', forms: [{ t: 'limb', a: [0, 0, 0], b: [0, 0.5, 0], r: [0.08, 0.04] }] });
  const sheet = readSheet({ v: 2, what: 'Pingüino malabarista', head: { eyes: { count: 2 }, pieces: [piece('cuchillo rosa'), piece('barra con platos'), piece('mechón')] }, body: {}, arms: { count: 2, pose: ['up', 'wide'] } });
  assert.deepEqual(sheet.pieces.map(q => [q.what, q.thrown]), [['cuchillo rosa', true]]);
  assert.deepEqual(sheet.heads[0].pieces.map(q => q.what), ['barra con platos', 'mechón']);
});

test('groups, riders and he or she are understood in English and in Spanish', async () => {
  const { companyBrief, mountBrief } = await import('../src/modules/characters/takes.js');
  for (const idea of ['a rock band', 'a married couple dancing', 'twin sisters', 'some penguins', 'three little pigs', 'unos patos', 'hermanos músicos']) assert.ok(companyBrief(idea), idea);
  for (const idea of ['a band leader', 'a family doctor', 'a red robot', 'un dosel']) assert.ok(!companyBrief(idea), idea);
  for (const idea of ['a knight on a white horse', 'a girl on a camel', 'un niño en burro', 'a cowboy riding a bull']) assert.ok(mountBrief(idea), idea);
  for (const idea of ['a boy on a rocking horse', 'a witch riding a broom', 'a cat on a bicycle', 'a wolf on the moon', 'un caballo de madera']) assert.ok(!mountBrief(idea), idea);
});

test('a couple is two, though the model brings a third one', async () => {
  const { onlyAsked } = await import('../src/modules/characters/takes.js');
  const card = { head: {}, company: [{ scale: 1 }, { scale: 0.5 }] };
  assert.equal(onlyAsked('x', card, { count: 2 }).company.length, 1);
  assert.equal(onlyAsked('x', card, { count: 4 }), card);
  assert.equal(onlyAsked('x', card), card);
});

test('the pipes of an organ in front of a dark player go behind, so that the face is seen', () => {
  const organ = { t: 'formas', en: [0, -0.3, 1.2], formas: [{ t: 'caja', p: [0, -0.3, 0], r: [1, 0.5, 0.3], mat: 'a' }, { t: 'hueso', a: [0, 0, 0], b: [0, 2.3, 0], r: [0.1, 0.1], mat: 'a' }] };
  const { piezas } = readGothic(JSON.stringify({ nombre: 'Tubos', materias: { a: { tipo: 'metal', color: '#833' } }, tronco: { formas: [{ t: 'bola', p: [0, -0.6, 0], r: [0.4, 0.6, 0.3], mat: 'a' }] }, piezas: [organ], cabezas: [{ en: [0, 0.1, 0.1], formas: [{ t: 'bola', p: [0, 0.6, 0], r: [0.4, 0.4, 0.4], mat: 'a' }] }] }));
  assert.deepEqual(piezas.map(q => [q.formas[0].t, q.en[2] > 0]), [['caja', true], ['hueso', false]]);
});

test('a child stays a child in every take, and a bow that only touches a hand is held', async () => {
  const model = { askModel: async () => ({ value: { asks: { count: 1, sex: 'man', age: 'child', rides: 'thing' }, takes: [{ sex: 'man', age: 'adult', look: 'calvo' }, { sex: 'man', age: 'child', look: 'pecoso' }] } }) };
  assert.equal(await freshTake(model, 'un niño de prueba', { random: () => 0 }), 'pecoso');
  const bow = { what: 'arco', on: 'air', touch: { 'right hand': [0, 0, 0] }, forms: [{ t: 'limb', a: [-1, 0, 0], b: [1, 0, 0], r: [0.05, 0.05] }] };
  const sheet = readSheet({ v: 2, head: {}, body: {}, arms: { count: 2 }, pieces: [bow] });
  assert.deepEqual([sheet.pieces.length, sheet.arms.holds[0].what, sheet.arms.holds[0].thrown], [0, 'arco', false]);
});

test('what stands on the floor is never sewn to a head, also when it was listed with it', () => {
  const cup = on => ({ what: 'taza', on, forms: [{ t: 'ball', p: [0, 0.5, 0], r: [0.5, 0.5, 0.5] }] });
  for (const on of ['beside', 'ground', 'air']) {
    const sheet = readSheet({ v: 2, head: { shape: 'round', pieces: [cup(on)] }, pieces: [cup(on)] });
    assert.deepEqual([(sheet.heads ?? [sheet.head])[0].pieces.length, sheet.pieces.length], [0, 2], on);
  }
});
