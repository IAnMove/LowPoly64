// From one sentence to the pieces that have to be built. The model reads the sentence, in any
// language, and says in fixed words what the code must know.
import { BODY, readJoins, strangers } from './joins.js';
import { bottled, carryThePlace, CLIMBS, COUPLE, endsOf, FAMILY, FLYING, groupOf, HOOP, NUMBERS, overTheHurdle, plain, RESTS, seated, shareTheRide, TREE } from './guess.js';
export const KINDS = ['character', 'object', 'scene'];
const MOST = 4, COPIES = 8;

export const partsGuide = `You sort one request for a 3D editor into the things that must be built. You do not design them. The request comes in any language and may say things in any way: you understand it, and the program only reads your fields. Return JSON only: {"language":"English","group":"","look":"","parts":[{"kind":"character|object|scene","name":"2-4 words","is":"one noun","brief":"...","pose":"standing","size":1.7,"count":1,"family":false,"differ":false,"shared":false,"flies":false}],"joins":[]}
language: the English name of the language of the request. group: "close" when they dance together, embrace or kiss, "round" when they are around something or in a circle, such as a campfire or a game at a table, or "". look: "puppet", "dark puppet" or "cute puppet" only if the request says it is a puppet, "cute" only if it asks for something cute, or "".
character: one being that should move: person, animal, monster, robot, or a thing that the request itself gives a face, feelings or a trade. It may have any number of heads, arms, legs, eyes or tails.
object: one thing without a life of its own: tool, vehicle, building, furniture, plant, food. A vehicle that travels or explores (a submarine, a ship, a rocket) is still an object.
scene: a place with its surroundings, light and weather. At most one. The ground on which somebody stands (the moon, a beach, a street) is a scene and never an object.
Most requests are ONE part. Use more, up to ${MOST}, only when the request names several things that deserve their own model, such as a creature inside a place.
When the request says WHERE it happens (on the moon, in a castle, at the beach, inside a kitchen), there is always one scene part for that place, with the things they use in it.
In a request with a place, its furniture, its plants and ordinary people belong to the scene. Creatures and named protagonists are characters, and the scene brief must leave them out and keep open floor for them.
A group whose members do or play different things (a band, a crew, a family) is one character part for each different member, up to 3, each brief with its own look and its own instrument or task.
A character part is ONE body. Two or more beings are never a single part with count 1: "three mice" is one part with count 3, "a couple" or "a boy hugging his bear" is two parts, and the brief of each speaks of one of them.
Two or more on the SAME thing (a sled, a tandem, a gondola, a sofa, a broom in the air): the thing is an object part, shared false, and they are joined to it. "Tres ratones en un trineo": an object "Trineo" with room for three, and a character "Ratón", count 3, "Un ratón sentado en el trineo". A tree or a pole that one climbs is an object part too.
is: what it is in one plain noun in Spanish, whatever the language of the request: "niña", "escoba", "árbol". name and brief go in the language of the request.
age: only for a person or for who has a clear age in the request, what fits it: child | young | adult | old. A daughter on the shoulders of her father is a child.
pose: only for a character, what its body does: standing | walking | running | jumping | sitting | lying | riding (on an animal or a vehicle) | flying | dancing | hanging (by its hands, from what is above it).
brief: say again everything the person asked about that part, in their language, with every number, colour, material, pose and style. Never drop a count such as "three heads". Do not add ideas.
What ONE character holds, wears, rides, uses or sits on is not a part, even when it is an animal or a machine: a knight on a giant snail, a girl on a dragon, a bear chopping a log are ONE character part. Say it in the brief of that character, with what it does with it.
shared: true only for an object that two or more of the characters carry or hold together (a chest, a ladder, a banner, a giant cake). It is then its own object part, and the briefs of the characters do not repeat it.
flies: true only for a character that is up in the air in this request, flying or floating. The scene brief then says what it flies over or between, at full size, and that the air is open there.
joins: how the parts touch each other, one string per contact: "<name>.<place of its body> on <name>.<point>". You invent the points and name them in English; whoever models the thing will put them where you say, and the bodies adapt to them. Places of a body: seat (its bottom, sitting or astride), right hand, left hand, hands, right foot, left foot, feet, belly (hugging or climbing it), facing (what it looks at). Every name in a join is the name of a part: when two ride one bicycle, the bicycle is a part. What they carry together (shared) needs no joins. Say every contact that matters: who rides has seat, hands and feet; who plays something big has hands, and seat if there is one.
"Two children on a seesaw": "Girl.seat on Seesaw.left seat", "Girl.hands on Seesaw.left handle", "Boy.seat on Seesaw.right seat", "Boy.hands on Seesaw.right handle". "A koala up a tree": "Koala.belly on Tree.trunk". Hanging by one hand: "Monkey.right hand on Lamp.arm". Lying on something: "Cat.belly on Piano.top". Copies have a number, and each its own point: "Mouse 1.seat on Sled.front", "Mouse 2.seat on Sled.back". A thing on another: "Cake.bottom on Table.top". A character may be the one that is touched: "Parrot.feet on Pirate.right shoulder", "Boy.seat on Father.shoulders".
Without contact, or for a whole body, the same with other words and no points: "Cow under Saucer", "Tiger through Hoop", "Horse over Fence" (in the air above it), "Fish inside Tank", "Ox pulling Cart", "Miner pushing Cart" (the one who pushes comes first), "Dog chasing Car". With a scene part, only the joins between the other parts.
A small thing in a bottle, a jar or a snow globe is ONE object, not a scene. What a creature carries on its back, even a whole village, is not a part either.
size: its largest measure in metres in real life. count: how many equal copies, 1 to ${COPIES}. family: true only when one part stands for a whole family of alike animals, grown up and little ones: "a family of ducks" is one part, count 4. When the request names them (father, mother, two cubs), each is a part with its own size and family is false. differ: true when copies must not look alike, such as the two of a couple.
Example. "Dos gatos jugando al ajedrez en la luna": {"language":"Spanish","group":"","look":"","parts":[{"kind":"scene","name":"La luna","is":"luna","brief":"La superficie de la luna, con cráteres, la Tierra en el cielo y una mesa de ajedrez en el centro, con sitio libre a los lados","size":14,"count":1},{"kind":"character","name":"Gato","is":"gato","brief":"Un gato sentado que juega al ajedrez","pose":"sitting","size":0.7,"count":2}],"joins":[]}`;

