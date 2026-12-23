// The folding sections of the animation mode panels.
import {
  applyAnimModeSectionState as applyAnimModeLayoutSectionState,
  ensureAnimationModeLayout as ensureAnimationModePanelLayout,
  scheduleAnimModeLayoutResize as scheduleAnimationModeLayoutResize,
  syncAnimModeSectionStates as syncAnimModeLayoutSectionStates,
  syncAnimModeSplitClasses as syncAnimModeLayoutSplitClasses,
} from './anim-mode-layout.js';
import { resizeRigPreviewViewport } from './rig-preview.js';

const animModeSectionState = {
  rig: false,
  reference: false,
  pose: false,
  import: false,
  export: false,
};

const animModeViewportState = {
  rigHidden: false,
};

export function syncAnimModeSplitClasses() {
  syncAnimModeLayoutSplitClasses(animModeViewportState);
}

function applyAnimModeSectionState(sectionKey) {
  applyAnimModeLayoutSectionState(animModeSectionState, sectionKey);
}

function syncAnimModeSectionStates() {
  syncAnimModeLayoutSectionStates(animModeSectionState);
}

export function ensureAnimationModeLayout() {
  ensureAnimationModePanelLayout({
    animModeSectionState,
    animModeViewportState,
    resizeRigPreviewViewport,
  });
}

export function scheduleAnimModeLayoutResize() {
  scheduleAnimationModeLayoutResize(resizeRigPreviewViewport);
}

export function animModeToggleSection(sectionKey) {
  if (!(sectionKey in animModeSectionState)) return;
  animModeSectionState[sectionKey] = !animModeSectionState[sectionKey];
  applyAnimModeSectionState(sectionKey);
  scheduleAnimModeLayoutResize();
}

export function animModeToggleRigViewport() {
  animModeViewportState.rigHidden = !animModeViewportState.rigHidden;
  syncAnimModeSplitClasses();
  scheduleAnimModeLayoutResize();
}
