// Most of the time the editor shows a still scene. Drawing the same frame 60
// times a second drains batteries and, on a software renderer, starves the GLB
// worker. Keep the RAF running for camera damping and playback, and draw only
// when something may have changed.
const SETTLE_MS = 800;

export function aiPreviewFrames() {
  let dirty = true;
  let last = -Infinity;
  let wasMoving = false;
  let previousFirst;
  let previousCount = 0;
  let cost = 0;
  let measuring = false;
  let restless = false;
  let settled = -Infinity;
  function invalidate() {
    dirty = true;
    previousFirst = undefined;
  }
  // A click or a key often finishes its work a little later, after loading a
  // module or a texture. Draw every frame until that has had time to land.
  function stir() {
    invalidate();
    restless = true;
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
    if (restless) {
      restless = false;
      settled = time + SETTLE_MS;
    }
    const scene = workspace === 'scene';
    if (!scene && workspace !== 'ai') {
      invalidate();
      return true;
    }
    const items = state.userObjects.children;
    const moving = !!(state.animationPlaying || state.generationId ||
      state.transformControls.dragging || state.vertexJitterEnabled ||
      scene && (alive || state.animationMode || time < settled));
    // Refresh on the last frame of motion, too. The occasional idle
    // refresh handles late texture uploads that emit no scene event.
    const draw = dirty || moving || wasMoving || items[0] !== previousFirst ||
      items.length !== previousCount ||
      time - last >= (alive ? Math.min(1500, Math.max(80, cost * 6)) : scene ? 1000 : 1500);
    wasMoving = moving;
    if (draw) {
      dirty = false;
      last = time;
      previousFirst = items[0];
      previousCount = items.length;
    }
    return draw;
  }
  return { invalidate, stir, needsDraw, drawn };
}
