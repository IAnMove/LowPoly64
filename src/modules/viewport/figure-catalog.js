// The Retro edition of the catalogue. Its characters are text plans that a
// worker turns into one animated skin when somebody picks them.
import { Box3 } from 'three';
import { catalogFigure, hasFigure, isPerson } from '../../data/figures/index.js';
import { playAnimation } from '../animation/animation.js';
import { rememberCharacter } from '../objects/skin-character.js';
import { getLang } from '../shared/i18n.js';
import { state } from '../shared/state.js';
import { showToast } from '../shared/ui-helpers.js';
import { findTemplateSpawnPosition } from './template-spawn.js';

export { hasFigure };
const lang=(es,en)=>getLang()==='es'?es:en,built=new Map();
export const figureLooks=[['psx','PSX','900 △ · 256 px'],['ps2','PS2','2800 △ · 512 px'],['ps3','PS3','9000 △ · 1024 px']];
let look='ps2';
export const figureLook=()=>look;
export const setFigureLook=id=>{if(figureLooks.some(([l])=>l===id))look=id;};

const tall=group=>{group.updateMatrixWorld(true);const {min,max}=new Box3().setFromObject(group);return max.y-min.y;};
// A finished figure is kept for this visit. The second copy is immediate.
function build(id,name){
  const key=[id,look,getLang()].join(':');
  if(!built.has(key)){
    const input=catalogFigure(id,{name,lang:getLang()});
    const job=Promise.all([import('../objects/skin-run.js'),import('../objects/figure-plan.js')]).then(async([{runSkin},{figureProgram}])=>{
      const result=await runSkin({kind:'figure',input,options:{look}});
      if(!result.ok)throw Error(result.issues?.[0]?.suggestion||lang('No se pudo construir.','It could not be built.'));
      return {bytes:result.bytes,crown:figureProgram(input).points.headTop[1]/100};
    });
    built.set(key,job);job.catch(()=>built.delete(key));
  }
  return built.get(key);
}

// The old model gives the size, so a scene keeps its proportions. Its hat
// counted as height, so people stop at the crown of the tallest guard.
const tallest=7;
export async function addFigure(id,{name,like}){
  const {bytes,crown}=await build(id,name),old=like?tall(like):0,size=isPerson(id)?Math.min(tallest,old):old;
  const [{parseGlbGroup},{registerImportedGroup}]=await Promise.all([import('./native-gltf.js'),import('./json-import.js')]);
  const group=await parseGlbGroup(bytes.slice().buffer,name+'.glb');
  if(size>0&&crown>0)group.scale.multiplyScalar(size/crown);
  group.position.copy(findTemplateSpawnPosition(group,state.userObjects.children,state.camera));
  group.userData.figureId=id;
  registerImportedGroup(group,name,{quiet:true});
  const idle=(group.userData.animationClips??[]).findIndex(c=>c.name==='idle');
  if(idle>=0)playAnimation(group,idle);
  rememberCharacter({glb:bytes.slice(),name});
  return group;
}

// Runs from a catalogue button and tells what it is doing on that button.
export async function pickFigure(button,id,options){
  if(button.getAttribute('aria-busy')==='true')return;
  const label=button.querySelector('.template-catalog-labels>span'),before=label.textContent;
  button.setAttribute('aria-busy','true');label.textContent=lang('Construyendo…','Building…');
  try{return await addFigure(id,options);}
  catch(error){showToast(error.message);}
  finally{button.removeAttribute('aria-busy');label.textContent=before;}
}
