// What a card says about its looks, leaving out the plan and the words around it.
const WORDS = new Set(['type', 'plan', 'takes', 'name', 'what', 'say', 'voice', 'pace', 'nombre', 'que', 'frase', 'voz', 'altura']);
function drawn(value) {
  if (Array.isArray(value)) return value.reduce((sum, item) => sum + drawn(item), 0);
  if (value && typeof value === 'object') return Object.entries(value).reduce((sum, [key, item]) => sum + (WORDS.has(key) && typeof item !== 'number' ? 0 : drawn(item)), 0);
  return value === undefined || value === null || value === '' ? 0 : 1;
}
// Now and then a model answers in a second with a plan and nothing drawn.
export const unfinished = card => !!card && typeof card === 'object' && drawn(card) < 12;

// A puppet asked with time to think. When the model cannot, or runs out of room
// or of time, the quick answer is better than none. A card that comes empty is
// asked for again, and the fullest one is kept; so is one that `lacks` something.
export async function askCalmly(model, question, { signal, onQuick, onAgain, lacks = () => false } = {}) {
  const calm = !!model.canThink?.();
  let best;
  for (const deep of calm ? [true, true, false] : [false, false]) {
    let answer;
    try { answer = await model.askModel(question, deep ? { signal, deep } : { signal }); }
    catch (error) {
      if (signal?.aborted) throw error;
      if (deep && /length|^(invalid|timeout|network|50\d|400|422)$/.test(error.code ?? '')) {
        onQuick?.();
        try { return await model.askModel(question, { signal }); }
        catch (second) { if (best && !signal?.aborted) return best; throw second; }
      }
      if (best) return best;
      throw error;
    }
    if (!unfinished(answer?.value) && !lacks(answer?.value)) return answer;
    if (!best || drawn(answer.value) > drawn(best.value)) best = answer;
    onAgain?.();
  }
  return best;
}
