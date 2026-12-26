// A family, a couple, three pigs: several whole characters on one sheet. The
// sheet is the first of them; "company" holds the others, each with only what
// is different in it. They stand side by side and take turns to speak.
import { Box3, Group, Vector3 } from 'three';

const MOST = 4, SIDE = ['cabezas', 'miembros', 'heads'], own = ['company', 'plan', 'scale'];
const plain = value => !!value && typeof value === 'object' && !Array.isArray(value);
const scaleOf = value => { const n = Number(value); return n > 0 ? Math.max(0.3, Math.min(1.6, n)) : 1; };

function changed(base, change) {
  const out = { ...base };
  for (const [key, value] of Object.entries(change)) {
    if (value === undefined) continue;
    const was = out[key];
    if (plain(value) && plain(was)) out[key] = changed(was, value);
    // The heads and the limbs go one by one: each says only what changes in it.
    else if (SIDE.includes(key) && Array.isArray(value) && Array.isArray(was) && value.every(plain)) out[key] = value.map((item, i) => plain(was[i]) && (!item.pieza || item.pieza === was[i].pieza) ? changed(was[i], item) : item);
    else out[key] = value;
  }
  return out;
}

// A woman beside a man with a beard does not get his beard.
function shaved(sheet, change) {
  if (!change.head?.eyes?.lashes || !sheet.head) return sheet;
  const head = { ...sheet.head };
  for (const key of ['beard', 'moustache']) if (!change.head[key]) delete head[key];
  return { ...sheet, head };
}

/** The whole sheets of everybody on a sheet, the first one included. */
export function everybody(sheet) {
  const { company, ...first } = sheet;
  if (!Array.isArray(company)) return [first];
  return [first, ...company.filter(plain).slice(0, MOST).map(one => ({ ...shaved(changed(first, Object.fromEntries(Object.entries(one).filter(([key]) => !own.includes(key)))), one), scale: scaleOf(one.scale) }))];
}

/** Reads each one with the reader of its style. */
export const readTogether = read => answer => {
  let sheet = answer;
  if (typeof answer === 'string' && /"company"/.test(answer)) {
    try { sheet = JSON.parse(answer.slice(answer.indexOf('{'), answer.lastIndexOf('}') + 1)); } catch { /* The reader of the style mends what it can. */ }
  }
  if (!plain(sheet) || !Array.isArray(sheet.company)) return read(answer);
  const [first, ...others] = everybody(sheet), made = read(first);
  const company = others.flatMap(one => { try { return [{ ...read(one).plan, scale: one.scale }]; } catch { return []; } });
  if (company.length) made.plan = { ...made.plan, company };
  return made;
};

/** Several living characters that are moved, measured and saved as one. */
export function together(all, scales) {
  const [lead] = all, group = new Group(), places = all.map((one, i) => {
    const place = new Group(), { min, max } = one.alcance.caja, k = scales[i] ?? 1;
    place.scale.setScalar(k);
    place.add(one.raiz);
    group.add(place);
    return { place, left: min.x * k, right: max.x * k };
  });
  // The first in the middle and the others at both sides, close together; the small ones a step ahead.
  const line = [];
  places.forEach((p, i) => { if (i % 2) line.push(p); else line.unshift(p); });
  let x = 0;
  for (const p of line) { p.place.position.x = x - p.left; x += (p.right - p.left) * 0.94; }
  const middle = x / 2, box = new Box3(), size = new Vector3();
  places.forEach(({ place }, i) => {
    place.position.x -= middle;
    place.position.z = scales[i] < 0.8 ? 0.35 : 0;
    const { min, max } = all[i].alcance.caja, k = scales[i] ?? 1;
    box.union(new Box3(new Vector3(min.x * k + place.position.x, min.y * k, min.z * k + place.position.z), new Vector3(max.x * k + place.position.x, max.y * k, max.z * k + place.position.z)));
  });

  // Room at both sides: the arms and the hair are not in the measure.
  box.expandByVector(new Vector3(box.getSize(size).x * 0.06, 0, 0));

  const ground = all.map(one => one.y0 - lead.y0), many = key => all.some(one => one[key]) ? all.flatMap(one => one[key] ?? []) : undefined;
  let turn = 0, talks = 0;
  const whose = () => Math.floor(turn) % all.length;
  const shared = (get, set) => ({ enumerable: true, get, set: value => all.forEach((one, i) => set(one, value, i)) });
  const whole = {
    f: lead.f, raiz: group, cuerpo: lead.cuerpo, cuello: lead.cuello, mirar: lead.mirar, luces: many('luces') ?? [], alcance: { caja: box }, cabezas: many('cabezas'), miembros: many('miembros'), brazos: many('brazos'),
    sube: Object.defineProperties({}, Object.fromEntries(['x', 'v', 'meta'].map(key => [key, shared(() => lead.sube[key], (one, value) => { one.sube[key] = value; })]))),
    silaba(open) { const now = whose(); all.forEach((one, i) => one.silaba(i === now ? open : 0)); },
    paso(dt, t) {
      if (talks) turn = t / 1.7;
      const now = whose();
      all.forEach((one, i) => {
        one.habla = talks && i === now ? 1 : 0;
        if (one !== lead) one.mirar.copy(lead.mirar);
        one.paso(dt, t);
      });
    },
  };
  if (lead.hacer) whole.hacer = (...what) => all.forEach(one => one.hacer?.(...what));
  if (!whole.cabezas) delete whole.cabezas;
  if (!whole.miembros) delete whole.miembros;
  if (!whole.brazos) delete whole.brazos;
  return Object.defineProperties(whole, {
    y0: shared(() => lead.y0, (one, value, i) => { one.y0 = value + ground[i]; }),
    habla: { enumerable: true, get: () => talks, set: value => { talks = value; } },
    turno: { enumerable: true, get: () => turn, set: value => { turn = value; } },
    ...Object.fromEntries(['energia', 'bocaMano', 'ojosMano'].map(key => [key, shared(() => lead[key], (one, value) => { one[key] = value; })])),
  });
}
