import { invalid } from './object-assembly.js';
import { checkData } from './template-source.js';
import { summary, withObject } from './object-report.js';

export const repairRules = {
  MOUNT_GAP: { key: 'gapTolerance', limit: 0.5, default: 0.06 },
  MESH_GAP: { key: 'meshTolerance', limit: 0.5, default: 0.04 },
  BAND_EMBEDDED: { key: 'bandTolerance', limit: 2, default: 0.25 },
  COPLANAR_SKIN: { key: 'skinTolerance', limit: 0.02, default: 0.005 },
  ROW_OUTSIDE: { key: 'rowTolerance', limit: 100, default: 4 },
};
const rules = repairRules;
const defaults = Object.fromEntries(Object.values(rules).map((rule) => [rule.key, rule.default]));

function tolerances(options, rows) {
  checkData(options);
  const fail = (field) => invalid('/options/' + field, 'Choose a supported repair option within its limits.', undefined, 'INVALID_OPTION');
  if (!options || typeof options !== 'object' || Array.isArray(options)) fail('');
  for (const [key, value] of Object.entries(options)) {
    if (key === 'parts') {
      if (!Array.isArray(value) || value.some((name) => !rows.some((r) => r.part.name === name))) fail(key);
    } else if (!Object.hasOwn(defaults, key) || !Number.isFinite(value) || value < 0 ||
      value > Object.values(rules).find((rule) => rule.key === key).limit) fail(key);
  }
  return { ...defaults, ...options };
}

export function unchangedOutside(original, revised, edited) {
  if (original.group.children.length !== revised.group.children.length) return false;
  // A stationary axle may be the pivot of an entirely different moving part.
  // Rest matrices alone would miss a change to that part's animation.
  if (original.joints.length !== revised.joints.length || original.joints.some((joint,i)=>
    !edited.has(joint.target) && joint.pivot.some((v,k)=>Math.abs(v-revised.joints[i].pivot[k])>1e-7))) return false;
  return original.rows.every((row, i) => row.children.every((node, j) => {
    const next = revised.rows[i].children[j];
    if (!next || next.name !== node.name) return false;
    if (edited.has(row.part.name)) return true;
    const mesh = node.children[0], other = next.children[0];
    return mesh.matrixWorld.equals(other.matrixWorld) &&
      JSON.stringify(mesh.userData.geometryParams) === JSON.stringify(other.userData.geometryParams);
  }));
}

const signature = (issue) => [
  issue.code, issue.piece, issue.mesh, issue.code === 'MESH_GAP' ? '' : issue.related,
].join('|');

function propose(ctx, before, batch) {
  const design = structuredClone(ctx.design);
  const changes = [];
  for (const { piece, code, measure, patch, related } of batch) {
    const index = design.parts.findIndex((p) => p.name === piece);
    const part = design.parts[index];
    let previous;
    if (code === 'MESH_GAP' && part.path) {
      previous = part.path;
      part.path = patch.value;
    } else if (code === 'MOUNT_GAP' || code === 'MESH_GAP' || code === 'ROW_OUTSIDE') {
      previous = part.at ?? null;
      part.at = patch.value;
    } else if (code === 'COPLANAR_SKIN') {
      previous = part.size;
      part.size = patch.value;
    } else if (code === 'BAND_EMBEDDED') {
      previous = part;
      design.parts[index] = patch.value;
    } else continue;
    changes.push({ code, piece, related, ...patch, before: previous, measure });
  }
  if (!changes.length) return;
  // Re-grounding on the *new* silhouette would move every untouched piece.
  design.origin ??= ctx.baseCenter;
  const edited = new Set(changes.map((change) => change.piece));
  const known = new Set(before.issues.map(signature));
  const result = withObject(design, 'repair', (after) => {
    const report = summary(after, 'repair');
    if (!unchangedOutside(ctx, after, edited)) return;
    if (report.issues.some((issue) =>
      changes.some((change) => change.piece === issue.piece && change.code === issue.code) ||
      (issue.piece && !known.has(signature(issue))))) return;
    return { ...report, design: after.design, changes, pending: report.issues };
  });
  if (result?.ok) return result;
}

// A recently attached ornament can become the nearest support for a much
// larger panel. Keep its original structural support in a near tie. A tiny
// detail that is substantially closer to a newly fitted piece should follow it.
function chooseSupport(current, first, moved, allowedDistance) {
  if (!first?.patch || !current.patch || current.code !== 'MESH_GAP' ||
      first.measure.together || current.measure.together || !moved.has(current.related) ||
      moved.has(first.related) || first.measure.value > allowedDistance ||
      first.measure.value > 1.25*current.measure.value) return current;
  return { ...first, measure:{...first.measure, alternate:current.related, alternateDistance:current.measure.value} };
}

export function repair(input, options = {}) {
  return withObject(input, 'repair', (ctx) => {
    const config = tolerances(options, ctx.rows);
    const before = summary(ctx, 'repair');
    let current = { ...before, design: ctx.design, changes: [], pending: before.issues };
    const seen = new Set();
    const first = new Map(before.issues.filter((i)=>i.code==='MESH_GAP').map((i)=>[i.piece,i]));
    const allowed = (name) => !config.parts || config.parts.includes(name);
    // Use known mounting relationships first. With floating islands, joining
    // the closest one can expose a better support for a second detail (e.g.
    // pupil to eyeball rather than pupil to head). Re-measure before moving it.
    const maxPasses = Math.min(16, 1 + Math.floor(48000/Math.max(1,before.triangles)));
    let separate = false;
    for (let pass=0; pass<maxPasses; pass++) {
      const moved = new Set(current.changes.map((c)=>c.piece));
      const candidates = current.issues
        .map((i)=>chooseSupport(i,first.get(i.piece),moved,config.meshTolerance))
        .filter(({piece,patch,measure,code}) => {
          if (!patch || seen.has(piece) || !allowed(piece) ||
              (measure.together && !measure.together.every((name)=>allowed(name) && !seen.has(name)))) return false;
          const limit = config[rules[code].key];
          return limit > 0 && (measure.clearance ?? measure.value) <= limit;
        });
      if (!candidates.length) break;
      const fixed = candidates.filter((issue)=>issue.code !== 'MESH_GAP');
      const nearest = candidates.sort((a,b)=>a.measure.value-b.measure.value)[0];
      const together = nearest.measure.together ?? [nearest.piece];
      const batch = fixed.length ? (separate ? fixed.slice(0,1) : fixed)
        : candidates.filter((i)=>together.includes(i.piece));
      const tryFix = (context) => propose(context,current,batch);
      const next = current.changes.length ? withObject(current.design,'repair',tryFix) : tryFix(ctx);
      // One correction may affect an unselected dependent. Keep that warning
      // but still try each independent correction within the same work budget.
      if (!next?.ok && fixed.length>1 && !separate) { separate=true; continue; }
      batch.forEach((issue)=>seen.add(issue.piece));
      if (next?.ok) current = { ...next, changes: [...current.changes,...next.changes] };
    }
    return current;
  });
}
