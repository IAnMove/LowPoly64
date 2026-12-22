import { getLang } from '../shared/i18n.js';
import { showToast } from '../shared/ui-helpers.js';
import { lastCharacter } from '../objects/skin-character.js';
import { capturePlayable } from './capture-scene.js';
import { playablePage } from './page.js';
import { heroPlan } from './hero.js';

async function hero(){
  const {skinTask}=await import('../objects/skin-task.js');
  const built=skinTask({kind:'figure',input:heroPlan,options:{look:'ps2'}});
  return {glb:built.bytes,name:built.design.name};
}

// Returns the page as well, so that a caller can preview it.
export async function buildPlayable(options={}){
  const character=lastCharacter()??await hero(),es=getLang()==='es';
  const {data,stats}=await capturePlayable({glb:character.glb,title:es?'Escena jugable':'Playable scene',...options});
  return {html:playablePage(data,es),stats:{...stats,character:character.name}};
}

export async function downloadPlayable(){
  const es=getLang()==='es',lang=(a,b)=>es?a:b;
  showToast(lang('Preparando la escena jugable…','Preparing the playable scene…'));
  try{
    const {html,stats}=await buildPlayable(),link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([html],{type:'text/html'}));link.download='retrovisor-escena.html';link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
    showToast(lang(`Escena descargada: ${stats.views} cámaras, ${stats.area} m² para caminar, con ${stats.character}.`,`Scene downloaded: ${stats.views} cameras, ${stats.area} m² to walk, with ${stats.character}.`));
    return stats;
  }catch(error){
    showToast(error.message==='EMPTY_SCENE'?lang('Crea o abre una escena primero.','Create or open a scene first.'):
      error.message==='NO_FLOOR'?lang('No veo suelo libre desde esta cámara. Aléjala o apúntala al suelo.','No free floor is visible from this camera. Move it back or aim it at the floor.'):error.message);
    return undefined;
  }
}
