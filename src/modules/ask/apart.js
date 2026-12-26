// What each part of a request must know about the others, so that nothing is made twice.
const plain = text => String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const COMMON = /^(para|como|sobre|entre|desde|hasta|donde|with|from|that|this|over|under|into|gran|grande|pequen|small|large|color|roj|azul|verde|negr|blanc|amarill|green|black|white|yellow|libre|centr|character|personaj)/;
const stems = text => new Set(plain(text).split(/[^a-z]+/).filter(word => word.length > 3 && !COMMON.test(word)).map(word => word.replace(/(es|s)$/, '').slice(0, 7)));
const shares = (a, b) => { const other = stems(b); return [...stems(a)].some(word => other.has(word)); };

/** The things of a request that are made apart from `part`, for its own instructions. */
export function apartNote(part, parts) {
  const others = parts.filter(other => other !== part && other.kind !== 'scene'), place = parts.find(other => other !== part && other.kind === 'scene');
  if (part.kind !== 'object') return '';
  const alone = place ? `\n\nThe place (${place.name}) is made apart: model only ${part.name}, with no ground, island, water or scenery under or around it.` : '';
  if (!others.length) return alone;
  return `\n\nMADE APART, so do not model them, not even small: ${others.map(({ name, count }) => name + (count > 1 ? ' x' + count : '')).join('; ')}. Model only ${part.name}, ${others.every(other => other.host === part && ['pulling', 'pushing', 'chasing'].includes(other.how)) ? 'with all that the request says it carries: they stay outside it' : 'without them, with clear room for them; whatever else the request says it holds is yours to model'}.${alone}`;
}

const RIDES = /(^|[^a-z])(mont|cabalg|jinete|condu|pilot|pedale|remand|surfe|patin|(en|sobre|a lomos de) (su |un |una |la |el )?(moto|bici|coche|barc|escob|nave|tanque|tractor|trineo|avion|cohete|patinete|silla|trono)|rid(e|ing)|driv|on (a|an|his|her|its|their) |sentad|sitting|seated)/;

/** The plan of a character without what somebody else makes, or nobody asked for. */
export function withoutTwins(plan, { made = '', brief = '', seat = '' } = {}) {
  const what = item => typeof item === 'string' ? item : item?.que;
  const extras = [plan.extras ?? []].flat().filter(extra => !(extra && (['suelo', 'delante'].includes(extra.en) || extra.en === 'espalda' && extra.tamano >= 1.8) && what(extra) && shares(what(extra), made)));
  // It sits on something that is made apart.
  if (seat) extras.splice(0, extras.length, ...extras.filter(extra => !(extra && what(extra) && shares(what(extra), seat))));
  if (seat && plan.monta && shares(what(plan.monta), seat)) plan = { ...plan, monta: undefined };
  const ride = plan.monta && what(plan.monta), asked = !ride || RIDES.test(plain(brief)) || shares(ride, brief);
  // The tray that it already has in its hand, again in front of it.
  const held = [plan.brazos ?? []].flat().flatMap(arms => [arms?.lleva ?? []].flat()).map(what).filter(Boolean).join(' ');
  const own = held ? extras.filter(extra => !(['suelo', 'delante'].includes(extra?.en) && what(extra) && shares(what(extra), held))) : extras;
  const { monta, ...rest } = plan;
  return { ...rest, ...(plan.extras && { extras: own }), ...(monta && asked && !(made && shares(ride, made) && typeof monta === 'object' && !RIDES.test(plain(brief))) && { monta }) };
}
