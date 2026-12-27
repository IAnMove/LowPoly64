// Asked for the same thing twice, a model answers with the same cliché. So it
// first imagines several different takes on the request, in a quick question of
// its own, and a die chooses which one is built. Pressing again builds another
// one, and none comes back until all of them have been used.
const TAKES = 8, LONG = 700;
const RULES = 'every one of them the request to anyone who sees it, called by the same word as in the request (a wizard stays a wizard, a fox a fox). What the request says is law in all of them: age when it says one ("una niña" is always a little girl, "una abuela" always old), sex (a person asked for with "un" is a man or a boy in all of them, with "una" a woman or a girl), number, trade, clothes and things carried. Say in each one the three or four signs by which a child would know it, with their usual shape: the hat and garment of the trade and, in the hands, big, the thing nobody else carries (books for a librarian, bread for a baker; a musician always plays the instrument, whole, in front when it is big: the piano of a pianist), the ears, horns or shell of the animal, the parts of the object. A thing, food, plant or animal keeps the colour by which it is known when it has one (a carrot is orange, a frog green), and is never a person who holds it or is dressed as it: whatever its trade, its own shape is its whole body, and each string says that shape (a hamburger is two round buns with its layers between them, a jellyfish a bell with tentacles, a tyrannosaur a huge jaw on two legs with tiny arms), and it is called young or old, never a man, a woman or a teenager; an animal gets no human beard, bun or wig. Who is asked for its grace (a dancer, a princess, a fairy, a kitten) is graceful in most of them, with fine features. Everything else changes from one to the next, and the picture that comes first to everybody\'s mind is not among them: age when free, build and silhouette, face, temperament, colours of the clothes, era or country, hair, pose and what it is doing.';

// The first superhero that comes to mind is somebody else's.
const OWN = 'Who has a costume, a superhero above all, wears one of its own, born from its power or its trade: its own pair of colours, cut, silhouette and emblem, with something nobody else wears, and a cape only now and then. Not a blue suit with a red cape, nor any other set of colours, mask and emblem that a famous one wears.';

const GUIDE = `You are the art director of a workshop of characters. You get the request of a person and answer with ONE JSON object and nothing else: {"asks": {"count": how many characters the request itself asks for (a family is 3 or 4, a couple 2; a rider with its animal is 1, and so is one that only carries or keeps another), "sex": "man|woman|any|none" (what the words of the request say, in its language: "man" also for a boy, "any" when they leave it free, "none" for a thing, a plant or an animal), "age": "child|teen|adult|old|any" (what the words of the request say: "niño", "boy", "fille" are a child, "señor" an adult, "abuela" old; "any" when they leave it free), "rides": "no|animal|thing" (what it is on top of: an animal that carries it, or a thing it sits, stands or travels on)}, "takes": [${TAKES} of {"sex": "man|woman|none", "age": "child|teen|adult|old|none", "look": string}]}.
First understand the request and fill in "asks"; every take obeys it. When it asks for several, each look says how many there are and describes each of them, men or women as the words say.
Each look describes in 20 to 35 words a different character, ${RULES}
Begin each one with the request itself, in its language. Describe only that character with what it wears, holds or rides, not the others in the scene. Only what can be seen on the puppet: no story, no names, no places nor backgrounds. No two of them alike in age, build and clothes, in no order of age. When it is a person and the age is free: one child, two teenagers, four adults of 20 to 50 and only one old, whatever the trade. Never a character, a costume or an emblem from films, games, comics or brands. ${OWN}`;

// What was built is remembered in this browser, so that asking again another day does not bring the same one.
const MADE = 'retrovisor-takes-made', PEOPLE = 40;
const memory = () => { try { const kept = JSON.parse(globalThis.localStorage?.getItem(MADE) ?? '[]'); return Array.isArray(kept) ? kept.filter(one => Array.isArray(one) && typeof one[0] === 'string' && Array.isArray(one[1])) : []; } catch { return []; } };
const remembered = name => (memory().find(one => one[0] === name)?.[1] ?? []).filter(take => typeof take === 'string');
const remember = (name, made) => { try { globalThis.localStorage?.setItem(MADE, JSON.stringify([[name, made.slice(-8).map(take => take.slice(0, 280))], ...memory().filter(one => one[0] !== name)].slice(0, PEOPLE))); } catch { /* Only for this time. */ } };

