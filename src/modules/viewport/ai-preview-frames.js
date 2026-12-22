// The AI panel is often left showing one still model while the user
// types or exports. On a software renderer, continuous redraws of that
// same frame can starve the GLB worker. Keep the editor's RAF running
// for camera damping and playback, and coalesce only static AI draws.
export function aiPreviewFrames() {
  let dirty = true;
  let last = -Infinity;
  let wasMoving = false;
  let previousFirst;
  let previousCount = 0;
  let cost = 0;
  let measuring = false;
  function invalidate() {
    dirty = true;
    previousFirst = undefined;
  }
  // How long the last draw took, here and until the browser could come back.
  // People who breathe are redrawn at most every twelfth of a second, and use
  // a sixth of a slow computer.
  function drawn(milliseconds) {
    cost = milliseconds;
    measuring = true;
  }
  function needsDraw(time, workspace, state, alive = false) {
    if (measuring) {
      measuring = false;
      cost = Math.max(cost, time - last - 17);
    }
    if (workspace !== 'ai') {
      invalidate();
      return true;
    }
    const items = state.userObjects.children;
    const moving = !!(state.animationPlaying || state.generationId ||
      state.transformControls.dragging || state.vertexJitterEnabled);
    // Refresh on the last frame of motion, too. The occasional idle
    // refresh handles late texture uploads that emit no scene event.
    const draw = dirty || moving || wasMoving || items[0] !== previousFirst ||
      items.length !== previousCount ||
      time - last >= (alive ? Math.min(1500, Math.max(80, cost * 6)) : 1500);
    wasMoving = moving;
    if (draw) {
      dirty = false;
      last = time;
      previousFirst = items[0];
      previousCount = items.length;
    }
    return draw;
  }
  return { invalidate, needsDraw, drawn };
}
