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
  const { plan: _measures, points, ...value } = answer ?? {};
  const make = input => initialFinish(prepareDirect(profile, input, notes, { free: true, art, technique: 'paint', brief }), { brief, override: art });
  // An error must name a stroke of the reply, so the reply itself has the last word.
  const build = input => {
    let draw;
    try { draw = surfaceDetails(input.draw); if (draw.every((row, i) => row === input.draw[i])) draw = undefined; } catch { /* It is built as it came. */ }
    if (draw) try { return make({ ...input, draw }); } catch { /* Same. */ }
    return make(input);
  };
  const pointed = plan => { if (points && typeof points === 'object') plan.points = points; return plan; };
  try { return pointed(build(value)); }
  catch (error) {
    const saved = recoverDrawing(value, error);
    const kept = () => saved?.input && build(saved.input), mended = () => mendDrawing(value, build);
    // A stroke that can be mended is better than one left out.
    for (const attempt of saved?.absent?.length ? [mended, kept] : [kept, mended])
      try { const plan = attempt(); if (plan) return pointed(plan); } catch { /* The first reason is the useful one. */ }
    throw error;
  }
}

const guides = { object: objectGuide, set: sceneGuide };

// The program measures the points and says what does not fit; the model moves them, or draws what was missing.
async function pointedRight(plan, answer, check, ask) {
  const trouble = check?.(plan) ?? [];
  if (!trouble.length) return plan;
  try {
    const { value } = await ask({ instructions: 'You drew an object for a 3D editor on a grid of centimetres: x right, y up, z towards the viewer. Bodies will touch it at named points, and the program has measured them. Answer with ONE JSON object: {"points": {"name": [x,y,z]}} with ALL the points, put right, each on the surface of what is touched. If something to be touched is missing from the drawing, add "draw": [only the new strings, in the same format, with new ids].', brief: `The drawing: ${JSON.stringify({ palette: answer.palette, draw: answer.draw })}\nIts points: ${JSON.stringify(answer.points ?? {})}\nWhat does not fit:\n- ${trouble.join('\n- ')}` }, 'fix');
    if (!value?.points) return plan;
    if (Array.isArray(value.draw) && value.draw.length) try { return readPlan('object', { ...answer, draw: [...answer.draw, ...value.draw.slice(0, 12)], points: value.points }, {}, []); } catch { /* The points alone. */ }
    plan.points = value.points;
  } catch (error) { if (error?.name === 'AbortError') throw error; }
  return plan;
}

// One reply, and at most one more when the first cannot be built.
export async function design(profile, brief, look, ask, cast, check) {
  const free = profile !== 'set';
  const { art } = direction(profile, brief, undefined, { free, art: look || undefined });
  const context = { art, brief, cast }, notes = [];
  const instructions = guides[profile]?.() ?? directInstructions(profile, false, brief, undefined, { free, art: look || undefined, technique: 'paint', maxTokens: 8192 });
  brief += castNote(cast);
  const { value } = await ask({ instructions, brief });
  try { return await pointedRight(readPlan(profile, value, context, notes), value, check, ask); }
  catch (error) {
    const why = String(error.message).replace(/\s+/g, ' ').slice(0, 300);
    const again = await ask({ instructions, brief: brief.slice(0, 3400) + '\n\nYour previous reply could not be built: ' + why + '\nWrite the complete JSON again without that problem.' }, 'fix');
    return readPlan(profile, again.value, context, notes);
  }
}
