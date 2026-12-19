// An independent one-shot call per brief, with the same compiler guide as AI.
// Do not use a chat agent or inherit instructions, files or prior transcripts.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { benchmarkVersion, suite } from '../../src/modules/agent/benchmark.js';
import { assignment, drawingGuides, outputLimits, destination, goURL, infer, digest } from './request.mjs';
import { resemblesSecret } from '../../src/modules/agent/direct-target.js';
import { loadSeries } from './series.mjs';
import { correction } from './correct.mjs';
import { drawingVersion } from '../../src/modules/agent/drawing-benchmark.js';
import { readKey } from './secret.mjs';

const root=fileURLToPath(new URL('../../artifacts/benchmark/',import.meta.url));
const options={
  suite:{type:'string'},endpoint:{type:'string'},model:{type:'string'},run:{type:'string'},side:{type:'string'},
  'max-output':{type:'string'},case:{type:'string'},guide:{type:'string'},correct:{type:'string'},effort:{type:'string',default:'low'},send:{type:'boolean'},
  'allow-private-http':{type:'boolean'},'no-key':{type:'boolean'},'opencode-go':{type:'boolean'},
  help:{type:'boolean'},
};
const usage=[
  'Retrovisor  /  '+benchmarkVersion+' · '+drawingVersion,
  'npm run benchmark -- --run prueba --side a --endpoint http://127.0.0.1:8080/v1 --model ID',
  'npm run benchmark -- --run prueba --side b --opencode-go --model deepseek-v4.1-flash',
  'Simulación por defecto. Añade --send para ejecutar una petición por reto.',
  '--case sol,correo permite limitar la serie. --effort low | medium | high | xhigh | max | minimal | default | none | off (thinking.disabled).',
  '--max-output '+outputLimits.join(' | ')+'. Predeterminado 8192. Usa el mismo límite en ambos lados.',
  '--guide draw pide secciones desde cero. Usa draw-curves para siluetas, draw-relief para relieves, draw-contour para contornos con volumen, draw-anchors para puntos de apoyo o draw-paint para pintar cada pieza.',
  '--guide current usa la guía actual. Para comparar con las grabaciones, usa --guide rv-01.',
  '--suite rv-02 usa 12 retos idénticos en ambos lados con Tinta y volumen. Para empezar añade --case ballena,patin,tranvia.',
  'El reto adicional --case faro se ejecuta por separado.',
  'Para pedir hasta ocho cambios a un programa rechazado, añade --case ID --correct SERIE_ORIGINAL.',
  'La clave se pide sin eco. --no-key solo para servidores de bucle local.',
  'HTTP en una IP privada requiere --allow-private-http y una red de confianza.',
].join('\n');

