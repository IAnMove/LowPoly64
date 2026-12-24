import { test, expect } from '@playwright/test';
import {
  addTemplate,
  assertNoPageErrors,
  bootstrapApp,
  openArchetype,
  openSvgWorkbench,
  openTextureEditor,
  selectPrimaryEditableMesh,
  waitForTemplateCatalog,
  waitForObjectCount,
  waitForUi,
} from './helpers/app.js';

test.describe.configure({ timeout: 120000 });

async function retryPageEvaluate(page, callback, arg = undefined, timeout = 45000) {
  const deadline = Date.now() + timeout;
  let lastError = null;

  while (Date.now() < deadline) {
    try {
      return await page.evaluate(callback, arg);
    } catch (error) {
      const message = error?.message || String(error);
      if (!/Execution context was destroyed|Cannot find context|Target page, context or browser has been closed/.test(message)) {
        throw error;
      }
      lastError = error;
      await page.waitForTimeout(250);
    }
  }

  throw lastError || new Error('Timed out waiting for page.evaluate to stabilize');
}

test('loads the editor shell and the technical reference', async ({ page }) => {
  await bootstrapApp(page);
  await expect(page.locator('h1')).toContainText(/RETROVISOR/i);
  await expect(page.locator('#left-panel')).toBeVisible();
  await expect(page.locator('#right-panel')).toBeVisible();

  await bootstrapApp(page, '/reference.html');
  await expect(page.locator('h1')).toContainText(/build/i);
  await expect(page.locator('#workflow')).toBeVisible();
  await expect(page.locator('#svg-workbench')).toBeVisible();
  await expect(page.locator('#avatar-forge')).toBeVisible();
  await assertNoPageErrors(page);
});

test('shortens redundant role prefixes in the template sidebar', async ({ page }) => {
  await bootstrapApp(page);
  await waitForTemplateCatalog(page);

  const labels = await page.evaluate(() => {
    const findByFullTitle = (needle) => {
      const button = [...document.querySelectorAll('#template-list button[title]')]
        .find((entry) => entry.title.includes(needle));
      return button?.textContent?.replace(/\s+/g, ' ').trim() || '';
    };

    return {
      reference: findByFullTitle('Referencia Boo N64'),
      study: findByFullTitle('Estudio Cabeza Mascota 64'),
      mold: findByFullTitle('Molde Mascota N64'),
    };
  });

  expect(labels.reference).toContain('Boo N64');
  expect(labels.reference).not.toContain('Referencia Boo');
  expect(labels.study).toContain('Cabeza Mascota 64');
  expect(labels.study).not.toContain('Estudio Cabeza');
  expect(labels.mold).toContain('Mascota N64');
  expect(labels.mold).not.toContain('Molde Mascota');
  await assertNoPageErrors(page);
});

test('opens an archetype directly into the rig panel', async ({ page }) => {
  await bootstrapApp(page);
  await openArchetype(page, 'HUMANOID');

  await expect(page.locator('#rig-panel-modal')).toBeVisible();
  await expect.poll(async () => page.locator('#rig-skeleton-select option').count()).toBeGreaterThan(0);
  await expect.poll(async () => page.locator('#rig-anim-list button').count()).toBeGreaterThan(0);
  await assertNoPageErrors(page);
});

test('keeps rig highlights attached while a selected slot animates', async ({ page }) => {
  await bootstrapApp(page);
  await openArchetype(page, 'HUMANOID');

  await expect(page.locator('#rig-panel-modal')).toBeVisible();
  await retryPageEvaluate(page, async () => {
    const rigUi = await import('/src/modules/animation/rig-ui.js');
    if (!rigUi.selectRigSlot('ARM_R')) throw new Error('Could not select ARM_R');
    if (!rigUi.selectRigBone('HAND_R')) throw new Error('Could not select HAND_R');
  });

  const before = await retryPageEvaluate(page, async () => {
    const rigUi = await import('/src/modules/animation/rig-ui.js');
    return rigUi.getRigPanelDiagnostics();
  });

  expect(before.selectedSlot).toBe('ARM_R');
  expect(before.selectedBone).toBe('HAND_R');
  expect(before.highlightedPieceNames.length).toBeGreaterThan(0);
  expect(before.highlightedPieceWorldPositions.length).toBeGreaterThan(0);
  expect(before.highlightedBoneNames).toEqual(expect.arrayContaining(['ARM_R_UPPER', 'ARM_R_LOWER', 'HAND_R']));
  expect(before.selectedBoneColor).toBe('ffcc00');

  await page.getByRole('button', { name: 'attack', exact: true }).click();

  const beforeArmPiece = before.highlightedPieceWorldPositions.find((entry) => entry.center);
  expect(beforeArmPiece?.center).toBeTruthy();

  // The one-shot clip returns to rest after 0.9 s. Check the joint and
  // its mesh in the same moving frame, even on a slow software renderer.
  await expect(async () => {
    const during = await retryPageEvaluate(page, async () => {
      const rigUi = await import('/src/modules/animation/rig-ui.js');
      return rigUi.getRigPanelDiagnostics();
    });
    expect(during).toMatchObject({
      currentAnimation: 'attack',
      playing: true,
      selectedSlot: 'ARM_R',
      selectedBone: 'HAND_R',
      selectedBoneColor: 'ffcc00',
    });
    expect(during.highlightedPieceNames).toEqual(before.highlightedPieceNames);
    expect(during.highlightedBoneNames).toEqual(expect.arrayContaining(['ARM_R_UPPER', 'ARM_R_LOWER', 'HAND_R']));
    expect(during.selectedBoneScale).toBeGreaterThan(1);
    expect(during.selectedBoneWorldQuaternion).toHaveLength(4);
    expect(during.selectedBoneWorldQuaternion).not.toEqual(before.selectedBoneWorldQuaternion);
    const duringArmPiece = during.highlightedPieceWorldPositions.find((entry) => entry.name === beforeArmPiece.name);
    expect(duringArmPiece?.center).toBeTruthy();
    expect(duringArmPiece.center).not.toEqual(beforeArmPiece.center);
  }).toPass({ intervals: [16, 32, 50, 100], timeout: 5000 });

  await assertNoPageErrors(page);
});

test('opens the texture editor, AI modal, and config modal for a selected model', async ({ page }) => {
  await bootstrapApp(page);
  await addTemplate(page, 'swordsman_cm');
  await selectPrimaryEditableMesh(page);

  await openTextureEditor(page);
  await expect(page.locator('#tex-preview-3d canvas')).toBeVisible();

  await page.evaluate(async () => {
    await window.openAIGenModal();
  });
  await expect(page.locator('#ai-gen-modal')).toBeVisible();

  await page.evaluate(async () => {
    await window.closeAIGenModal();
    await window.openConfigModal();
  });
  await expect(page.locator('#config-modal')).toBeVisible();
  await assertNoPageErrors(page);
});

test('imports a simple SVG object through the workbench', async ({ page }) => {
  await bootstrapApp(page);
  await openSvgWorkbench(page);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <rect x="10" y="10" width="44" height="44" fill="#ffcc00" />
    <circle cx="32" cy="32" r="10" fill="#111111" />
  </svg>`;

  await page.locator('#svg-code-textarea').fill(svg);
  await expect(page.locator('#svg-analysis')).not.toContainText(/No SVG analyzed yet/i);

  await page.locator('#svg-confirm-btn').click();
  await expect(page.locator('#svg-workbench-modal')).toBeHidden({ timeout: 30000 });
  await waitForUi(page, 200);
  await waitForObjectCount(page, 1);
  await assertNoPageErrors(page);
});
