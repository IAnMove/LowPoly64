// Reads the pattern sheet of a puppet, written by a language model or by a person.
// Everything gets a value that can be sewn; what is not understood is named in `notes`.
import { hex, oneOf, readCard } from '../card.js';
import { ICONS, PATTERNS } from './shapes.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const num = (v, d, a, b) => { v = typeof v === 'string' ? parseFloat(v) : v; return clamp(Number.isFinite(v) ? v : d, a, b); };
const obj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const list = v => (Array.isArray(v) ? v : v === undefined || v === null || v === 'none' ? [] : [v]).filter(Boolean);
const none = v => v === undefined || v === null || v === false || v === 'none' || v === 'no';
const vec = (v, d, m = 4) => Array.isArray(v) ? d.map((e, i) => num(v[i], e, -m, m)) : d;
const color = (v, d) => none(v) ? d : typeof v === 'number' ? v & 0xffffff : typeof v === 'object' ? hex(v.color, d) : hex(v, d);

export const FABRICS = ['fleece', 'felt', 'velvet', 'fur', 'shag', 'feathers', 'knit', 'towel', 'satin', 'metal', 'plastic', 'glass', 'glow'];
const FABRIC_WORDS = { leather: 'satin', silk: 'satin', wool: 'knit', crochet: 'knit', foam: 'fleece', cotton: 'felt', cloth: 'felt', wood: 'felt', stone: 'velvet', rubber: 'plastic', gold: 'metal', silver: 'metal', brass: 'metal', plush: 'fleece', ceramic: 'plastic', ice: 'glass', crystal: 'glass', light: 'glow', hair: 'fur', sequins: 'metal', scales: 'velvet', slime: 'plastic', bone: 'felt', paper: 'felt' };
const fabric = (v, d) => { const s = String(v ?? '').toLowerCase().trim(); return FABRICS.includes(s) ? s : FABRIC_WORDS[s] ?? FABRICS.find(f => s.includes(f)) ?? d; };
const pattern = (v, base) => {
  const kind = oneOf(v?.kind ?? v, PATTERNS, null) ?? (/patch/i.test(v?.kind ?? v) ? 'spots' : null);
  return kind ? { kind, color: color(v.color ?? base, undefined), scale: num(v.scale ?? v.size, 1, 0.3, 3) } : undefined;
};

const FORM_WORDS = { sphere: 'ball', ellipsoid: 'ball', oval: 'ball', egg: 'ball', capsule: 'limb', stick: 'limb', bone: 'limb', rod: 'limb', horn: 'limb', cylinder: 'cone', disc: 'cone', drum: 'cone', frustum: 'cone', tube: 'path', curve: 'path', tentacle: 'path', torus: 'ring', arch: 'ring', flat: 'sheet', cutout: 'sheet', plate: 'sheet', leaf: 'sheet', cube: 'box', cap: 'dome', half: 'dome' };
const FORMS = ['ball', 'limb', 'path', 'box', 'cone', 'ring', 'dome', 'sheet'];
const chaikin = P => P.flatMap((a, i) => { const b = P[(i + 1) % P.length]; return [[a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]]; });
function outline(v, soft) {
  let P = list(v).filter(p => Array.isArray(p) && p.length > 1).slice(0, 48).map(p => [num(p[0], 0, -4, 4), num(p[1], 0, -4, 4)]);
  if (P.length < 3) return undefined;
  if (soft) P = chaikin(chaikin(P));
  return P;
}
const icon = v => { const s = String(v ?? '').toLowerCase().trim(); return Object.hasOwn(ICONS, s) ? s : Object.keys(ICONS).find(k => s && s.includes(k)); };
function form(q) {
  let t = String(q.t ?? q.shape ?? q.type ?? '').toLowerCase().trim();
  const drawn = outline(q.outline ?? q.points, q.soft), known = icon(q.icon ?? q.fig ?? t);
  t = FORMS.includes(t) ? t : FORM_WORDS[t] ?? (drawn || known ? 'sheet' : list(q.path).length > 1 ? 'path' : q.a && q.b ? 'limb' : q.h ? 'cone' : 'ball');
  const R = Array.isArray(q.r) ? q.r : none(q.r) ? [] : [q.r], r = (i, d) => num(R[i] ?? R.at(-1), d, 0.012, 4);
  const o = { t, p: vec(q.p ?? q.at ?? q.pos, [0, 0, 0], 10), k: num(q.k, 0.08, 0, 0.6), color: color(q.color, undefined), fabric: none(q.fabric) ? undefined : fabric(q.fabric), mirror: q.mirror === true || undefined, cut: q.cut === true || undefined };
  if (q.pattern) o.pattern = pattern(q.pattern, q.color2);
  if (Array.isArray(q.turn ?? q.rot)) o.turn = vec(q.turn ?? q.rot, [0, 0, 0], 360);
  else if (q.turn) o.turn = [0, 0, num(q.turn, 0, -360, 360)];
  if (t === 'limb') {
    o.a = vec(q.a, [0, 0, 0], 10);
    o.b = vec(q.b, [0, 0.5, 0], 10);
    if (Math.hypot(...o.a.map((v, i) => v - o.b[i])) < 0.01) o.b[1] += 0.02;
    o.r = [r(0, 0.1), num(R[1] ?? R[0], 0.1, 0.012, 4)];
  } else if (t === 'path') {
    o.path = list(q.path ?? q.points).filter(Array.isArray).slice(0, 14).map(p => vec(p, [0, 0, 0], 10));
    if (o.path.length < 2) o.path = [[0, 0, 0], [0, 0.6, 0]];
    o.r = [r(0, 0.1), num(R[1] ?? R[0], 0.1, 0.012, 4)];
  } else if (t === 'ring') {
    o.r = [num(q.R ?? (R.length > 1 ? R[0] : 0.4), 0.4, 0.03, 4), num(q.R === undefined && R.length > 1 ? R[1] : R[0], 0.06, 0.012, 1.5)];
    o.axis = oneOf(q.axis, ['x', 'y', 'z'], 'y');
  } else if (t === 'cone') {
    o.r = [r(0, 0.4), num(R[1] ?? R[0], 0.4, 0.012, 4)];
    o.h = num(q.h ?? q.height ?? R[2], 0.4, 0.02, 5);
  } else if (t === 'sheet') {
    o.outline = drawn ?? ICONS[known ?? 'circle'];
    const s = drawn ? num(q.size, 1, 0.05, 4) : 0;
    o.r = drawn ? [s, s, num(q.thick, 0.05, 0.02, 0.6)] : [r(0, 0.4), num(R[1] ?? R[0], 0.4, 0.012, 4), num(q.thick, 0.05, 0.02, 0.6)];
  } else {
    o.r = [r(0, 0.3), r(1, 0.3), r(2, 0.3)];
    if (t === 'box') o.round = num(q.round, 0.3, 0.02, 0.98);
  }
  return o;
}
const forms = (v, max = 40) => list(v).filter(q => typeof q === 'object').slice(0, max).map(form);

