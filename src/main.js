// ── Main entry point (slim shell) ────────────────────────────────
// All window.xxx bindings are in bindings.js.
// Domain logic lives in modules/viewport/, modules/texture/, modules/animation/.

import { localAgentEnabled } from './modules/agent/agent-origin.js';
import { initScene } from './modules/viewport/scene.js';
import { initSceneWorkbench } from './modules/viewport/scene-workbench.js';
import { onMouseDown, onDoubleClick } from './modules/viewport/selection.js';
import { onKeyDown } from './modules/viewport/shortcuts.js';
import { setupTextureDragDrop } from './modules/shared/textures.js';
import { updateColorFromPanel, updateExportButtonText } from './modules/viewport/ui.js';
import { getAnimationProgress, seekAnimation } from './modules/animation/animation.js';
import { sceneIsClean, watchOpenScene } from './modules/scenes/open-scene.js';
import { state } from './modules/shared/state.js';
import { initEditorWorkspaces } from './modules/shared/editor-workspaces.js';
import { initI18n, onLangChange } from './modules/shared/i18n.js';
import { refreshObjectList, updateSelectedOverlay } from './modules/viewport/object-list.js';
import { injectAnimationHTML } from './modules/animation/animation-html.js';
import { injectTextureHTML } from './modules/texture/texture-html.js';
import { injectSvgHTML } from './modules/svg/svg-html.js';
import { injectPngModelHTML } from './modules/png-model/png-model-html.js';
import { injectAvatarHTML } from './modules/avatar/avatar-html.js';

// Load all window.xxx bindings and event bus listeners
import { refreshSceneObjectList } from './bindings.js';

async function renderTemplateList(templateList) {
  const { generateTemplateListUI } = await import('./modules/viewport/template-list.js');
  generateTemplateListUI(templateList);
}

window.__LOWPOLY64_READY__ = false;
window.__LOWPOLY64_STATE__ = state;

