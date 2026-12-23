import { finishPicker, realmPicker, shotPicker, surfaceLabels, staged, withShot, withFinish, withHorizon, withRealm } from './direct-appearance.js';
import { conversationControls, mountConversation } from './conversation-panel.js';
import { availableFolds, wantsMotion } from './direct-motion.js';
import { worldDefaults } from '../retro/realms.js';
import { footingProposal, postProposal } from './scene-footing.js';
import { joinable } from './direct-join.js';
import { joinControls, mountJoin } from './direct-join-panel.js';
import { focusPicker, mountPoint, pointControls } from './direct-focus.js';
import { state } from '../shared/state.js';
import { historyCursor, undoContent } from '../shared/undo.js';
import { sceneSettings } from '../viewport/scene-settings.js';
import { comparisonFrame } from '../viewport/scene-review.js';
import { previewForReview } from '../viewport/viewport-shot.js';
import { keyHint, resemblesSecret } from './direct-target.js';
import { reviewSource, reviewText } from './direct-review.js';

export const previewControls = `
  <section class="ai-review" hidden aria-labelledby="ai-review-title">
    <div class="ai-key-info">
      <strong id="ai-review-title">Mejorar con esta vista</strong>
      <button type="button" data-cancel-review>Cancelar</button>
    </div>
    ${pointControls}
    <p data-recipient></p>
    <label for="ai-focus">¿Qué cambiarías? <span>Opcional</span></label>
    <textarea id="ai-focus" placeholder="Dale más expresión y corrige el contacto de los pies…" rows="2" maxlength="800" autocomplete="off" spellcheck="false"></textarea>
    <label class="ai-retain" hidden><input type="checkbox" data-attach-preview> Adjuntar la captura al plano</label>
    <label class="ai-retain" hidden><input type="checkbox" data-motion-only> Solo animar una articulación</label>
    <p data-motion-note hidden>Se envían los posibles giros y la imagen. Se conserva toda la geometría.</p>
    <label class="ai-retain" hidden><input type="checkbox" checked data-keep-parts> Mantener las piezas actuales</label>
    <details>
      <summary>Ver texto y plano que se enviarán</summary>
      <pre data-review-data></pre>
    </details>
    <p data-review-note></p>
  </section>
  ${joinControls}`;

export const reviewButtons = `
  <div class="ai-support-choices" hidden></div>
  <section class="ai-revision" hidden>
    ${conversationControls}
    ${shotPicker}
    ${finishPicker}
    ${realmPicker}
    <div class="ai-ground-advice" data-footing hidden>
      <p></p><button type="button" data-place-on-floor>Apoyar en el suelo · 0 tokens</button>
    </div>
    <div class="ai-compare-views" hidden>
      <figure><img alt="Resultado anterior"><figcaption>Antes</figcaption></figure>
      <figure><img alt="Resultado mejorado"><figcaption>Después</figcaption></figure>
      <button type="button" class="ai-trial" data-compare-review aria-haspopup="dialog">Comparar en grande ↗</button>
    </div>
    <dialog class="ai-compare-dialog" aria-label="Comparar las dos versiones">
      <div class="ai-key-info">
        <strong>Antes y después</strong>
        <button type="button" data-close-compare>Cerrar</button>
      </div>
      <div class="ai-wipe">
        <img alt="Después">
        <img alt="Antes">
      </div>
      <input type="range" min="0" max="100" value="50" aria-label="Porcentaje visible de la vista anterior">
      <div class="ai-key-info"><span>Antes</span><span>Después</span></div>
    </dialog>
    <div class="ai-review-actions">
      <button type="button" data-camera-film aria-haspopup="dialog">Filmar cámara</button>
      <button type="button" data-improve>Mejorar</button>
      <button type="button" data-join hidden>Unir piezas</button>
      <button type="button" data-revert-review hidden>Volver al anterior</button>
    </div>
    <button type="button" class="ai-trial" data-replay-review hidden>Ver revisión guardada de Flash · 0 tokens</button>
    <p role="status" data-review-status></p>
  </section>
  <details class="ai-corrections" hidden>
    <summary></summary>
    <ul></ul>
  </details>`;

