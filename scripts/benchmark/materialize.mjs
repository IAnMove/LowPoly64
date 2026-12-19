import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { benchmarkVersion } from '../../src/modules/agent/benchmark.js';
import { editableWorkshop } from '../../src/modules/agent/direct-appearance.js';
import { inspectResponse, summarize } from './series.mjs';
import { mergeEdits } from './correct.mjs';
import { digest } from './request.mjs';
import { bake, bundle, launch } from './browser.mjs';
import { orderedScene } from './stable-glb.mjs';

export function glbStats(bytes) {
  if(bytes.readUInt32LE(0)!==0x46546c67 || bytes.readUInt32LE(4)!==2 || bytes.readUInt32LE(8)!==bytes.length ||
     bytes.readUInt32LE(16)!==0x4e4f534a) throw Error('Cabecera GLB incorrecta.');
  const document=JSON.parse(bytes.toString('utf8',20,20+bytes.readUInt32LE(12)));
  for(const entry of [...(document.images??[]),...(document.buffers??[])])
    if(entry.uri && !entry.uri.startsWith('data:'))throw Error('El GLB tiene dependencias externas.');
  let triangles=0;
  for(const node of document.nodes??[]) {
    if(node.mesh==null) continue;
    for(const primitive of document.meshes[node.mesh].primitives) {
      if((primitive.mode??4)!==4)continue;
      triangles+=document.accessors[primitive.indices??primitive.attributes.POSITION].count/3;
    }
  }
  if(!(triangles>0) || !Number.isInteger(triangles))throw Error('El GLB no tiene una malla triangular válida.');
  return {bytes:bytes.length,triangles,materials:document.materials?.length??0,
    clips:document.animations?.length??0,sha256:digest(bytes)};
}

const fmt=data=>JSON.stringify(data,null,2)+'\n';

async function renderRow(folder,context,script,row) {
  const {item,result}=row;
  let request=result,combined;
  if(row.previous && !result.error) {
    try {
      combined=mergeEdits(row.previous,result);
      request={content:JSON.stringify(combined)};
    } catch {request={error:'INVALID_EDIT'};}
  }
  const {attempt,preview,suggestion}=inspectResponse(item,request);
  const design=preview??attempt;
  const info={
    item,result,ok:attempt.ok,rawJSON:row.previous?undefined:attempt.rawJSON,rawProgram:attempt.rawProgram,
    ...(row.previous?{parent:row.previous.contentHash,payload:row.job.payload}:{}),
    problem:attempt.problem,suggestion,edits:design.edits,warnings:design.warnings??[],
  };
  if(result.content) await writeFile(join(folder,item.id+'.txt'),result.content);
  if(combined)await writeFile(join(folder,item.id+'.combinado.json'),fmt(combined));
  if(!design.ok)return info;
  const {plan}=design;
  if(plan.free)info.drawing={strokes:plan.free.strokes,mirrors:plan.free.mirrors,points:plan.free.points,contacts:plan.free.contacts,relief:plan.free.reveals,visibility:plan.free.visibility};
  const input={item};
  if(plan.design)input.glb=Buffer.from(design.glb).toString('base64');
  else {input.plan={command:plan.command,args:plan.args};info.set=input.plan;}
  const shot=await bake(context,script,input);
  const bytes=shot.glb?orderedScene(Buffer.from(shot.glb,'base64')):Buffer.from(input.glb,'base64');
  info.stats=glbStats(bytes);
  if(plan.design)info.stats.parts=plan.design.parts.length;
  else if(plan.command==='compose_set')info.stats.items=plan.args.items.length;
  info.camera=shot.view;
  const prefix=join(folder,item.id);
  const jpeg=Buffer.from(shot.poster.split(',')[1],'base64');
  info.stats.image=digest(jpeg);
  const editable=plan.design?plan.design:info.set;
  await writeFile(prefix+'.glb',bytes);
  await writeFile(prefix+'.jpg',jpeg);
  await writeFile(prefix+'.json',fmt(editable));
  if(plan.design)await writeFile(prefix+'.taller.txt',editableWorkshop(plan.program,plan.design));
  return info;
}

// Rendering errors should fail the report, never become a low score.
export async function materialize(groups,dir) {
  const script=await bundle('bake');
  const runtime=await launch();
  const version=groups[0].version??benchmarkVersion;
  const report={version,groups:[]};
  try {
    for(const [index,entry]of groups.entries()) {
      const {model,side,effort}=entry;
      const folder='serie-'+(index+1);
      const maxTokens=entry.rows[0].job.payload.max_tokens;
      const group={model,side,effort,maxTokens,guide:entry.guide,folder,rows:[],...(entry.recording?{recording:entry.recording}:{}),...(entry.correction?{correction:true}:{})};
      const dest=join(dir,folder);
      await mkdir(dest);
      await writeFile(join(dest,'requests.json'),fmt({version,model,side,effort,maxTokens,guide:entry.guide,
        requests:entry.rows.map(r=>r.job)}));
      for(const row of entry.rows) {
        const rendered=await renderRow(dest,runtime.context,script,row);
        group.rows.push(rendered);
        console.log(model,effort,row.item.id,rendered.ok?'OK':rendered.suggestion?'ASISTIDO':row.result.error||'RECHAZADO',rendered.stats?.triangles??'');
      }
      group.stats=summarize(group.rows);
      await writeFile(join(dest,'results.json'),fmt(group));
      report.groups.push(group);
    }
    await writeFile(join(dir,'results.json'),fmt(report));
    return report;
  } finally {await runtime.close();}
}