const SPOTS = {
  top: [0, 1, 0], crown: [0, 0.8, -0.6], forehead: [0, 0.62, 0.8], face: [0, 0, 1], nose: [0, 0.05, 1], cheek: [0.7, -0.15, 0.75], side: [1, 0.1, 0], ear: [1, 0.25, 0], temple: [0.8, 0.6, 0.2], chin: [0, -0.9, 0.5], nape: [0, -0.2, -1], back: [0, 0.2, -1],
};
const BODY_SPOTS = { chest: [0, 0.3], belly: [0, 0.62], shoulder: [0.8, 0.08], hip: [1, 0.75], waist: [1, 0.55], back: [0, 0.35], rump: [0, 0.85], flank: [1, 0.5], neck: [0, 0.02], ground: [0, 1] };
// Where the body touches a thing, in the coordinates of the thing: hips on the
// seat, hands on the grips, soles on the points. The body goes to them.
const LIMBS = { hand: ['right hand', 'left hand'], foot: ['right foot', 'left foot'] };
function touching(value) {
  const T = obj(value), o = {}, point = v => Array.isArray(v) && v.length > 1 && !Array.isArray(v[0]) ? vec(v, [0, 0, 0], 12) : undefined;
  for (const [key, v] of Object.entries(T)) {
    const k = key.toLowerCase().replace(/[^a-z]/g, ''), limb = k.includes('hand') ? 'hand' : /foot|feet/.test(k) ? 'foot' : undefined;
    if (/seat|hip/.test(k)) o.seat = point(v) ?? point(v?.[0]);
    else if (limb) {
      const [R, L] = LIMBS[limb], many = Array.isArray(v?.[0]) ? v.map(point) : [point(v)];
      if (k.includes('left')) o[L] = many[0]; else if (k.includes('right')) o[R] = many[0]; else { o[R] = many[0]; if (many[1]) o[L] = many[1]; }
    }
  }
  for (const k of Object.keys(o)) if (!o[k]) delete o[k];
  return Object.keys(o).length ? o : undefined;
}
function piece(q, where) {
  if (typeof q !== 'object') return undefined;
  const F = forms(q.forms ?? (q.t || q.outline || q.icon ? [q] : [])), s = String(q.on ?? '').toLowerCase().replace(/[^a-z]/g, '');
  if (!F.some(f => !f.cut)) return undefined;
  const o = { what: String(q.what ?? q.name ?? '').slice(0, 40), forms: F, size: num(q.size, 1, 0.1, 4), fabric: fabric(q.fabric, 'felt'), color: color(q.color, 0xd8b070), mirror: q.mirror === true, grow: oneOf(q.grow, ['out', 'up', 'face'], undefined), sway: num(q.sway, 0, 0, 1) };
  if (q.turn) o.turn = Array.isArray(q.turn) ? vec(q.turn, [0, 0, 0], 360) : [0, 0, num(q.turn, 0, -360, 360)];
  const T = touching(q.touch);
  if (T) o.touch = T;
  if (q.hug === true) o.hug = true;
  // Around who has it, touching nothing: what a juggler throws, bees, thoughts.
  if (/^(air|aire)$/.test(s)) { Object.assign(o, { on: 'body', spot: 'air', at: [0, 0], behind: false, thrown: true }); if (Array.isArray(q.at)) o.loose = vec(q.at, [0, 0, 0.3], 6); if (num(q.n, 1, 1, 24) > 1) o.many = Math.round(num(q.n, 1, 1, 24)); return o; }
  if (/^(eye|eyes|ojo)$/.test(s)) o.tear = true;
  if (/beside|nextto/.test(s)) return Object.assign(o, { on: 'body', spot: 'ground', at: BODY_SPOTS.ground, behind: false, beside: true, left: Array.isArray(q.at) && num(q.at[0], 0, -9, 9) < 0, touch: undefined });
  const body = /body|torso/.test(s) || Object.keys(BODY_SPOTS).find(k => s.includes(k) && k !== 'back') && !/head/.test(s) || s === 'back' && where !== 'head';
  if (where === 'hand') return o;
  if (body && (where !== 'head' || s.includes('ground'))) {
    const k = Object.keys(BODY_SPOTS).find(n => s.includes(n)) ?? 'chest';
    o.on = 'body';
    o.spot = k;
    o.at = BODY_SPOTS[k];
    o.behind = k === 'back' || k === 'rump' || s.includes('back');
  } else {
    o.on = 'head';
    const k = Object.keys(SPOTS).find(n => s.includes(n)) ?? (/chest|belly|neck|front/.test(s) ? 'chin' : /should|hip|waist|flank/.test(s) ? 'side' : /rump/.test(s) ? 'back' : 'top');
    o.spot = k;
    o.dir = Array.isArray(q.dir) ? vec(q.dir, SPOTS[k]) : SPOTS[k];
  }
  if (Array.isArray(q.at) && num(q.at[0], 0, -2, 2) < -0.05 && !o.mirror) o.left = true;
  if (Array.isArray(q.at)) o.shift = [num(q.at[0], 0, -2, 2), num(q.at[1], 0, -2, 2)];
  if (Array.isArray(q.at) && q.at.length > 2) o.deep = num(q.at[2], 0, -2, 2);
  // Many of the same: spines, petals, scales.
  if (num(q.n, 1, 1, 60) > 1) { o.n = Math.round(num(q.n, 1, 1, 60)); o.area = oneOf(q.area, ['back', 'top', 'all', 'around', 'front', 'line'], 'back'); }
  return o;
}

