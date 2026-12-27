// The joins of a request: which part of whom goes at which point of what. The model names the
// points and writes them, in fixed words, whatever the language of the request.

export const BODY = ['seat', 'right hand', 'left hand', 'hands', 'right foot', 'left foot', 'feet', 'belly', 'back', 'head', 'mouth', 'bottom', 'middle', 'facing'];
export const flat = text => String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Reads "Niña.seat on Balancín.left end". `names` are those of the parts; "Ratón 2" is the second copy. */
export function readJoins(rows, names) {
  const known = names.map(flat), joins = [];
  const whose = text => {
    const said = flat(text), exact = known.indexOf(said);
    if (exact >= 0) return { part: exact };
    const [, name, copy] = /^(.*\S)\s*#?([1-9])$/.exec(said) ?? [], at = known.indexOf(name);
    return at >= 0 ? { part: at, copy: copy - 1 } : undefined;
  };
  // "Niña.right hand": whose it is, and its point.
  const side = text => {
    const all = whose(text);
    if (all) return all;
    for (let dot = text.indexOf('.'); dot > 0; dot = text.indexOf('.', dot + 1)) { const one = whose(text.slice(0, dot)); if (one) return { ...one, point: text.slice(dot + 1).trim() }; }
  };
  for (const row of [rows ?? []].flat()) {
    // A name may hold one of those words: the first reading that finds both names is the good one.
    let from = 0, guest, host, relation;
    // "Tiger.through Hoop" is said for "Tiger through Hoop".
    const line = row && typeof row === 'object' ? Object.values(row).find(value => typeof value === 'string' && /\s(on|in)\s/.test(value)) : row;
    for (const text = typeof line === 'string' ? line.replace(/\.(on|in|inside|under|over|through|pulling|pushing|chasing|facing)\s/i, ' $1 ') : ''; from < text.length && !(guest && host);) {
      const found = /\s(on|in|inside|under|over|through|pulling|pushing|chasing|facing)\s/i.exec(text.slice(from));
      if (!found) break;
      const at = from + found.index;
      [guest, host, relation] = [side(text.slice(0, at).trim()), side(text.slice(at + found[0].length).trim()), found[1].toLowerCase()];
      from = at + 1;
    }
    if (guest && host && guest.part !== host.part) joins.push({ guest: guest.part, copy: guest.copy, body: guest.point?.toLowerCase(), relation, host: host.part, hostCopy: host.copy ?? 0, point: host.point });
  }
  return joins;
}

/** The protagonists of a place by name: "Gato 2" is the second of two equal ones. */
export const castNames = cast => cast.map(({ name }, i) => { const same = cast.filter(other => other.name === name); return same.length > 1 ? `${name} ${same.indexOf(cast[i]) + 1}` : String(name); });

/** What the protagonists touch of the things of a place: one list for each, empty when it touches nothing. */
export function castJoins(rows, cast, models) {
  const names = castNames(cast), all = readJoins(rows, [...names, ...Object.keys(models)]);
  return names.map((_, i) => {
    const own = all.filter(join => join.guest === i && join.host >= names.length && BODY.includes(join.relation === 'facing' ? 'facing' : join.body)), [first] = own;
    return own.filter(join => join.host === first.host && join.hostCopy === first.hostCopy).map(join => ({ body: join.relation === 'facing' ? 'facing' : join.body, point: join.point, model: Object.keys(models)[join.host - names.length], copy: join.hostCopy }));
  });
}

/** The joins of one copy of a part, when they say where its body touches something. */
export const joinsOf = (part, i) => (part.joins ?? []).filter(join => join.copy === undefined || join.copy === i);

/** The names of things that the joins touch and that nobody has listed. */
export function strangers(rows, names) {
  const known = names.map(flat), found = new Map();
  for (const row of [rows ?? []].flat()) {
    const [, who, name] = /^(.+?)\.[^.]+\s(?:on|in)\s([^.]+)\.[^.]+$/i.exec(typeof row === 'string' ? row.trim() : '') ?? [];
    if (name && !known.includes(flat(name)) && !known.includes(flat(name).replace(/\s*#?[1-9]$/, '')) && known.some(one => flat(who).startsWith(one))) found.set(flat(name), name.trim());
  }
  return [...found.values()];
}

const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** What is wrong with the points of a drawing, told to the model so that it can put it right. */
export function pointTrouble({ points = {}, free, bounds }, part, parts) {
  const guests = parts.filter(other => other.host === part && other.joins), trouble = [];
  const valid = value => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite), named = name => { const key = Object.keys(points).find(one => flat(one) === flat(name)); return key && valid(points[key]) ? points[key].map(v => v / 100) : undefined; };
  const asked = new Set([...guests.flatMap(guest => guest.joins.map(join => join.point)), ...(part.joins ?? []).filter(join => part.kind === 'object' && !BODY.includes(join.body)).map(join => join.body)].filter(Boolean));
  const boxes = free?.extents ?? [], real = (part.size ?? 1) / Math.max(0.01, ...(bounds?.size ?? [1]));
  for (const name of asked) {
    const at = named(name);
    if (!at) { trouble.push(`"${name}" has no point.`); continue; }
    const gap = Math.min(...boxes.map(({ center, size }) => Math.hypot(...at.map((v, i) => Math.max(0, Math.abs(v - center[i]) - size[i] / 2)))));
    if (Number.isFinite(gap) && gap > 0.07) trouble.push(`"${name}" is in the air, ${Math.round(gap * 100)} away from anything drawn.`);
  }
  for (const guest of guests.filter(({ kind }) => kind === 'character')) for (let i = 0; i < guest.count; i++) {
    const own = Object.fromEntries(joinsOf(guest, i).map(({ body, point }) => [body, point])), seat = named(own.seat), tall = guest.size ?? 1.7, who = guest.count > 1 ? `${guest.name} ${i + 1}` : guest.name;
    for (const body of ['hands', 'right hand', 'left hand']) {
      const hand = seat && named(own[body]), reach = hand && far(seat, hand) * real;
      if (reach > 0.8 * tall) trouble.push(`${who} sits at "${own.seat}" and cannot reach "${own[body]}": it is ${Math.round(reach / real * 100)} away and its arms reach ${Math.round(0.65 * tall / real * 100)}.`);
      if (hand && reach < 0.12 * tall) trouble.push(`"${own[body]}" is inside the body of ${who}: it must be in front, some ${Math.round(0.4 * tall / real * 100)} from "${own.seat}".`);
    }
  }
  return trouble.slice(0, 6);
}
