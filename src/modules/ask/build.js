// Asks the model for each part of a request and puts the result in the scene.
// Every part goes through the validators that the rest of the editor uses.
import { state } from '../shared/state.js';
import { selectMesh } from '../viewport/selection.js';
import { frameBounds } from '../viewport/scene-review.js';
import { editCamera } from '../viewport/scene-settings.js';
import { design } from './design.js';
import { askModel } from './model.js';
import { bounds, lengthwise, present, resize, settle } from './place.js';
import { inItsLanguage } from './words.js';
import { buildScene } from './scene.js';
import { carrying } from './carry.js';
import { sameClay } from './clay-saved.js';
import { freshTake, withTake } from '../characters/takes.js';
import { apartNote, withoutTwins } from './apart.js';

// The characters made of pieces arrive with their own folder. Without it a
// character is drawn from scratch, like an object.
const [loadCharacters] = Object.values(import.meta.glob('../characters/api.js'));
export const characterTools = () => loadCharacters?.();

// A name, a colour and a phrase are not a character yet.
const hasBody = plan => ['cuerpo', 'cabeza', 'cabezas', 'brazos', 'piernas'].some(key => plan?.[key] && typeof plan[key] === 'object' && Object.keys(plan[key]).length) && Object.values(plan).filter(value => value && typeof value === 'object').length > 1;

// With its reasoning a reply costs far more than what it says.
const says = ({ value }) => JSON.stringify(value).length, hurried = answer => answer.usage?.output > 0 && says(answer) > 1.3 * answer.usage.output;
const CALMLY = '\n\nThink it over with care before you write: every part, its measures and what makes it recognisable. Then give the full design, with all its details.';
const empty = () => !state.userObjects.children.length;
// One family: two grown up, and the rest smaller and smaller.
const FAMILY = [1, 0.88, 0.6, 0.48, 0.4];
export const busy = () => Boolean(state.generationId || state.animationMode || state.transformControls?.dragging);

// The finish of the puppets. If it cannot be made, the object is there with its pieces.
async function sculpted(oven, design, options) {
  try { return await oven?.make(design, options); }
  catch (error) { console.warn('Retrovisor clay', error); }
}

async function addDrawing(plan, alone, ready) {
  if (alone) {
    const { replayObject } = await import('../agent/flash-object-panel.js');
    await replayObject(plan, undefined, undefined, ready);
    const group = state.userObjects.children.at(-1);
    present(group);
    return group;
  }
  const { insertObjectRecipe, registerImportedGroup } = await import('../viewport/json-import.js');
  if (!ready) return insertObjectRecipe(plan.design, [0, 0, 0], { quiet: true });
  registerImportedGroup(ready, ready.name, { quiet: true });
  return ready;
}

