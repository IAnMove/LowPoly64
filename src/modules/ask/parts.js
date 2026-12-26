// From one sentence to the pieces that have to be built.
export const KINDS = ['character', 'object', 'scene'];
const MOST = 4, COPIES = 8;

export const partsGuide = `You sort one request for a 3D editor into the things that must be built. You do not design them. Return JSON only: {"parts":[{"kind":"character|object|scene","name":"2-4 words","brief":"...","size":1.7,"count":1,"shared":false,"flies":false,"where":""}]}
character: one being that should move: person, animal, monster, robot, or a thing that the request itself gives a face, feelings or a trade. It may have any number of heads, arms, legs, eyes or tails.
object: one thing without a life of its own: tool, vehicle, building, furniture, plant, food. A vehicle that travels or explores (a submarine, a ship, a rocket) is still an object.
scene: a place with its surroundings, light and weather. At most one.
Most requests are ONE part. Use more, up to ${MOST}, only when the request names several things that deserve their own model, such as a creature inside a place.
When the request says WHERE it happens (on the moon, in a castle, at the beach, inside a kitchen), there is always one scene part for that place, with the things they use in it.
In a request with a place, its furniture, its plants and ordinary people belong to the scene. Creatures and named protagonists are characters, and the scene brief must leave them out and keep open floor for them.
A group whose members do or play different things (a band, a crew, a family) is one character part for each different member, up to 3, each brief with its own look and its own instrument or task.
A character part is ONE body. Two or more beings are never a single part with count 1: "three mice" is one part with count 3, "a couple" or "a boy hugging his bear" is two parts, and the brief of each speaks of one of them.
Two or more on the SAME thing (a sled, a tandem, a gondola, a sofa, a broom in the air): the thing is an object part, shared false, and they are "on" it. "Tres ratones en un trineo": an object "Trineo" with room for three, and a character "Ratón", count 3, "Un ratón sentado en el trineo", where "on Trineo".
brief: say again everything the person asked about that part, in their language, with every number, colour, material, pose and style. Never drop a count such as "three heads". Do not add ideas.
What ONE character holds, wears, rides, uses or sits on is not a part, even when it is an animal or a machine: a knight on a giant snail, a girl on a dragon, a bear chopping a log are ONE character part. Say it in the brief of that character, with what it does with it.
shared: true only for an object that two or more of the characters carry or hold together (a chest, a ladder, a banner, a giant cake). It is then its own object part, and the briefs of the characters do not repeat it.
flies: true only for a character that is up in the air in this request, flying or floating. The scene brief then says what it flies over or between, at full size, and that the air is open there.
where: only without a scene part, when one part is placed on another: "on <name>", "under <name>", "over <name>" (in the air above it: a horse that jumps a fence is two parts, the horse over the fence), "inside <name>", "pulling <name>" (harnessed in front of it), "pushing <name>" (behind it, the one who pushes and never the thing pushed), "chasing <name>" (running after it). A band on a stage: each musician "on Stage". A cow taken by a flying saucer: the cow is "under Saucer".
The brief of each part never asks for the other parts.
size: its largest measure in metres in real life. count: how many equal copies, 1 to ${COPIES}.
Example. "Dos gatos jugando al ajedrez en la luna": {"parts":[{"kind":"scene","name":"La luna","brief":"La superficie de la luna, con cráteres, la Tierra en el cielo y una mesa de ajedrez en el centro, con sitio libre a los lados","size":14,"count":1},{"kind":"character","name":"Gato","brief":"Un gato sentado que juega al ajedrez","size":0.7,"count":2}]}`;

const words = {
  character: /^(character|personaje|creature|criatura|monster|monstruo|animal|person|persona|being|actor|robot)/i,
  scene: /^(scene|escena|place|lugar|set|stage|environment|world|mundo)/i,
  object: /^(object|objeto|prop|thing|cosa|vehicle|building|item)/i,
};
const kindOf = value => KINDS.find(kind => words[kind].test(String(value ?? '').trim()));
// "Volando", "vuela", "flying": a flying saucer or a kite in its hand is not a flight.
const FLYING = /(^|[\s(,])(volando|vuela|sobrevolando|sobrevuela|planeando|levitando|flying over|flying through|flying between|flies|hovering|levitating)(?=$|[\s.,;)])/i;
const within = (value, low, high, other) => Number.isFinite(+value) && +value > 0 ? Math.min(high, Math.max(low, +value)) : other;