const words = {
  character: /^(character|personaje|creature|criatura|monster|monstruo|animal|person|persona|being|actor|robot)/i,
  scene: /^(scene|escena|place|lugar|set|stage|environment|world|mundo)/i,
  object: /^(object|objeto|prop|thing|cosa|vehicle|building|item)/i,
};
const kindOf = value => KINDS.find(kind => words[kind].test(String(value ?? '').trim()));
const yes = value => /^(true|yes|s[ií])$/i.test(String(value));
const within = (value, low, high, other) => Number.isFinite(+value) && +value > 0 ? Math.min(high, Math.max(low, +value)) : other;

// The rock of a mermaid, the hammock of who sleeps: one character makes its own seat, to its
// measure. Given apart as well, there would be two, and nobody on the second.
function withoutSeats(parts) {
  const people = parts.filter(part => part.kind === 'character');
  if (people.length !== 1 || people[0].count !== 1) return;
  if (people[0].joins) return;
  const [person] = people, where = readWhere(person.where), rest = person.pose ? [] : RESTS.exec(plain(person.brief))?.[4].split(/[^a-z]+/).slice(0, 5) ?? [];
  const seat = parts.findIndex(part => part.kind === 'object' && part.count === 1 && (person.pose
    ? ['sitting', 'lying', 'riding'].includes(person.pose) && where?.how === 'on' && !where.within && sameName(part, where.name)
    : !(TREE.test(plain(part.name)) && part.size > 2) && plain(part.name).split(/[^a-z]+/).some(word => word.length > 3 && rest.includes(word))));
  if (seat < 0) return;
  const [{ name, brief }] = parts.splice(seat, 1);
  delete person.where;
  if (brief.length > name.length + 12) person.brief += ` (${name}: ${brief})`;
}