// The hand can name a piece that is described further on: that piece goes to the hand.
const words = v => String(v ?? '').toLowerCase().normalize('NFD').replace(/[^a-z ]/g, '').split(' ').filter(w => w.length > 2);
const RIDDEN = /\b(moto|motocicleta|bici|bicicleta|triciclo|scooter|coche|tractor|barca|barco|trineo|motorbike|bike|bicycle|motorcycle|unicycle|tricycle|car|boat|sled)\b/i;
function handed(name, sheet, taken) {
  const W = words(name), all = [...list(sheet.pieces), ...list(sheet.head?.pieces)], q = typeof name === 'number' ? list(sheet.pieces)[name] : all.find(p => !taken.has(p) && words(p.what ?? p.name).some(w => W.includes(w)));
  // Nobody holds a bicycle in one hand.
  if (!q || taken.has(q) || /ground|floor/i.test(q.on ?? '') && RIDDEN.test(q.what ?? q.name ?? '')) return undefined;
  // Nor a friend who stands beside: the hand is only given to it.
  if (/beside/i.test(q.on ?? '') && [0, 1, 2].every(i => { const L = list(q.forms).flatMap(e => [e?.p, e?.a, e?.b, ...list(e?.path)].filter(Array.isArray).flatMap(v => { const r = Math.max(...[].concat(e.r ?? 0).map(Number)); return [v[i] - r, v[i] + r]; })); return Math.max(...L) - Math.min(...L) > 0.7; })) return undefined;
  taken.add(q);
  return piece(q, 'hand');
}

const HAIR = ['tower', 'bald', 'slick', 'quiff', 'sidepart', 'ponytail', 'pigtails', 'braids', 'mohawk', 'spikes', 'mullet', 'curls', 'afro', 'bob', 'bun', 'tuft', 'horsemane', 'mane', 'fringe', 'mop', 'short', 'long'];
const EARS = ['human', 'pointed', 'cat', 'round', 'rabbit', 'floppy', 'elephant', 'pig', 'cow', 'bat'];
const HEADWEAR = ['tophat', 'witch', 'beret', 'crown', 'tiara', 'chef', 'cowboy', 'sombrero', 'straw', 'pirate', 'fireman', 'helmet', 'cap', 'beanie', 'bowler', 'turban', 'graduation', 'headband', 'hood', 'mask', 'goggles', 'glasses', 'monocle', 'eyepatch', 'headphones', 'bubble', 'veil', 'bow', 'flower', 'halo'];
const HEADWEAR_WORDS = { hat: 'bowler', police: 'cap', sailor: 'beret', kippah: 'beanie', wizard: 'witch', antifaz: 'mask', domino: 'mask', visor: 'goggles', sunglasses: 'glasses', spectacles: 'glasses', astronaut: 'bubble', dome: 'bubble', scarf: 'hood', bandana: 'headband', ribbon: 'bow', laurel: 'headband' };
const CLOTHES = ['tshirt', 'shirt', 'jumper', 'suit', 'trunks', 'trousers', 'shorts', 'overalls', 'belt', 'jacket', 'vest', 'coat', 'robe', 'dress', 'skirt', 'tutu', 'apron', 'armour', 'cape', 'scarf', 'bowtie', 'tie', 'necklace', 'ruff', 'collar', 'sash', 'buttons', 'badge', 'band'];
const CLOTHES_WORDS = { sweater: 'jumper', pullover: 'jumper', hoodie: 'jumper', jersey: 'tshirt', top: 'tshirt', blouse: 'shirt', jumpsuit: 'suit', bodysuit: 'suit', leotard: 'suit', wetsuit: 'suit', uniform: 'suit', pants: 'trousers', jeans: 'trousers', dungarees: 'overalls', blazer: 'jacket', tuxedo: 'jacket', waistcoat: 'vest', gown: 'dress', kimono: 'robe', toga: 'robe', habit: 'robe', tunic: 'robe', poncho: 'cape', cloak: 'cape', armor: 'armour', breastplate: 'armour', cuirass: 'armour', necktie: 'tie', pearls: 'necklace', chain: 'necklace', emblem: 'badge', logo: 'badge', medal: 'badge', patch: 'badge', print: 'badge', stripe: 'band', bandage: 'band', shawl: 'scarf', bandolier: 'sash', kilt: 'skirt', briefs: 'trunks', swimsuit: 'trunks' };
const find = (v, L, W) => { const s = String(v ?? '').toLowerCase().replace(/[^a-z]/g, ''); if (!s) return undefined; return L.includes(s) ? s : W[s] ?? L.find(k => s.includes(k)) ?? W[Object.keys(W).find(k => s.includes(k))]; };

