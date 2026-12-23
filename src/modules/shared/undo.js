import { showToast } from './ui-helpers.js';
import { say, t } from './i18n.js';
import { emit } from '../../event-bus.js';

const MAX_HISTORY = 50;
let undoStack = [];
let redoStack = [];
let grouping = false;

// Track a specific undo position without retaining any scene or action.
// Depth alone is ambiguous after undo + edit, or once the stack is full.
const cursors = new WeakMap();
export function historyCursor(contentOnly=false) {
  // A display change is undoable, but it does not replace the editable
  // drawing or break the relationship between a plan and its model.
  const latest = contentOnly ? undoStack.findLast(action=>!action.displayOnly) : undoStack.at(-1);
  if (!latest) return null;
  if (!cursors.has(latest)) cursors.set(latest, Symbol());
  return cursors.get(latest);
}

function disposeAction(action) {
  try {
    action?.dispose?.();
  } catch (error) {
    console.warn('Could not dispose discarded undo state.', error);
  }
}

function disposeStack(stack) {
  stack.splice(0).forEach(disposeAction);
}

export function pushAction(action) {
  // action: { type: string, undo: () => void, redo: () => void, dispose?: () => void }
  undoStack.push(action);
  if (!grouping && undoStack.length > MAX_HISTORY) {
    disposeAction(undoStack.shift());
  }
  // New action clears redo stack
  disposeStack(redoStack);
  emit('history:changed');
}

// Keep an agent's intermediate undos inside its own turn. An aborted run
// restores the original redo branch and never consumes the user's history.
export function beginActionGroup(type) {
  if (grouping) throw new Error('An edit is already in progress.');
  const previous = { undoStack, redoStack };
  undoStack = [];
  redoStack = [];
  grouping = true;
  let closed = false;
  return function finish(commit, afterChange = () => {}, beforeChange = () => {}) {
    if (closed) return;
    closed = true;
    const actions = undoStack;
    disposeStack(redoStack);
    undoStack = previous.undoStack;
    redoStack = previous.redoStack;
    grouping = false;
    const group = {
      type,
      undo: () => { beforeChange(false); for (const action of [...actions].reverse()) action.undo(); afterChange(false); },
      redo: () => { beforeChange(true); for (const action of actions) action.redo(); afterChange(true); },
      dispose: () => disposeStack(actions),
    };
    if (commit && actions.length) pushAction(group);
    else { group.undo(); group.dispose(); }
  };
}

export function undo() {
  if (undoStack.length === 0) return null;
  const action = undoStack.pop();
  action.undo();
  redoStack.push(action);
  emit('history:changed');
  showToast(`${t('actionUndo')}: ${say(action.type)}`);
  return action.type;
}

// "Back to previous design" rolls back any subsequent screen changes too.
// They remain on the redo stack in chronological order.
export function undoContent() {
  if (!historyCursor(true)) return null;
  while (undoStack.at(-1)?.displayOnly) {
    const action = undoStack.pop();
    action.undo();
    redoStack.push(action);
  }
  return undo();
}

export function redo() {
  if (redoStack.length === 0) return null;
  const action = redoStack.pop();
  action.redo();
  undoStack.push(action);
  emit('history:changed');
  showToast(`${t('actionRedo')}: ${say(action.type)}`);
  return action.type;
}

export function clearHistory() {
  disposeStack(undoStack);
  disposeStack(redoStack);
}

export function getHistoryStatus() {
  return {
    canUndo: undoStack.length > 0,
    canRedo: redoStack.length > 0,
    undoDepth: undoStack.length,
    redoDepth: redoStack.length,
  };
}