const AGES = ['child', 'young', 'adult', 'old'];
const POSES = ['standing', 'walking', 'running', 'jumping', 'sitting', 'lying', 'riding', 'flying', 'dancing', 'hanging'];
const SEATS = { facing: 'facing', row: 'forward', side: 'side' }, GROUPS = ['close', 'round'], LOOKS = ['puppet', 'dark puppet', 'cute puppet', 'cute'];
const RELATION = /^\s*(pulling|pushing|chasing|climbing|through|tirando de|empujando(?: a)?|persiguiendo(?: a)?|on top of|on|under|over|inside|in|encima de|por encima de|sobre|en lo alto de|dentro de|en|debajo de|bajo)\s+(.+)$/i;
// "on Escenario": how, and the name of what. The model sometimes answers in the language of the request.
function readWhere(where) {
  const [, said, name] = RELATION.exec(where ?? '') ?? [];
  if (!said) return;
  const how = /^(pull|tira)/i.test(said) ? 'pulling' : /^(push|empuj)/i.test(said) ? 'pushing' : /^(chas|persig)/i.test(said) ? 'chasing' : /^climb/i.test(said) ? 'up' : /^through/i.test(said) ? 'through' : /^(under|debajo|bajo)/i.test(said) ? 'under' : /^(over|por encima)/i.test(said) ? 'over' : 'on';
  return { said, name, how, within: /^(inside|in|dentro de|en)$/i.test(said) };
}
// The names are the model's own, in any alphabet.
const nameWords = text => plain(text).split(/[^\p{L}\p{N}]+/u).filter(word => word.length > 2);
const sameName = (part, name) => plain(part.name) === plain(name).trim() || nameWords(part.name).some(word => nameWords(name).includes(word));

// Two that go on a broom which is nobody's part: each one would bring its own.
function sharedSeat(parts, idea) {
  const cast = parts.filter(part => part.kind === 'character' && readWhere(part.where)?.how === 'on');
  if (cast.length !== parts.length || parts.length >= MOST || cast.reduce((sum, part) => sum + part.count, 0) < 2) return;
  const names = cast.map(part => readWhere(part.where).name), [name] = names;
  if (names.some(other => plain(other) !== plain(name)) || cast.some(part => sameName(part, name))) return;
  parts.unshift({ kind: 'object', brief: `${name} (${idea})`, name: name.slice(0, 48), size: 1.3 * Math.max(...cast.map(part => part.size ?? 1.6)), shared: false, where: '', count: 1 });
}

// Who waits for whom: the boat, the pirate in it, the parrot on its shoulder.
const depth = part => { let n = 0; for (let one = part; one.host && n < MOST; one = one.host) n++; return n; };