const BUILDS = {
  //        shoulders waist hips height belly
  normal: [1, 0.95, 1, 1, 0.2], hero: [1.36, 0.8, 0.82, 1.05, 0], slim: [0.72, 0.62, 0.7, 1.1, 0], round: [1.15, 1.5, 1.35, 0.9, 0.6], pear: [0.72, 1.05, 1.4, 1, 0.4], stout: [1.35, 1.45, 1.3, 0.95, 0.7],
  box: [1.15, 1.15, 1.15, 0.95, 0], child: [0.75, 0.75, 0.8, 0.75, 0.2], hourglass: [0.95, 0.62, 1.1, 1, 0], barrel: [1.05, 1.35, 1.05, 1, 0.2], hulk: [1.65, 1.2, 1, 1.1, 0], bell: [0.7, 0.95, 1.6, 1.1, 0],
};
const POSES = ['down', 'hips', 'up', 'wave', 'wide', 'point', 'crossed', 'chin', 'hold', 'behind', 'front'];
const HANDS = ['boxing', 'mitten', 'fist', 'claw', 'paw', 'fin', 'wing', 'hoof', 'pincer', 'hook', 'tentacle', 'none', 'hand'];
const FEET = ['shoe', 'boot', 'paw', 'bird', 'hoof', 'flipper', 'ball', 'heel', 'claw', 'none'];

