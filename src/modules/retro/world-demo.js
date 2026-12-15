import { worldField } from './world-spec.js';
import { applyMood,worldMoods } from './world-moods.js';
import { heroRow } from './hero.js';

// Only small, enumerated choices and existing placements can travel in a
// link to a bundled example. The example itself stays local and immutable.
export function previewWorld(plan,params){
  if(plan?.command!=='compose_set')return plan;
  const mood=params.get('mood');
  const paint=params.get('art');
  const key=params.get('hero');
  const focus=key&&/^[1-7]?\d$/.test(key)?Number(key):key;
  const preset=!!mood&&Object.hasOwn(worldMoods,mood);
  const art=worldField.properties.art.enum.includes(paint);
  const select=key&&heroRow(plan.args.items,focus);
  if(!preset&&!art&&!select)return plan;
  const copy=structuredClone(plan);
  if(preset)applyMood(copy.args,mood);
  if(art)copy.args.world={...copy.args.world,art:paint};
  if(select)copy.args.hero=focus;
  return copy;
}
