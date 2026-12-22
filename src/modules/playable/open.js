import { getLang } from '../shared/i18n.js';
import { showToast } from '../shared/ui-helpers.js';
import { lastCharacter, neighbours } from '../objects/skin-character.js';
import { runSkin } from '../objects/skin-run.js';
import { capturePlayable } from './capture-scene.js';
import { playablePage } from './page.js';
import { heroPlan, neighbourPlans } from './hero.js';

const built=new Map();
// Each plan runs once per visit, and several run at the same time.
function fused(plan){
  const key=JSON.stringify(plan);
  if(!built.has(key))built.set(key,runSkin({kind:'figure',input:plan,options:{look:'ps2'}}).then(r=>{
    if(!r.ok){built.delete(key);throw Error(r.issues?.[0]?.message??'SKIN_FAILED');}
    return {glb:r.bytes,name:r.design.name};
  }));
  return built.get(key);
}

// The user's own characters come first. Ours only fill an empty scene.
async function company(es){
  const own=neighbours(),plans=own.length?[]:neighbourPlans(es);
  const [first,...others]=await Promise.all([lastCharacter()??fused(heroPlan),...own,...plans.map(fused)]);
  return {first,others};
}

// Returns the page as well, so that a caller can preview it.
export async function buildPlayable(options={}){
  const es=getLang()==='es',{first,others}=await company(es);
  const {data,stats}=await capturePlayable({glb:first.glb,cast:others,title:es?'Escena jugable':'Playable scene',...options});
  return {html:playablePage(data,es),stats:{...stats,character:first.name}};
}

export async function downloadPlayable(){
  const es=getLang()==='es',lang=(a,b)=>es?a:b;
  showToast(lang('Preparando la escena jugable…','Preparing the playable scene…'));
  try{
    const {html,stats}=await buildPlayable(),link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([html],{type:'text/html'}));link.download='retrovisor-escena.html';link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
    showToast(lang(`Escena descargada: ${stats.views} cámaras, ${stats.area} m² para caminar, con ${stats.character} y ${stats.neighbours} vecinos.`,`Scene downloaded: ${stats.views} cameras, ${stats.area} m² to walk, with ${stats.character} and ${stats.neighbours} neighbours.`));
    return stats;
  }catch(error){
    showToast(error.message==='EMPTY_SCENE'?lang('Crea o abre una escena primero.','Create or open a scene first.'):
      error.message==='NO_FLOOR'?lang('No veo suelo libre desde esta cámara. Aléjala o apúntala al suelo.','No free floor is visible from this camera. Move it back or aim it at the floor.'):error.message);
    return undefined;
  }
}
