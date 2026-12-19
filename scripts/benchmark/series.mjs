import { readFile,stat } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { drawingVersion } from '../../src/modules/agent/drawing-benchmark.js';
import { benchmarkVersion, suite } from '../../src/modules/agent/benchmark.js';
import { resemblesSecret } from '../../src/modules/agent/direct-target.js';
import { readDirectJSON } from '../../src/modules/agent/direct-json.js';
import { sceneChoices } from '../../src/modules/agent/deepseek-plan.js';
import { assignment, drawingGuides, digest, receipt, efforts, expectedAssignment } from './request.mjs';
import { correction } from './correct.mjs';
import { evaluate } from './evaluate.mjs';

export const root=fileURLToPath(new URL('../../artifacts/benchmark/',import.meta.url));
export function runName(value) {
  if(typeof value!=='string'||!/^[a-z0-9][a-z0-9_-]{0,47}$/.test(value)||resemblesSecret(value))throw Error('Nombre de serie incorrecto.');
  return value;
}

async function json(dir,name,limit) {
  const file=join(dir,name+'.json');
  const info=await stat(file);
  if(!info.isFile()||info.size>limit)throw Error('Fichero de benchmark excesivo.');
  try {return JSON.parse(await readFile(file,'utf8'));} catch {throw Error('Fichero de benchmark incorrecto.');}
}

const count=n=>Number.isSafeInteger(n)&&n>=0?n:null;
const modelId=value=>typeof value==='string' && /^[a-zA-Z0-9@_][a-zA-Z0-9_.:@+/-]{0,199}$/.test(value) &&
  !value.includes('//') && !resemblesSecret(value);
const earlier=/^(?:TRANSPORT_OR_JSON|TIMEOUT|HTTP_\d{3}|EMPTY|TOO_LONG|PRIVATE_OUTPUT|UNSUPPORTED_FINISH|LENGTH)$/;

// Receipts are untrusted local data. Export only the fields we use.
// A hash allows accidental edits to be detected. It is not a signature.
export function checkReceipt(row,job) {
  if(row?.id!==job.id||row.hash!==job.hash||count(row.ms)===null||
     typeof row.stamp!=='string'||!Number.isFinite(Date.parse(row.stamp))||
     (row.error!==undefined&&(typeof row.error!=='string'||!earlier.test(row.error)))||
     (row.content!==undefined&&typeof row.content!=='string'))
    throw Error('Recibo incompatible con el reto.');
  const result={id:job.id,hash:job.hash,stamp:new Date(row.stamp).toISOString(),ms:row.ms};
  if(modelId(row.returnedModel))result.returnedModel=row.returnedModel;
  if(['stop','length','tool_calls','content_filter','end_turn','unknown'].includes(row.finish))result.finish=row.finish;
  if(row.tokens)result.tokens=Object.fromEntries(['input','output','reasoning','cached'].map(k=>[k,count(row.tokens[k])]));
  if(row.error)result.error=row.error==='EMPTY' && row.finish==='length'?'LENGTH':row.error;
  if(typeof row.content==='string') {
    if(row.error && row.error!=='LENGTH')throw Error('Respuesta inesperada para una petición fallida.');
    const clean=receipt({choices:[{message:{content:row.content},finish_reason:row.finish}]});
    if(clean.content===undefined || !row.contentHash || row.contentHash!==digest(row.content))
      throw Error('Respuesta alterada o privada. No se puede incluir.');
    result.content=row.content;
    result.contentHash=row.contentHash;
  }
  if(result.finish==='length')result.error='LENGTH';
  if(!result.error&&!result.content)throw Error('Falta el estado de la respuesta.');
  return result;
}

// The bundled baseline contains only cleaned, allow-listed receipts. Rebuild
// each payload from the same public guide and verify its fingerprint, exactly
// as for a fresh local run. Never call a provider for a recorded response.
async function archive() {
  const data=JSON.parse(await readFile(new URL('../../src/data/benchmark/rv-01.json',import.meta.url),'utf8'));
  if(data.version!==benchmarkVersion)throw Error('La versión de las muestras ha cambiado.');
  return data;
}