// The rock of a mermaid, the hammock of who sleeps: one character makes its own seat, to its
// measure. Given apart as well, there would be two, and nobody on the second.
const plain = text => String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const RESTS = /(^|[^a-z])(sentad|tumbad|acostad|recostad|durm|dormid|montad|montand|cabalg|sitting|seated|sits|lying|lies|sleep|asleep|rid(?:es|ing))[a-z]*\s(?:[^.;]*\s)?(sobre|encima de|en|on|in|upon|a lomos de)\s(.{0,40})/;
const NUMBERS = { dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 };
const FAMILY = /^\s*(?:una |la |a |the )?(?:familia (?:de |entera )|family of )/;
function withoutSeats(parts) {
  const people = parts.filter(part => part.kind === 'character');
  if (people.length !== 1 || people[0].count !== 1) return;
  const [person] = people, rest = RESTS.exec(plain(person.brief))?.[4].split(/[^a-z]+/).slice(0, 5) ?? [];
  const seat = parts.findIndex(part => part.kind === 'object' && part.count === 1 && plain(part.name).split(/[^a-z]+/).some(word => word.length > 3 && rest.includes(word)));
  if (seat < 0) return;
  const [{ name, brief }] = parts.splice(seat, 1);
  delete person.where;
  if (brief.length > name.length + 12) person.brief += ` (${name}: ${brief})`;
}