// Builds one part. In a scene, `cast` says who comes later and `spots` receives their places.
// `say` reports the step, `ask` counts the requests.
export async function buildPart(part, { style, look, signal, say, count, together, cast, wish, spots = [], parts = [part], deep = false, oven }) {
  const ask = async (question, why) => {
    const asked = inItsLanguage(question, wish ?? part.brief), slow = deep;
    say(why ?? (slow ? 'think' : 'design'));
    let answer;
    try {
      answer = await askModel(asked, { signal, deep: slow });
      // It is asked to think, and sometimes it answers at once, with a poor design: it gets one more chance.
      if (slow && !why && hurried(answer)) {
        count(answer.usage);
        const second = await askModel({ ...asked, brief: asked.brief + CALMLY }, { signal, deep: slow }).catch(error => { if (signal.aborted) throw error; });
        // When neither was thought over, the one that says more.
        if (second && !(hurried(second) && says(second) < says(answer))) answer = second;
        else { count(second?.usage); answer = { ...answer, usage: undefined }; }
      }
    }
    catch (error) {
      // Thinking can take all the room or all the time. The quick answer is better than none.
      if (!slow || signal.aborted || !/length|^(invalid|timeout|network|50\d|400|422)$/.test(error.code ?? '')) throw error;
      deep = false;
      if (error.usage) count(error.usage);
      say('design');
      answer = await askModel(asked, { signal });
    }
    count(answer.usage);
    say('build');
    if (busy()) throw Error('Termina la edición abierta y vuelve a intentarlo.');
    return answer;
  };
  if (part.kind === 'scene') {
    const plan = await design('set', part.brief, look, ask, cast);
    signal.throwIfAborted();
    await buildScene(plan, { make: oven && ((design, options) => sculpted(oven, design, options)), say: text => say('finish', text) });
    spots.push(...plan.spots);
    spots.room = Boolean(plan.size);
    spots.things = Object.keys(plan.models).join(' ');
    return [...state.userObjects.children];
  }
  const built = [], tools = part.kind === 'character' && await characterTools();
  let make, size = together ? part.size : undefined;
  if (tools) {
    // The same sentence gives another individual each time.
    say('imagine');
    const take = await freshTake({ askModel: async (question, options) => { const answer = await askModel(question, options); count(answer.usage); return answer; } }, part.brief, { signal, about: parts.length > 1 ? part.name : undefined });
    const look = await tools.openStyle(tools.styleOf(style)), free = !look.puppet && part.carries, question = look.prompt(withTake(part.brief, take, { parts: !look.puppet }) + (free ? `\n\nIt carries "${part.carries}" together with others. That is made apart: do not model it and leave the hands empty.` : '') + (cast ? '\n\nIts place is made apart, with the furniture and the ground: no "monta", "suelo" nor "delante" for a table, a counter, a sofa, a chair, a stage or a rock that belongs to the place. "monta" is only for what it drives or rides.' : ''));
    const read = async why => {
      const card = look.read((await ask(question, why)).value);
      if (!look.puppet && !hasBody(card.plan)) throw Object.assign(Error('La ficha del personaje ha llegado casi vacía.'), { code: 'bare' });
      return card;
    };
    let answer;
    try { answer = await read(); }
    catch (error) {
      // A card sometimes arrives broken or with little more than a name: it is asked for once more.
      if (signal.aborted || (error.code && !['invalid', 'bare'].includes(error.code))) throw error;
      if (error.code === 'invalid') count(error.usage);
      // It answered without thinking, although it was asked to: thinking again brings the same empty card.
      if (error.code === 'bare') deep = false;
      answer = await read('fix');
    }
    const plan = free ? carrying(answer.plan) : look.puppet ? answer.plan : withoutTwins(answer.plan, { made: parts.filter(other => other !== part && other.kind !== 'character').map(({ name, brief }) => `${name} ${brief}`).concat(spots.things ?? []).join(' '), brief: part.brief, seat: part.how === 'on' && part.host ? `${part.host.name} ${part.host.brief}` : '' });
    // What it uses is already in the place.
    if (cast && spots[part.first ?? 0]?.host && Array.isArray(plan.extras)) plan.extras = plan.extras.filter(piece => !/^(delante|suelo)$/.test(piece?.en ?? ''));
    // A character that brings its own height keeps it, unless it was asked much bigger. In a place, the things around were measured for the size of the request.
    if (Number(plan.altura) > 0 && !(size > plan.altura * (cast ? 1.3 : 2))) size = undefined;
    make = () => tools.addCharacter(plan, { style, position: [0, 0, 0], onProgress: text => say('build', text) });
  } else {
    const plan = await design(part.kind === 'character' ? 'actor' : 'object', part.brief + apartNote(part, parts), look, ask);
    let first;
    make = async () => {
      if (oven && !built.length) say('finish');
      const ready = built.length ? first && sameClay(first) : first = await sculpted(oven, plan.design, together ? { texture: 1024, triangles: 14000 } : {});
      signal.throwIfAborted();
      return addDrawing(plan, !together && !built.length && empty(), ready);
    };
  }
  for (let i = 0; i < part.count; i++) {
    signal.throwIfAborted();
    const others = [...state.userObjects.children];
    const group = await make();
    if (others.length) {
      settle(group, others, size, spots[(part.first ?? 0) + i]);
      // The properties panel reads the place and the size when it selects.
      selectMesh(group);
    } else if (tools) {
      resize(group, size);
      const box = bounds(group), eye = state.camera.clone(false);
      // A body longer than wide, as that of a dog, is not understood from the front.
      if (lengthwise(group)) { eye.position.set(1, 0.3, 0.75); eye.lookAt(0, 0, 0); eye.updateMatrixWorld(true); }
      const view = frameBounds(eye, box, 1.2);
      if (view) editCamera(view);
    } else if (together) resize(group, size);
    // Father, mother and little ones.
    if (part.family && i) { group.scale.multiplyScalar(FAMILY[Math.min(i, FAMILY.length - 1)]); group.updateMatrixWorld(true); }
    built.push(group);
  }
  return built;
}
