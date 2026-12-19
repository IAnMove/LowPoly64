import { editorChallenges as challenges, benchmarkVersion } from './benchmark.js';
import { drawingVersion } from './drawing-benchmark.js';

export const challengeControls = `
  <div class="ai-brief-label">
    <label for="ai-brief">¿Qué quieres construir?</label>
    <button type="button" aria-controls="ai-challenges" aria-expanded="false" data-challenges>Retos</button>
  </div>
  <div id="ai-challenges" hidden>
    <label for="ai-challenge">Comparar modelos</label>
    <select id="ai-challenge"></select>
    <small data-challenge-mode></small>
    <p data-challenge-preview></p>
    <small data-challenge-criteria></small>
    <button type="button" data-use-challenge>Usar este reto</button>
    <small>Rellena el encargo sin enviarlo.</small>
    <div class="ai-baseline">
      <strong>Resultados guardados · 0 tokens</strong>
      <select aria-label="Intento guardado" data-challenge-attempt hidden>
        <option value="base">Primer intento</option>
        <option value="correction">Segunda vuelta · programa completo</option>
        <option value="lines">Corrección por líneas · Flash</option>
      </select>
      <div>
        <button type="button" data-baseline="a">Abrir Muse 1.5</button>
        <button type="button" data-baseline="b">Abrir Flash 4.1</button>
      </div>
      <small role="status" data-baseline-note></small>
    </div>
  </div>`;

// Only set authoring options. Never copy a key, change a provider, restore
// a scene or submit a request from a link.
export function mountChallenges(el, apply) {
  const panel=el('#ai-challenges'), toggle=el('[data-challenges]'), select=el('#ai-challenge');
  const buttons=[...panel.querySelectorAll('[data-baseline]')];
  const attempt=el('[data-challenge-attempt]'), status=el('[data-baseline-note]');
  let turn=0;
  const close=()=>{turn++;panel.hidden=true;toggle.setAttribute('aria-expanded','false');};
  for (const [label,matches] of [
    [drawingVersion.toUpperCase()+' · Desde cero',c=>c.free&&!c.pair],
    [drawingVersion.toUpperCase()+' · Cambia una cosa',c=>c.pair],
    [benchmarkVersion.toUpperCase()+' · Cuatro retos comunes',c=>!c.free&&!c.side&&!c.reserve],
    ['Retos libres · fuera de puntuación',c=>c.side&&!c.followUp],
    ['Pruebas adicionales',c=>c.reserve||c.followUp],
  ]) {
    const group=document.createElement('optgroup');
    group.label=label;
    for(const c of challenges.filter(matches)) {
      const profile={object:'Objeto',actor:'Personaje',set:'Escena'}[c.profile];
      group.append(new Option((c.free?profile+' · ':'')+c.title+' · '+(c.art==='ps2plus'?'PS2+':c.art.toUpperCase()),c.id));
    }
    select.append(group);
  }
  function updateReplays() {
    turn++;
    const choice=challenges.find(c=>c.id===select.value);
    el('.ai-baseline').hidden=Boolean(choice.free);
    el('[data-challenge-mode]').textContent=choice.free
      ? 'Desde cero · Tinta y volumen · Simple. '+choice.skill+(choice.pair?' · Compara con «'+challenges.find(c=>c.id===choice.pair).title+'».':'.')
      : 'Taller y catálogo · '+benchmarkVersion.toUpperCase();
    for(const button of buttons){
      button.disabled=false;
      button.hidden=Boolean(choice.free || choice.side && choice.side!==button.dataset.baseline) ||
        (attempt.value==='lines' && button.dataset.baseline!=='b');
    }
    attempt.hidden=!choice.reserve;
    status.textContent=choice.followUp?'Muse en alto · 16.384 tokens de límite. Fuera de la clasificación.':
      attempt.value==='lines'?'Flash corrigió seis líneas del primer intento. 29 piezas con avisos de montaje. Fuera de la clasificación.':
      choice.reserve ? (attempt.value==='base'
      ?'Los dos intentos fallaron. Abre sus respuestas para ver el error.'
      :'Muse logró el montaje. Flash dejó una pieza sin resolver.') :
      choice.id==='puerto'?'La escena de Flash requiere confirmar la cámara.':
      'Abre una copia editable. Ctrl+Z recupera la escena anterior.';
  }
  attempt.onchange=updateReplays;
  select.onchange=()=>{
    if(attempt.dataset.challenge!==select.value)attempt.value='base';
    attempt.dataset.challenge=select.value;
    updateReplays();
    const choice=challenges.find(c=>c.id===select.value);
    el('[data-challenge-preview]').textContent=choice.brief;
    el('[data-challenge-criteria]').textContent=choice.criteria.join(' · ');
  };
  toggle.onclick=()=>{
    if(!panel.hidden) return close();
    panel.hidden=false;
    toggle.setAttribute('aria-expanded','true');
    select.onchange();
    select.focus();
  };
  panel.onkeydown=event=>{
    if(event.key==='Escape') {
      event.stopPropagation();
      close();
      toggle.focus();
    }
  };
  function choose(id,focus=false,trial) {
    const challenge=challenges.find(c=>c.id===id);
    if(!challenge || toggle.disabled) return;
    select.value=id;
    close();
    apply(challenge,focus,trial);
  }
  el('[data-use-challenge]').onclick=()=>choose(select.value,true);
  for(const button of buttons)button.onclick=async()=>{
    if(toggle.disabled||panel.hidden||button.hidden||button.disabled)return;
    const job=++turn;
    const item=challenges.find(c=>c.id===select.value);
    const draft=el('#ai-brief').value;
    for(const b of buttons)b.disabled=true;
    status.textContent='Abriendo la respuesta guardada…';
    try {
      const {recording}=await import('./benchmark-replay.js');
      if(job!==turn||toggle.disabled||panel.hidden)return;
      if(draft!==el('#ai-brief').value)return updateReplays();
      const trial=recording(item,button.dataset.baseline,attempt.value);
      choose(item.id,false,trial);
    } catch {
      if(job!==turn)return;
      updateReplays();
      status.textContent='No se pudo abrir la grabación. Se conserva tu escena.';
    }
  };
  return {
    choose,
    update(enabled) {
      toggle.disabled=!enabled;
      toggle.hidden=!enabled;
      if(!enabled)close();
    },
  };
}
