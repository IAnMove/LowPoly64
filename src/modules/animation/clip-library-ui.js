// The library of ready-made clips in animation mode.
import { state } from '../shared/state.js';
import { t } from '../shared/i18n.js';
import { getSkeletonById } from './skeleton-registry.js';
import { resolveImportEligibility } from './motion-ripper-target-config.js';

export function getStandardClipLibrary() {
  const skeleton = getSkeletonById('HUMANOID_STANDARD');
  return Array.isArray(skeleton?.animations) ? skeleton.animations : [];
}

export function setLibraryClipStatus(message, tone = 'neutral') {
  const status = document.getElementById('anim-mode-library-status');
  if (!status) return;
  const palette = {
    neutral: 'text-zinc-500',
    ok: 'text-[#00ff88]',
    error: 'text-red-400',
  };
  status.className = `${palette[tone] || palette.neutral} text-[9px] leading-relaxed min-h-[1em]`;
  status.textContent = message || '';
}

export function syncLibraryClipControls() {
  const select = document.getElementById('anim-mode-library-clip-select');
  const applyButton = document.getElementById('anim-mode-library-apply');
  if (!select || !applyButton) return;

  const clips = getStandardClipLibrary();
  const previousValue = select.value;
  select.replaceChildren();

  clips.forEach((clip) => {
    const option = document.createElement('option');
    option.value = clip.name;
    option.textContent = clip.name;
    select.appendChild(option);
  });

  if ([...select.options].some((option) => option.value === previousValue)) {
    select.value = previousValue;
  } else if ([...select.options].some((option) => option.value === 'walk')) {
    select.value = 'walk';
  }

  const object = state.animationModeObject;
  const eligibility = object ? resolveImportEligibility(object) : { ok: false, error: t('selectGroupForAnimMode') };
  applyButton.disabled = clips.length === 0;
  applyButton.classList.toggle('opacity-50', !eligibility.ok);
  setLibraryClipStatus(
    eligibility.ok
      ? t('standardClipLibraryReady', { count: String(clips.length) })
      : eligibility.error,
    eligibility.ok ? 'neutral' : 'error'
  );
}

export function upsertLibraryClip(group, animationDef, clip) {
  const existing = Array.isArray(group.userData.animations) ? group.userData.animations : [];
  const existingClips = Array.isArray(group.userData.animationClips) ? group.userData.animationClips : [];
  const existingIndex = existing.findIndex((anim) => anim?.name === animationDef.name);

  if (existingIndex >= 0) {
    existing[existingIndex] = animationDef;
    existingClips[existingIndex] = clip;
  } else {
    existing.push(animationDef);
    existingClips.push(clip);
  }

  group.userData.animations = existing;
  group.userData.animationClips = existingClips.filter(Boolean);
  return existingIndex >= 0 ? existingIndex : existing.length - 1;
}
