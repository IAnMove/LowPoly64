// Import the actual Flash tool calls from a local run. Replay the chosen
// draft with the current compiler. Do not edit the geometry in this script.
import { readFile,writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { compileWorkshop } from '../src/modules/objects/workshop.js';
import { compile,repair } from '../object-api.js';
import { editProgram } from '../server/agent/object-profile.js';
import { FLASH_MODEL } from '../server/agent/opencode-flash.js';

const [id,dir,which='last',tolerance='0.04'] = process.argv.slice(2);
if (!/^flash-[a-z0-9-]+$/.test(id) || !dir || !['first','last'].includes(which))
  throw Error('Usage: node scripts/record-object-example.mjs flash-id <run directory> [first|last] [meshTolerance]');
const log=JSON.parse(await readFile(join(dir,'run.json'),'utf8'));
if (log.model !== FLASH_MODEL || log.profile!=='object' || log.initialObjects!==0 ||
  log.exit!==0 || !log.calls.some((c)=>c.name==='commit_object'&&c.ok)) throw Error('Expected a completed Flash object run.');
const original=log.calls.findLast((c)=>c.name==='preview_object'&&c.ok).args.recipe;
const source=[], drafts=new Map();
const usage={input:0,output:0,reasoning:0,cacheRead:0,cacheWrite:0,total:0,tools:0};
for (const event of log.events) {
  if (event.tool==='retrovisor_make_object') {
    usage.tools++;
    if (event.status==='completed' && event.input && (!log.objectSource || !source.length)) {
      // Older recordings only name a draft on its first subsequent use.
      // Keep that association when the model goes back to it.
      const id=event.input.draft;
      if (id && !drafts.has(id)) drafts.set(id,source.at(-1));
      source.push(editProgram(drafts.get(id),event.input));
    }
  }
  if (event.tokens) {
    for (const key of ['input','output','reasoning','total']) usage[key]+=event.tokens[key] ?? 0;
    usage.cacheRead+=event.tokens.cache?.read ?? 0;
    usage.cacheWrite+=event.tokens.cache?.write ?? 0;
  }
}
const submitted=log.objectSource ?? source.at(-1);
const {program,name}=which==='first' ? source[0] : submitted;
const design = { ...compileWorkshop(program),name,format:'retrovisor-object',version:1 };
const options = { meshTolerance:Number(tolerance) };
const fixed = repair(design,options);
if (!fixed.ok || !compile(original).ok) throw Error('Invalid example '+id);
// In newer runs the editor already received the auto-fit. Retain the
// unadjusted authoring recipe for comparison as well as that actual delivery.
const appliedOnInsert=which==='last' && fixed.changes.length>0 && isDeepStrictEqual(original,fixed.design);
const plan={
  prompt:log.prompt, model:log.model, variant:log.variant, usage, draft:which, program, options,
  ...(which==='last' && submitted.assisted ? {assisted:submitted.assisted} : {}),
  original:appliedOnInsert ? design : original, appliedOnInsert,
  ...(program !== submitted.program ? { originalProgram:submitted.program } : {}),
  design:fixed.design, changes:fixed.changes.map((c)=>c.piece),
};
const file=new URL('../src/data/psx/object-plans.json',import.meta.url);
let plans={};
try {plans=JSON.parse(await readFile(file,'utf8'));} catch(error){ if(error.code!=='ENOENT')throw error; }
plans[id]=plan;
await writeFile(file,JSON.stringify(plans,null,2)+'\n');
console.log(id,plan.usage,fixed.pieceCount,fixed.triangles,fixed.changes.map((c)=>c.piece),fixed.issues.map((i)=>i.code));
