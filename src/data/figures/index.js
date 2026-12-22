// The catalogue's characters as skeleton-first text plans, by template id.
// Each one is the same plain text a model would write, so any of them can be
// copied, edited and built again in the object studio.
import { beasts } from './beasts.js';
import { people } from './people.js';

const plans=new Map(Object.entries({...people,...beasts}));
export const figureIds=Object.freeze([...plans.keys()]);
export const hasFigure=id=>plans.has(id);
export const isPerson=id=>Object.hasOwn(people,id);
export function catalogFigure(id,{name=id,lang='es'}={}){
  if(!plans.has(id))throw new RangeError('Unknown figure: '+id);
  const lines=plans.get(id).split('\n'),voice=/^(es|en) /;
  return {figure:['name '+name,...lines.filter(l=>!voice.test(l)),
    ...lines.filter(l=>l.startsWith((lang==='en'?'en':'es')+' ')).map(l=>'say '+l.slice(3))]};
}
