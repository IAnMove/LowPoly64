// Asks the model for each part of a request and puts the result in the scene.
// Every part goes through the validators that the rest of the editor uses.
import { state } from '../shared/state.js';
import { selectMesh } from '../viewport/selection.js';
import { design } from './design.js';
import { askModel } from './model.js';
import { settle } from './place.js';

// The characters made of pieces arrive with their own folder. Without it a
// character is drawn from scratch, like an object.
const [loadCharacters] = Object.values(import.meta.glob('../characters/api.js'));
export const characterTools = () => loadCharacters?.();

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

// Builds one part. `say` reports the step, `ask` counts the requests.
export async function buildPart(part, { style, look, signal, say, count, together }) {
  const ask = async (question, why) => {
    say(why ?? 'design');
    const answer = await askModel(question, { signal });
    count(answer.usage);
    say('build');
    if (busy()) throw Error('Termina la edición abierta y vuelve a intentarlo.');
    return answer;
  };
  if (part.kind === 'scene') {
    const plan = await design('set', part.brief, look, ask);
    signal.throwIfAborted();
    const { replay } = await import('../retro/plan-panel.js');
    await replay(plan);
    return [...state.userObjects.children];
  }
  const built = [], tools = part.kind === 'character' && await characterTools();
  let make, size = together ? part.size : undefined;
  if (tools) {
    const look = await tools.openStyle(tools.styleOf(style)), question = look.prompt(part.brief);
    const read = async why => look.read((await ask(question, why)).value);
    let answer;
    try { answer = await read(); }
    catch (error) {
      // The long card of a puppet sometimes arrives broken: it is asked for once more.
      if (!look.puppet || signal.aborted || (error.code && error.code !== 'invalid')) throw error;
      if (error.code) count(error.usage);
      answer = await read('fix');
    }
    const { plan } = answer;
    // A character that brings its own height keeps it.
    if (Number(plan.altura) > 0) size = undefined;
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
      settle(group, others, size);
      // The properties panel reads the place and the size when it selects.
      selectMesh(group);
    }
    built.push(group);
  }
  return built;
}
