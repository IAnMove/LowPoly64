// Puppets with a look of their own: foam, crypt, court of dusk and cute. Each
// look has its cast, its instructions for a model and a way to be born. They
// are puppets, not figures joined from parts, so they have no counters.
import { Box3, Group, Vector3 } from 'three';
import { everybody, readTogether, together } from './company.js';

// `hilo`: the thread of the embroidery in the court of dusk.
const DUSK_THREAD = 0x9e6b29;
const NO_CARD = 'La respuesta no trae ninguna ficha de personaje.';
const seed = () => Math.random() * 1e9 | 0;
const listed = cast => Object.values(cast).map(plan => ({ name: plan.nombre, what: plan.que, plan }));
const reader = leer => answer => {
  let plan;
  try { plan = leer(typeof answer === 'string' ? answer : JSON.stringify(answer)); } catch { throw new Error(NO_CARD); }
  // The size in the scene is not part of the puppet, and is kept.
  const tall = Number(answer?.altura);
  if (tall > 0) plan.altura = tall;
  return { plan, notices: [] };
};
const prompt = guide => idea => ({ instructions: guide, brief: String(idea ?? '').trim().slice(0, 4000) });

async function gothic(dusk) {
  const [{ crear }, { leer }, azar, { GUIDE }, { FICHAS }, ideas] = await Promise.all([
    import('./gothic/criatura.js'), import('./gothic/leer.js'), import('./gothic/azar.js'), import('./gothic/guide.js'),
    dusk ? import('./gothic/fichas-ocaso.js') : import('./gothic/fichas-cripta.js'),
    dusk ? import('./gothic/ideas-ocaso.json').then(m => m.default) : [],
  ]);
  const read = reader(answer => leer(answer, { fino: dusk })), options = dusk ? { hilo: DUSK_THREAD } : {};
  return {
    prompt: prompt(GUIDE), read,
    create: plan => crear(plan, options),
    examples: [...listed(FICHAS), ...ideas.map(card => { const { plan } = read(card); return { name: plan.nombre, what: plan.que, plan }; })],
    invent: () => (dusk ? azar.engendrarOcaso : azar.engendrarCripta)(seed()),
    cross: (a, b) => azar.cruzar(a, b, seed()),
  };
}
async function cute() {
  const [{ crear }, { leer }, azar, { GUIDE }, { FICHAS }] = await Promise.all([
    import('./cute/criatura.js'), import('./cute/leer.js'), import('./cute/azar.js'), import('./cute/guide.js'), import('./cute/fichas.js'),
  ]);
  return { prompt: prompt(GUIDE), read: reader(leer), create: crear, examples: listed(FICHAS), invent: () => azar.engendrar(seed()), cross: (a, b) => azar.cruzar(a, b, seed()) };
}

const LOOKS = {
  'marioneta-espuma': { name: 'Marioneta de espuma', en: 'Foam puppet', light: 'Espuma', load: async () => (await import('./foam.js')).foam() },
  'marioneta-cripta': { name: 'Marioneta de la cripta', en: 'Crypt puppet', light: 'Cripta', load: () => gothic(false) },
  'marioneta-ocaso': { name: 'Marioneta del ocaso', en: 'Dusk puppet', light: 'Ocaso', load: () => gothic(true) },
  'marioneta-cute': { name: 'Marioneta cute', en: 'Cute puppet', light: 'Cute', stands: true, load: cute },
};
export const PUPPET_STYLES = Object.entries(LOOKS).map(([id, { name, en }]) => ({ id, name, en, puppet: true }));
export const isPuppet = style => Object.hasOwn(LOOKS, style);

// What it takes up. Hair, rags and sleeves are left out: their place is only known by the graphics card.
// Fleece is many copies of one skin, and the skin is enough.
function reach(root) {
  const all = new Box3(), one = new Box3(), tight = new Box3(), point = new Vector3();
  root.updateMatrixWorld(true);
  root.traverse(o => {
    if (!o.isMesh || !o.visible || (o.geometry.isInstancedBufferGeometry && !o.userData.u?.uNap) || 'BRAZO' in (o.material.defines ?? {}) || o.material.colorWrite === false) return;
    if (o.geometry.attributes.position.count < 200) return;
    o.geometry.computeBoundingBox();
    one.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
    // The box of a box that is turned is too big: some of the points themselves say it better.
    const at = o.geometry.attributes.position, step = Math.ceil(at.count / 1500);
    tight.makeEmpty();
    for (let i = 0; i < at.count; i += step) tight.expandByPoint(point.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld));
    all.union(one.intersect(tight.expandByScalar(0.04)));
  });
  // The end of an arm is known even if the arm is not.
  const end = new Vector3();
  root.traverse(o => { if (!o.userData.armEnd || all.isEmpty()) return; o.getWorldPosition(end); const m = (o.userData.armEnd === true ? 0.2 : o.userData.armEnd) + Math.max(0, end.z) * 0.3; /* What is nearer looks bigger. */ all.min.x = Math.min(all.min.x, end.x - m); all.max.x = Math.max(all.max.x, end.x + m); });
  return all;
}

// The stage treats it like a character from parts: light, size and feet on the ground.
function present(creature, { light, stands }) {
  creature.f = { ...creature.f, estilo: light, giro: 0 };
  creature.y0 = 0;
  creature.sube.x = creature.sube.meta = 1;
  for (let i = 0; i < 60; i++) creature.paso(1 / 60, i / 60);
  let box = reach(creature.raiz);
  if (box.isEmpty()) box = new Box3(new Vector3(-1, 0, -1), new Vector3(1, 2, 1));
  if (!stands) {
    creature.y0 = -box.min.y;
    box.translate(new Vector3(0, -box.min.y, 0));
    creature.paso(0.001, 1);
  }
  creature.luces ??= [];
  creature.alcance = { caja: box };
  return creature;
}

function turned(creature, angle) {
  if (!angle) return creature;
  const pivot = new Group();
  pivot.add(...creature.raiz.children);
  pivot.rotation.y = angle;
  creature.raiz.add(pivot);
  return creature;
}

const open = new Map();
export function openPuppets(style) {
  if (!open.has(style)) {
    const look = LOOKS[style];
    const loading = look.load().then(tools => ({
      ...tools, id: style, name: look.name, puppet: true, height: 1, read: readTogether(tools.read),
      perches: plan => everybody(plan).length === 1 && Boolean(tools.perches?.(plan)),
      create(plan) {
        const sheets = everybody(plan), made = sheets.map(sheet => present(turned(tools.create(sheet), sheet.sentado === true ? 0.55 : 0), look));
        return made.length > 1 ? together(made, sheets.map(sheet => sheet.scale ?? 1)) : made[0];
      },
    }));
    open.set(style, loading);
    loading.catch(() => open.delete(style));
  }
  return open.get(style);
}
