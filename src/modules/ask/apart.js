// What each part of a request must know about the others, so that nothing is made twice.
const plain = text => String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const COMMON = /^(para|como|sobre|entre|desde|hasta|donde|with|from|that|this|over|under|into|gran|grande|pequen|small|large|color|roj|azul|verde|negr|blanc|amarill|green|black|white|yellow|libre|centr|character|personaj)/;
const stems = text => new Set(plain(text).split(/[^a-z]+/).filter(word => word.length > 3 && !COMMON.test(word)).map(word => word.replace(/(es|s)$/, '').slice(0, 7)));
const shares = (a, b) => { const other = stems(b); return [...stems(a)].some(word => other.has(word)); };

/** The things of a request that are made apart from `part`, for its own instructions. */
export function apartNote(part, parts) {
  const others = parts.filter(other => other !== part && other.kind !== 'scene'), place = parts.find(other => other !== part && other.kind === 'scene');
  if (part.kind !== 'object') return '';
  // The points that the joins name, for the program to bring hands, feet and seats there.
  const asked = [...new Set(parts.flatMap(other => (other.joins ?? []).flatMap(join => [join.host === part && join.point, other === part && join.body])).filter(Boolean))];
  const points = asked.length ? `\n\nPOINTS. The others touch it at these places: ${asked.map(name => `"${name}"`).join(', ')}. After "draw" add "points": {${asked.map(name => `"${name}":[x,y,z]`).join(', ')}}, integers of the same grid, each exactly on the surface where the contact is: a seat on top of the seat, a handle at the middle of the grip and in front of who sits there, on the side to which they look. Draw there what is to be touched, at a good height and distance for a body, with nothing in the way. A trunk to climb or hug is touched at its side (x), well over the ground. Real size: ${part.size ?? 1} m; ${parts.filter(other => other.host === part && other.kind === 'character').map(other => `${other.name}, ${other.size ?? 1.7} m`).join('; ') || 'keep it in proportion'}.` : '';
  const alone = place ? `\n\nThe place (${place.name}) is made apart: model only ${part.name}, with no ground, island, water or scenery under or around it.` : '';
  if (!others.length) return points + alone;
  return `\n\nMADE APART, so do not model them, not even small: ${others.map(({ name, count }) => name + (count > 1 ? ' x' + count : '')).join('; ')}. Model only ${part.name}, ${others.every(other => other.host === part && ['pulling', 'pushing', 'chasing'].includes(other.how)) ? 'with all that the request says it carries: they stay outside it' : 'without them, with clear room for them; whatever else the request says it holds is yours to model'}.${points}${alone}`;
}

/** What a character must know of the thing that it touches and another request draws. */
export const joinNote = (part, parts = []) => hostNote(part, parts) + roofNote(part, parts) + (part.how !== 'joined' ? '' : `\n\n${part.host.name} is made apart, and the program puts the body on it with its hands and feet in their places: no "monta", no "delante", and nothing of ${part.host.name} in "extras" or "lleva". The size of this body is ${part.size ?? 1.7} m.`);
/** The same for a puppet, whose sheet has other words. */
export const puppetNote = (part, parts = []) => hostNote(part, parts) + roofNote(part, parts) + (part.how !== 'joined' ? '' : `\n\n${part.host.name} is made apart, and the program puts the puppet on it. Draw nothing of ${part.host.name} in any piece, and nothing to sit or stand on: only the puppet, whole, with its legs if it has them and its hands empty.`);
const roofNote = (part, parts) => { const roof = parts.find(other => other.covers?.includes(part)); return roof ? `\n\n${roof.name} is made apart and covers it: draw no ${roof.name}, not even small, in "extras", "lleva" or anywhere.` : ''; };
const hostNote = (part, parts) => { const guests = parts.filter(other => other.host === part && other.how === 'joined'); return guests.length ? `\n\nMade apart, and put on it by the program: ${guests.map(({ name }) => name).join(', ')}. Do not model that, not even small, whatever the request says: leave its place free.` : ''; };

const RIDES = /(^|[^a-z])(mont|cabalg|jinete|condu|pilot|pedale|remand|surfe|patin|(en|sobre|a lomos de) (su |un |una |la |el )?(moto|bici|coche|barc|escob|nave|tanque|tractor|trineo|avion|cohete|patinete|silla|trono)|rid(e|ing)|driv|on (a|an|his|her|its|their) |sentad|sitting|seated)/;

/** The plan of a character without what somebody else makes, or nobody asked for. */
export function withoutTwins(plan, { made = '', brief = '', pose = '', seat = '', mates = '' } = {}) {
  const rides = ['riding', 'sitting', 'flying'].includes(pose) || RIDES.test(plain(brief));
  const what = item => typeof item === 'string' ? item : item?.que;
  const extras = [plan.extras ?? []].flat().filter(extra => !(extra && (['suelo', 'delante'].includes(extra.en) || extra.en === 'espalda' && extra.tamano >= 1.8) && what(extra) && shares(what(extra), made)));
  // Two that dance are made one by one: neither brings a little partner of its own.
  if (mates) extras.splice(0, extras.length, ...extras.filter(extra => !(extra && what(extra) && !/casa|cabeza|ropa|disfraz/.test(plain(what(extra))) && ['suelo', 'delante', 'hombro', 'pecho', 'barriga', 'mano'].includes(extra.en) && (/^(su |la |el )?(pareja|companer|amig|partner|companion|mate)/.test(plain(what(extra))) || shares(what(extra), mates)))));
  // It sits on something that is made apart.
  if (seat) extras.splice(0, extras.length, ...extras.filter(extra => !(extra && what(extra) && shares(what(extra), seat))));
  if (seat && plan.monta && shares(what(plan.monta), seat)) plan = { ...plan, monta: undefined };
  const ride = plan.monta && what(plan.monta), stool = /taburete|banqueta|silla|stool|chair/.test(plain(ride)) && extras.some(extra => extra?.en === 'delante'), asked = !ride || stool || rides || shares(ride, brief);
  // The tray that it already has in its hand, again in front of it.
  const held = [plan.brazos ?? []].flat().flatMap(arms => [arms?.lleva ?? []].flat()).map(what).filter(Boolean).join(' ');
  const own = held ? extras.filter(extra => !(['suelo', 'delante'].includes(extra?.en) && what(extra) && shares(what(extra), held))) : extras;
  const { monta, ...rest } = plan;
  return { ...rest, ...(plan.extras && { extras: own }), ...(monta && asked && !(made && shares(ride, made) && typeof monta === 'object' && !stool && !rides) && { monta }) };
}
