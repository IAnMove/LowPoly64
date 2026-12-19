import { Box3, Vector3 } from 'three';
import { buildObject, disposeObject, inspectObject, objectSource } from './object-review.js';
import { partRows } from './object-fits.js';

export const resultHeader = { format: 'retrovisor-object-result', version: 1 };

function issueCode(error, detail, path) {
  if (error.issueCode && error.issueCode !== 'INVALID_DESIGN') return error.issueCode;
  if (path === '/version' || path === '/format') return 'UNSUPPORTED_FORMAT';
  if (path==='/program' || path.startsWith('/program/')) return 'INVALID_PROGRAM';
  if (detail.keyword === 'enum' && path.endsWith('/style')) return 'UNKNOWN_STYLE';
  if (detail.keyword === 'enum' && path.endsWith('/shape')) return 'UNKNOWN_SHAPE';
  if (detail.keyword === 'additionalProperties') return 'UNKNOWN_FIELD';
  if (detail.keyword === 'required') return 'MISSING_FIELD';
  if (['minimum','maximum','maxItems','minItems','maxLength','minLength','enum'].includes(detail.keyword))
    return 'OUT_OF_RANGE';
  if (/(?:Maximum \d+ (?:declared parts|tracks)|Too many faces|Maximum module depth)/.test(detail.message)) return 'GEOMETRY_LIMIT';
  if (/Duplicate/.test(detail.message)) return 'DUPLICATE_ID';
  if (/No surface/.test(detail.message)) return 'NO_SURFACE';
  if (/existing root part/.test(detail.message)) return 'UNKNOWN_PART';
  return 'INVALID_DESIGN';
}

function safeField(input, field) {
  if (!input || typeof input !== 'object') return undefined;
  return Object.getOwnPropertyDescriptor(input, field)?.value;
}

export function failure(error, input, operation) {
  // Avoid misreporting a programming fault in a compiler as a model error.
  if (error.code !== 'INVALID_OBJECT_RECIPE') throw error;
  const issues = error.details.map((d) => {
    const path = (d.path === '/' ? '' : d.path || '') + (d.params?.missingProperty ? '/' + d.params.missingProperty : '') || '/';
    const key = path.match(/^\/(?:modules\/\d+\/)?parts\/\d+/)?.[0];
    const value = (p) => p.slice(1).split('/').reduce(safeField, input);
    const piece = d.part || (key && safeField(value(key), 'name'));
    const actual = value(path);
    return {
      code: issueCode(error, d, path), path, piece: typeof piece === 'string' ? piece : null, severity: 'error',
      measure: {
        value: typeof actual === 'number' && Number.isFinite(actual) ? actual : null,
        ...(d.params?.limit !== undefined ? { limit: d.params.limit } : {}),
      },
      suggestion: d.message || error.message,
    };
  });
  return { ...resultHeader, operation, ok: false, issues };
}

export function withObject(input, operation, fn) {
  let group;
  try {
    // Geometry-only checks must not bake the same appearance on every repair attempt.
    group = buildObject(input,undefined,undefined,['compile','renderViews','renderCatalog','exportGLB'].includes(operation));
    const source = objectSource(group);
    const rows = partRows(group, source);
    return fn({ group, ...source, rows, report: inspectObject(group,{complete:operation==='repair' || operation==='inspect',islands:operation==='drawing'}) });
  } catch (e) {
    return failure(e, input, operation);
  } finally {
    if (group) disposeObject(group);
  }
}

export function boundsJSON(box) {
  return { min: box.min.toArray(), max: box.max.toArray(),
    center: box.getCenter(new Vector3()).toArray(), size: box.getSize(new Vector3()).toArray() };
}

const reportHints = {
  'triangles-over-budget': 'Simplify repeated detail to stay near the retro style budget.',
  'palette-over-budget': 'Reuse the palette slots across components.',
  'texture-over-budget': 'Use a smaller texture.',
  'single-color': 'Add a contrasting trim or accent to separate details.',
  disconnected: 'Check the support or declare an intentional attach.gap.',
  enclosed: 'Move the detail to the outer surface with attach.',
  coincident: 'Separate duplicate faces or remove the redundant part.',
};

function structuredIssues(rows, report) {
  const sources = new Map(rows.flatMap((row) => row.children.map((node) => [node.name, row])));
  const gaps = new Set(report.issues.filter((i) => ['MOUNT_GAP','MESH_GAP','ROW_OUTSIDE'].includes(i.code)).map((i) => i.piece));
  const result = [];
  for (const issue of report.issues) {
    if (issue.code) {
      const { id, ...detail } = issue;
      result.push(detail);
      continue;
    }
    const add = (name, other) => {
      const row = sources.get(name);
      if (issue.id === 'disconnected' && gaps.has(row?.part.name)) return;
      result.push({
        code: issue.id.replaceAll('-', '_').toUpperCase(), piece: row?.part.name ?? null,
        ...(name ? { mesh: name } : {}), ...(other ? { related: other } : {}),
        path: row?.path ?? (issue.id === 'single-color' ? '/palette' : '/parts'),
        severity: issue.id === 'single-color' ? 'info' : 'warning',
        measure: { value: issue.value ?? issue.count ?? 1, unit: issue.metric ?? 'pieces',
          ...(issue.limit !== undefined ? { limit: issue.limit } : {}) },
        suggestion: reportHints[issue.id] ?? 'Inspect the assembly.',
      });
    };
    if (issue.pairs) issue.pairs.forEach(([a,b]) => add(a,b));
    else if (issue.parts) issue.parts.forEach((name) => add(name));
    else add();
  }
  return result;
}

export function summary(ctx, operation) {
  const { group, report, rows, baseCenter, layout } = ctx;
  return {
    ...resultHeader, operation, ok: true, name: group.name,
    origin: baseCenter, bounds: boundsJSON(new Box3().setFromObject(group, true)),
    triangles: report.triangles, pieceCount: report.pieces, withinBudget: report.withinBudget,
    layout: rows.map(({ part, path, bounds, boxes, i }) => ({
      ...layout[i], path, worldCenter: bounds.getCenter(new Vector3()).toArray(),
      ...(boxes.length > 1 ? { centers: boxes.map((b) => b.getCenter(new Vector3()).toArray()) } : {}),
      ...(part.attach ? { attach: part.attach, offset: part.at ?? [0,0,0] } : {}),
      ...(part.shape === 'stroke' ? { on:part.on, points:part.points, width:part.width } : {}),
      ...(part.shape === 'band' ? { on: part.on, range: part.range } : {}),
    })),
    ...(report.unattached?{unattached:report.unattached}:{}),
    issues: structuredIssues(rows, report),
  };
}