document.addEventListener('DOMContentLoaded', () => {
  // Inject domain HTML before anything references it
  injectAnimationHTML();
  injectTextureHTML();
  injectSvgHTML();
  injectPngModelHTML();
  injectAvatarHTML();

  initScene();
  window.__LOWPOLY64_STATE__ = state;
  window.__LOWPOLY64_READY__ = true;
  window.dispatchEvent(new CustomEvent('lowpoly64:ready'));
  // Guided design also works when the scene bridge is unavailable.
  if (localAgentEnabled()) void import('./modules/agent/browser-bridge.js')
    .then(({ startAgentBrowserBridge }) => startAgentBrowserBridge())
    .catch(error => console.warn('Retrovisor scene bridge', error));
  let assistant;
  const loadAssistant = () => {
    assistant ??= import('./modules/agent/assistant-panel.js')
      .then(({ initAssistantPanel }) => initAssistantPanel())
      .catch(error => { assistant = undefined; console.warn('Retrovisor assistant panel', error); });
  };
  // With the local companion the chat button is part of the editor. Without
  // it, everything the assistant has is inside the AI tab.
  if (localAgentEnabled()) loadAssistant();
  else window.addEventListener('retrovisor:workspace', ({ detail }) => { if (detail === 'ai') loadAssistant(); });
  initI18n();
  initEditorWorkspaces();
  initSceneWorkbench();
  watchOpenScene();
  if (localStorage.getItem('lp64_openai_key')) void import('./modules/texture/texture-key.js').then(({ moveOldKey }) => moveOldKey());
  void import('./modules/scenes/scenes-dialog.js').then(({ offerRecovery }) => offerRecovery())
    .catch(error => console.warn('Retrovisor recovery copies', error));
  const params = new URLSearchParams(window.location.search);
  const studio = params.get('studio');
  if (studio === 'n64' || studio === 'ps1') {
    void window.openConsoleTemplate(studio).catch(error => console.error('Console template', error));
  } else if (studio === 'styles') {
    const figure = params.get('figure');
    void window.openStyleStudio({ ...(params.get('style') ? { look: params.get('style') } : {}), ...(figure ? { source: 'figure:' + figure } : {}) }).catch(error => console.error('Style studio', error));
  } else if (studio === 'ask') {
    void window.openAsk().catch(error => console.error('Ask panel', error));
  } else if (studio === 'puppets') {
    void window.openPuppetStudio({ puppet: params.get('puppet') }).catch(error => console.error('Puppet studio', error));
  } else if (studio === 'characters') {
    void window.openCharacterPieces().catch(error => console.error('Characters from parts', error));
  } else if (studio === 'speech') {
    void window.openSpeechStudio().catch(error => console.error('Speech studio:', error));
  } else {
    if (studio === 'ai') void window.openAIWorkspace();
    const demo = params.get('demo');
    if (['neon','flash-psx','flash-compact','flash-street'].includes(demo)) {
      void import('./modules/viewport/neon-demo.js').then(({openNeonDemo}) => {
        openNeonDemo(demo);
        sceneIsClean();
        refreshObjectList();
        refreshSceneObjectList();
        updateExportButtonText();
      }).catch(error => console.error('Retrovisor neon', error));
    }
    if (['campamento', 'bosque', 'faro', 'observatorio'].includes(demo)) {
      void fetch('/demos/' + demo + '.json').then(async response => {
        if (!response.ok) throw new Error('Demo unavailable');
        const data = await response.json();
        const { deserializeScene } = await import('./modules/viewport/persistence.js');
        if (state.userObjects.children.length || state.generationId) return;
        await deserializeScene(data);
        sceneIsClean();
        refreshObjectList();
        refreshSceneObjectList();
      }).catch(error => console.error('Retrovisor demo', error));
    }
  }

  // Canvas events
  state.renderer.domElement.addEventListener('mousedown', (e) => {
    onMouseDown(e);
    setTimeout(() => { updateExportButtonText(); updateSelectedOverlay(); refreshObjectList(); }, 0);
  });
  state.renderer.domElement.addEventListener('dblclick', (e) => {
    onDoubleClick(e);
    setTimeout(() => { updateExportButtonText(); updateSelectedOverlay(); refreshObjectList(); }, 0);
  });

  // Keyboard
  window.addEventListener('keydown', e => { if (!state.generationId) onKeyDown(e); });

  // Generate template list dynamically
  const templateList = document.getElementById('template-list');
  if (templateList) {
    void renderTemplateList(templateList);
    onLangChange(() => { void renderTemplateList(templateList); });
  }

  // Setup texture drag-drop zone
  const texDropZone = document.getElementById('texture-drop-zone');
  document.getElementById('psx-textures')?.addEventListener('toggle', async event => {
    if (event.target.open) (await import('./modules/texture/psx-picker.js')).openPsxPicker();
  });
  if (texDropZone) setupTextureDragDrop(texDropZone);

  // Palette color picker — apply color on change
  const palettePicker = document.getElementById('palette-color-picker');
  if (palettePicker) {
    palettePicker.addEventListener('input', (e) => {
      if (state.selectedMesh) updateColorFromPanel(e.target.value);
    });
  }

  // Properties panel color input
  const propColor = document.getElementById('prop-color');
  if (propColor) {
    propColor.removeAttribute('onchange');
    propColor.addEventListener('change', (e) => updateColorFromPanel(e.target.value));
  }

  // Animation timeline update loop
  const timelineGroup = () => state.animationMode ? state.animationModeObject : state.selectedMesh;
  const timelineIndex = () => Number(document.getElementById('anim-select')?.value || 0);
  document.getElementById('anim-progress')?.addEventListener('input', event => {
    const group = timelineGroup();
    const index = timelineIndex();
    const duration = group?.userData?.animationClips?.[index]?.duration;
    if (!duration) return;
    const time = Number(event.target.value) * duration;
    if (state.animationMode) void window.animModeEditorJump(time);
    else seekAnimation(group, index, time);
  });
  function updateTimelineUI() {
    requestAnimationFrame(updateTimelineUI);
    const timeline = document.getElementById('animation-timeline');
    if (!timeline || timeline.classList.contains('hidden')) return;

    const progress = getAnimationProgress();
    const bar = document.getElementById('anim-progress');
    const timeEl = document.getElementById('anim-time');
    const btnPlay = document.getElementById('btn-play');
    const btnStop = document.getElementById('btn-stop');

    const duration = progress.duration || timelineGroup()?.userData?.animationClips?.[timelineIndex()]?.duration || 0;
    if (bar) bar.value = String(duration ? progress.time / duration : 0);
    if (timeEl) {
      timeEl.textContent = `${progress.time.toFixed(1)} / ${duration.toFixed(1)}`;
    }
    if (btnPlay) {
      const playing = state.animationPlaying;
      const label = playing ? 'PAUSE' : 'PLAY';
      if (btnPlay.textContent !== label) btnPlay.textContent = label;
      btnPlay.classList.toggle('bg-[#ffcc00]', !playing);
      btnPlay.classList.toggle('text-black', !playing);
      btnPlay.classList.toggle('bg-green-600', playing);
      btnPlay.classList.toggle('text-white', playing);
    }
    if (btnStop) {
      const stopped = !state.animationPlaying;
      btnStop.classList.toggle('bg-zinc-800', !stopped || state.animationPlaying);
      btnStop.classList.toggle('text-[#ffcc00]', !stopped || state.animationPlaying);
    }
  }
  updateTimelineUI();
});