// What the request asks for, as the model understood it, whatever the language.
const oneOf = (value, list) => { const said = String(value ?? '').trim().toLowerCase(); return list.includes(said) ? said : undefined; };
const understood = value => { if (!value || typeof value !== 'object') return undefined; const count = Math.round(+value.count); return { count: count >= 1 ? Math.min(8, count) : undefined, sex: oneOf(value.sex, ['man', 'woman', 'any', 'none']), age: oneOf(value.age, ['child', 'teen', 'adult', 'old', 'any']), rides: oneOf(value.rides, ['no', 'animal', 'thing']) }; };
const known = new Map(), nameOf = idea => String(idea ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
const listed = value => (Array.isArray(value?.takes) ? value.takes : []).map(take => typeof take === 'string' ? { look: take } : { look: take?.look, sex: oneOf(take?.sex, ['man', 'woman', 'none']), age: oneOf(take?.age, ['child', 'teen', 'adult', 'old', 'none']) }).filter(take => typeof take.look === 'string' && take.look.trim()).map(take => ({ ...take, look: take.look.replace(/\s+/g, ' ').trim().slice(0, 420) })).slice(0, 12);
/** What the model said that `idea` asks for: how many, whether he or she, and on what. Nothing before it was asked. */
export const factsOf = idea => known.get(nameOf(idea))?.asks;

// Only for an answer that does not say it: the words that usually name several.
const GROUP = 'familia|d[uú]o|pareja|tr[ií]o|grupo|banda|coro|equipo|family|duo|couple|trio|group|band|choir|team';
const SEVERAL = new RegExp(`^\\s*(?:(?:(?:un|una|a|an|the|los|las)\\s+)?(?:${GROUP}|dos|tres|cuatro|cinco|two|three|four|five|pair|twins?|gemel[oa]s|melliz[oa]s|herman[oa]s|brothers|sisters)|(?:unos|unas|vari[oa]s|some|several)|(?:a|an|the)\\s+[\\w-]+\\s+(?:${GROUP})(?=\\s*(?:$|[,.:;]|of\\b|with\\b|in\\b|at\\b|on\\b|who\\b|\\w+ing\\b)))(?![\\p{L}])(?!\\s+(?:leader|doctor|dentist|dog|cat|conductor|teacher|player|captain|coach|member|manager|singer|lawyer)\\b)`, 'iu');
const several = (idea, asks = factsOf(idea)) => asks?.count ? asks.count > 1 : SEVERAL.test(String(idea ?? ''));

/** A request for several that comes with only one is not finished. */
export const missing = (idea, card, asks) => several(idea, asks) && !card?.company?.length && !(card?.heads?.length > 1) && !(card?.cabezas?.length > 1);

/** No more of them than were asked for: a couple is two. */
export const onlyAsked = (idea, card, asks = factsOf(idea)) => asks?.count > 1 && Array.isArray(card?.company) && card.company.length >= asks.count ? { ...card, company: card.company.slice(0, asks.count - 1) } : card;

/** How several whole characters are told on one sheet, for a request that names more than one. */
export const companyBrief = (idea, asks) => several(idea, asks) ? `

It is several characters, each with a whole body of its own: never several heads on one body. The sheet is the first of them. At its end add "company": [one object for each of the others, 1 to 4], and in each one write only what is different from the first: "scale" (its size beside the first: 0.45 a small child, 0.8 a shorter one, 1.15 a taller one), its colours and materials, its hair, face, hat and build, its whole list of clothes if it changes, and what it holds. Same keys as in the sheet. A family is three or four, of different ages. What the first has and another has not (a beard, a hat, glasses) is null in the other. Make them easy to tell apart: another size, another colour, another hat or hair.` : '';

// Only for an answer that does not say it. Who rides an animal needs a whole animal under it; bicycles, brooms and carpets are pieces.
const STEED = 'caballo|yegua|poni|pony|burr[oa]|asno|mula|camello|dromedario|elefante|cerd[oa]|avestruz|tortuga|caracol|drag[oó]n|unicornio|llama|cabra|oveja|vaca|toro|lobo|oso|le[oó]n|tigre|horse|donkey|mule|camel|elephant|pig|ostrich|turtle|tortoise|snail|dragon|unicorn|goat|sheep|cow|bull|wolf|bear|lion|tiger';
const RIDER = new RegExp(`\\b(?:montad[oa]s?|montando|monta|a lomos|jinetes?|amazona|cabalg\\p{L}*|riding|rides|riders?|horsewoman|horseman|on horseback|astride|a caballo|(?:en|sobre|encima de|on|on top of)\\s+(?:(?:una?|la|el|su|a|an|the|his|her|its)\\s+)?(?:(?!rocking)[\\w-]+\\s+)?(?:${STEED}))(?!\\p{L})(?!\\s+(?:de (?:madera|juguete|cart[oó]n)|float))`, 'iu'), MACHINE = /\b(?:bici|moto|triciclo|monociclo|patin|tabla|escoba|alfombra|nube|cohete|coche|tractor|barc|bicycle|bike|unicycle|tricycle|motor|scooter|skate|surf|tren\b|avi[oó]n|trineo|broom|carpet|cloud|rocket|cars?\b|boat|train|plane|truck|sled|sleigh|wave)/i;
/** How a rider and its animal are told on one sheet of the foam workshop. */
export const mountBrief = (idea, asks = factsOf(idea)) => (asks?.rides ? asks.rides === 'animal' : RIDER.test(String(idea ?? '')) && !MACHINE.test(idea)) ? `

Someone rides an animal: they are two whole puppets. The sheet is only the rider (two legs, its own body, clothes and arms); never draw the animal with its body.forms or pieces. At its end add "mount": {the whole sheet of the animal, with the same keys: name, what, head with the snout, ears, hair, eyes and horns of that animal, neck, body with "stance": "four", its own colours and fabric, legs with its count and foot, tail, wings if it has them, and pieces (saddle or blanket "on": "bodyback", bridle on the head)}, and in it "scale": how big it is beside the rider (1 a sheep, 1.3 a horse, 1.7 an elephant). The app seats the rider on its back.` : asks?.rides === 'thing' ? `

It is on top of a thing: model that thing whole, as one piece "on": "ground", with its "touch" (seat, hands and feet where the body meets it). In its coordinates the body is about 3 wide and 3 tall without the head, and its legs are 1.5 long: draw the thing to that size, wider than the body when it goes inside (a boat, a car, a tub, whose sides reach the waist and hide the legs) or sits in it (an armchair).` : '';

// "Un rey" is a man, whatever the model imagined.
const HER = /\b(?:mujer|señora|anciana|abuela|niña|chica|muchacha|reina|princesa|woman|girl|lady|grandmother|grandma|granny|queen|princess)\b/i, HIM = /\b(?:hombre|señor|anciano|abuelo|niño|chico|muchacho|rey|pr[ií]ncipe|man|boy|gentleman|grandfather|grandpa|king|prince)\b/i;
const AGES = { child: 1, teen: 2, adult: 3, old: 4 };
const fits = (idea, { look: take, sex, age }, asks) => {
  if (asks?.age && asks.age !== 'any' && AGES[asks.age] && AGES[age] && !(asks.count > 1) && Math.abs(AGES[asks.age] - AGES[age]) > (asks.age === 'teen' ? 1 : 0)) return false;
  // What the model states wins; the words are for an answer without it.
  if (asks?.sex) return !['man', 'woman'].includes(asks.sex) || !sex || sex === asks.sex || asks.count > 1;
  const one = /^\s*(un|una)\s/i.exec(idea)?.[1].toLowerCase(), said = take.slice(0, 140);
  const starts = /^\s*(un|una)\s/i.exec(take)?.[1].toLowerCase();
  if (one && starts && starts !== one) return false;
  // The words of the request win in any language: "a woman" is never a man, though he may come with her.
  const her = HER.test(idea), him = HIM.test(idea);
  if (her !== him) return her ? HER.test(said) || !HIM.test(said) : HIM.test(said) || !HER.test(said);
  if (!one || her) return true;
  return one === 'un' ? !HER.test(said) || HIM.test(said) : !HIM.test(said) || HER.test(said);
};

/** What the model is asked to imagine. `made` are the takes that were built already. */
export const takesQuestion = (idea, made = [], about) => ({ instructions: GUIDE, brief: 'The request: ' + String(idea).trim().slice(0, LONG) + (about ? '\nThe character to describe: ' + about : '') + (made.length ? '\nAlready made, imagine others: ' + made.slice(-8).join(' | ').slice(0, 2400) : '') });

/** One of the takes on `idea`, not used yet; nothing when the request is long enough or the model does not help. */
export async function freshTake(model, idea, { signal, random = Math.random, about, asks } = {}) {
  const name = nameOf(idea);
  // Somebody who writes this much has already decided what it is like.
  if (!name || name.length > LONG) return undefined;
  const one = known.get(name) ?? { left: [], made: remembered(name) };
  if (asks) one.asks = understood(asks);
  if (!one.left.length) {
    try { const { value } = await model.askModel(takesQuestion(idea, one.made, about), { signal, short: true }); one.left = listed(value); one.asks ??= understood(value?.asks); }
    catch (error) { if (signal?.aborted) throw error; return undefined; }
    const right = one.left.filter(take => fits(String(idea), take, one.asks));
    if (right.length) one.left = right;
    if (!one.left.length) return undefined;
    known.set(name, one);
  }
  const [{ look: take }] = one.left.splice(Math.floor(random() * one.left.length), 1);
  one.made.push(take);
  remember(name, one.made);
  return take;
}

// Only for characters made from parts: the puppets have other names for this.
const PARTS = ' An animal that holds or uses something, or wears boots, stands on two legs and has arms with hands. What it holds goes in "lleva", in its hand, and never in "extras".';

/** The request with the take that was chosen. */
export const withTake = (brief, take, { parts = false } = {}) => take ? `${brief}\n\nThis time it is this one: ${take}\nBuild that one, true to its own colours, build and shape of head, not to the usual ones. Where it leaves out a sign by which everybody knows what was asked, add it, big. Whoever looks has to recognise the request at first sight.${parts ? PARTS : ''} ${OWN}` : brief;

/** The same in one single question, for who copies it to another model. */
export const takesBrief = brief => brief.length > LONG ? brief : `${brief}

Before "plan", the JSON starts with "takes": 5 different characters, about ten words each, ${RULES}
Then "take": ${1 + Math.floor(Math.random() * 5)}, and build only that one, true to its own colours, build and shape of head, not to the usual ones. ${OWN}`;
