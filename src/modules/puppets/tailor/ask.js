// A puppet asked with time to think. When the model cannot, or runs out of room
// or of time, the quick answer is better than none.
export async function askCalmly(model, question, { signal, onQuick } = {}) {
  if (!model.canThink?.()) return model.askModel(question, { signal });
  try { return await model.askModel(question, { signal, deep: true }); }
  catch (error) {
    if (signal?.aborted || !/length|^(invalid|timeout|network|50\d|400|422)$/.test(error.code ?? '')) throw error;
    onQuick?.();
    return model.askModel(question, { signal });
  }
}