export async function recordedInterruptions() {
  const data=await archive();
  return data.interruptions.map(entry=>{
    const {model,effort,id}=entry;
    const item=suite('b',true).find(row=>row.id===id);
    if(!item || !modelId(model) || !/^(?:HTTP_|TRANSPORT|TIMEOUT)/.test(entry.error??'') || entry.content)
      throw Error('Interrupción guardada incorrecta.');
    return {model,effort,...checkReceipt(entry,{id,...assignment(item,effort,benchmarkVersion)})};
  });
}

async function recorded(kind,side,original) {
  const all=suite(side,true);
  const data=await archive();
  const {model,effort,results}=data[kind][side];
  if(!modelId(model)||Boolean(original)!==(kind==='correction')||
      (original&&(original.model!==model||original.effort!==effort||original.side!==side)))
    throw Error('La grabación no corresponde al modelo y ajuste originales.');
  const rows=results.map(row=>{
    const item=all.find(c=>c.id===row.id);
    const previous=original?.rows.find(r=>r.item.id===row.id)?.result;
    if(!item || (original&&!previous))throw Error('Falta el reto de la grabación.');
    const job={id:item.id,...(previous?correction(item,previous,effort):assignment(item,effort,benchmarkVersion))};
    if(job.parent!==row.parent)throw Error('La corrección pertenece a otra respuesta.');
    return {item,job,result:checkReceipt(row,job),...(previous?{previous}:{})};
  });
  if(!rows.length||new Set(rows.map(r=>r.item.id)).size!==rows.length)throw Error('Grabación incompleta o repetida.');
  return {model,effort,side,rows,recording:benchmarkVersion,...(original?{correction:true}:{})};
}

export async function loadSeries(names,side,base=root,original) {
  for(const kind of ['base','control','correction'])
    if(names===benchmarkVersion+':'+kind)return recorded(kind,side,original);
  const runs=names.split(',').map(runName);
  if(new Set(runs).size!==runs.length || runs.length>8)throw Error('Usa de una a ocho series distintas.');
  let all,version;
  const rows=new Map();
  let model,effort,budget,drawing;
  for(const name of runs) {
    const dir=join(base,name,side);
    const manifest=await json(dir,'requests',250000);
    if(!manifest || ![benchmarkVersion,drawingVersion].includes(manifest.version))
      throw Error('Manifiesto inválido o versión distinta.');
    version??=manifest.version;
    all??=suite(side,true,version);
    if(manifest.version!==version || (version===drawingVersion && manifest.guide!=='draw-paint') ||
       manifest.side!==side||!modelId(manifest.model)||
       !efforts.includes(manifest.effort)||!Array.isArray(manifest.requests)||
       !manifest.requests.length||manifest.requests.length>all.length)throw Error('Manifiesto inválido o versión distinta.');
    const technique=typeof manifest.guide==='string' && Object.hasOwn(drawingGuides,manifest.guide)?manifest.guide:false;
    drawing??=technique;
    if(drawing!==technique)throw Error('No mezcles dibujos libres y programas del taller en la misma serie.');
    model??=manifest.model;
    effort??=manifest.effort;
    if(manifest.model!==model||manifest.effort!==effort)throw Error('Usa el mismo modelo y ajuste en toda la serie.');
    const maxTokens=manifest.maxTokens===undefined?(original?2048:8192):manifest.maxTokens;
    budget??=maxTokens;
    if(budget!==maxTokens || (original && maxTokens!==2048))
      throw Error('Usa el mismo límite de salida en toda la serie.');
    if(original && drawing)throw Error('La corrección requiere un programa de taller.');
    for(const entry of manifest.requests) {
      let item=all.find(c=>c.id===entry?.id);
      if(!item)throw Error('Reto desconocido.');
      if(drawing)item={...item,free:true,technique:drawingGuides[drawing]};
      const first=original?.rows.find(r=>r.item.id===item.id);
      if(first?.item.free)throw Error('La corrección requiere un programa de taller.');
      if(original && (!first || original.model!==model || original.effort!==effort))
        throw Error('Corrección sin intento original correspondiente.');
      const job={id:item.id,...(first?correction(item,first.result,effort):expectedAssignment(item,effort,entry.hash,manifest.guide,maxTokens))};
      if(job.hash!==entry.hash || job.parent!==entry.parent || !isDeepStrictEqual(job.payload,entry.payload))
        throw Error('Las instrucciones de '+item.id+' han cambiado. Usa la versión original.');
      let data;
      try {data=await json(dir,item.id,450000);} catch(error) {
        if(error.code==='ENOENT')continue; // a stopped run, never invent a receipt
        throw error;
      }
      if(rows.has(item.id))throw Error('Hay dos resultados para el mismo reto. Sepáralos en series distintas.');
      const result=checkReceipt(data,job);
      rows.set(item.id,{item,result,run:name,job,...(first?{previous:first.result}:{})});
    }
  }
  if(!rows.size)throw Error('La serie aún no tiene respuestas.');
  return {version,model,effort,side,...(drawing?{guide:drawing}:{}),...(original?{correction:true}:{}),rows:all.map(item=>rows.get(item.id)).filter(Boolean)};
}

