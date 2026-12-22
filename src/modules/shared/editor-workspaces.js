import './editor-workspaces.css';

/** Switch the editor's docked work area while keeping its shell and scene alive. */
export function showEditorWorkspace(mode) {
  const speech = mode === 'speech';
  const ai = mode === 'ai';
  document.body.dataset.workspace = mode;
  const scenePanel = document.getElementById('main-workspace');
  const speechPanel = document.getElementById('speech-workspace');
  const aiPanel = document.getElementById('ai-workspace');
  if (aiPanel) aiPanel.hidden = !ai;
  if (scenePanel) scenePanel.hidden = speech;
  if (speechPanel) speechPanel.hidden = !speech;
  for (const name of ['scene', 'speech', 'ai']) {
    const selected = name === mode;
    const tab = document.getElementById(`workspace-${name}-tab`);
    if (tab) { tab.setAttribute('aria-selected', String(selected)); tab.tabIndex = selected ? 0 : -1; }
  }
  // The viewport must be visible before measuring it; resizing a hidden canvas
  // would give the scene camera an invalid aspect ratio.
  if (!speech) window.dispatchEvent(new Event('resize'));
  window.dispatchEvent(new CustomEvent('retrovisor:workspace', { detail: mode }));
}

// On a narrow screen the tools of the top bar open from one button.
function initTopbarMenu() {
  const more = document.getElementById('topbar-more');
  const menu = document.getElementById('topbar-menu');
  if (!more || !menu) return;
  const show = open => {
    menu.classList.toggle('is-open', open);
    more.setAttribute('aria-expanded', String(open));
  };
  more.onclick = () => show(!menu.classList.contains('is-open'));
  document.addEventListener('pointerdown', event => {
    if (!menu.contains(event.target) && !more.contains(event.target)) show(false);
  }, true);
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !menu.classList.contains('is-open')) return;
    if (menu.contains(document.activeElement)) more.focus();
    show(false);
  });
}

export function initEditorWorkspaces() {
  initTopbarMenu();
  showEditorWorkspace('scene');
  const tabs = document.getElementById('workspace-tabs');
  tabs?.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const items = [...tabs.querySelectorAll('[role=tab]:not(:disabled)')];
    const index = items.indexOf(event.target);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1
      : (index + (event.key === 'ArrowLeft' ? -1 : 1) + items.length) % items.length;
    const target = items[next];
    target?.focus(); target?.click();
  });
}