function head(H, base, notes, taken) {
  const E = obj(H.eyes), M = obj(H.mouth), col = color(H.color, base), o = {
    shape: oneOf(H.shape, ['round', 'egg', 'box', 'drum', 'pear', 'top-heavy', 'cone', 'tall', 'jaw', 'wide', 'heart', 'custom'], 'round'), size: num(H.size, 1, 0.5, 1.6), wide: num(H.wide, 1, 0.5, 2), tall: num(H.tall, 1, 0.5, 2.2), deep: num(H.deep, 1, 0.5, 1.8),
    color: col, fabric: fabric(H.fabric, 'fleece'), tips: color(H.tips, undefined), pattern: pattern(H.pattern), face: color(H.face, undefined), forms: forms(H.forms), cheeks: color(H.cheeks ?? M.cheeks, undefined),
    mouth: { at: num(M.at, 34, 18, 55) / 100, size: oneOf(M.size, ['small', 'medium', 'huge'], 'medium'), smile: num(M.smile, 0.4, -1, 1), lips: color(M.lips, undefined), teeth: oneOf(M.teeth, ['two', 'fangs', 'tusks', 'row', 'sharp', 'one', 'none'], 'none'), tongue: color(M.tongue, 0xe0506a) },
  };
  if (!none(H.snout)) { const s = obj(H.snout); o.snout = { length: num(s.length, 0.6, 0.1, 2.6), width: num(s.width, 0.65, 0.2, 1.4), height: num(s.height, 0.55, 0.15, 1.1), color: color(s.color, undefined) }; }
  if (!none(H.beak)) { const s = obj(H.beak); o.beak = { kind: oneOf(s.kind, ['duck', 'hooked', 'long', 'bird'], 'bird'), length: num(s.length, 0.7, 0.2, 2.4), width: num(s.width, 0.6, 0.2, 1.2), color: color(s.color, 0xf6a821) }; delete o.snout; }
  o.eyes = none(H.eyes) && H.eyes !== undefined ? { count: 0 } : {
    count: Math.round(num(E.count, 2, 0, 9)), size: num(E.size, 1, 0.35, 2), gap: num(E.gap, 0.15, 0, 1.5), height: none(E.height) ? undefined : num(E.height, 0.6, 0, 1), mood: oneOf(/clos|shut/.test(E.mood) ? 'asleep' : E.mood, ['asleep', 'wide', 'sleepy', 'angry', 'sad', 'happy', 'neutral'], 'neutral'),
    iris: color(E.iris, undefined), white: color(E.white, 0xf7f2e6), pupil: num(E.pupil, 0.42, 0.15, 0.9), lid: color(E.lid, undefined), lashes: E.lashes ? color(E.lashes === true ? undefined : E.lashes, 0x1c1418) : undefined,
    place: oneOf(E.place, ['front', 'top', 'sides', 'stalks'], 'front'), kind: oneOf(E.kind ?? E.shape, ['button', 'glow', 'slit', 'ball'], 'ball'),
  };
  if (!none(H.brows)) { const b = obj(H.brows); o.brows = { color: color(H.brows === true ? undefined : b.color ?? H.brows, 0x3a2418), angle: num(b.angle, { angry: -0.7, sad: 0.6 }[o.eyes.mood] ?? 0.1, -1, 1), thick: num(b.thick, 1, 0.4, 2.5) }; }
  if (!none(H.nose)) { const n = obj(H.nose); o.nose = { shape: oneOf(n.shape, ['button', 'long', 'pig', 'human', 'hooked', 'cat', 'dog', 'flat', 'ball'], 'ball'), size: num(n.size, 1, 0.3, 2.5), color: color(n.color, undefined) }; }
  if (!none(H.ears)) { const e = obj(H.ears); o.ears = { shape: oneOf(e.shape ?? H.ears, EARS, 'human'), size: num(e.size, 1, 0.4, 2.5), color: color(e.color, col), inner: color(e.inner, undefined) }; }
  if (!none(H.hair)) { const h = obj(H.hair), s = String(h.style ?? H.hair).toLowerCase().replace(/[^a-z]/g, ''); if (s !== 'none') o.hair = { style: HAIR.find(k => s.includes(k)) ?? ({ updo: 'tower', beehive: 'tower', swept: 'slick', wavy: 'long', messy: 'mop', pompadour: 'quiff', plait: 'braids', crest: 'mohawk', combed: 'sidepart' })[s] ?? 'short', color: color(h.color, 0x5b3020), tips: color(h.tips, undefined), length: num(h.length, 1, 0.2, 3), volume: num(h.volume, 1, 0.3, 3), fringe: h.fringe === true }; }
  for (const k of ['beard', 'moustache']) if (!none(H[k])) { const b = obj(H[k]); o[k] = { style: String(b.style ?? '').toLowerCase(), color: color(b.color ?? (typeof H[k] === 'string' ? H[k] : undefined), o.hair?.color ?? 0x5b3020), size: num(b.size ?? b.length, 1, 0.3, 3) }; }
  o.wear = list(H.wear).slice(0, 5).flatMap(w => {
    const q = typeof w === 'string' ? { kind: w } : w, kind = find(q.kind, HEADWEAR, HEADWEAR_WORDS);
    if (!kind) { notes.push(['wear', String(q.kind).slice(0, 30)]); return []; }
    return [{ kind, color: color(q.color, undefined), color2: color(q.color2, undefined), size: num(q.size, 1, 0.5, 2), fabric: none(q.fabric) ? undefined : fabric(q.fabric), badge: icon(q.icon), right: /^(right|derech)/i.test(q.side ?? '') || undefined }];
  });
  o.pieces = list(H.pieces).filter(q => !taken.has(q)).slice(0, 8).map(q => piece(q, 'head')).filter(Boolean);
  // The trunk of an elephant hangs over the mouth, to one side, and does not open with it.
  if (o.snout && (/trunk|trompa/i.test(obj(H.snout).kind) || o.ears?.shape === 'elephant')) {
    const l = Math.max(1, o.snout.length), r = clamp(o.snout.width * 0.45, 0.2, 0.36), c = o.snout.color ?? o.color;
    if (!o.pieces.some(q => /trunk|trompa(?!\w)/i.test(q.what))) o.pieces.push(piece({ what: 'trunk', on: 'nose', color: c, fabric: o.fabric, sway: 0.25, forms: [{ t: 'path', path: [[0, 0.05, -0.25], [0, -0.02, 0.35], [0.12, -0.42 * l, 0.62], [0.32, -0.95 * l, 0.62], [0.62, -1.2 * l, 0.72], [0.92, -1.05 * l, 0.8]], r: [r, r * 0.5] }] }, 'head'));
    if (o.ears && o.ears.shape !== 'elephant') o.ears = { ...o.ears, shape: 'elephant', size: Math.max(1, o.ears.size) };
    delete o.snout; delete o.nose;
  }
  o.neck = none(H.neck) ? undefined : num(obj(H.neck).length ?? H.neck, 0, 0, 5);
  o.tilt = num(H.tilt, 0, -40, 40);
  return o;
}