export function checkComparison(groups) {
  const versions=new Set(groups.map(g=>g.version??benchmarkVersion));
  if(versions.size!==1)throw Error('Compara series de la misma edición del benchmark.');
  if(versions.has(drawingVersion)) {
    const ids=g=>g.rows.map(r=>r.item.id).sort().join(',');
    if(groups.some(g=>ids(g)!==ids(groups[0])))
      throw Error('Elige los mismos retos de RV-02 para todos los modelos y ajustes.');
  }
  // A single poster and scoreboard must describe one output budget. A
  // follow-up is a separate, fixed 2048-token trial, never a first pass.
  const budgets=new Set(groups.filter(g=>!g.correction).flatMap(g=>g.rows.map(r=>r.job.payload.max_tokens)));
  if(budgets.size!==1) throw Error('Límites de salida distintos. Usa el mismo --max-output en ambos lados y en los controles.');
  // Common rounds use the same prompts across sides and effort controls.
  const messages=new Map();
  for(const series of groups.filter(group=>!group.correction))for(const {item,job} of series.rows) {
    const prompt=JSON.stringify(job.payload.messages);
    if(messages.has(item.id) && messages.get(item.id)!==prompt)
      throw Error('Guías distintas en «'+item.title+'». Usa --guide rv-01 para comparar con las grabaciones o elige dos series de la misma edición.');
    messages.set(item.id,prompt);
  }
}

export function inspectResponse(item,result) {
  const attempt=evaluate(item,result);
  if(attempt.ok || item.free || item.profile!=='set' || result.error || !result.content) return {attempt};
  // This is a separate preview of one existing editor action. Never count
  // it as an automatic pass and never select between competing proposals.
  try {
    const {value}=readDirectJSON(result.content);
    const choices=sceneChoices(value);
    if(choices?.length===1) {
      const choice=choices[0];
      const preview=evaluate(item,{content:JSON.stringify(choice.input)});
      if(preview.ok)return {attempt,preview,suggestion:choice.to};
    }
  } catch { /* the original rejection is the result */ }
  return {attempt};
}

export function summarize(rows) {
  const cases=rows.filter(({item})=>!item.side&&!item.reserve);
  const times=cases.filter(r=>r.result.content && !r.result.error).map(r=>r.result.ms).sort((a,b)=>a-b);
  const n=times.length;
  const total=key=>{
    const numbers=cases.map(c=>c.result.tokens?.[key]).filter(Number.isSafeInteger);
    return numbers.length?numbers.reduce((a,b)=>a+b,0):null;
  };
  return {
    count:cases.length,
    replies:n,
    built:cases.filter(c=>c.ok).length,
    assisted:cases.filter(c=>!c.ok&&c.suggestion).length,
    warnings:cases.filter(c=>c.ok && c.warnings?.length).length,
    unavailable:cases.filter(c=>/^(HTTP_|TIMEOUT|TRANSPORT)/.test(c.result.error??'')).length,
    completeUsage:cases.filter(c=>c.result.tokens?.output!=null && c.result.tokens?.input!=null).length,
    input:total('input'),output:total('output'),reasoning:total('reasoning'),
    median:n?(times[Math.floor((n-1)/2)]+times[Math.floor(n/2)])/2:null,
  };
}
