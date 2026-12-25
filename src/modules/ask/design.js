// From a sentence to a plan that the editor accepts, whoever answers.
import { direction } from '../agent/art-direction.js';
import { directInstructions, prepareDirect } from '../agent/deepseek-plan.js';
import { initialFinish } from '../agent/direct-appearance.js';
import { recoverDrawing } from '../agent/drawing-rescue.js';
import { objectGuide } from './object-guide.js';
import { mendDrawing } from './mend.js';
import { castNote, sceneGuide } from './scene-guide.js';
import { readScene } from './scene.js';
import { surfaceDetails } from './surface.js';

// Reads a reply. What cannot be used in full is used in part before asking again.
export function readPlan(profile, answer, { art, brief, cast }, notes) {
  if (profile === 'set') return readScene(answer, { art, brief, cast }, notes);
  // The measures that the model writes for itself are not part of the drawing.
  const { plan: _measures, ...value } = answer ?? {};
  const make = input => initialFinish(prepareDirect(profile, input, notes, { free: true, art, technique: 'paint', brief }), { brief, override: art });
  // An error must name a stroke of the reply, so the reply itself has the last word.
  const build = input => {
    let draw;
    try { draw = surfaceDetails(input.draw); if (draw.every((row, i) => row === input.draw[i])) draw = undefined; } catch { /* It is built as it came. */ }
    if (draw) try { return make({ ...input, draw }); } catch { /* Same. */ }
    return make(input);
  };
  try { return build(value); }
  catch (error) {
    const saved = recoverDrawing(value, error);
    const kept = () => saved?.input && build(saved.input), mended = () => mendDrawing(value, build);
    // A stroke that can be mended is better than one left out.
    for (const attempt of saved?.absent?.length ? [mended, kept] : [kept, mended])
      try { const plan = attempt(); if (plan) return plan; } catch { /* The first reason is the useful one. */ }
    throw error;
  }
}

const guides = { object: objectGuide, set: sceneGuide };

// One reply, and at most one more when the first cannot be built.
export async function design(profile, brief, look, ask, cast) {
  const free = profile !== 'set';
  const { art } = direction(profile, brief, undefined, { free, art: look || undefined });
  const context = { art, brief, cast }, notes = [];
  const instructions = guides[profile]?.() ?? directInstructions(profile, false, brief, undefined, { free, art: look || undefined, technique: 'paint', maxTokens: 8192 });
  brief += castNote(cast);
  const { value } = await ask({ instructions, brief });
  try { return readPlan(profile, value, context, notes); }
  catch (error) {
    const why = String(error.message).replace(/\s+/g, ' ').slice(0, 300);
    const again = await ask({ instructions, brief: brief.slice(0, 3400) + '\n\nYour previous reply could not be built: ' + why + '\nWrite the complete JSON again without that problem.' }, 'fix');
    return readPlan(profile, again.value, context, notes);
  }
}
