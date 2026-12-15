import { invalid } from './object-assembly.js';
import { reviseObject } from './object-design.js';
import { compileWorkshop } from './workshop.js';
import { OBJECT_EXAMPLES } from './object-examples.js';
import { machines, machinePlan } from './mechanism-plan.js';
import { buildMachine } from './mechanisms.js';
import { MAX_PARTS, MAX_MODULES } from './object-schema.js';

export const families = {
  household: ['stool', 'lantern'],
  devices: ['radio', 'camera', 'arcade', 'fan', 'guitar'],
  vehicles: ['camper', 'seaplane', 'locomotive'],
  organic: ['bonsai', 'toucan'],
  mechanisms: ['chest', 'windmill', 'walker', 'factory', 'invention'],
};

// No functions, inherited properties, getters, path resolution or resource
// loading. Limit the input tree before AJV visits all alternatives in an array.
export function checkData(root, { maxItems=MAX_PARTS, limitCode='GEOMETRY_LIMIT' } = {}) {
  const branch = new Set();
  let total = 0;
  function visit(value, path, depth) {
    if (++total > 60000 || depth > 24)
      invalid(path, 'Design exceeds the JSON budget.', undefined, 'INPUT_LIMIT');
    if (value === null || typeof value === 'boolean' || Number.isFinite(value)) return;
    if (typeof value === 'string') {
      if (value.length > (path==='/program' ? 16000 : 1024))
        invalid(path, 'Shorten this string.', undefined, 'INPUT_LIMIT');
      return;
    }
    const fail = () => invalid(path, 'Expected plain JSON data.', undefined, 'INVALID_DATA');
    if (typeof value !== 'object') fail();
    if (branch.has(value)) invalid(path, 'Cyclic JSON value.', undefined, 'REFERENCE_CYCLE');
    const array = Array.isArray(value);
    const proto = Object.getPrototypeOf(value);
    if (proto !== null && proto !== (array ? Array.prototype : Object.prototype)) fail();
    if (array && value.length > maxItems)
      invalid(path, 'Use at most '+maxItems+' entries.', undefined, limitCode);
    branch.add(value);
    const entries = Reflect.ownKeys(value);
    if (array && entries.length !== value.length + 1) fail();
    for (const key of entries) {
      if (key === 'length' && array) continue;
      if (typeof key !== 'string' || key.length > 100 || ['__proto__', 'prototype', 'constructor'].includes(key)) fail();
      if (array && (!/^(0|[1-9]\d*)$/.test(key) || Number(key) >= value.length)) fail();
      const prop = Object.getOwnPropertyDescriptor(value, key);
      if (!prop?.enumerable || !Object.hasOwn(prop, 'value')) fail();
      visit(prop.value, path + '/' + key.replaceAll('~', '~0').replaceAll('/', '~1'), depth + 1);
    }
    branch.delete(value);
  }
  visit(root, '', 0);
}

const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

function expandTemplate(input) {
  const { template: id, parameters = {}, remove = [], ...changes } = input;
  if (typeof id !== 'string' || (!Object.hasOwn(OBJECT_EXAMPLES, id) && !Object.hasOwn(machines, id)))
    invalid('/template', 'Choose a template ID from capabilities().', undefined, 'UNKNOWN_TEMPLATE');
  const machine = Object.hasOwn(machines, id);
  const fields = machine ? machines[id] : {};
  if (!record(parameters)) invalid('/parameters', 'Use a parameter object.');
  for (const [key, value] of Object.entries(parameters)) {
    if (!Object.hasOwn(fields, key))
      invalid('/parameters/' + key, 'Unknown template parameter.', undefined, 'UNKNOWN_PARAMETER');
    if (!fields[key].includes(value))
      invalid('/parameters/' + key, 'Choose one of ' + fields[key].join(', ') + '.', undefined, 'OUT_OF_RANGE');
  }
  for (const key of ['parts', 'modules']) {
    const rows = changes[key] ?? [];
    if (!Array.isArray(rows) || rows.some((row) => !record(row) || typeof row.name !== 'string') || changes[key] === null)
      invalid('/' + key, 'Provide a list of named replacements.');
  }
  if (!Array.isArray(remove) || remove.some((name) => typeof name !== 'string'))
    invalid('/remove', 'Provide a list of part names.');
  if (Object.hasOwn(changes, 'palette') && !record(changes.palette)) invalid('/palette', 'Use a palette object.');
  const source = machine ? buildMachine({ ...machinePlan(id), ...parameters }) : OBJECT_EXAMPLES[id];
  return reviseObject(source, changes, remove);
}

function expandProgram(input) {
  const {program,...fields}=input;
  for (const key of Object.keys(fields))
    if (!['format','version','name'].includes(key))
      invalid('/'+key,'Use program or an expanded recipe, separately.',undefined,'UNKNOWN_FIELD');
  if (typeof program!=='string' || !program.trim()) invalid('/program','Provide workshop statements.',undefined,'INVALID_PROGRAM');
  return {...compileWorkshop(program),...fields};
}

// This is the only expansion path for the public API, editor and offline tools.
// Return an ordinary self-contained recipe so later edits do not depend on a preset.
export function normalizeDesign(input) {
  checkData(input);
  if (!record(input)) invalid('/', 'Provide a JSON object.');
  const recipe = Object.hasOwn(input,'program') ? expandProgram(input)
    : Object.hasOwn(input, 'template') ? expandTemplate(input) : input;
  if (recipe.modules?.length > MAX_MODULES)
    invalid('/modules', 'Too many modules.', undefined, 'GEOMETRY_LIMIT');
  const result = structuredClone({ format: 'retrovisor-object', version: 1, ...recipe });
  if (typeof result.name === 'string') result.name = result.name.trim();
  return result;
}
