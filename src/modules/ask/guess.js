// What the sentence sorter should have told in its fields, guessed from the words when it left them out.
// The model understands any language and these lists only two: nothing here is asked when the field came.
export const plain = text => String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// "Volando", "vuela", "flying": a flying saucer or a kite in its hand is not a flight.
export const FLYING = /(^|[\s(,])(volando|vuela|sobrevolando|sobrevuela|planeando|levitando|flying over|flying through|flying between|flies|hovering|levitating)(?=$|[\s.,;)])/i;
export const RESTS = /(^|[^a-z])(sentad|tumbad|acostad|recostad|durm|dormid|montad|montand|cabalg|sitting|seated|sits|lying|lies|sleep|asleep|rid(?:es|ing))[a-z]*\s(?:[^.;]*\s)?(sobre|encima de|en|on|in|upon|a lomos de)\s(.{0,40})/;
export const COUPLE = /(^|[^a-z])(pareja|matrimonio|novios|enamorados|couple|lovers|newlyweds)(?=$|[^a-z])/;
// "Una bruja y su gato en una escoba", sorted as two characters and no broom: each one would bring its own.
const RIDE = /(?:^|\s)(?:en|sobre|on|in)\s+(?:una?|la|el|su|the|an?|their|his|her)\s+(?:misma?\s+|same\s+)?((escoba|tandem|trineo|gondola|canoa|barca|bote|kayak|balsa|moto|motocicleta|sofa|columpio|balancin|tobogan|alfombra|broom|sled|sleigh|canoe|boat|raft|motorbike|couch|seesaw|swing|carpet)[a-z]*(?:\s+(?:voladora?|magica?|de [a-z]+))?)/;
const LONG = { escoba: 2, broom: 2, alfombra: 2.4, carpet: 2.4, gondola: 8, canoa: 4, canoe: 4, barca: 4, bote: 4, boat: 4 };
export function shareTheRide(parts, idea, most) {
  const cast = parts.filter(part => part.kind === 'character');
  if (cast.length !== parts.length || cast.reduce((sum, part) => sum + part.count, 0) < 2 || parts.length >= most) return;
  const found = RIDE.exec(plain(idea));
  if (!found || !cast.every(part => plain(part.brief).includes(found[2]))) return;
  const name = found[1][0].toUpperCase() + found[1].slice(1);
  parts.unshift({ kind: 'object', brief: `${idea.slice(found.index, found.index + found[0].length).replace(/^\s*\S+\s+/, '')} (${idea})`, name, size: LONG[found[2]] ?? 2.2, shared: false, where: '', count: 1 });
  for (const part of cast) part.where = `on ${name}`;
}
// "Una tortuga con un pueblo encima": the village is on its back, so it is hers and not a place around her.
const CARRIED = /\b(?:con|lleva|carga|carrying|carries|with)\b.{0,60}\b(?:encima|a cuestas|(?:en|sobre) (?:el|su|la) (?:caparazon|lomo|espalda|concha)|on (?:its|his|her|the) (?:back|shell))\b/;
export function carryThePlace(parts, idea) {
  const cast = parts.filter(part => part.kind === 'character'), scene = parts.findIndex(part => part.kind === 'scene');
  if (scene < 0 || cast.length !== 1 || cast[0].count !== 1 || !CARRIED.test(plain(idea))) return;
  const said = plain(parts[scene].name + ' ' + parts[scene].brief);
  if (/encima|a cuestas|caparazon|lomo|espalda|concha|\b(?:back|shell)\b/.test(said)) parts.splice(scene, 1);
}
export const TREE = /(^|[^a-z])(arbol|eucalipto|roble|pino|abeto|palmera|cerezo|encina|olivo|manzano|baobab|farola|poste|mastil|tree|eucalyptus|oak|pine|palm|lamp ?post|pole|mast)(?=$|[^a-z])/;
export const CLIMBS = /(^|[^a-z])(arbol|eucalipto|roble|pino|abeto|palmera|encina|olivo|manzano|baobab|tree|eucalyptus|oak|pine|palm)(?=$|[^a-z])/;
export const HOOP = /(^|[^a-z])(aros?|hoops?|anillos?|rings?)(?=$|[^a-z])/;
export const NUMBERS = { dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 };
export const FAMILY = /^\s*(?:una |la |a |the )?(?:familia (?:de |entera )|family of )/;

const DANCE = /bail|danz|tango|vals|abraz|besand|se besan|\bdanc|\bhug|\bkiss/i;
const CIRCLE = /cartas|poker|p\u00f3ker|domin\u00f3|parch\u00eds|en corro|en c\u00edrculo|hoguera|fogata|alrededor de|around|playing cards|campfire|in a circle/i;
/** How several stand together: 'close', who dance or embrace, 'round' something, or nothing. */
export const groupOf = wish => DANCE.test(wish) ? 'close' : CIRCLE.test(wish) ? 'round' : '';

/** A thing in a bottle or in a snow globe is one object. */
export const bottled = (parts, idea) => /(dentro de|en|inside|in) (una?|la|el|an?|the) (botella|frasco|tarro|bola de (nieve|cristal)|bombilla|bottle|jar|snow ?globe|crystal ball)/.test(plain(idea)) && parts.some(part => part.kind === 'scene' && /botella|frasco|tarro|bola|bombilla|bottle|jar|globe|ball/.test(plain(part.name)));

// Who jumps something is over it, also when the model forgets to say where.
export function overTheHurdle(parts) {
  const hurdles = parts.some(part => part.kind === 'scene') ? [] : parts.filter(part => part.kind === 'object' && part.count === 1 && !part.where);
  const leaps = parts.filter(part => part.kind === 'character' && part.count === 1 && /salt(a|o|and)|brinca|atravies|jump|leap/.test(plain(part.brief)));
  // The tamer who gives the order also speaks of the leap: the animal of the pair is the one who jumps.
  const jumper = leaps.find(part => /(^|[^a-z])(que |mientras |while )?(salt|brinc|atravies|jump|leap)/.test(plain(part.brief).split(/ que (?:dirige|ordena|mira|ensena|presenta)|, /)[0])) ?? leaps[0];
  const hurdle = jumper && hurdles.find(part => plain(part.name).split(/[^a-z]+/).some(word => word.length > 2 && plain(jumper.brief).includes(word)));
  if (hurdle && (!jumper.where || HOOP.test(plain(hurdle.name)))) jumper.where = `over ${hurdle.name}`;
}

/** Sitting on the shared thing, and not carrying it. */
export const seated = brief => /sentad|subid|montad|remand|pedale|volando|a bordo|rowing|paddling|aboard|sitting|\bsits?\b|seated|riding|balancin|seesaw/.test(plain(brief));
/** How those who share a seat sit: 'facing', at its two ends, 'forward', one behind another, or side by side. */
export const endsOf = (part, host) => part.count === 2 && /extremo|balancin|seesaw|\bends?\b/.test(plain(part.brief + ' ' + host.name)) ? 'facing' : /canoa|barc|bote|kayak|piragua|gondola|boat|canoe|tandem|trineo|sled|sleigh|escoba|broom/.test(plain(host.name)) ? 'forward' : undefined;
