#!/usr/bin/env node
// Review the very same compose_set JSON used by the editor. Only explicit CLI
// filenames are opened. A model never controls an import, output file or URL.
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { reviewSetView } from '../src/modules/retro/watch-review.js';
import { applySetChanges } from '../server/agent/set-drafts.js';
import { validateToolArguments } from '../src/modules/agent/tool-validation.js';

const usage='node scripts/review-set.mjs plano.json [--watch etiqueta] [--watch @0] [--aspect 1.16] [--measure] [--out nuevo.json]';

function fail(message){
  throw Object.assign(new Error(message),{code:'USAGE'});
}

function run(){
  const {values,positionals}=parseArgs({allowPositionals:true,options:{
    watch:{type:'string',multiple:true},aspect:{type:'string'},measure:{type:'boolean'},
    out:{type:'string'},help:{type:'boolean',short:'h'},
  }});
  if(values.help){console.log(usage);return;}
  if(positionals.length!==1||values.watch?.length>3||values.measure&&values.out)fail(usage);
  const aspect=Number(values.aspect??1);
  if(!Number.isFinite(aspect)||aspect<.45||aspect>2.4)fail('La relación de aspecto debe estar entre 0.45 y 2.4.');
  const info=statSync(positionals[0]);
  if(!info.isFile()||info.size>1024*1024)fail('Usa un archivo JSON de hasta 1 MiB.');
  const input=JSON.parse(readFileSync(positionals[0],'utf8').replace(/^\uFEFF/,''));
  if(!input||typeof input!=='object'||Array.isArray(input))fail('Se necesita un objeto JSON.');
  const wrapped=Object.hasOwn(input,'command');
  if(wrapped&&input.command!=='compose_set')fail('Solo se pueden revisar planos compose_set.');
  const args=wrapped?input.args:input;
  const selection=values.watch?{...args,watch:values.watch}:args;
  const result=reviewSetView(selection,{aspect,search:!values.measure});
  if(values.out&&result.changes){
    const next=applySetChanges(args,result.changes);
    validateToolArguments('compose_set',next);
    const plan=wrapped?{...input,args:next}:next;
    writeFileSync(values.out,JSON.stringify(plan,null,2)+'\n',{flag:'wx'});
    result.saved=true;
  }else if(values.out)result.saved=false;
  console.log(JSON.stringify(result,null,2));
}

try{
  run();
}catch(error){
  const code=error instanceof SyntaxError?'INVALID_JSON':error.code??'REVIEW_FAILED';
  const message=code==='EEXIST'?'La salida ya existe. Elige otro nombre.':
    code==='INVALID_JSON'?'El archivo contiene JSON no válido.':error.message;
  console.error(JSON.stringify({error:{code,message,details:error.details}}));
  process.exitCode=1;
}
