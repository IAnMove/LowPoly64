// Offline only. --left and --right accept separate run names when a
// provider connection stopped before the end of a batch.
import { parseArgs } from 'node:util';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { benchmarkVersion } from '../../src/modules/agent/benchmark.js';
import { loadSeries, checkComparison, recordedInterruptions, root, runName } from './series.mjs';
import { materialize } from './materialize.mjs';

const options=Object.fromEntries(['left','right','out','other-left','other-right','interruptions','fix-left','fix-right'].map(k=>[k,{type:'string'}]));
options.help={type:'boolean'};
options.demo={type:'boolean'};
const guide=[
  'npm run benchmark:demo -- --out duelo recrea la partida de ejemplo sin clave.',
  'Usa rv-01:base en lugar del nombre de una serie para comparar con un modelo guardado.',
  'npm run benchmark:report -- --left prueba --right prueba --out duelo',
  'El lado izquierdo usa prueba/a y el derecho prueba/b. También puedes usar otras series, separadas por coma.',
  'Opcionalmente compara otro ajuste con --other-left NOMBRE --other-right NOMBRE.',
  'Para mostrar correcciones separadas del primer intento usa --fix-left SERIE --fix-right SERIE.',
  'Para incluir errores de conexión anteriores usa --interruptions serie/a,serie2/b.',
  'Se necesita Chromium. Se trabaja en local y sin contactar con los modelos.',
].join('\n');

async function main(){
  const args=parseArgs({options}).values;
  if(args.help || !Object.keys(args).length){console.log(guide);return;}
  if(args.demo){
    if(Object.keys(args).some(k=>!['demo','out'].includes(k)))throw Error('La demostración solo acepta --out.');
    args.left=args.right=benchmarkVersion+':base';
    args['other-left']=args['other-right']=benchmarkVersion+':control';
    args['fix-left']=args['fix-right']=benchmarkVersion+':correction';
    args.out??=benchmarkVersion;
  }
  if(!args.left||!args.right||!args.out)throw Error(guide);
  const target=join(root,runName(args.out));
  const groups=[await loadSeries(args.left,'a'),await loadSeries(args.right,'b')];
  for(const [side,name,index] of [['a',args['other-left'],0],['b',args['other-right'],1]]) {
    if(!name)continue;
    const series=await loadSeries(name,side);
    if(series.model!==groups[index].model || series.effort===groups[index].effort)
      throw Error('Para comparar ajustes mantén el mismo modelo y cambia el esfuerzo.');
    groups.push(series);
  }
  if(args['fix-left'])groups.push(await loadSeries(args['fix-left'],'a',root,groups[0]));
  if(args['fix-right'])groups.push(await loadSeries(args['fix-right'],'b',root,groups[1]));
  const interruptions=args.demo?await recordedInterruptions():[];
  if(args.interruptions) for(const path of args.interruptions.split(',')) {
    const [name,side,...rest]=path.split('/');
    if(rest.length)throw Error('Ruta de serie incorrecta.');
    const {model,effort,rows}=await loadSeries(runName(name),side);
    for(const {result} of rows) {
      if(!/^(?:HTTP_|TRANSPORT|TIMEOUT)/.test(result.error??'')||result.content)
        throw Error('Una respuesta no puede contarse como interrupción.');
      interruptions.push({model,effort,...result});
    }
  }
  checkComparison(groups);
  await mkdir(target);
  const data=await materialize(groups,target);
  data.interruptions=interruptions;
  await writeFile(join(target,'results.json'),JSON.stringify(data,null,2)+'\n');
  const {publish}=await import('./publish.mjs');
  await publish(data,target);
}

main().catch(e=>{
  console.error(e.code==='EEXIST'?'La carpeta de salida ya existe. Usa otro nombre.':String(e.message).slice(0,320));
  process.exitCode=1;
});
