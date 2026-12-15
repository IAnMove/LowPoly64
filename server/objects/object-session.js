import { capabilities, compile, inspect, repair, revise } from '../../src/modules/objects/object-api.js';
import { styles } from '../../src/modules/objects/object-catalog.js';
import { edit } from '../../src/modules/objects/object-edit.js';
import { decorate } from '../../src/modules/objects/object-detail.js';
import { invalid } from '../../src/modules/objects/object-assembly.js';
import { checkData } from '../../src/modules/objects/template-source.js';
import { failure, resultHeader, summary, withObject } from '../../src/modules/objects/object-report.js';
import { matchReference } from './match-reference.js';
import { renderCatalog } from './render-catalog.js';
import { renderViews } from './render-views.js';
import { sampleMotion } from './sample-motion.js';
import { buildObjectGLB } from '../../src/modules/objects/object-glb.js';
import { artifacts, outputFiles } from './object-files.js';

const flags = ['keep','compact','summary'];
const fields = ['version','op','design','options','patch','edits','include',...flags];
const fileOps = ['exportGLB','saveDesign'];
const renderOps = ['renderViews','renderCatalog','sampleMotion'];

function validate(message) {
  if (!message || typeof message !== 'object' || Array.isArray(message) ||
      ![null, Object.prototype].includes(Object.getPrototypeOf(message)) ||
      Object.getOwnPropertyDescriptor(message, 'version')?.value !== 1)
    invalid('/version', 'Supply a request object with version 1.', undefined, 'UNSUPPORTED_FORMAT');
  for (const key of Reflect.ownKeys(message)) {
    const descriptor = Object.getOwnPropertyDescriptor(message, key);
    if (!fields.includes(key) || !descriptor.enumerable || !Object.hasOwn(descriptor, 'value'))
      invalid('/', 'Use only JSON request fields. Paths are not request parameters.', undefined, 'INVALID_REQUEST');
    if (flags.includes(key) && typeof descriptor.value !== 'boolean')
      invalid('/' + key, 'Choose true or false.', undefined, 'INVALID_OPTION');
  }
  if (typeof message.op !== 'string' || message.op.length > 32)
    invalid('/op', 'Choose an API operation.', undefined, 'UNKNOWN_OPERATION');
}

function checkExportFields(message) {
  if (message.edits !== undefined && message.op !== 'edit' && message.op !== 'exportGLB')
    invalid('/edits', 'Use edits on edit or exportGLB.', undefined, 'INVALID_OPTION');
  if (message.include !== undefined) {
    const list = message.include;
    checkData(list);
    if (message.op !== 'exportGLB' || !Array.isArray(list) || Object.getPrototypeOf(list) !== Array.prototype ||
        !list.length || list.length > 2 || new Set(list).size !== list.length ||
        list.some((item) => item !== 'design' && item !== 'views'))
      invalid('/include', 'On exportGLB include design, views or both, once each.', undefined, 'INVALID_OPTION');
  }
}

// Keep version 1 compact replies intact. The stricter summary mode is
// independent and opt-in. Warning counts tell a controller when to inspect.
function brief(out, files = {}) {
  const issues = out.issues ?? out.pending ?? [];
  const errors = issues.filter((i) => i.severity === 'error');
  const stats = { ...out.stats };
  if (out.pieceCount !== undefined) stats.pieces = out.pieceCount;
  if (out.triangles !== undefined) stats.triangles = out.triangles;
  if (out.joints) stats.joints = out.joints.length;
  if (out.changes) stats.changes = out.changes.length;
  if (out.views) stats.views = out.views.length;
  if (out.frames) stats.frames = out.frames.length;
  if (out.items) stats.items = out.items.length;
  if (out.components) stats.components = out.components.length;
  if (out.styles) stats.styles = Object.keys(out.styles).length;
  stats.warnings = issues.filter((i) => i.severity === 'warning').length;
  stats.errors = errors.length;
  return { ...resultHeader, operation: out.operation, ok: out.ok !== false, stats, files,
    issues: errors.slice(0, 4).map(({ code, path, piece, suggestion }) => ({
      code, path, ...(piece ? { piece } : {}), suggestion: suggestion?.slice(0, 160),
    })) };
}

function snapshot(design, op) {
  return withObject(design, op, (ctx) => ({
    ...summary(ctx, op), design: ctx.design, joints: ctx.joints,
  }));
}

function execute(request, design, small) {
  const { op, options, patch, edits, compact } = request;
  let query = options;
  if (compact && (op === 'inspect' || op === 'capabilities')) {
    if (options !== undefined) checkData(options);
    if (options === undefined || (options && typeof options === 'object' && !Array.isArray(options)))
      query = { ...options, compact: true };
  }
  switch (op) {
    case 'capabilities': return capabilities(query);
    case 'styles': return styles(options);
    case 'compile': return small || compact ? snapshot(design, op) : compile(design);
    case 'inspect': return inspect(design, query);
    case 'repair': return repair(design, options);
    case 'decorate': return decorate(design, options);
    case 'revise': return revise(design, patch);
    case 'edit': return edit(design, edits);
    case 'renderCatalog': return renderCatalog(options);
    case 'matchReference': return matchReference(design, options);
    case 'renderViews': return renderViews(design, options);
    case 'sampleMotion': return sampleMotion(design, options);
    case 'exportGLB': {
      // Only publish the new session state once all requested files exist.
      const changed = edits === undefined ? null : edit(design, edits);
      if (changed && !changed.ok) return { ...changed, operation: op };
      return buildObjectGLB(changed ? changed.design : design, options);
    }
    case 'saveDesign':
      if (options !== undefined) invalid('/options', 'saveDesign has no options.', undefined, 'INVALID_OPTION');
      return snapshot(design, op);
    default: invalid('/op', 'Choose a supported object operation.', undefined, 'UNKNOWN_OPERATION');
  }
}

export function createObjectSession({ outputDir, summary: summaryOnly = false, keep = false } = {}) {
  const write = outputFiles(outputDir);
  let current;
  function request(message) {
    const small = summaryOnly || (message != null &&
      Object.getOwnPropertyDescriptor(message, 'summary')?.value === true);
    let op = 'request';
    try {
      validate(message);
      op = message.op;
      checkExportFields(message);
      const save = fileOps.includes(op) || (small && renderOps.includes(op));
      if (save && !write) invalid('/', 'Enable a controller output directory first.', undefined, 'OUTPUT_DISABLED');
      const design = message.design === undefined ? current : message.design;
      const out = execute(message, design, small);
      if (out.ok === false) return small ? brief(out) : out;
      const pending = save ? artifacts(op, out) : [];
      if (message.include?.includes('design')) pending.push(...artifacts('saveDesign', out));
      if (message.include?.includes('views')) {
        const rendered = renderViews(out.design);
        if (!rendered.ok) {
          const failed = { ...rendered, operation: op };
          return small ? brief(failed) : failed;
        }
        pending.push(...artifacts('renderViews', rendered));
        out.stats.views = rendered.views.length;
      }
      const files = save ? write(pending) : {};
      if ((message.keep ?? keep) && out.design) current = structuredClone(out.design);
      if (small) return brief({ ...out, operation: op }, files);
      if (fileOps.includes(op)) {
        const { design, layout, joints, ...reply } = out;
        return { ...reply, files };
      }
      if (message.compact && ['compile','repair','decorate','revise','edit'].includes(op)) {
        const { pieces, materials, design, views, layout, ...reply } = out;
        return reply;
      }
      return out;
    } catch (e) {
      const out = failure(e, null, op);
      return small ? brief(out) : out;
    }
  }
  return { request };
}