export function showCorrections(el, edits) {
  el.hidden=!edits.length;
  el.open=false;
  el.querySelector('summary').textContent=edits.length+(edits.length===1?' ajuste local':' ajustes locales')+' · 0 tokens';
  el.querySelector('ul').replaceChildren(...edits.map(text=>{
    const row=document.createElement('li');
    row.textContent=text;
    return row;
  }));
}

export function mountReview(el, refresh, restore, replay, connect) {
  const panel=el('.ai-review'), result=el('.ai-revision'), status=el('[data-review-status]');
  const sample=el('[data-replay-review]'), protect=el('[data-keep-parts]');
  const attach=el('[data-attach-preview]'), note=el('[data-review-note]');
  function reviewFormat() {
    // Bind approval in the key frame to THIS choice. A queued click cannot
    // authorize an image if the user was looking at the text-only button.
    const textOnly=Boolean(preview.base.source.draw && !attach.checked);
    preview.textOnly=textOnly;
    preview.id=(textOnly?'text:':'')+crypto.randomUUID();
    el('#ai-review-title').textContent=textOnly?'Mejorar con el plano':'Mejorar con esta vista';
    note.textContent=textOnly?
      'Una petición con los trazos, las medidas y tu indicación. La imagen se queda en este equipo.':
      'Una petición adicional con esta imagen, los datos de arriba y la guía. Requiere un modelo con visión.';
  }
  const motion=el('[data-motion-only]'), motionNote=el('[data-motion-note]');
  const horizon=el('[data-scenery]'),shots=el('.ai-shots');
  const conversation=mountConversation(el,switchLocal);
  const cameraButton=el('[data-camera-film]');
  cameraButton.onclick=async()=>{
    const {openCameraPanel}=await import('../viewport/camera-panel.js');
    if(!active()||!ready||result.hidden||cameraButton.hidden)return;
    openCameraPanel(last?.plan.args?.world?.art??last?.plan.design?.finish);
  };
  const angles=shots.querySelectorAll('[data-actor-shot],[data-scene-shot]');
  const worlds=el('.ai-realms'), realms=worlds.querySelectorAll('[data-realm]'), resetWorld=el('[data-restore-world]');
  const strip=el('.ai-finishes'), finishes=strip.querySelectorAll('[data-finish],[data-look]');
  const start=el('[data-improve]'), cancel=el('[data-cancel-review]'), revert=el('[data-revert-review]');
  const image=el('[data-preview]'), focus=el('#ai-focus'), data=el('[data-review-data]');
  const comparison=el('.ai-compare-views'), photos=comparison.querySelectorAll('img');
  const dialog=el('.ai-compare-dialog'), slider=dialog.querySelector('input'), large=dialog.querySelectorAll('img');
  function clearZoom() {
    if (dialog.open) dialog.close();
    large.forEach(photo=>photo.removeAttribute('src'));
  }
  slider.oninput=()=>dialog.style.setProperty('--reveal',slider.value+'%');
  el('[data-compare-review]').onclick=()=>{
    if (comparison.hidden || !active() || dialog.open || !photos[1].hasAttribute('src')) return;
    large[0].src=photos[1].src;
    large[1].src=photos[0].src;
    slider.value=50;
    slider.oninput();
    dialog.showModal();
    slider.focus();
  };
  el('[data-close-compare]').onclick=clearZoom;
  dialog.onclose=()=>{ if (!dialog.open) clearZoom(); };
  let last, previous, preview, profile, ready=false;
  const active=()=>Boolean(last && last.profile===profile && last.cursor && last.cursor===historyCursor(true));

  const join=el('[data-join]');
  const footing=el('[data-footing]'), place=el('[data-place-on-floor]');
  let proposal;
  const editor=mountJoin(el,prepared=>{
    if (active() && preview?.joining && ready) connect(prepared,preview);
  },()=>{
    close();
    refresh();
    join.focus();
  });
  const resetPoint=mountPoint(el,point=>{
    if (!preview || preview.joining) return;
    preview.point=point;
    updateText();
    refresh();
  });
  function close() {
    if (preview?.joining) editor.close();
    resetPoint();
    preview=null;
    panel.hidden=true;
    image.removeAttribute('src');
    focus.value=data.textContent='';
    focus.setCustomValidity('');
    panel.querySelector('details').open=false;
  }
  function forgetComparison() {
    clearZoom();
    previous=null;
    comparison.hidden=revert.hidden=true;
    photos.forEach(photo=>photo.removeAttribute('src'));
  }
  function updateText() {
    if (!preview || preview.joining) return;
    if (resemblesSecret(focus.value)) {
      focus.value='';
      focus.setCustomValidity(keyHint);
      focus.reportValidity();
    } else focus.setCustomValidity('');
    try {
      if (!preview.choseMode) motion.checked=Boolean(preview.branches?.length && wantsMotion(focus.value));
      preview.folds=motion.checked ? preview.branches : undefined;
      preview.keepParts=Boolean(last.plan.design && (preview.folds || protect.checked));
      motionNote.hidden=!preview.folds;
      protect.parentElement.hidden=Boolean(preview.folds) || !last.plan.design;
      preview.text=reviewText(last,focus.value,preview.point,preview.folds);
      data.textContent=preview.text;
    } catch (error) {
      preview.text='';
      data.textContent=error.message;
      focus.setCustomValidity(error.message);
      focus.reportValidity();
    }
  }

  focus.oninput=()=>{ updateText(); refresh(); };
  protect.onchange=()=>{ updateText(); refresh(); };
  attach.onchange=()=>{
    if(!preview?.base.source.draw||preview.joining)return;
    reviewFormat();updateText();refresh();
  };
  motion.onchange=()=>{
    if (preview) preview.choseMode=true;
    updateText();
    refresh();
  };
  function capture() {
    return {id:crypto.randomUUID(),image:previewForReview(),base:last,keepParts:Boolean(last.plan.design),
      camera:last.plan.design ? sceneSettings().camera : undefined};
  }
  function switchLocal(plan,appearance,edits=last?.edits) {
    if(!active())return false;
    if(!ready||preview||plan===last.plan)return true;
    status.textContent='';
    try {
      const reframe=plan.command==='design_actor'&&plan.args.shot!==last.plan.args.shot||
        plan.command==='compose_set'&&plan.args.framing!==last.plan.args.framing;
      preview={...capture(),appearance,camera:reframe?undefined:sceneSettings().camera,id:undefined};
      connect({plan,edits},preview);
    } catch (error) {
      close();
      status.textContent=error.message;
      refresh();
    }
    return true;
  }
  for(const button of angles)button.onclick=()=>{
    if(!active()||!ready||preview||shots.hidden||button.hidden||button.disabled)return;
    const shot=button.dataset.actorShot??button.dataset.sceneShot;
    switchLocal(withShot(last.plan,shot),shot);
  };
  for(const button of finishes)button.onclick=()=>{
    if(!active()||!ready||preview||button.hidden||button.getAttribute('aria-pressed')==='true')return;
    const appearance=button.dataset.finish??button.dataset.look;
    switchLocal(withFinish(last.plan,appearance),appearance);
  };
  for(const button of [...realms,resetWorld]) button.onclick=()=>{
    if(!active()||!ready||preview||worlds.hidden||button.disabled)return;
    const key=button.dataset.realm??'original';
    switchLocal(withRealm(last.plan,key,last.initial),key);
  };
  horizon.onchange=()=>{
    if(!active()||!ready||preview||worlds.hidden)return;
    switchLocal(withHorizon(last.plan,horizon.value),horizon.value);
  };
  place.onclick=()=>{
    if(!active()||!ready||preview||!proposal?.plan)return;
    const type=proposal.type??'footing';
    switchLocal(proposal.plan,type,[...last.edits,surfaceLabels[type]+' · '+proposal.ids.join(', ')]);
  };
  join.onclick=()=>{
    if (!active() || !joinable(last) || !ready || preview) return;
    status.textContent='';
    try {
      preview={...capture(),joining:true,id:undefined};
      const groups=state.userObjects.children;
      const picker=groups.length===1 ? focusPicker(state.camera,groups[0],true) : undefined;
      editor.open(last,preview.image,picker);
      refresh();
      el('.ai-join-panel').scrollIntoView({block:'start'});
    } catch (error) {
      close();
      status.textContent=error.message;
      refresh();
    }
  };
  sample.onclick=()=>{
    if (!active() || !last.trial?.review || !ready || preview) return;
    status.textContent='';
    try {
      const view=capture();
      if (last.trial.review.motion) view.folds=availableFolds(last.plan).slice(0,12);
      replay(last.trial.review,view);
    }
    catch { status.textContent='No se pudo capturar el visor 3D.'; }
  };
  start.onclick=()=>{
    if (!active() || !ready || preview) return;
    status.textContent='';
    try {
      reviewText(last,'');
      preview=capture();
      attach.parentElement.hidden=!last.source.draw;
      attach.checked=false;
      reviewFormat();
      preview.branches=joinable(last)?availableFolds(last.plan).slice(0,12):[];
      motion.parentElement.hidden=!preview.branches.length;
      motion.checked=false;
      protect.parentElement.hidden=!preview.keepParts;
      protect.checked=preview.keepParts;
      image.src=preview.image;
      const current=preview;
      // Do not enable a paid submission until the image is actually
      // visible. Ignore late decodes after closing or changing the view.
      image.decode().then(()=>{
        if (preview!==current) return;
        current.loaded=true;
        refresh();
      },()=>{
        if (preview!==current) return;
        close();
        status.textContent='No se ha podido mostrar la captura. Vuelve a abrir la revisión.';
        refresh();
      });
      const groups=state.userObjects.children;
      resetPoint(last.plan.design && groups.length===1 ? focusPicker(state.camera,groups[0]) : undefined);
      panel.hidden=false;
      updateText();
      refresh();
      if (!window.matchMedia('(pointer:coarse)').matches) focus.focus({preventScroll:true});
      panel.scrollIntoView({block:'start'});
    } catch (error) {
      close();
      status.textContent=error.name==='SecurityError'?'No se pudo leer el visor 3D.':error.message;
    }
  };
  cancel.onclick=()=>{
    close();
    refresh();
    start.focus();
  };
  revert.onclick=()=>{
    if (!active() || !previous || !ready || preview) return;
    const saved=previous;
    undoContent();
    last=saved;
    status.textContent='';
    forgetComparison();
    if (active()) restore(saved);
    refresh();
  };
  window.addEventListener('pagehide',()=>{
    close();
    forgetComparison();
    last=null;
    result.hidden=true;
  });

  return {
    close,
    get pending() { return preview; },
    current:active,
    switchLocal,
    comparisonCamera(view,plan) {
      if (!view?.camera) return;
      const frame=comparisonFrame(state.camera,view.camera,view.base.plan.bounds,plan.bounds);
      if (!frame) return view.camera;
      // This wider image is used only in the local wipe. The image the
      // user confirmed for transmission is never changed or resent.
      try { view.before=previewForReview(frame.shot); }
      catch { return view.camera; }
      return frame.pose;
    },
    get source() { return active()?last.source:null; },
    get plan() { return active()?last.plan:null; },
    update(next, mounted, available, running) {
      profile=next;
      ready=available;
      if (preview && (!mounted || !active())) close();
      result.hidden=!mounted || running || !active() || Boolean(preview);
      if (result.hidden && dialog.open) clearZoom();
      conversation(last?.plan,ready&&!result.hidden);
      cameraButton.disabled=!ready;
      cameraButton.hidden=Boolean(last?.plan.args?.dialogue);
      sample.hidden=!last?.trial?.review || Boolean(last.plan.localVariant);
      if (!sample.hidden) sample.textContent=last.trial.review.motion ?
        'Ver animación de Flash · 0 tokens' : 'Ver revisión guardada de Flash · 0 tokens';
      const scene=staged(last?.plan);
      shots.hidden=!scene;
      if(scene){
        const {args,command}=last.plan,solo=command==='design_actor';
        shots.setAttribute('aria-label',solo?'Encuadre del personaje':'Encuadre de la escena');
        for(const button of angles){
          const key=solo?button.dataset.actorShot:button.dataset.sceneShot;
          button.hidden=!key||['duo','first','second'].includes(key)&&!args.dialogue;
          button.disabled=!ready||!key||key==='cast'&&!args.actors?.length;
          button.setAttribute('aria-pressed',String(key===(solo?args.shot??'bust':args.framing??'plan')));
        }
      }
      worlds.hidden=!scene;
      if(last?.plan!==proposal?.source){
        const fix=last?.plan.command==='compose_set'&&(footingProposal(last.plan)??postProposal(last.plan));
        place.textContent=fix?.type==='posts'?'Añadir postes · 0 tokens':'Apoyar en el suelo · 0 tokens';
        proposal=fix?{source:last.plan,...fix}:{source:last?.plan};
        footing.hidden=!fix;
        footing.querySelector('p').textContent=fix?.description??'';
      }
      place.disabled=!ready||!proposal?.plan;
      if(scene){
        const {args}=last.plan;
        horizon.value=worldDefaults(args.world)?.horizon??'';
        horizon.disabled=!ready;
        for(const button of realms) {
          button.disabled=!ready;
          button.setAttribute('aria-pressed',String(args.world?.theme===button.dataset.realm));
        }
        const original=withRealm(last.plan,'original',last.initial);
        resetWorld.disabled=!ready || (original.args.light===args.light &&
          JSON.stringify(original.args.world)===JSON.stringify(args.world));
      }
      strip.hidden=!scene && !last?.plan.design;
      strip.classList.toggle('is-scene',scene);
      strip.setAttribute('aria-label',scene&&last.plan.command==='compose_set'?'Acabado de la escena':'Acabado del modelo');
      for(const button of finishes) {
        button.hidden=scene!==Boolean(button.dataset.look);
        button.disabled=!ready;
        const selected=scene ? (last.plan.args.world?.art ?? 'natural')===button.dataset.look :
          (last?.plan.design?.finish ?? 'plain')===button.dataset.finish;
        button.setAttribute('aria-pressed',String(selected));
      }
      join.hidden=!joinable(last);
      join.disabled=revert.disabled=start.disabled=sample.disabled=!ready;
    },
    success({profile,plan,brief,edits,trial},view) {
      close();
      forgetComparison();
      status.textContent='';
      if (view) {
        previous=view.base;
        revert.hidden=false;
        const drive=plan.design?.motion;
        if (drive && !view.base.plan.design?.motion && drive.kind==='hinge' &&
            JSON.stringify(plan.design.parts)===JSON.stringify(view.base.plan.design.parts)) {
          const n=1+(drive.followers?.length ?? 0);
          status.textContent='Giro de '+(drive.amount ?? 90)+'° · '+n+(n===1?' pieza':' piezas')+
            ' · '+(drive.seconds ?? 2)+' s. Pulsa «Probar movimiento» para verlo.';
        } else try {
          const after=previewForReview();
          photos[0].src=view.before ?? view.image;
          photos[1].src=after;
          comparison.hidden=false;
        } catch { status.textContent='La mejora está lista. Abre la escena para verla.'; }
      }
      const initial=view?.appearance?view.base.initial:plan.args;
      last={profile,plan,source:reviewSource(plan),brief,edits,trial,cursor:historyCursor(true),initial};
    },
  };
}
