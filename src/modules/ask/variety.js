// Asked twice for the same lighthouse, the model draws the same lighthouse. As characters do in
// characters/takes.js, it first imagines several and a die picks the one that is built.
const VERSIONS = 8, LONG = 700, known = new Map();

const GUIDE = `You are the art director of a 3D workshop. You get one request for a thing or a place and answer with ONE JSON object and nothing else: {"versions": [${VERSIONS} strings]}.
Each string describes in 25 to 40 words a different way to build it, in the language of the request: its overall shape and proportions, its two or three main colours, its materials, its age or state, and one or two particular things that only this one has. For a place, also how it is laid out, the hour and the light.
What the request says is law in all of them: what it is, how many, colours, materials, size and what is done with it. Every one is recognised at first sight as what was asked, with the parts by which everybody knows it. They differ among themselves in silhouette, not only in colour, and none is a joke, a miniature or another thing. No brands, no text, no people or animals that the request does not name.`;

const listed = value => (Array.isArray(value?.versions) ? value.versions : []).filter(one => typeof one === 'string' && one.trim()).map(one => one.replace(/\s+/g, ' ').trim().slice(0, 420)).slice(0, 12);

/** What the model is asked to imagine. `made` are the versions that were built already. */
export const versionsQuestion = (idea, made = []) => ({ instructions: GUIDE, brief: `The request: ${String(idea).trim().slice(0, LONG)}${made.length ? '\nAlready made, imagine others: ' + made.slice(-8).join(' | ').slice(0, 2400) : ''}` });

/** One version of `idea` that has not been built yet, or nothing when the request already says it all. */
export async function freshVersion(ask, idea, { signal, random = Math.random } = {}) {
  const name = String(idea ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
  if (!name || name.length > LONG) return;
  const one = known.get(name) ?? { left: [], made: [] };
  if (!one.left.length) {
    try { one.left = listed((await ask(versionsQuestion(idea, one.made))).value); }
    catch (error) { if (signal?.aborted) throw error; return; }
    if (!one.left.length) return;
    known.set(name, one);
  }
  const [version] = one.left.splice(Math.floor(random() * one.left.length), 1);
  one.made.push(version);
  return version;
}

export const withVersion = (brief, version) => version ? `${brief}\n\nThis time it is this one: ${version}\nBuild that one, with its own silhouette, proportions and colours, not the usual ones. What the request says comes first, and nothing by which everybody knows it is left out.` : brief;
