// Capture the request before inference and keep its editable outcome separate
// from the editor project. No provider, workspace or credential data in trial.json.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withSetRetry } from '../server/agent/set-drafts.js';
import { retroTools, toMcpTool } from '../src/modules/agent/tool-catalog.js';
import { evidence } from './flash-evidence.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
function add(dir,name,record){
  // A repeated launch must not replace an earlier receipt.
  writeFileSync(join(dir,name),JSON.stringify(record,null,2)+'\n',{flag:'wx'});
}

export function startSetTrial(dir,run,maxRejections){
  if(run.profile!=='set')throw Error('Use the set profile for this trial.');
  const tool=withSetRetry(toMcpTool(retroTools.get('set')));
  const paths=['scripts/test-flash-mcp.mjs','scripts/flash-trial.mjs','scripts/flash-evidence.mjs'];
  for(const name of ['src/modules/retro','src/modules/agent','server/agent']){
    for(const entry of readdirSync(join(root,name),{withFileTypes:true})){
      if(entry.isFile()&&entry.name.endsWith('.js'))paths.push(name+'/'+entry.name);
    }
  }
  const sources=Object.fromEntries(paths.sort().map(file=>[file,sha(readFileSync(join(root,file)))]));
  const {model,profile,variant,prompt,started}=run;
  add(dir,'trial.json',{version:1,model,profile,variant,prompt,started,maxRejections,
    sourceHash:sha(JSON.stringify(sources)),schemaHash:sha(JSON.stringify(tool)),sources,tool});
}

export function finishSetTrial(dir){
  const report=evidence(dir);
  const verified=report.status==='recorded'&&report.trial?.matches&&
    ['direct','patched'].includes(report.source);
  if(verified){
    const run=JSON.parse(readFileSync(join(dir,'run.json'),'utf8'));
    const {name:command,args}=run.calls.find(c=>c.name==='compose_set'&&c.ok);
    add(dir,'plano.json',{command,args});
    report.planHash=sha(readFileSync(join(dir,'plano.json')));
  }
  add(dir,'evidence.json',report);
  return report;
}