/** The sheet, with every measure inside what can be sewn. */
export function readSheet(text) {
  const j = readCard(text), notes = [], taken = new Set(), A0 = obj(j.arms);
  // Pieces that were hung from the body or from the arms are pieces like any other.
  for (const from of [obj(j.body), A0]) if (Array.isArray(from.pieces)) { j.pieces = [...list(j.pieces), ...from.pieces]; delete from.pieces; }
  const held = (Array.isArray(A0.holds) ? A0.holds : [A0.holds]).map(h => typeof h === 'number' ? handed(h, j, taken) : none(h) ? undefined : typeof h === 'string' ? handed(h, j, taken) : piece(h, 'hand') ?? handed(h.what ?? h.name, j, taken));
  // Held with both hands, it is played: it hangs in front and the hands go to it.
  let both;
  if (Array.isArray(A0.holds) && typeof A0.holds[0] === 'string' && A0.holds[0] === A0.holds[1] && held[0]) { const q = [...list(j.pieces), ...list(obj(j.head).pieces)].find(p => words(p.what ?? p.name).some(w => words(A0.holds[0]).includes(w))); if (q?.mirror) held[1] = held[0] = { ...held[0], mirror: false }; else if (q) { taken.delete(q); held[0] = undefined; both = q; } } // A pair of drumsticks is one for each hand.
  // A guitar that hangs from who has it is played too, when the hands are free.
  if (!held.some(Boolean)) { const q = list(j.pieces).find(p => /^(guitarra|guitar|ukelele|ukulele|la[uú]d|lute|banjo|mandolina|mandolin|acorde[oó]n|accordion)\b/i.test(p?.what ?? '') && !/ground|floor/i.test(p.on ?? '')); if (q) { both = undefined; Object.assign(q, { on: 'belly', at: [0, 0.1], turn: /acor|accor/i.test(q.what) ? q.turn : [0, 0, -62], size: Math.max(num(q.size, 1, 0.1, 4), 1.1) }); A0.pose = ['hold', 'hold', ...list(A0.pose).slice(2)]; j.arms = A0; } }
  // Anything else held with both hands is taken by the two ends of its lower part.
  if (both && !both.touch) {
    const P = list(both.forms).flatMap(e => [e?.p, e?.a, e?.b, ...list(e?.path)]).filter(v => Array.isArray(v) && v.every(Number.isFinite)), Y = P.map(v => v[1]), low = Math.min(...Y), grip = P.filter(v => v[1] <= low + 0.3 * (Math.max(...Y) - low)), X = grip.map(v => v[0]), wide = Math.max(0.25, (Math.max(...X) - Math.min(...X)) / 2), mid = (Math.max(...X) + Math.min(...X)) / 2, z = Math.max(...grip.map(v => v[2] ?? 0));
    if (P.length) both.touch = { 'right hand': [mid - wide, low, z], 'left hand': [mid + wide, low, z] };
  }
  // A piece said to be "on the hand" goes to the first hand that is free.
  for (const q of list(j.pieces)) if (/hand|mano/i.test(q?.on ?? '') && !taken.has(q)) { const i = /left|izq/i.test(q.on) || held[0] ? 1 : 0; if (!held[i]) { taken.add(q); held[i] = piece(q, 'hand'); } }
  const B = none(j.body) || obj(j.body).build === 'none' ? undefined : typeof j.body === 'string' ? { build: j.body } : obj(j.body);
  const H = list(j.heads).filter(h => typeof h === 'object').slice(0, 5), lead = H[0] ?? obj(j.head), skin = color(lead.color ?? j.skin, 0x7b3f9e);
  const heads = (H.length ? H : [lead]).map(h => head(h, skin, notes, taken)), o = { v: 2, name: String(j.name || '?').slice(0, 40), what: String(j.what ?? '').slice(0, 60), say: String(j.say || 'Hola.').slice(0, 260), voice: oneOf(j.voice, ['squeaky', 'deep', 'low', 'mid', 'high'], 'mid'), pace: num(j.pace, 50, 0, 100), heads, notes };
  // One face may be asked for many times.
  const twins = Math.round(num(obj(j.head).count, 1, 1, 5));
  if (!H.length && twins > 1) while (heads.length < twins) heads.push(structuredClone(heads[0]));
  const N = obj(j.neck);
  o.neck = { length: num(N.length ?? (none(j.neck) ? undefined : j.neck), 0, 0, 5), thick: num(N.thick, 1, 0.4, 2), color: color(N.color, skin) };
  if (B) {
    const word = String(B.build ?? B.shape ?? '').toLowerCase(), kind = Object.keys(BUILDS).find(k => word.includes(k)) ?? ({ v: 'hero', strong: 'hero', muscular: 'hero', fat: 'round', chubby: 'round', ball: 'round', thin: 'slim', skinny: 'slim', square: 'box', robot: 'box', small: 'child' })[word] ?? 'normal', D = BUILDS[kind];
    o.body = {
      kind, shoulders: num(B.shoulders, D[0], 0.4, 2.4), waist: num(B.waist, D[1], 0.35, 2.4), hips: num(B.hips, D[2], 0.35, 2.4), height: num(B.height, D[3], 0.4, 2), belly: num(B.belly, D[4], 0, 1.6), square: num(B.square, kind === 'box' ? 1 : 0, 0, 1),
      stance: oneOf(B.stance, ['four', 'upright'], 'upright'), color: color(B.color, skin), fabric: fabric(B.fabric, heads[0].fabric), tips: color(B.tips, undefined), pattern: pattern(B.pattern), chest: color(B.chest ?? (typeof B.belly === 'string' ? B.belly : undefined), undefined), forms: forms(B.forms), custom: B.custom === true,
      below: oneOf(B.below, ['fishtail', 'snail', 'tentacles', 'coil', 'ghost', 'legs', 'none'], undefined), belowColor: color(B.belowColor, undefined),
    };
  }
  o.clothes = list(j.clothes).slice(0, 10).flatMap(c => {
    const q = typeof c === 'string' ? { kind: c } : c, kind = find(q.kind ?? q.type, CLOTHES, CLOTHES_WORDS);
    if (!kind) { notes.push(['clothes', String(q.kind).slice(0, 30)]); return []; }
    const drawn = outline(q.outline, q.soft), out = { kind, color: color(q.color, 0xd8352f), color2: color(q.color2, undefined), fabric: none(q.fabric) ? undefined : fabric(q.fabric), pattern: pattern(q.pattern, q.color2), sleeves: oneOf(q.sleeves, ['long', 'short', 'none'], undefined), length: num(q.length, 1, 0.3, 2.5), wide: num(q.wide, 1, 0.4, 2.5), collar: q.collar === true || q.collar === 'high' ? q.collar : undefined, size: num(q.size, 1, 0.2, 3) };
    if (kind === 'badge') Object.assign(out, { outline: drawn ?? ICONS[icon(q.icon ?? q.shape) ?? 'star'], behind: icon(q.behind), on: oneOf(q.on, ['belly', 'back', 'chest', 'shoulder'], 'chest'), at: vec(q.at, [0, 0]).slice(0, 2) });
    if (kind === 'band') Object.assign(out, { from: num(q.from, 0.4, 0, 1), to: num(q.to, 0.6, 0, 1) });
    return [out];
  });
  if (!none(j.arms)) {
    const A = obj(j.arms), P = Array.isArray(A.pose) ? A.pose : [A.pose, A.pose], count = Math.round(num(A.count, 2, 0, 8));
    const hand = Array.isArray(A.hand) ? A.hand[0] : A.hand;
    if (count) o.arms = {
      count, color: color(A.color, undefined), fabric: none(A.fabric) ? undefined : fabric(A.fabric), pattern: pattern(A.pattern), handColor: color(A.handColor ?? A.glove, undefined), thick: num(A.thick, 1, 0.35, 2.6), length: num(A.length, 1, 0.4, 2), muscle: num(A.muscle, o.body?.kind === 'hero' || o.body?.kind === 'hulk' ? 0.7 : 0, 0, 1.5),
      hand: oneOf(hand, HANDS, 'hand'), pose: Array.from({ length: count }, (_, i) => oneOf(/^hip/.test(P[i]) ? 'hips' : P[i] ?? (i > 1 ? ['wide', 'down', 'front'][(i >> 1) - 1] : P[0]), POSES, 'front')), holds: held.slice(0, count),
    };
  }
  // An animal with paws or hooves in front has them behind as well.
  const paws = { hoof: 'hoof', paw: 'paw', claw: 'claw' }[o.arms?.hand];
  // On four legs the front ones are legs too, not a pair of arms besides.
  const front = o.body?.stance === 'four' && o.arms && o.arms.count <= 2 && ['hoof', 'paw', 'claw'].includes(o.arms.hand) && !o.arms.holds.some(Boolean);
  const paint = o.arms?.handColor;
  // A crab shows its pincers.
  if (o.arms && ['fist', 'mitten', 'hand'].includes(o.arms.hand) && !o.arms.holds.some(Boolean) && /\b(boxea|boxe|boxing|boxer)/i.test([o.what, o.name, ...list(j.plan)].join(' '))) o.arms.hand = 'boxing';
  if (o.arms?.hand === 'pincer') o.arms.pose = o.arms.pose.map((p, i) => !o.arms.holds[i] && ['down', 'front'].includes(p) ? 'up' : p);
  if (front) delete o.arms;
  if (none(j.legs) && paws && o.body && !o.body.custom && !o.body.below) o.legs = { count: front ? 4 : 2, length: 1, thick: 1, foot: paws, footColor: paint, pose: 'stand' };
  if (!none(j.legs)) {
    const L = obj(j.legs), four = o.body?.stance === 'four';
    const count = Math.round(num(L.count ?? (typeof j.legs === 'number' ? j.legs : undefined), four ? 4 : 2, 0, 10));
    if (count) o.legs = { count: front && count === 2 ? 4 : count, length: num(L.length, 1, 0.3, 2.6), thick: num(L.thick, 1, 0.3, 2.6), color: color(L.color, undefined), fabric: none(L.fabric) ? undefined : fabric(L.fabric), pattern: pattern(L.pattern), foot: oneOf(L.foot, FEET, 'shoe'), footSize: num(L.footSize, 1, 0.5, 2.6), footColor: color(L.footColor, undefined), pose: oneOf(L.pose, ['sit', 'apart', 'run', 'stand'], 'stand') };
  }
  if (!none(j.tail)) { const T = obj(j.tail); o.tail = { length: num(T.length, 1, 0.2, 3), thick: num(T.thick, 1, 0.2, 4), curl: num(T.curl, 0.4, 0, 1), tip: oneOf(T.tip, ['tuft', 'arrow', 'fin', 'ball', 'spikes', 'fan', 'plumes', 'none'], T.tip === 'peacock' ? 'fan' : 'none'), color: color(T.color, undefined), tipColor: color(T.tipColor, undefined), fabric: none(T.fabric) ? undefined : fabric(T.fabric), pattern: pattern(T.pattern) }; }
  if (!none(j.wings)) { const W = obj(j.wings); o.wings = { kind: oneOf(W.kind ?? j.wings, ['bat', 'butterfly', 'insect', 'feather'], 'feather'), size: num(W.size, 1, 0.4, 2.2), color: color(W.color, undefined), color2: color(W.color2, undefined) }; }
  o.pieces = list(j.pieces).filter(q => !taken.has(q)).slice(0, 10).map(q => piece(q)).filter(Boolean);
  // Without a body, what was meant for it goes to the head, which is all there is.
  if (!o.body) { const L = list(j.pieces).filter(q => !taken.has(q)).slice(0, 10).map(q => piece(q, 'head')).filter(Boolean); o.pieces = L.filter(q => q.on === 'body'); heads[0].pieces.push(...L.filter(q => q.on !== 'body')); }
  // What was listed with the body but goes on the face is not lost.
  else { heads[0].pieces.push(...o.pieces.filter(q => q.on !== 'body')); o.pieces = o.pieces.filter(q => q.on === 'body'); }
  // What is on the floor belongs to the whole puppet, also when it was listed with the head.
  for (const k of heads) { o.pieces.push(...k.pieces.filter(q => q.on === 'body')); k.pieces = k.pieces.filter(q => q.on !== 'body'); }
  o.flies = j.flies === true;
  // What touches nothing but hands is in them: the bow of a cello, the bar of who lifts weights.
  if (o.arms) for (const q of [...o.pieces]) {
    const T = Object.keys(q.touch ?? {}), i = T.includes('right hand') ? 0 : 1;
    if (q.spot !== 'air' || !T.length || !T.every(k => /hand/.test(k)) || o.arms.holds[i] || i >= o.arms.count) continue;
    o.arms.holds[i] = { ...q, spot: 'hand', thrown: false, many: undefined, loose: undefined };
    o.pieces = o.pieces.filter(p => p !== q);
  }
  // What a juggler throws is in the air over the hands, even if it was listed with the head.
  if (o.body && o.arms && !o.pieces.some(q => q.thrown) && /malabar|juggl/i.test([o.what, ...list(j.plan)].join(' '))) {
    const THROWN = /pelota|bola|bal[oó]n|\bball|\baros?\b|\bmazas?\b|\bclubs?\b|naranja|manzana|lim[oó]n|\bpe(z|ces)\b|\bfish|huevo|\beggs?\b|plato|antorcha|torch|cuchillo|kni(fe|ves)|sart[eé]n|\bpans?\b|\bpins?\b|\bhoops?\b|\brings?\b|orange|apple|lemon|plate|estrella|star/i, thrown = q => !q.n && !q.behind && q.spot !== 'ground' && THROWN.test(q.what) && !/pecho|frente|badge|barra|equilibr|balanc/i.test(q.what);
    for (const q of o.pieces) if (thrown(q)) q.thrown = true;
    const up = heads[0].pieces.filter(q => q.spot === 'top' && thrown(q));
    if (up.length) { heads[0].pieces = heads[0].pieces.filter(q => !up.includes(q)); o.pieces.push(...up.map(q => ({ ...q, on: 'body', thrown: true }))); }
  }
  // What gives the character its name, a village on the head, is seen from afar: it grows, and so does what stands beside it.
  const key = words(o.what); for (const h of heads) { const up = h.pieces.filter(q => q.spot === 'top' && !q.n); if (up.some(q => words(q.what).some(w => w.length > 3 && key.includes(w)))) for (const q of up) q.size = Math.min(4, q.size * 1.45); }
  // A sleeve drawn as a loose piece is already on its arm.
  if (o.arms && o.body) o.pieces = o.pieces.filter(q => !(q.on === 'body' && q.spot === 'shoulder' && /^(manga|sleeve)\b/i.test(q.what)));
  // The helmet of an astronaut is a glass ball.
  if (/astronaut|cosmonaut|spaceman/i.test([o.what, ...list(j.plan)].join(' '))) for (const h of heads) for (const w of h.wear) if (w.kind === 'helmet') { w.kind = 'bubble'; h.pieces = h.pieces.filter(q => !/viso|visera/i.test(q.what)); }
  // Painted sheet metal, a yellow fridge or a red car, shines like enamel; only what is said to be gold or brass is of gold.
  const vivid = c => { const L = [c >> 16 & 255, c >> 8 & 255, c & 255], top = Math.max(...L); return top > 150 && (top - Math.min(...L)) / top > 0.6; };
  if (!/\b(oro|dorad|gold|lat[oó]n|brass|cobr|copper|bronc|bronze)/i.test([o.what, ...list(j.plan)].join(' '))) for (const q of [...heads, o.body]) if (q?.fabric === 'metal' && vivid(q.color)) q.fabric = 'plastic';
  // What floats on tentacles is a bell: they hang from the head itself, with hardly a body between.
  if ((o.flies || /medusa|jellyfish/i.test(o.what)) && o.body?.below === 'tentacles' && !o.body.custom && !o.clothes.some(c => !['cape', 'scarf', 'necklace', 'bowtie', 'tie', 'badge', 'tutu', 'skirt'].includes(c.kind))) {
    const wide = Math.min(2.2, heads[0].size * heads[0].wide);
    Object.assign(o.body, { floats: true, stance: 'upright', height: 0.42, shoulders: wide * 0.85, waist: wide * 1.05, hips: wide * 0.95, belly: 0 });
    o.neck.length = 0;
  }
  // Who sleeps has the eyes shut, and tears are seen.
  const told = [o.what, ...list(j.plan)].join(' ');
  if (/\b(dormid[oa]s?\b|durmiendo|ojos cerrados|asleep|sleeping|eyes (closed|shut)|closed eyes)/i.test(told)) for (const h of heads) if (h.eyes) h.eyes.mood = 'asleep';
  for (const q of [...o.pieces, ...heads.flatMap(h => h.pieces ?? [])]) if (q.tear || /l[aá]grima|\btears?\b/i.test(q.what)) { q.fabric = 'plastic'; for (const e of q.forms) delete e.fabric; }
  // Only the tail of a peacock has eyes on it.
  if (o.tail) o.tail.eyes = obj(j.tail).tip === 'peacock' || /pavo ?real|peacock|peahen/i.test([o.what, o.name, ...list(j.plan)].join(' '));
  // An animal to ride is a whole sheet of its own, level so that there is a back to sit on.
  if (!none(j.mount) && (obj(j.mount).head || list(obj(j.mount).heads).length)) {
    const { mount, company, ...animal } = j.mount;
    o.mount = readSheet({ name: 'Montura', ...animal });
    o.mount.scale = num(animal.scale, 1.25, 0.6, 2);
    const B = o.mount.body;
    if (B && !B.custom && !B.below) B.stance = 'four';
    if (B?.stance === 'four') delete o.mount.arms;
    // Big ears are folded back, so that the rider is seen.
    for (const h of o.mount.heads ?? []) if (h.ears) h.ears.size = Math.min(h.ears.size, h.ears.shape === 'elephant' ? 1 : 1.4);
  }
  return o;
}
/** Sheets of the new workshop carry their version, or a word that the old cards did not have. */
export const isSheet = j => Boolean(j && typeof j === 'object' && (j.v === 2 || j.clothes || j.pieces || j.heads || j.legs || Array.isArray(j.plan)));
