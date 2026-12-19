import { invalid } from './object-assembly.js';
import { normalizeDesign, checkData } from './template-source.js';
import { failure, summary, withObject } from './object-report.js';

// A deliberately small JSON Patch subset. Traverse only existing own data
// properties. No dynamic method dispatch, expression language or URL handling.
const fields = new Set(['name','parts','modules','motion','origin','palette','style','finish']);
const forbidden = new Set(['__proto__','constructor','prototype']);

function change(design, entry, i) {
  const fail = (message) => invalid('/patch/' + i, message, undefined, 'INVALID_PATCH');
  if (!entry || typeof entry !== 'object' ||
      !['replace','add','remove'].includes(entry.op) || typeof entry.path !== 'string' ||
      !entry.path.startsWith('/') || Object.hasOwn(entry,'value') !== (entry.op !== 'remove') ||
      Object.keys(entry).some((key) => !['op','path','value'].includes(key)))
    fail('Use add, replace or remove with a JSON pointer and the required value.');
  const keys = entry.path.slice(1).split('/');
  if (!fields.has(keys[0]) || keys.some((key) => forbidden.has(key) || !/^[a-zA-Z0-9_-]+$/.test(key)))
    fail('Only ordinary recipe fields can be edited.');
  const last = keys.pop();
  let parent = design;
  for (const key of keys) {
    if (parent == null || typeof parent !== 'object' || !Object.hasOwn(parent,key) ||
      (Array.isArray(parent) && !/^(?:0|[1-9]\d*)$/.test(key))) fail('Choose an existing parent path.');
    parent = parent[key];
  }
  if (!parent || typeof parent !== 'object') fail('Choose a field of an array or object.');
  if (entry.op !== 'add' && !Object.hasOwn(parent,last)) fail('The target field does not exist.');
  if (Array.isArray(parent)) {
    const index = last === '-' ? parent.length : Number(last);
    if (!/^(?:0|[1-9]\d*|-)$/.test(last) || index > parent.length) fail('Use an array index or append with -.');
    if (entry.op === 'add') parent.splice(index,0,structuredClone(entry.value));
    else if (entry.op === 'remove') parent.splice(index,1);
    else parent[index] = structuredClone(entry.value);
  } else if (entry.op === 'remove') delete parent[last];
  else parent[last] = structuredClone(entry.value);
}

export function revise(input, patch) {
  try {
    const design = normalizeDesign(input);
    checkData(patch);
    if (!Array.isArray(patch) || !patch.length || patch.length > 48)
      invalid('/patch', 'Apply 1 to 48 edits at a time.', undefined, 'INVALID_PATCH');
    patch.forEach((entry,i) => change(design,entry,i));
    return withObject(design, 'revise', (ctx) => ({...summary(ctx,'revise'),design:ctx.design}));
  } catch (e) {
    return failure(e,input,'revise');
  }
}
