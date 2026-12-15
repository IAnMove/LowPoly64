import { DEFAULT_STYLE_BUDGET } from '../viewport/style-budget.js';
import { repair } from './object-fix.js';
import { buildObject, disposeObject, inspectObject } from './object-review.js';

const simple = (p) => !p.repeat && !p.radial && !p.mirror && !p.rotation && !p.attach && !p.use;
const issue = (report, id) => report.issues.find((i) => i.id === id);
const compare = (before, after) =>
  after.issues.every((i) => {
    const prior = issue(before, i.id);
    return prior && (i.count ?? 1) <= (prior.count ?? 1);
  });

// Limit snapping to unrotated, isolated box roots. A gap between bounding
// boxes of complex meshes is not enough evidence to move a part.
function closeGaps(recipe, report, changes) {
  const floating = issue(report, 'disconnected');
  if (!floating || recipe.motion || floating.count > floating.parts.length) return;
  const boxes = recipe.parts.filter((p) => p.shape === 'box' && simple(p));
  const attached = boxes.filter((p) => !floating.parts.includes(p.name));
  for (const p of boxes.filter((p) => floating.parts.includes(p.name))) {
    const at = p.at || [0, 0, 0];
    let best;
    for (const anchor of attached) {
      const offset = at.map((n, i) => n - (anchor.at?.[i] ?? 0));
      const gaps = offset.map((n, i) => Math.abs(n) - (anchor.size[i] + p.size[i]) / 2);
      const axis = gaps.findIndex((g) => g > 0),
        distance = gaps[axis];
      if (
        axis < 0 ||
        gaps.filter((g) => g >= 0).length !== 1 ||
        distance > 0.12 ||
        distance > Math.min(p.size[axis], anchor.size[axis]) * 0.25 ||
        best?.distance <= distance
      )
        continue;
      best = { distance, axis, delta: -Math.sign(offset[axis]) * distance };
    }
    if (best) {
      p.at = at.slice();
      p.at[best.axis] += best.delta;
      changes.push(p.name);
    }
  }
}

export function repairObject(recipe, before) {
  if (before.issues.some((issue) => issue.patch)) {
    const fixed = repair(recipe);
    if (fixed.ok && fixed.changes.length) {
      return { recipe: fixed.design, changes: fixed.changes.map((change) => change.piece), triangles: fixed.triangles };
    }
  }
  const next = structuredClone(recipe);
  const changes = [];
  const deleted = new Set();
  if (!recipe.motion)
    for (const [a, b] of issue(before, 'coincident')?.pairs || []) {
      const parts = [a, b].map((name) => next.parts.find((p) => p.name === name));
      if (!parts.every((p) => p && simple(p))) continue;
      const signature = (p) => JSON.stringify({ ...p, name: '' });
      if (signature(parts[0]) === signature(parts[1])) deleted.add(b);
    }
  next.parts = next.parts.filter((p) => !deleted.has(p.name));
  changes.push(...deleted);
  closeGaps(next, before, changes);
  let excess = before.triangles - DEFAULT_STYLE_BUDGET.maxTriangles;
  const candidates = next.parts
    .filter((p) => p.shape === 'bevel' && !p.rotation)
    .sort((a, b) => Math.max(...a.size) - Math.max(...b.size));
  for (const p of candidates) {
    if (excess <= 0) break;
    const row = before.layout.find((r) => r.name === p.name);
    p.shape = 'box';
    excess -= row.triangles - 12 * row.pieces;
    changes.push(p.name);
  }
  if (!changes.length) return;
  let group;
  try {
    group = buildObject(next);
    const after = inspectObject(group);
    if (!compare(before, after)) return;
    const improved =
      after.triangles < before.triangles ||
      (issue(after, 'disconnected')?.count ?? 0) < (issue(before, 'disconnected')?.count ?? 0);
    if (improved) return { recipe: next, changes, triangles: after.triangles };
  } catch {
    // A referenced duplicate or a changed contact can invalidate a recipe.
    // Never replace the original if the proposed edit fails its own review.
  } finally {
    if (group) disposeObject(group);
  }
}
