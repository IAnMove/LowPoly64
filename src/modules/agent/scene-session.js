import { state } from '../shared/state.js';
import { beginActionGroup, getHistoryStatus } from '../shared/undo.js';
import { deselectAll, selectMesh, toggleMultiSelect } from '../viewport/selection.js';
import { restoreSceneSettings, rememberView, sceneSettings } from '../viewport/scene-settings.js';
import { updateExportButtonText } from '../viewport/ui.js';
import { refreshObjectList, updateSelectedOverlay } from '../viewport/object-list.js';
import { emit } from '../../event-bus.js';

function refresh() {
  updateExportButtonText();
  refreshObjectList();
  updateSelectedOverlay();
  emit('scene:objects-changed');
}

function guardPage(event) {
  event.preventDefault();
  event.returnValue = '';
}

export function startSceneSession(mode, label = 'DeepSeek Flash') {
  if (state.generationId || state.animationMode || state.transformControls.dragging)
    throw new Error('Termina la edición activa antes de generar una escena.');
  const id = crypto.randomUUID();
  const root = state.userObjects;
  const previous = [...root.children];
  const selection = state.selectedMeshes.size ? [...state.selectedMeshes] : state.selectedMesh ? [state.selectedMesh] : [];
  const originalSettings = sceneSettings();
  const originalView = rememberView();
  const finish = beginActionGroup(label);
  state.generationId = id;
  const replace = mode === 'new';
  const swapOut = () => {
    deselectAll();
    if (replace) {
      root.clear();
      // Keep the user's output device when a cut or a finish rebuilds
      // the stage. A loaded project can still supply its own screen.
      restoreSceneSettings({consoleScreen:originalSettings.consoleScreen});
    }
  };
  swapOut();
  refresh();
  window.addEventListener('beforeunload', guardPage);
  const controls = [...document.querySelectorAll('#editor-topbar, #scene-actions, #workspace-tabs, #viewport')];
  const old = controls.map(control => control.inert);
  controls.forEach(control => { control.inert = true; });
  return { id, finish(success) {
    if (state.generationId !== id) return false;
    const commit = success && getHistoryStatus().canUndo && (!replace || root.children.length > 0);
    const finalView = rememberView();
    try {
      deselectAll();
      finish(commit, forward => {
        deselectAll();
        if (forward) finalView();
        else {
          if (replace) {
            root.clear();
            for (const child of previous) root.add(child);
            restoreSceneSettings(originalSettings);
          }
          originalView();
          if (selection.length === 1) selectMesh(selection[0]);
          else selection.forEach(node => toggleMultiSelect(node));
        }
        refresh();
      }, forward => { if (forward) swapOut(); else deselectAll(); });
      refresh();
      return commit;
    } finally {
      delete state.generationId;
      window.removeEventListener('beforeunload', guardPage);
      controls.forEach((control, index) => { control.inert = old[index]; });
    }
  } };
}
