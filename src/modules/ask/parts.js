// From one sentence to the pieces that have to be built.
export const KINDS = ['character', 'object', 'scene'];
const MOST = 4;

export const partsGuide = `You sort one request for a 3D editor into the things that must be built. You do not design them. Return JSON only: {"parts":[{"kind":"character|object|scene","name":"2-4 words","brief":"...","size":1.7,"count":1,"shared":false}]}
character: one being that should move: person, animal, monster, robot, or a thing with a face. It may have any number of heads, arms, legs, eyes or tails.
object: one thing without a life of its own: tool, vehicle, building, furniture, plant, food.
scene: a place with its surroundings, light and weather. At most one.
Most requests are ONE part. Use more, up to ${MOST}, only when the request names several things that deserve their own model, such as a creature inside a place.
When the request says WHERE it happens (on the moon, in a castle, at the beach, inside a kitchen), there is always one scene part for that place, with the things they use in it.
In a request with a place, its furniture, its plants and ordinary people belong to the scene. Creatures and named protagonists are characters, and the scene brief must leave them out and keep open floor for them.
brief: say again everything the person asked about that part, in their language, with every number, colour, material, pose and style. Never drop a count such as "three heads". Do not add ideas.
What ONE character holds, wears, rides or sits on is not a part: say it in the brief of that character, with what it does with it.
shared: true only for an object that two or more of the characters carry or hold together (a chest, a ladder, a banner, a giant cake). It is then its own object part, and the briefs of the characters do not repeat it.
size: its largest measure in metres in real life. count: how many equal copies, 1 to 4.
Example. "Dos gatos jugando al ajedrez en la luna": {"parts":[{"kind":"scene","name":"La luna","brief":"La superficie de la luna, con cráteres, la Tierra en el cielo y una mesa de ajedrez en el centro, con sitio libre a los lados","size":14,"count":1},{"kind":"character","name":"Gato","brief":"Un gato sentado que juega al ajedrez","size":0.7,"count":2}]}`;

const words = {
  character: /^(character|personaje|creature|criatura|monster|monstruo|animal|person|persona|being|actor|robot)/i,
  scene: /^(scene|escena|place|lugar|set|stage|environment|world|mundo)/i,
  object: /^(object|objeto|prop|thing|cosa|vehicle|building|item)/i,
};
const kindOf = value => KINDS.find(kind => words[kind].test(String(value ?? '').trim()));
const within = (value, low, high, other) => Number.isFinite(+value) && +value > 0 ? Math.min(high, Math.max(low, +value)) : other;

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
    parts.push({
      kind, brief,
      name: (text(row.name) || brief).slice(0, 48),
      size: within(row.size, 0.1, 40, undefined),
      shared: kind === 'object' && /^(true|yes|s[ií])$/i.test(String(row.shared)),
      count: kind === 'scene' ? 1 : Math.round(within(row.count, 1, MOST, 1)),
    });
  }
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
  return parts.sort((a, b) => (b.kind === 'scene') - (a.kind === 'scene'));
}
