import { Euler, Vector3 } from 'three';
import { compileObject } from '../objects/object-design.js';
import { prepareJoin } from './direct-join.js';

const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const hand=name=>/(?:^| )(?:right|left)?(?:hand|wrist|paw|mano|muñeca|garra)(?:r|l|izq|der|right|left)?(?:$| )/i
  .test(name.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[_0-9-]+/g,' '));

// Propose a grip, never move the model on opening the picker. Consider
// only one isolated prop with a single absolute handle. Do not infer the
// user's hand choice from a signed X coordinate or from the camera.
export function gripSuggestion(base,options) {
  const {plan}=base;
  if(!plan.figure || plan.design.motion || plan.unattached?.groups!==1 || !options?.links.size)return;
  const loose=new Set(plan.warnings?.filter(w=>w.code==='MESH_GAP').map(w=>w.part));
  const links=[...options.links.values()].map(l=>l.part).filter(p=>loose.has(p.name) &&
    Array.isArray(p.from) && Array.isArray(p.to) && !p.at && !p.rotation);
  if(links.length!==1)return;
  const [handle]=links;
  const props=plan.design.parts.filter(p=>loose.has(p.name) && p.size && !p.attach && !p.use &&
    !p.on && !p.from && !p.to && options.targets.has(p.name));
  if(props.length!==1)return;
  const [prop]=props;
  const hands=plan.design.parts.filter(p=>p.size && hand(p.name) && !loose.has(p.name) &&
    options.targets.has(p.name) && !p.use);
  if(!hands.length || hands.length>2)return;
  const {layout}=compileObject(plan.design);
  const centers=new Map(layout.map(row=>[row.name,row.center]));
  const at=p=>centers.get(p.name),anchor=at(prop);
  const reach=distance(handle.from,handle.to);
  const a=distance(anchor,handle.from),b=distance(anchor,handle.to);
  if(Math.abs(a-b)<reach*.43 || Math.min(a,b)>Math.hypot(...prop.size)*.64)return;
  const free=a<b?handle.to:handle.from;
  const nearest=hands.map(p=>({p,dist:distance(at(p),free)})).sort((a,b)=>a.dist-b.dist);
  const {p,dist}=nearest[0];
  if(dist>reach*2.7 || nearest[1] && nearest[1].dist<dist*1.12)return;
  const direction=new Vector3().fromArray(at(p)).sub(new Vector3().fromArray(anchor)).normalize();
  const top=new Vector3(0,1,0).applyEuler(new Euler(...(prop.rotation??[0,0,0]).map(n=>n*Math.PI/180)));
  const axis=direction.dot(top);
  const tip=Math.abs(axis)<.72?'center':axis<0?'base':'tip';
  const ends=a<b?{a:prop.name,from:tip,b:p.name,to:'center'}:{a:p.name,from:'center',b:prop.name,to:tip};
  const spec={...ends,reuse:handle.name};
  try {
    const {plan:next}=prepareJoin(base,spec);
    if(!next.unattached && next.design.parts.length===plan.design.parts.length)
      return {...spec,hand:p.name,prop:prop.name};
  } catch {
    // A circular attachment or a regression removes just this suggestion.
  }
}
