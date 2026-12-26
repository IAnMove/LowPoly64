// Asked for the same thing twice, a model answers with the same cliché. So it
// first imagines several different takes on the request, in a quick question of
// its own, and a die chooses which one is built. Pressing again builds another
// one, and none comes back until all of them have been used.
const TAKES = 8, LONG = 700;
const RULES = 'every one of them the request to anyone who sees it, called by the same word as in the request (a wizard stays a wizard, a fox a fox). What the request says is law in all of them: age when it says one ("una niña" is always a little girl, "una abuela" always old), sex (a person asked for with "un" is a man or a boy in all of them, with "una" a woman or a girl), number, trade, clothes and things carried. Say in each one the three or four signs by which a child would know it, with their usual shape: the hat and garment of the trade and, in the hands, big, the thing nobody else carries (books for a librarian, bread for a baker), the ears, horns or shell of the animal, the parts of the object. A thing, food, plant or animal keeps the colour by which it is known when it has one (a carrot is orange, a frog green), and is never a person who holds it or is dressed as it; an animal gets no human beard, bun or wig. Who is asked for its grace (a dancer, a princess, a fairy, a kitten) is graceful in most of them, with fine features. Everything else changes from one to the next, and the picture that comes first to everybody\'s mind is not among them: age when free, build and silhouette, face, temperament, colours of the clothes, era or country, hair, pose and what it is doing.';

// The first superhero that comes to mind is somebody else's.
const OWN = 'Who has a costume, a superhero above all, wears one of its own, born from its power or its trade: its own pair of colours, cut, silhouette and emblem, with something nobody else wears, and a cape only now and then. Not a blue suit with a red cape, nor any other set of colours, mask and emblem that a famous one wears.';

const GUIDE = `You are the art director of a workshop of characters. You get the request of a person and answer with ONE JSON object and nothing else: {"takes": [${TAKES} strings]}.
Each string describes in 20 to 35 words a different character, ${RULES}
Begin each one with the request itself, in its language. Describe only that character with what it wears, holds or rides, not the others in the scene. Only what can be seen on the puppet: no story, no names, no places nor backgrounds. No two of them alike in age, build and clothes, in no order of age. When the age is free: one child, two teenagers, four adults of 20 to 50 and only one old, whatever the trade. Never a character, a costume or an emblem from films, games, comics or brands. ${OWN}`;

const known = new Map(), nameOf = idea => String(idea ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
const listed = value => (Array.isArray(value?.takes) ? value.takes : []).filter(take => typeof take === 'string' && take.trim()).map(take => take.replace(/\s+/g, ' ').trim().slice(0, 420)).slice(0, 12);

// What a quick answer forgets most is said again beside the request: how many there are and whether it is he or she.
const SEVERAL = /^\s*(?:(?:un|una|a|an|the)\s+)?(?:familia|d[uú]o|pareja|tr[ií]o|grupo|banda|coro|equipo|dos|tres|cuatro|cinco|unos|unas|family|duo|pair|couple|trio|group|band|choir|team|two|three|four|five)\b/i;
const reminder = idea => { const one = /^\s*(un|una)\s/i.exec(idea)?.[1].toLowerCase(); return SEVERAL.test(idea) ? '\nIt asks for several characters together: every string says how many there are and describes each of them, men or women as the words say ("hermanos" has at least one man, "hermanas" are all women); a family is three or four, of different ages.' : one ? `\nIt says "${one}": if it is a person, it is ${one === 'un' ? 'a man or a boy' : 'a woman or a girl'} in all the strings.` : ''; };

/** A request for several that comes with only one is not finished. */
export const missing = (idea, card) => SEVERAL.test(String(idea ?? '')) && !card?.company?.length && !(card?.heads?.length > 1) && !(card?.cabezas?.length > 1);

/** How several whole characters are told on one sheet, for a request that names more than one. */
export const companyBrief = idea => SEVERAL.test(String(idea ?? '')) ? `

It is several characters, each with a whole body of its own: never several heads on one body. The sheet is the first of them. At its end add "company": [one object for each of the others, 1 to 4], and in each one write only what is different from the first: "scale" (its size beside the first: 0.45 a small child, 0.8 a shorter one, 1.15 a taller one), its colours and materials, its hair, face, hat and build, its whole list of clothes if it changes, and what it holds. Same keys as in the sheet. A family is three or four, of different ages. What the first has and another has not (a beard, a hat, glasses) is null in the other. Make them easy to tell apart: another size, another colour, another hat or hair.` : '';

// "Un rey" is a man, whatever the model imagined.
const HER = /\b(?:mujer|señora|anciana|abuela|niña|chica|muchacha|woman|girl|lady)\b/i, HIM = /\b(?:hombre|señor|anciano|abuelo|niño|chico|muchacho|man|boy)\b/i;
const fits = (idea, take) => {
  const one = /^\s*(un|una)\s/i.exec(idea)?.[1].toLowerCase(), said = take.slice(0, 140);
  if (!one || HER.test(idea) || HIM.test(idea)) return true;
  return one === 'un' ? !HER.test(said) || HIM.test(said) : !HIM.test(said) || HER.test(said);
};

/** What the model is asked to imagine. `made` are the takes that were built already. */
export const takesQuestion = (idea, made = [], about) => ({ instructions: GUIDE, brief: 'The request: ' + String(idea).trim().slice(0, LONG) + reminder(String(idea)) + (about ? '\nThe character to describe: ' + about : '') + (made.length ? '\nAlready made, imagine others: ' + made.slice(-8).join(' | ').slice(0, 2400) : '') });

/** One of the takes on `idea`, not used yet; nothing when the request is long enough or the model does not help. */
export async function freshTake(model, idea, { signal, random = Math.random, about } = {}) {
  const name = nameOf(idea);
  // Somebody who writes this much has already decided what it is like.
  if (!name || name.length > LONG) return undefined;
  const one = known.get(name) ?? { left: [], made: [] };
  if (!one.left.length) {
    try { one.left = listed((await model.askModel(takesQuestion(idea, one.made, about), { signal, short: true })).value); }
    catch (error) { if (signal?.aborted) throw error; return undefined; }
    const right = one.left.filter(take => fits(String(idea), take));
    if (right.length) one.left = right;
    if (!one.left.length) return undefined;
    known.set(name, one);
  }
  const [take] = one.left.splice(Math.floor(random() * one.left.length), 1);
  one.made.push(take);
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
