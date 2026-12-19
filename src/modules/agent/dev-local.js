// Referenced only by import.meta.env.DEV branches. A Vite-only session
// binds this page to the existing file. No credential passes through here.
export function deviceProfile() {
  const data=document.querySelector('meta[name=retrovisor-device]')?.content;
  if(!data || !window.isSecureContext || window!==window.top)return;
  try {
    const profile=JSON.parse(atob(data));
    if(/^[a-f0-9]{64}$/.test(profile.ticket) && typeof profile.endpoint==='string' &&
        typeof profile.model==='string')return profile;
  } catch { /* A missing development session leaves the manual form intact. */ }
}

export function mountDevice(slot,device,submit,showModels,manual) {
  const box=document.createElement('div');
  box.innerHTML='<div class="ai-key-info"><strong data-device-label></strong>'+
    '<button type="button" data-device-manual>Usar otra clave</button></div>'+
    '<div class="ai-local-models"><button type="button" data-device-list>Ver modelos</button>'+
    '<button type="button" data-device-repair hidden>Corregir · 1 petición</button>'+
    '<button type="button" data-device-send disabled></button></div>';
  const get=selector=>box.querySelector(selector);
  get('[data-device-label]').textContent=device.hasKey?'Clave local · .env':'Perfil local · sin clave';
  const privacy=slot.parentElement.querySelector('.ai-private');
  const message=document.createElement('p');
  message.textContent='Perfil local activo. Node en tu PC lee .retrovisor/.env y conecta con el servidor configurado. '+
    (device.hasKey?'La clave se guarda en texto plano en tu equipo y permanece fuera del navegador. ':'')+
    '«Usar otra clave» activa el envío directo que se explica a continuación. Recarga o pulsa «Local» para restaurar el perfil.';
  privacy.querySelector('summary').after(message);
  const reset=get('[data-device-manual]'), list=get('[data-device-list]');
  const send=get('[data-device-send]'), repair=get('[data-device-repair]');
  const row=send.parentElement;
  row.style.marginTop='7px';
  Object.assign(send.style,{flex:'1 1 124px',minHeight:'38px',fontSize:'13px'});
  const destroyer=new AbortController();
  let active,permission,mode,review,patch,enabled;
  const refresh=()=>{
    send.disabled=repair.disabled=!enabled || Boolean(active);
    list.disabled=reset.disabled=Boolean(active);
    list.textContent=active==='models'?'Buscando…':'Ver modelos';
    repair.hidden=!patch || Boolean(review);
    send.textContent=review?.startsWith('text:sketches:')?'Crear 3 bocetos':
      review?.startsWith('text:finish:')?'Desarrollar boceto '+review.split(':')[2]:
      review?.startsWith('text:')?'Mejorar sin imagen':review?'Enviar imagen y mejorar':patch?'Crear de nuevo':
      mode==='actor'?'Crear personaje':mode==='object'?'Crear objeto':'Crear escena';
    send.style.background=send.disabled?'#142429':'var(--mint)';
    send.style.color=send.disabled?'#a1b5b5':'#101619';
  };
  async function local(path,body,signal) {
    if(active || destroyer.signal.aborted)return {error:'cancel'};
    active=path;
    refresh();
    try {
      const response=await fetch('/__retrovisor_device/'+path,{
        method:'POST',mode:'same-origin',credentials:'omit',cache:'no-store',redirect:'error',
        referrerPolicy:'no-referrer',signal:signal?AbortSignal.any([signal,destroyer.signal]):destroyer.signal,
        headers:{'Content-Type':'application/json','X-Retrovisor-Device':device.ticket},
        body:JSON.stringify(body),
      });
      if(!response.ok)return {error:'profile'};
      return await response.json();
    } catch {return {error:signal?.aborted || destroyer.signal.aborted?'cancel':'network'};}
    finally {active=undefined;refresh();}
  }
  reset.onclick=e=>{if(e.isTrusted && !reset.disabled)manual();};
  list.onclick=async e=>{
    if(!e.isTrusted || list.disabled)return;
    const answer=await local('models',{});
    if(!destroyer.signal.aborted)showModels(device.endpoint,answer.ids??[],answer.ids?200:Number(answer.error)||0);
  };
  send.onclick=repair.onclick=e=>{
    if(!e.isTrusted || e.currentTarget.disabled || e.currentTarget.hidden || active)return;
    permission={review,patch:e.currentTarget===repair?patch:undefined};
    try {submit(permission.patch);} finally {permission=undefined;}
  };
  slot.replaceChildren(box);
  return {
    destroy(){destroyer.abort();box.remove();message.remove();},
    park(){},
    update(profile,ready,id,offer) {
      mode=profile; enabled=ready; review=id; patch=offer; refresh();
    },
    request(instructions,brief,signal,selection,view,token) {
      if(!permission || permission.review!==view?.id || permission.patch!==token ||
         selection.endpoint!==device.endpoint || signal.aborted)return Promise.resolve({error:'cancel'});
      permission=undefined;
      const {model,reasoning,maxTokens}=selection;
      const textReview=view?.id?.startsWith('text:');
      if(view && textReview!==(view.image===undefined))return Promise.resolve({error:'cancel'});
      return local('generate',{model,instructions,brief,reasoning,maxTokens,image:view?.image,
        ...(textReview?{textReview:true}:{})},signal);
    },
  };
}