// Small models wrap, rename and repeat. Whatever arrives, there is always
// something to build: the sentence as the person wrote it.
export function readParts(answer, idea) {
  const list = [answer?.parts ?? answer?.partes ?? answer?.builds ?? answer].flat();
  const parts = [], told = list.some(row => POSES.includes(row?.pose));
  for (const row of list) {
    const kind = kindOf(row?.kind ?? row?.type ?? row?.tipo);
    if (!kind || parts.length === MOST || (kind === 'scene' && parts.some(p => p.kind === kind))) continue;
    const text = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
    const brief = text(row.brief ?? row.description).slice(0, 3000) || idea;
    // "Tres ratones", said of one single body: the number is how many there are.
    const many = kind === 'character' && !(row.count > 1) ? NUMBERS[/^\s*([a-z]+) (?!head|eye|leg|arm|cabez|ojo|pata|brazo)/.exec(plain(brief))?.[1]] : undefined;
    const family = kind === 'character' && (told ? yes(row.family) && row.count > 1 : yes(row.family) || FAMILY.test(plain(brief)));
    parts.push({
      kind, brief, ...(family && { family }),
      name: (text(row.name) || brief).slice(0, 48),
      size: within(row.size, 0.1, 40, undefined),
      shared: kind === 'object' && yes(row.shared),
      ...(kind === 'character' && (yes(row.flies) || (told ? row.pose === 'flying' : FLYING.test(brief))) && { flies: true }),
      ...(kind === 'character' && POSES.includes(row.pose) && { pose: row.pose }),
      ...(kind === 'character' && AGES.includes(row.age) && { age: row.age }),
      ...(typeof row.is === 'string' && row.is.trim() && { is: text(row.is).slice(0, 48) }),
      ...(kind === 'object' && Object.hasOwn(SEATS, row.seats ?? '') && { seats: SEATS[row.seats] }),
      ...(kind === 'character' && yes(row.differ) && { differ: true }),
      where: text(row.where),
      count: kind === 'scene' ? 1 : many ?? Math.max(family && !told ? 3 : 1, Math.round(within(row.count, 1, COPIES, 1))),
    });
  }
  // A thing that the joins name and the list forgot: the bicycle of the grandmother and her grandson.
  if (told) for (const name of strangers(answer?.joins, parts.map(part => part.name))) if (parts.length < MOST && !parts.some(part => part.kind === 'scene')) {
    const users = parts.filter(part => part.kind === 'character');
    parts.push({ kind: 'object', brief: `${name} (${idea})`, name: name.slice(0, 48), size: 1.2 * Math.max(...users.map(part => part.size ?? 1.6), 0.2), shared: false, where: '', count: 1 });
  }
  // The joins keep the parts themselves: the list changes from here on.
  const joins = readJoins(answer?.joins, parts.map(part => part.name)).map(join => ({ ...join, guest: parts[join.guest], host: parts[join.host] }));
  // One hand on it and nobody else's: it is held, and not carried between several.
  const holds = thing => joins.filter(({ guest, host, body }) => host === thing && guest.kind === 'character' && /hand/.test(body ?? '')), alone = thing => { const list = holds(thing); return list.length > 0 && list.every(({ guest, copy }) => guest === list[0].guest && copy === list[0].copy) && list[0].guest.count === 1; };
  for (const part of parts) if (part.shared && alone(part)) part.shared = false;
  for (const join of joins) if (join.host.kind !== 'scene' || join.relation !== 'on') {
    const { guest, host, relation, body } = join, touches = ['on', 'in', 'facing'].includes(relation) && (guest.kind === 'character' ? BODY.includes(relation === 'facing' ? 'facing' : body) : join.point || body);
    // What they carry together is held between them, and nobody goes to it.
    if (host.shared && guest.kind === 'character' && /hand/.test(body ?? '')) continue;
    if (touches && host.kind !== 'scene') (guest.joins ??= []).push({ ...join, body: relation === 'facing' ? 'facing' : body });
    else {
      // Who is under what somebody holds is known below, once all the joins are read.
      if (guest.kind === 'object' && relation === 'over' && host.kind === 'character') (guest.covers ??= []).push(host);
      if (guest.kind === 'character' && relation === 'under' && host.kind === 'object') (host.covers ??= []).push(guest);
      guest.where ||= `${relation} ${host.name}`;
    }
  } else join.guest.where ||= `on ${join.host.name}`;
  // A mother with her hands on her baby holds it: the baby goes to her arms, and not she to the baby.
  for (const part of parts) if (part.kind === 'character' && part.count === 1 && part.joins?.every(({ body, host }) => /hand/.test(body) && host === part.joins[0].host)) {
    const [{ host: held }] = part.joins;
    if (held.kind !== 'character' || held.count !== 1 || !(held.size < 0.6 * part.size) || held.joins?.some(({ host }) => host !== part)) continue;
    delete part.joins;
    part.holds = held.name;
    held.joins = [{ guest: held, host: part, relation: 'in', body: 'held', point: 'arms', hostCopy: 0 }];
  }
  for (const part of parts) if (part.joins) {
    // Each copy needs its own point, and all of them hang from one thing.
    const [{ host }] = part.joins, mine = part.joins.filter(join => join.host === host), every = Array.from({ length: part.count }, (_, i) => mine.some(join => join.copy === i));
    part.joins = part.count > 1 && !every.every(Boolean) ? undefined : mine;
    if (part.joins) { part.anchor = host; if (host.kind === 'object' && part.size && host.size > 6 * part.size) host.size = 6 * part.size; }
    else { delete part.joins; part.where ||= `on ${host.name}`; }
  }
  // An umbrella over a girl and her dog: she holds it, and it is as high and wide as they need.
  for (const part of parts) if (part.covers) {
    const holder = parts.find(other => other.kind === 'character' && other.count === 1 && other.anchor === part && other.joins.every(({ body }) => /hand|facing/.test(body)));
    if (holder) {
      part.where = '';
      part.covers = [...new Set([holder, ...part.covers])];
      for (const other of part.covers) if (other !== holder && !other.anchor) Object.assign(other, { anchor: holder, sheltered: true });
    } else delete part.covers;
  }
  // "Un gatito abrazado por un robot": asked like that, the card that comes back is another robot.
  for (const part of parts) if (part.kind === 'character') {
    const [clause, , by] = /\s(por|by)\s+(?:un|una|el|la|los|las|su|a|an|the|his|her)\s+(.+)$/i.exec(part.brief) ?? [], said = plain(by).split(/[^a-z]+/);
    if (clause && parts.some(other => other !== part && other.kind === 'character' && plain(other.name).split(/[^a-z]+/).some(word => word.length > 2 && said.includes(word)))) part.brief = part.brief.slice(0, -clause.length);
  }
  withoutSeats(parts);
  if (told) {
    sharedSeat(parts, idea);
    // The village on the back of a turtle is hers, and not a place around her.
    const place = parts.findIndex(part => part.kind === 'scene' && parts.some(other => other.kind === 'character' && other.count === 1 && readWhere(part.where)?.how === 'on' && sameName(other, readWhere(part.where).name)));
    if (place >= 0) parts.splice(place, 1);
  } else {
    shareTheRide(parts, idea, MOST);
    carryThePlace(parts, idea);
  }
  // The two of a couple are not twins: each one gets a design of its own.
  for (const part of [...parts]) if (part.kind === 'character' && part.count > 1 && !part.family && (part.differ || !told && part.count === 2 && COUPLE.test(plain(idea)))) {
    // Each one keeps the points that were its own.
    const own = (from, to) => part.joins && { joins: part.joins.filter(({ copy = 0 }) => copy >= from && copy < to).map(join => ({ ...join, copy: (join.copy ?? 0) - from })) }, all = part.count;
    let left = all;
    const apart = [];
    while (left > 1 && parts.length + apart.length < MOST) apart.unshift({ ...part, count: 1, ...own(--left, left + 1) });
    parts.splice(parts.indexOf(part) + 1, 0, ...apart);
    Object.assign(part, own(0, left), { count: left });
  }
  // A ship inside a bottle is one thing: made apart, neither fits the other.
  const outer = parts.length === 2 && parts.some(part => part.kind === 'object') && parts.find(part => parts.some(other => other !== part && other.kind === 'object' && readWhere(other.where)?.within && sameName(part, readWhere(other.where).name)) && part.kind === 'scene' && part.size <= 3);
  if (outer || parts.length === 2 && parts.some(part => part.kind === 'object') && !told && bottled(parts, idea)) {
    const place = outer || parts.find(part => part.kind === 'scene');
    parts.splice(0, 2, { ...place, kind: 'object', name: idea.slice(0, 48), brief: idea, size: Math.max(0.3, Math.min(1, place.size ?? 0.3)), shared: false, where: '' });
  }
  if (parts.length === 2 && parts.every(part => part.kind === 'object' && part.count === 1 && part.size <= 3) && parts.some(part => /^\s*(inside|dentro de)\b/i.test(part.where ?? ''))) {
    const inner = parts.findIndex(part => /^\s*(inside|dentro de)\b/i.test(part.where ?? ''));
    parts.splice(inner, 1);
    delete parts[0].where;
  }
  if (!told) overTheHurdle(parts);
  // A ship in a bottle, a table with its cake: something this small is no place, and alone in a room nobody sees it.
  if (parts.length === 1 && parts[0].kind === 'scene' && parts[0].size <= 3) Object.assign(parts[0], { kind: 'object' });
  if (!parts.length) return [{ kind: 'object', brief: idea, name: idea.slice(0, 48), count: 1 }];
  // A single part is the whole request: nothing gets lost on the way.
  if (parts.length === 1) parts[0].brief = idea;
  // Something is shared only when there are hands enough.
  const hands = parts.reduce((n, part) => n + (part.kind === 'character' ? part.count : 0), 0);
  const thing = hands > 1 && parts.find(part => part.shared);
  for (const part of parts) {
    if (thing && part.kind === 'character') part.carries = thing.name;
    if (part !== thing) delete part.shared;
  }
  if (thing) thing.count = 1;
  // Whole in one picture: beside a dragon of twelve metres its knight is an ant.
  const cast = parts.filter(part => part.kind === 'character' && part.size), least = Math.min(...cast.map(part => part.size));
  if (cast.length > 1 && !parts.some(part => part.kind === 'scene')) for (const part of cast) part.size = Math.min(part.size, 3.5 * least);
  // "on Escenario": the part that has that name, and never itself nor one that waits for it.
  for (const part of parts) {
    const { said, name, how, within: into } = readWhere(part.where) ?? {};
    delete part.where;
    // Joined by its points: nothing about where is left to guess.
    if (part.anchor && !parts.includes(part.anchor)) { delete part.anchor; delete part.joins; }
    if (part.anchor && part.sheltered) { Object.assign(part, { host: part.anchor, how: 'sheltered' }); delete part.anchor; continue; }
    if (part.anchor && part.joins) { Object.assign(part, { host: part.anchor, how: 'joined' }); delete part.anchor; delete part.carries; continue; }
    if (!how || parts.some(other => other.kind === 'scene')) continue;
    const host = parts.filter(other => other !== part && !other.host && sameName(other, name))[0];
    if (host && part.kind === 'object' && host.kind === 'character' && part.count === 1 && ['pulling', 'pushing'].includes(how)) {
      // Said the other way round: a cart does not pull the miner, the miner moves the cart.
      if (parts.some(other => other.host === host)) continue;
      const moves = how === 'pushing' || !told && /push|empuj/i.test(`${part.brief} ${host.brief}`) ? 'pushing' : 'pulling';
      Object.assign(host, { host: part, how: moves });
      if (part.size > 2.5 * host.size) part.size = 2.5 * host.size;
    } else if (host && host.count === 1) {
      Object.assign(part, { host, how: how === 'over' && HOOP.test(plain(host.name)) ? 'through' : !told && how === 'on' && part.kind === 'character' && CLIMBS.test(plain(host.name)) && !/copa|encima|cima|\btop\b/.test(plain(part.brief)) ? 'up' : how });
      // Seen together: beside a saucer of 20 metres nobody finds the cow.
      const most = ({ on: 6, up: 6, pulling: 2.5, pushing: 2.5, chasing: 4 }[how] ?? 2.2) * part.size;
      if (host.size > most) host.size = most;
      // Somebody gets into it: a bath for an elephant is as large as an elephant.
      if (into && part.kind === 'character' && host.kind === 'object') Object.assign(part, { within: true }), host.size = Math.max(host.size, 1.3 * part.size);
    }
  }
  for (const part of parts) if (part.how === 'joined') (part.host.guests ??= []).push(part);
  // Two children sit on a seesaw and two friends in a canoe; they do not carry it.
  for (const part of parts) if (thing && !part.host && !part.joins && part.carries && thing.size > 1.4 * part.size && !parts.some(other => other.kind === 'scene')) {
    if (told ? ['sitting', 'riding', 'flying'].includes(part.pose) : nameWords(thing.name).some(word => plain(part.brief).includes(word)) && seated(part.brief)) Object.assign(part, { host: thing, how: 'on' });
  }
  for (const part of parts) if (part.host && part.how === 'on' && (!part.carries || part.carries === part.host.name) && (told ? ['sitting', 'riding', 'flying'].includes(part.pose) : seated(part.brief))) {
    delete part.carries;
    delete part.host.shared;
    const ends = part.host.seats ?? (told ? undefined : endsOf(part, part.host));
    if (ends && ends !== 'side') part.ends = ends;
  }
  const group = told ? GROUPS.find(name => name === answer.group) : groupOf(idea);
  if (group) parts.group = group;
  if (typeof answer?.language === 'string' && /^[\p{L} ()-]{3,30}$/u.test(answer.language)) parts.language = answer.language.trim();
  if (LOOKS.includes(answer?.look)) parts.look = answer.look;
  return parts.sort((a, b) => (b.kind === 'scene') - (a.kind === 'scene') || depth(a) - depth(b));
}
