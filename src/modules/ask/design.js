// From a sentence to a plan that the editor accepts, whoever answers.
import { direction } from '../agent/art-direction.js';
import { directInstructions, prepareDirect, sceneChoices } from '../agent/deepseek-plan.js';
import { initialFinish } from '../agent/direct-appearance.js';
import { recoverDrawing } from '../agent/drawing-rescue.js';
import { mendDrawing } from './mend.js';
import { stagePacket } from '../agent/stage-retry.js';

// Reads a reply. What cannot be used in full is used in part before asking again.
export function readPlan(profile, value, { art, brief, free }, notes) {
  const options = { free, art, technique: free ? 'paint' : undefined, brief };
  const finish = plan => initialFinish(plan, { brief, override: art });
  try { return finish(prepareDirect(profile, value, notes, options)); }
  catch (error) {
    const build = input => finish(prepareDirect(profile, input, notes, options));
    const saved = free ? recoverDrawing(value, error) : { input: sceneChoices(value)?.[0]?.input };
    const kept = () => saved?.input && build(saved.input), mended = () => free && mendDrawing(value, build);
    // A stroke that can be mended is better than one left out.
    for (const attempt of saved?.absent?.length ? [mended, kept] : [kept, mended])
      try { const plan = attempt(); if (plan) return plan; } catch { /* The first reason is the useful one. */ }
    throw error;
  }
}

// One reply, and at most one more when the first cannot be built.
export async function design(profile, brief, look, ask) {
  const free = profile !== 'set';
  const { art } = direction(profile, brief, undefined, { free, art: look || undefined });
  const context = { art, brief, free }, notes = [];
  const instructions = directInstructions(profile, false, brief, undefined, { free, art: look || undefined, technique: 'paint', maxTokens: 8192 });
  const { value } = await ask({ instructions, brief });
  try { return readPlan(profile, value, context, notes); }
  catch (error) {
    const missing = free ? undefined : stagePacket(profile, value);
    if (missing) {
      const more = await ask({ instructions: missing.instructions, brief: missing.text }, 'fix');
      try { return readPlan(profile, missing.apply(more.value, notes), context, notes); } catch { /* Ask for all of it. */ }
    }
    const why = String(error.message).replace(/\s+/g, ' ').slice(0, 300);
    const again = await ask({ instructions, brief: brief.slice(0, 3400) + '\n\nYour previous reply could not be built: ' + why + '\nWrite the complete JSON again without that problem.' }, 'fix');
    return readPlan(profile, again.value, context, notes);
  }
}