async function main(){
  let args;
  try { args=parseArgs({options}).values; } catch {throw Error('Opciones incorrectas. Usa --help.');}
  if(args.help || !Object.keys(args).some(key=>key!=='effort')) { console.log(usage); return; }
  const {run,side,effort,suite:version=benchmarkVersion}=args;
  const guide=args.guide??(version===drawingVersion?'draw-paint':'current');
  if(version===drawingVersion && (guide!=='draw-paint'||args.correct!==undefined))
    throw Error('RV-02 requiere Tinta y volumen y un único intento. Omite --guide y --correct.');
  if (!['current','rv-01',...Object.keys(drawingGuides)].includes(guide))throw Error('Usa --guide current, draw, draw-curves, draw-relief, draw-contour, draw-anchors, draw-paint o rv-01.');
  const maxTokens=Number(args['max-output']??8192);
  if(!outputLimits.includes(maxTokens) || (args['max-output']!==undefined && String(maxTokens)!==args['max-output']))
    throw Error('Usa --max-output con uno de estos límites. '+outputLimits.join(', ')+'.');
  const model=args.model?.trim();
  if (!model || !run || resemblesSecret(run) || !/^[a-z0-9][a-z0-9_-]{0,47}$/.test(run)) throw Error('Indica --model y un --run en minúsculas.');
  const go=args['opencode-go'];
  if(go&&(args.endpoint||args['no-key']||args['allow-private-http'])) throw Error('OpenCode Go solo usa su destino oficial.');
  if(!go&&!args.endpoint) throw Error('Indica --endpoint.');
  const endpoint=destination(go?goURL:args.endpoint,model,args['allow-private-http']);
  const url=new URL(endpoint);
  if(args['no-key']&&!['127.0.0.1','localhost'].includes(url.hostname)) throw Error('Se requiere una clave.');
  const all=suite(side,Boolean(args.case),version);
  const names=args.case?.split(',')??all.map(item=>item.id);
  if(!names.length || names.some(name=>!all.some(t=>t.id===name)) || new Set(names).size!==names.length)
    throw Error('Elige retos distintos del lado seleccionado.');
  const selected=all.filter(item=>names.includes(item.id));
  let prior;
  if(args.correct!==undefined) {
    if(args['max-output']!==undefined)throw Error('Omite --max-output al corregir. La segunda vuelta admite hasta 2048 tokens.');
    if(selected.length!==1)throw Error('Corrige un solo reto cada vez.');
    const first=await loadSeries(args.correct,side);
    if(first.model!==model || first.effort!==effort)throw Error('Conserva el modelo y el ajuste originales para corregir.');
    const source=first.rows.find(row=>row.item.id===selected[0].id);
    if(Object.hasOwn(drawingGuides,guide)||source?.item.free)throw Error('La corrección del benchmark requiere un programa de taller.');
    prior=source?.result;
    if(!prior)throw Error('No hay respuesta para ese reto.');
    console.log('Segunda vuelta. Se incluirá el programa previo en la petición al modelo elegido. Salida máxima de 2.048 tokens.');
  }
  const jobs=selected.map(item=>({item,...(prior?correction(item,prior,effort):assignment(item,effort,guide,maxTokens))}));
  console.log(version,guide,model,'/',side,'/',jobs.length,jobs.length===1?'petición sin reintentos.':'peticiones como máximo, sin reintentos.');
  if(!prior)console.log('Límite por petición',maxTokens,'tokens de salida,',jobs.length*maxTokens,'en toda la serie.');
  for(const {item,hash}of jobs)console.log(item.id,hash.slice(0,12),item.brief);
  if (!args.send) { console.log('Simulación. No se ha contactado con el proveedor.');return; }
  const dir=join(root,run,side);
  await mkdir(join(root,run),{recursive:true});
  // Refuse to overwrite any previous result, including an incomplete one.
  await mkdir(dir);
  const save=(file,data)=>writeFile(join(dir,file+'.json'),JSON.stringify(data,null,2)+'\n',{flag:'wx'});
  let key;
  if(go) {
    const file=join(process.env.XDG_DATA_HOME || join(homedir(),'.local','share'),'opencode','auth.json');
    try { key=JSON.parse(await readFile(file,'utf8'))['opencode-go']?.key; } catch { /* do not print file contents */ }
    if(typeof key!=='string'||!key||endpoint!==goURL)throw Error('Falta una conexión local a OpenCode Go.');
  } else {
    if(url.protocol==='http:'&&args['allow-private-http']) console.log('HTTP privado sin cifrar. Usa una clave dedicada.');
    key=args['no-key']?'':await readKey();
  }
  const manifest={version,model,side,effort,guide,maxTokens:prior?2048:maxTokens,created:new Date().toISOString(),
    requests:jobs.map(({item,hash,payload,parent})=>({id:item.id,hash,payload,...(parent?{parent}:{})}))};
  await save('requests',manifest);
  for(const {item,payload,hash}of jobs){
    const stamp=new Date().toISOString();
    console.log(item.id,'en curso');
    const result=await infer({endpoint,model,key,payload});
    if(result.returnedModel && result.returnedModel!==model)
      console.warn(item.id,'El servidor respondió con otro ID. Comprueba si es un alias antes de comparar.');
    if(result.content)result.contentHash=digest(result.content);
    await save(item.id,{id:item.id,stamp,hash,...result});
    console.log(item.id, result.error||result.finish||'recibido', result.reason||'', result.ms+' ms',result.tokens?.input??'-','in',result.tokens?.output??'-','out');
    if (/^(HTTP_|TIMEOUT|TRANSPORT|PRIVATE_OUTPUT)/.test(result.error??'')) {
      process.exitCode=2;
      break;
    }
  }
}

main().catch(error=>{
  const msg=error?.message;
  console.error(error?.code==='EEXIST'?'La serie ya existe. Usa otro nombre.':
    /^[¿A-ZÁÉÍÓÚ][^<>:\/\\\n]{0,145}[.]$/.test(msg??'')?msg:'No se pudo completar la serie. Comprueba los parámetros y el acceso.');
  process.exitCode=1;
});