// Small models wrap, rename and repeat. Whatever arrives, there is always
// something to build: the sentence as the person wrote it.
export function readParts(answer, idea) {
  const list = [answer?.parts ?? answer?.partes ?? answer?.builds ?? answer].flat();
  const parts = [];
  for (const row of list) {
    const kind = kindOf(row?.kind ?? row?.type ?? row?.tipo);
    if (!kind || parts.length === MOST || (kind === 'scene' && parts.some(p => p.kind === kind))) continue;
    const text = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
    const brief = text(row.brief ?? row.description).slice(0, 3000) || idea;
    // "Tres ratones", said of one single body: the number is how many there are.
    const many = kind === 'character' && !(row.count > 1) ? NUMBERS[/^\s*([a-z]+) (?!head|eye|leg|arm|cabez|ojo|pata|brazo)/.exec(plain(brief))?.[1]] : undefined;
    const family = kind === 'character' && FAMILY.test(plain(brief));
    parts.push({
      kind, brief, ...(family && { family }),
      name: (text(row.name) || brief).slice(0, 48),
      size: within(row.size, 0.1, 40, undefined),
      shared: kind === 'object' && /^(true|yes|s[ií])$/i.test(String(row.shared)),
      ...(kind === 'character' && (/^(true|yes|s[ií])$/i.test(String(row.flies)) || FLYING.test(brief)) && { flies: true }),
      where: text(row.where),
      count: kind === 'scene' ? 1 : many ?? Math.max(family ? 3 : 1, Math.round(within(row.count, 1, COPIES, 1))),
    });
  }
  withoutSeats(parts);
  // A ship inside a bottle is one thing: made apart, neither fits the other.
  if (parts.length === 2 && parts.every(part => part.kind === 'object' && part.count === 1 && part.size <= 3) && parts.some(part => /^\s*(inside|dentro de)\b/i.test(part.where ?? ''))) {
    const inner = parts.findIndex(part => /^\s*(inside|dentro de)\b/i.test(part.where ?? ''));
    parts.splice(inner, 1);
    delete parts[0].where;
  }
  // Who jumps something is over it, also when the model forgets to say where.
  const jumper = parts.length === 2 && parts.find(part => part.kind === 'character' && part.count === 1 && !part.where && /salt(a|o)|brinca|jump|leap/.test(plain(part.brief)));
  const hurdle = jumper && parts.find(part => part.kind === 'object' && part.count === 1 && !part.where);
  if (hurdle && plain(hurdle.name).split(/[^a-z]+/).some(word => word.length > 3 && plain(jumper.brief).includes(word))) jumper.where = `over ${hurdle.name}`;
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
  const words = text => String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(word => word.length > 2);
  for (const part of parts) {
    const [, said, name] = /^\s*(pulling|pushing|chasing|tirando de|empujando(?: a)?|persiguiendo(?: a)?|on top of|on|under|over|inside|in|encima de|por encima de|sobre|en lo alto de|dentro de|en|debajo de|bajo)\s+(.+)$/i.exec(part.where ?? '') ?? [];
    // The model often answers in the language of the request.
    const how = said && (/^(pull|tira)/i.test(said) ? 'pulling' : /^(push|empuj)/i.test(said) ? 'pushing' : /^(chas|persig)/i.test(said) ? 'chasing' : /^(under|debajo|bajo)/i.test(said) ? 'under' : /^(over|por encima)/i.test(said) ? 'over' : 'on');
    delete part.where;
    if (!how || parts.some(other => other.kind === 'scene')) continue;
    const host = parts.filter(other => other !== part && !other.host && words(other.name).some(word => words(name).includes(word)))[0];
    if (host && part.kind === 'object' && host.kind === 'character' && part.count === 1 && ['pulling', 'pushing'].includes(how)) {
      // Said the other way round: a cart does not pull the miner, the miner moves the cart.
      if (parts.some(other => other.host === host)) continue;
      const moves = /push|empuj/i.test(`${said} ${part.brief} ${host.brief}`) ? 'pushing' : 'pulling';
      Object.assign(host, { host: part, how: moves });
      if (part.size > 2.5 * host.size) part.size = 2.5 * host.size;
    } else if (host && host.count === 1) {
      Object.assign(part, { host, how });
      // Seen together: beside a saucer of 20 metres nobody finds the cow.
      const most = ({ on: 6, pulling: 2.5, pushing: 2.5, chasing: 4 }[how] ?? 2.2) * part.size;
      if (host.size > most) host.size = most;
      // Somebody gets into it: a bath for an elephant is as large as an elephant.
      if (/^(inside|in|dentro de|en)$/i.test(said) && part.kind === 'character' && host.kind === 'object') Object.assign(part, { within: true }), host.size = Math.max(host.size, 1.3 * part.size);
    }
  }
  // Two children sit on a seesaw and two friends in a canoe; they do not carry it.
  for (const part of parts) if (thing && !part.host && part.carries && thing.size > 1.4 * part.size && !parts.some(other => other.kind === 'scene')) {
    const said = words(part.brief).join(' ');
    if (words(thing.name).some(word => said.includes(word)) && /sentad|montad|subid|remand|a bordo|sitting|seated|riding|rowing|paddling|aboard/.test(said)) Object.assign(part, { host: thing, how: 'on' });
  }
  for (const part of parts) if (part.host && part.how === 'on' && (!part.carries || part.carries === part.host.name) && /sentad|subid|montad|remand|pedale|volando|a bordo|rowing|paddling|aboard|sitting|\bsits?\b|seated|riding|balancin|seesaw/.test(words(part.brief).join(' '))) {
    delete part.carries;
    delete part.host.shared;
    if (part.count === 2 && /extremo|balancin|seesaw|\bends?\b/.test(words(part.brief + ' ' + part.host.name).join(' '))) part.ends = 'facing';
    else if (/canoa|barc|bote|kayak|piragua|gondola|boat|canoe|tandem|trineo|sled|sleigh|escoba|broom/.test(words(part.host.name).join(' '))) part.ends = 'forward';
  }
  return parts.sort((a, b) => (b.kind === 'scene') - (a.kind === 'scene') || Number(Boolean(a.host)) - Number(Boolean(b.host)));
}
