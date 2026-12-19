import { swapPart } from './object-swap.js';
import { scalePart } from './object-scale.js';
import { invalid } from './object-assembly.js';
import { summary, withObject } from './object-report.js';
import { checkData } from './template-source.js';
import { compileWorkshop } from './workshop.js';

const record = (v) => v && typeof v === 'object' && !Array.isArray(v);

// Merge only data, without reading inherited keys. Arrays replace whole
// vectors. null deliberately clears an optional field such as attach or print.
function merge(target, fields) {
  for (const [key, value] of Object.entries(fields)) {
    if (value === null) delete target[key];
    else if (record(value) && Object.hasOwn(target, key) && record(target[key])) merge(target[key], value);
    else target[key] = structuredClone(value);
  }
}

function apply(design, entry, i) {
  const fail = (why, code = 'INVALID_EDIT', key = '') =>
    invalid('/edits/' + i + key, why, undefined, code);
  if (!record(entry)) fail('Provide a named edit.');
  const ops = Object.keys(entry).filter((k) => k !== 'part' && k !== 'module');
  if (ops.length !== 1) fail('Use a single action per edit.');
  const [op] = ops, value = entry[op];
  if (!Object.hasOwn(entry,'part') && !Object.hasOwn(entry,'module')) {
    if (op === 'palette' && record(value) && Object.keys(value).length) {
      merge(design.palette ??= {}, value);
      return;
    }
    if (op === 'motion') {
      if (value === null) delete design.motion;
      else if (record(value) && Object.keys(value).length) merge(design.motion ??= {}, value);
      else fail('Supply motion fields, or null to stop.');
      return;
    }
    if (op === 'finish') {
      if (value === null) delete design.finish;
      else design.finish = value;
      return;
    }
    if (op === 'style') {
      design.style = value;
      delete design.palette;
      return;
    }
  }
  const scope = entry.module === undefined ? design : design.modules?.find((m) => m.name === entry.module);
  if (!scope) fail('Choose an existing module.', 'UNKNOWN_MODULE', '/module');
  if (op === 'add') {
    if (Object.hasOwn(entry, 'part') || !record(value)) fail('Add a complete named piece under add.');
    scope.parts.push(structuredClone(value));
    return;
  }
  if (typeof entry.part !== 'string') fail('Name a piece in part.');
  const j = scope.parts.findIndex((p) => p.name === entry.part);
  if (j === -1) fail('Choose an existing part.', 'UNKNOWN_PART', '/part');
  const part = scope.parts[j];
  if (op === 'set') {
    if (!record(value) || !Object.keys(value).length || Object.hasOwn(value, 'name'))
      fail('Set one or more fields without renaming the part.');
    merge(part, value);
  } else if (op === 'swap') {
    swapPart(design,part,value,fail);
  } else if (op === 'scale') {
    scalePart(design, part, value, fail);
  } else if (op === 'move') {
    if (!Array.isArray(value) || value.length !== 3 || !value.every(Number.isFinite))
      fail('Move by a three-number XYZ offset.');
    if (part.at && !Array.isArray(part.at)) fail('Choose a valid part offset.');
    part.at = value.map((v, k) => (part.at?.[k] ?? 0) + v);
  } else if (op === 'style' && part.use) {
    part.style = value;
    delete part.palette;
  } else if (op === 'remove' && value === true) scope.parts.splice(j, 1);
  else fail('Use set, move, scale, swap, remove:true or style on a component.');
}

// Keep the original grounded frame for local edits. Changing the left wing
// never recenters the whole object. Dependent attachments still follow it.
export function edit(input, edits) {
  return withObject(input, 'edit', (base) => {
    let next = base.design;
    next.origin ??= base.baseCenter;
    if (typeof edits === 'string') {
      if (!edits.trim()) invalid('/edits', 'Provide workshop statements.', undefined, 'INVALID_EDIT');
      next = compileWorkshop(edits, next);
      if (!base.design.palette && next.palette && !Object.keys(next.palette).length) delete next.palette;
    } else {
      checkData(edits);
      const list = Array.isArray(edits) ? edits : [edits];
      if (!list.length || list.length > 48)
        invalid('/edits', 'Apply 1 to 48 edits at a time.', undefined, 'INVALID_EDIT');
      list.forEach((entry, i) => apply(next, entry, i));
    }
    return withObject(next, 'edit', (ctx) => ({ ...summary(ctx, 'edit'), design: ctx.design }));
  });
}
