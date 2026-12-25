// Asks the model for each part of a request and puts the result in the scene.
// Every part goes through the validators that the rest of the editor uses.
import { state } from '../shared/state.js';
import { selectMesh } from '../viewport/selection.js';
import { frameBounds } from '../viewport/scene-review.js';
import { editCamera } from '../viewport/scene-settings.js';
import { design } from './design.js';
import { askModel } from './model.js';
import { bounds, resize, settle } from './place.js';
import { inItsLanguage } from './words.js';
import { buildScene } from './scene.js';
import { carrying } from './carry.js';

// The characters made of pieces arrive with their own folder. Without it a
// character is drawn from scratch, like an object.
const [loadCharacters] = Object.values(import.meta.glob('../characters/api.js'));
export const characterTools = () => loadCharacters?.();

// A name, a colour and a phrase are not a character yet.
const hasBody = plan => Object.values(plan ?? {}).filter(value => value && typeof value === 'object').length > 1;

const empty = () => !state.userObjects.children.length;
export const busy = () => Boolean(state.generationId || state.animationMode || state.transformControls?.dragging);

async function addDrawing(plan, alone) {
  if (alone) {
    const { replayObject } = await import('../agent/flash-object-panel.js');
    await replayObject(plan);
    return state.userObjects.children.at(-1);
  }
  const { insertObjectRecipe } = await import('../viewport/json-import.js');
  return insertObjectRecipe(plan.design, [0, 0, 0], { quiet: true });
}

// Builds one part. In a scene, `cast` says who comes later and `spots` receives their places.
// `say` reports the step, `ask` counts the requests.
export async function buildPart(part, { style, look, signal, say, count, together, cast, wish, spots = [] }) {
  const ask = async (question, why) => {
    say(why ?? 'design');
    const answer = await askModel(inItsLanguage(question, wish ?? part.brief), { signal });
    count(answer.usage);
    say('build');
    if (busy()) throw Error('Termina la edición abierta y vuelve a intentarlo.');
    return answer;
  };
  if (part.kind === 'scene') {
    const plan = await design('set', part.brief, look, ask, cast);
    signal.throwIfAborted();
    await buildScene(plan);
    spots.push(...plan.spots);
    return [...state.userObjects.children];
  }
  const built = [], tools = part.kind === 'character' && await characterTools();
  let make, size = together ? part.size : undefined;
  if (tools) {
    const look = await tools.openStyle(tools.styleOf(style)), free = !look.puppet && part.carries, question = look.prompt(part.brief + (free ? `\n\nIt carries "${part.carries}" together with others. That is made apart: do not model it and leave the hands empty.` : ''));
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
      answer = await read('fix');
    }
    const plan = free ? carrying(answer.plan) : answer.plan;
    // A character that brings its own height keeps it, unless it was asked much bigger.
    if (Number(plan.altura) > 0 && !(size > plan.altura * 2)) size = undefined;
    make = () => tools.addCharacter(plan, { style, position: [0, 0, 0], onProgress: text => say('build', text) });
  } else {
    const plan = await design(part.kind === 'character' ? 'actor' : 'object', part.brief, look, ask);
    make = () => addDrawing(plan, !together && !built.length && empty());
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
      const view = frameBounds(state.camera, bounds(group), 1.2);
      if (view) editCamera(view);
    }
    built.push(group);
  }
  return built;
}
