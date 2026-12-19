// Lazy-loaded only by a local replay button. This archive never enters the
// instructions for a new challenge, and contains no connection settings.
import saved from '../../data/benchmark/rv-01.json' with { type:'json' };
import followUps from '../../data/benchmark/rv-01-followups.json' with { type:'json' };
import { benchmarkVersion } from './benchmark.js';
import { mergeEdits } from './benchmark-patch.js';
import { requestedShot } from './art-direction.js';

export function recording(item,side,kind='base') {
  if(saved.version!==benchmarkVersion||followUps.version!==benchmarkVersion||
     !['a','b'].includes(side)||!['base','correction','lines'].includes(kind)||
     (kind==='lines' && (item.id!=='faro' || side!=='b')))
    throw Error('Grabación no disponible.');
  const {model,results}=saved.base[side];
  if(item.id==='mantarraya') {
    const sample=followUps.samples.mantarraya;
    if(side!=='a'||kind!=='base'||sample.model!==model||item.brief!==sample.payload.messages[1].content)
      throw Error('Esta prueba adicional solo se grabó con Muse.');
    return {benchmark:benchmarkVersion,profile:item.profile,brief:item.brief,finish:item.art,corrected:false,
      model:'Muse Glimmer 1.5',round:'Razonamiento alto · fuera de puntuación',raw:sample.content,outputTokens:sample.tokens.output};
  }
  const first=results.find(r=>r.id===item.id);
  if(!first?.content||first.error)throw Error('Falta el plano original.');
  const corrected=kind!=='base';
  const trial={benchmark:benchmarkVersion,profile:item.profile,brief:item.brief,finish:item.art,corrected,
    model:side==='a'?'Muse Glimmer 1.5':'DeepSeek V4.1 Flash',round:corrected?'Segunda vuelta':'Primer intento',
    shot:item.body==='portrait'?requestedShot(item.brief):undefined};
  if(!corrected)return {...trial,raw:first.content,outputTokens:first.tokens.output};
  const source=kind==='lines'?followUps.samples.faro:saved.correction[side];
  const patch=kind==='lines'?source:source.results.find(r=>r.id===item.id);
  if(kind==='lines')trial.round='Corrección por líneas · fuera de puntuación';
  if(!patch||patch.parent!==first.contentHash||model!==source.model)
    throw Error('La corrección no corresponde a esta grabación.');
  return {...trial,raw:JSON.stringify(mergeEdits(first,patch),null,2),
    outputTokens:first.tokens.output+' + '+patch.tokens.output};
}
