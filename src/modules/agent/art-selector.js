import { direction, requestedShot } from './art-direction.js';
import { realms } from '../retro/realms.js';

export function artSelector(el,clearSource){
  const root=el('.ai-realm-brief'),theme=el('#ai-scene-theme');
  const body=el('#ai-actor-mode'),art=el('#ai-console'),hint=el('#ai-theme-hint');
  const settings=new Map();
  let mode;
  const options=()=>({body:body.value,art:art.value});
  const visible=(field,shown)=>{
    field.hidden=!shown;
    field.labels[0].hidden=!shown;
  };
  const themeId=()=>mode==='set'||mode==='actor'&&body.value!=='parts'?theme.value:'';
  function refresh(){
    const {human,fantasy,art:look,theme:key}=direction(mode,el('#ai-brief').value,themeId(),options());
    const set=mode==='set';
    visible(body,mode==='actor');
    visible(theme,set||human);
    const kind=mode==='actor'?(human?'Humano editable':'Por piezas'):'';
    const name=look==='ps2'?'PS2':look==='psx'?'PS1':'';
    const detail=realms[key]?.hint??(fantasy?'El modelo elegirá la paleta.':set?
      'Combina los gráficos con una paleta o déjala en automático.':
      human?'Puedes variar la cara, el pelo y la ropa.':'Piezas libres para cualquier silueta.');
    root.dataset.selected=key??'';
    hint.textContent=[kind,name,detail].filter(Boolean).join(' · ');
  }
  for(const field of [theme,art,body])field.onchange=()=>{
    clearSource();refresh();
    settings.set(mode,{theme:theme.value,art:art.value,body:body.value});
  };
  return {
    options,themeId,
    update(profile,show,ready){
      root.hidden=!show;
      if(profile!==mode){
        mode=profile;
        const state=settings.get(mode);
        theme.value=state?.theme??'';
        body.value=state?.body??'';
        art.value=state?.art??'';
      }
      theme.disabled=body.disabled=art.disabled=!ready;
      refresh();
    },
    // Preserve the request's intent if the first response needs a manual
    // repair. A pasted JSON plan stays literal unless the user pinned a look.
    request(brief,paste){
      const request=direction(mode,paste?'':brief,themeId(),options());
      return {
        requested:request.theme,
        shot:!paste&&request.human?requestedShot(brief):undefined,
        finish:paste&&!art.value&&!request.theme?undefined:request.art,
      };
    },
    example(profile){
      const key=profile==='set'||body.value==='portrait'?themeId():undefined;
      return {theme:key,finish:art.value||(key?(profile==='set'?'psx':'ps2'):undefined)};
    },
  };
}
