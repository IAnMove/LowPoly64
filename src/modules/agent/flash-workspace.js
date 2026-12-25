import { challengeControls, mountChallenges } from './challenge-picker.js';
import { editorChallenges as challenges } from './benchmark.js';
import { state } from '../shared/state.js';
import { getHistoryStatus } from '../shared/undo.js';
import { on } from '../../event-bus.js';
import streetDemo from '../../data/psx/street.json';
import { briefs as retroBriefs, mountPlan, replay } from '../retro/plan-panel.js';
import { previewWorld } from '../retro/world-demo.js';
import { readPlan } from '../retro/plan-file.js';
import { objectVariants, offerObject, replayObject } from './flash-object-panel.js';
const briefs = { ...retroBriefs, object: 'Un gramófono de madera oscura, un disco negro que gira, manivela y una gran bocina de latón. Estilo juego de PS2.' };
import { assetExamples } from '../objects/game-examples.js';
import { paintTrials, portraitTrials, sceneTrials, shotTrials, surfaceLabels } from './direct-appearance.js';
import { reviewButtons, showCorrections } from './direct-improve.js';
import { directControls, directWorkspace, showDirectUsage } from './deepseek-workspace.js';
import { companionHeaders } from './companion-link.js';
import './flash-workspace.css';
import { fillExample, inEnglish, numberLocale, speakEnglish } from '../shared/english.js';

const streetPrompt = 'Una calle de Hong Kong de noche con lluvia y un deportivo plateado.';
const examples = [
  ['Faro', 'Un faro a rayas en un islote al atardecer, con rocas, mar y una casita de pescadores. Estilo Nintendo 64.'],
  ['Bosque', 'Un campamento al anochecer entre pinos, con tiendas, una hoguera, troncos y luciérnagas. Estilo PS1.'],
  ['Estación', 'Una estación de tren de montaña bajo la nieve. Un reloj, marquesina, bancos y un vagón rojo. Estilo low poly de los 90.'],
  ['Calle PSX', streetPrompt],
  ['Fantasía PS1', 'Una mensajera con capa en un viaducto de piedra. Bajo sus pies un mar de nubes, a lo lejos un palacio de cristal y un velero de tres alas. Atardecer de fantasía PS1.', 'set'],
  ['Barrio PS2', 'Una panadería de los años 90 en una ciudad industrial. Dos vecinos se giran al ver un pez de neón flotando entre los tenderetes. Madrugada lluviosa, aventura de PS2.', 'set'],
  ['Anime PS1', 'Una boticaria con capa turquesa pesa una fruta de cristal en la tienda de una estación de montaña. Está nevando. Aventura de rol de PS1, dibujo de anime.', 'set'],
  ['Tinta PS2', 'Un cocinero sirve fideos bajo una marquesina. Un banco de peces de luz cruza la avenida en plena tormenta. Ciudad portuaria de los años 90, novela gráfica a tinta de PS2.', 'set'],
];

const characterBrief='Un espíritu del bosque con orejas de hoja, ojos grandes, botas de cuero y una linterna de cobre. Estilo juego de PS1.';
const sampleBrief = text => [characterBrief,...challenges.map(c=>c.brief),...Object.values(briefs),...examples.map(([,s])=>s)]
  .some(sample=>sample===text||inEnglish(sample)===text);

const labels = {
  design_actor:'Personaje', compose_set:'Composición', review_view:'Visibilidad del plano', draft_object:'Revisión geométrica',
  add_terrain: 'Terreno', commit_object: 'Objeto', set_camera: 'Encuadre', set_lighting: 'Iluminación',
  review_scene: 'Revisión', polish_scene: 'Correcciones', capture_viewport: 'Captura del visor',
  get_scene_summary: 'Lectura de la escena', list_objects: 'Consulta de objetos', get_object: 'Inspección',
  update_object_transform: 'Transformación', update_object_appearance: 'Materiales', undo: 'Deshacer', redo: 'Rehacer',
};

function objectCount() {
  const count = state.userObjects.children.length;
  return count + (count === 1 ? ' objeto' : ' objetos');
}

// Keep the model's response as text. Strip common Markdown delimiters without
// interpreting any links or embedded HTML in a provider response.
function plainSummary(text) {
  return (text || '').replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/^[ \t]*[-*] /gm, '• ').replace(/^[ \t]*#{1,6} /gm, '').trim();
}

async function readEvents(response, receive) {
  if (!response.ok || !response.body) {
    const details = await response.json().catch(() => null);
    throw new Error(details?.error?.message || 'Reinicia el servicio local con npm run agent:dev.');
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let remainder = '';
  for (;;) {
    const {value, done} = await reader.read();
    const lines = (remainder + decoder.decode(value, {stream: !done})).split('\n');
    remainder = done ? '' : lines.pop();
    for (const line of lines) if (line.trim()) receive(JSON.parse(line));
    if (done) return;
  }
}

export function mountFlashWorkspace(host, panel, { connect, chatBusy = ()=>false, webOnly = false }) {
  let direct = webOnly;
  speakEnglish(host);
  host.innerHTML = `
    <div class="ai-modes">
      <button type="button" data-mode="direct" aria-pressed="false">Mi clave</button>
      <button type="button" data-mode="flash" aria-pressed="true">OpenCode Go</button>
      <button type="button" data-mode="chat" aria-pressed="false">Chat local</button>
    </div>
    <section class="ai-studio">
      <div class="ai-cover">
        <span class="ai-eyebrow">RETROVISOR / AI</span>
        <h2>Crea una escena</h2>
        <p>Del texto al editor 3D</p>
      </div>
      <form class="ai-form">
        <div class="ai-retro-picks" aria-label="Creación retro">
          <button type="button" data-profile="actor">Personaje</button>
          <button type="button" data-profile="object">Objeto</button>
          <button type="button" data-profile="set">Escena</button>
        </div>
        ${challengeControls}
        <textarea id="ai-brief" maxlength="4000" rows="5" spellcheck="true" placeholder="Un pueblo pesquero al amanecer, con tejados de colores, un embarcadero y una barca…"></textarea>
        <div class="ai-examples" aria-label="Ejemplos"></div>
        ${directControls}
        <div class="ai-neon-demo" data-object-demos hidden>
          <span>Comparar sin gastar cuota</span>
          <a href="?studio=ai&amp;demo=flash-quiosco&amp;detail=psx" target="_blank" rel="noopener">Quiosco ↗</a>
          <a href="?studio=ai&amp;demo=flash-luna" target="_blank" rel="noopener">LUNA ↗</a>
          <a href="?studio=ai&amp;demo=flash-gramofono" target="_blank" rel="noopener">Gramófono ↗</a>
          <a href="?studio=ai&amp;demo=flash-trolebus" target="_blank" rel="noopener">Trolebús ↗</a>
          <a href="?studio=ai&amp;demo=flash-pez" target="_blank" rel="noopener">Pez abisal ↗</a>
        </div>
        <div class="ai-neon-demo" data-scene-demos>
          <details class="ai-library">
            <summary>Ejemplos · 0 tokens</summary>
            <div class="ai-library-list">
              <strong>Dos tomas de Flash · El mismo encargo</strong>
              <a href="?studio=ai&amp;demo=flash-lisboa-1" target="_blank" rel="noopener">Lisboa · Primera toma ↗</a>
              <a href="?studio=ai&amp;demo=flash-lisboa" target="_blank" rel="noopener">Lisboa · Segunda toma ↗</a>
              <strong>Mundos · Planos de Flash</strong>
              <a href="?studio=ai&amp;demo=flash-atocha" target="_blank" rel="noopener">Atocha · El colibrí de cobre ↗</a>
              <a href="?studio=ai&amp;demo=flash-azotea" target="_blank" rel="noopener">Concierto en la azotea ↗</a>
              <a href="?studio=ai&amp;demo=flash-mapa" target="_blank" rel="noopener">Mapa estelar ↗</a>
              <a href="?studio=ai&amp;demo=flash-puerto" target="_blank" rel="noopener">Ballena del puerto ↗</a>
              <a href="?studio=ai&amp;demo=flash-cielo" target="_blank" rel="noopener">Islas flotantes ↗</a>
              <a href="?studio=ai&amp;demo=flash-lavanderia" target="_blank" rel="noopener">Lavandería 24 h ↗</a>
              <a href="?studio=ai&amp;demo=flash-plaza" target="_blank" rel="noopener">Churrería ↗</a>
              <a href="?studio=ai&amp;demo=flash-bosque" target="_blank" rel="noopener">Casas seta ↗</a>
              <a href="?studio=ai&amp;demo=flash-desierto" target="_blank" rel="noopener">Coloso ↗</a>
              <strong>Desplazamientos · Planos de Flash</strong>
              <a href="?studio=ai&amp;demo=flash-mercado" target="_blank" rel="noopener">Mercado ↗</a>
              <a href="?studio=ai&amp;demo=flash-teatro" target="_blank" rel="noopener">Teatro ↗</a>
              <a href="?studio=ai&amp;demo=flash-anden" target="_blank" rel="noopener">Andén ↗</a>
              <a href="?studio=ai&amp;demo=flash-vitrina" target="_blank" rel="noopener">Armario ↗</a>
              <strong>Vueltas completas · Planos de Flash</strong>
              <a href="?studio=ai&amp;demo=flash-alfarera" target="_blank" rel="noopener">Alfarera ↗</a>
              <a href="?studio=ai&amp;demo=flash-mecanico" target="_blank" rel="noopener">Mecánico ↗</a>
              <a href="?studio=ai&amp;demo=flash-molino" target="_blank" rel="noopener">Molino ↗</a>
              <strong>Montaje y movimiento</strong>
              <a href="?studio=ai&amp;demo=flash-reparto" target="_blank" rel="noopener">Reparto en bici ↗</a>
              <a href="?studio=ai&amp;demo=flash-cabina" target="_blank" rel="noopener">Cabina de tren ↗</a>
              <a href="?studio=ai&amp;demo=flash-cartero" target="_blank" rel="noopener">Cartero goblin ↗</a>
              <a href="?studio=ai&amp;demo=flash-cartero&amp;motion=local" target="_blank" rel="noopener">Giro del manillar · local ↗</a>
              <a href="?studio=ai&amp;demo=flash-maquinista" target="_blank" rel="noopener">Maquinista animado ↗</a>
              <a href="?studio=ai&amp;demo=flash-relojera" target="_blank" rel="noopener">Relojera ↗</a>
            </div>
            <div class="ai-library-list">
              <strong>Personajes y objetos</strong>
              <a href="?studio=ai&amp;demo=flash-actor" target="_blank" rel="noopener">Vendedor ↗</a>
              <a href="?studio=ai&amp;demo=flash-dj" target="_blank" rel="noopener">DJ ↗</a>
              <a href="?studio=ai&amp;demo=flash-slide" target="_blank" rel="noopener">Tobogán ↗</a>
              <a href="?studio=ai&amp;demo=flash-carrusel" target="_blank" rel="noopener">Carrusel ↗</a>
            </div>
            <div class="ai-library-list">
              <strong>Escenas</strong>
              <a href="?studio=ai&amp;demo=flash-faroles" target="_blank" rel="noopener">Farolillos ↗</a>
              <a href="?studio=ai&amp;demo=flash-rail" target="_blank" rel="noopener">Tren ↗</a>
              <a href="?studio=ai&amp;demo=flash-cafe" target="_blank" rel="noopener">Cafetería ↗</a>
              <a href="?studio=ai&amp;demo=flash-street" target="_blank" rel="noopener">Hong Kong · Flash ↗</a>
              <a href="?studio=ai&amp;demo=neon" target="_blank" rel="noopener">Taller ↗</a>
            </div>
          </details>
          <button type="button" data-load-plan>Abrir plano JSON</button>
          <input type="file" accept=".json,application/json" hidden data-local-plan>
        </div>
        <label for="ai-mode">Destino</label>
        <select id="ai-mode">
          <option value="new">Nueva escena</option>
          <option value="actor">Personaje PS1 / PS2 · ahorro</option>
          <option value="object">Objeto por piezas · taller</option>
          <option value="set">Escena libre PS1 / PS2 / N64</option>
          <option value="psx">Nueva escena PSX · ahorro</option>
          <option value="edit">Modificar la escena actual</option>
        </select>
        <p class="ai-preserve"></p>
        <button type="submit" class="ai-generate" disabled>Crear escena</button>
        <button type="button" class="ai-keep" hidden>Conservar lo generado</button>
        <button type="button" class="ai-stop" hidden>Parar y volver al estado anterior</button>
        <p class="ai-connection" role="status">Conectando con el editor…</p>
        <button class="ai-retry" type="button" hidden>Volver a conectar</button>
      </form>
      <div class="ai-progress" hidden>
        <div class="ai-current" role="status"></div>
        <details class="ai-usage" hidden><summary></summary><p></p></details>
        <ol class="ai-steps"></ol>
        <p class="ai-outcome"></p>
        ${reviewButtons}
        <details class="ai-remix ai-local" hidden>
          <summary>Variar la calle · 0 tokens</summary>
          <div class="ai-choices">
            <label>Barrio<select name="style"><option value="market">Mercado</option><option value="arcade">Recreativos</option><option value="hotel">Hoteles</option><option value="office">Oficinas</option><option value="garage">Talleres</option></select></label>
            <label>Luz<select name="light"><option value="night">Noche</option><option value="dusk">Atardecer</option><option value="day">Día</option></select></label>
            <label>Protagonista<select name="hero"><option value="coupe">Deportivo</option><option value="taxi">Taxi</option><option value="bus">Autobús</option><option value="none">Ninguno</option></select></label>
            <label>Tráfico<select name="traffic"><option value="busy">Denso</option><option value="light">Ligero</option><option value="empty">Sin tráfico</option></select></label>
            <label><input name="wet" type="checkbox"> Suelo mojado</label>
          </div>
          <p>Reconstruye la calle con los mismos rótulos. Puedes volver con Ctrl+Z.</p>
          <button type="button">Crear variante local</button>
          <div role="status"></div>
        </details>
        <details class="ai-local ai-plan" hidden></details>
        <details class="ai-local ai-object-plan" hidden></details>
        <button type="button" class="ai-return" hidden>Ver en Escena 3D →</button>
        <button type="button" class="ai-another" hidden>Otra idea</button>
      </div>
      <footer>Usa tu sesión y cuota de OpenCode Go. DeepSeek recibe el encargo y los datos de escena que consulta por MCP, incluidas capturas del visor.</footer>
    </section>`;
  if (panel) host.append(panel);
  const el = selector => host.querySelector(selector);
  const studio = el('.ai-studio'), form = el('form');
  const prompt = el('#ai-brief'), mode = el('#ai-mode');
  const params = new URLSearchParams(location.search);
  const picker=mountChallenges(el,(item,focus,recording)=>{
    mode.value=item.profile;
    fillExample(prompt,item.brief);
    // Restore the profile before overriding the settings for the challenge.
    update();
    keyFlow.prepareChallenge(item);
    el('#ai-scene-theme').value='';
    el('#ai-actor-mode').value=item.body??'';
    const art=el('#ai-console');
    art.value=item.art;
    art.dispatchEvent(new Event('change'));
    prompt.dispatchEvent(new Event('input'));
    if(recording)void keyFlow.playRecording(recording);
    else if(focus)prompt.focus();
  });
  el('.ai-modes').hidden = webOnly;
  if (webOnly) mode.value = 'set';
  if (params.get('provider') === 'deepseek') {
    for (const link of host.querySelectorAll('a[href^="?studio=ai"]'))
      link.href += '&provider=deepseek';
  }
  const style=params.get('style');
  if (Object.hasOwn(briefs,style)) {
    mode.value=style;
    if(params.get('libre')!=='1')fillExample(prompt,briefs[style]);
  }
  if (params.get('style') === 'psx') { mode.value = 'psx'; fillExample(prompt,streetPrompt); }
  if (params.get('studio') === 'ai' && params.has('demo')) mode.value = 'edit';
  const send = el('.ai-generate'), stop = el('.ai-stop'), retry = el('.ai-retry'), keep = el('.ai-keep');
  const progress = el('.ai-progress'), steps = el('.ai-steps'), current = el('.ai-current');
  const outcome = el('.ai-outcome'), connection = el('.ai-connection'), back = el('.ai-return');
  const usage = el('.ai-usage'), remix = el('.ai-remix');
  const streetPreview = params.get('demo') === 'flash-street';
  const choice = name => remix.querySelector('[name="'+name+'"]');
  const vary = remix.querySelector('button'), result = remix.querySelector('[role=status]');
  function showUsage(data) {
    const fmt = n => n.toLocaleString(numberLocale(), {useGrouping:'always'});
    const calls = data.tools===1 ? '1 llamada MCP' : fmt(data.tools)+' llamadas MCP';
    usage.querySelector('summary').textContent = fmt(data.total)+' tokens en total · '+calls;
    usage.querySelector('p').textContent = [
      fmt(data.input)+' de entrada',fmt(data.output)+' de salida',fmt(data.reasoning)+' de razonamiento',
      fmt(data.cacheRead)+' leídos de caché',fmt(data.cacheWrite)+' escritos en caché',
    ].join(' · ');
    usage.hidden = false;
  }
  // Start loading the street tools while the user chooses the variant.
  // The actual action below still surfaces any import failure.
  remix.ontoggle=()=>{
    if (remix.open) void import('../viewport/neon-demo.js').catch(()=>{});
  };
  function offerVariations(plan) {
    if (!plan) return;
    const {street,light='night'}=plan;
    const {style='market',traffic='busy',hero=traffic==='empty'?'none':'coupe',wet=light!=='day'}=street;
    for (const [k,v] of Object.entries({style,light,traffic,hero})) choice(k).value=v;
    choice('wet').checked=wet;
    result.textContent='';
    remix.hidden=false;
    remix.open=false;
    let seed=street.seed ?? 0;
    vary.onclick=async () => {
      if (controller || chatBusy() || state.generationId) return;
      vary.disabled=true;
      result.textContent='Construyendo la variante…';
      try {
        const {remixStreet}=await import('../viewport/neon-demo.js');
        if (controller || chatBusy() || state.generationId) {
          result.textContent='Termina la generación en curso para crear otra variante.';
          return;
        }
        seed=(seed+1)%2147483648;
        const next={...street,seed,wet:choice('wet').checked};
        for (const key of ['style','traffic','hero']) next[key]=choice(key).value;
        if (next.hero!==hero) delete next.paint;
        remixStreet({...plan,street:next,light:choice('light').value});
        current.textContent='Variante local · '+objectCount();
        outcome.textContent='';
        usage.hidden=true;
        steps.replaceChildren();
        result.textContent='Sin llamadas a Flash · Semilla '+seed;
      } catch (error) {
        result.textContent=error.message;
      } finally { vary.disabled=false; }
    };
  }
  if (streetPreview) {
    current.textContent='Hong Kong · DeepSeek Flash';
    outcome.textContent='«'+streetPrompt+'»';
    progress.hidden=back.hidden=false;
    offerVariations(streetDemo);
    remix.open=true;
    prompt.placeholder='Pide a Flash que edite la escena…';
  }
  const flash = el('[data-mode=flash]'), chat = el('[data-mode=chat]'), keyTab = el('[data-mode=direct]');
  const demo=params.get('demo');
  const objectDemo=demo && Array.from(el('[data-object-demos]').querySelectorAll('a'))
    .some((a)=>new URL(a.href).searchParams.get('demo')===demo);
  const viewNotes={
    'flash-lisboa-1':'Primera toma. Abre «Revisar encuadre» y comprueba qué parte de la revisora tapa el banco.',
    'flash-lisboa':'Segunda toma. Flash eligió vigilar a la ballena y a la revisora. Puedes repetir la medición sin gastar tokens.',
    'flash-atocha':'Flash creó el colibrí con diez piezas en un solo envío. En «Montaje» puedes comparar las alas originales con el ajuste local.',
  };
  const viewDemo=Object.hasOwn(viewNotes,demo);
  const worldDemo=viewDemo||['flash-azotea','flash-mapa','flash-puerto','flash-cielo','flash-lavanderia','flash-plaza','flash-bosque','flash-desierto'].includes(demo);
  const movement=['flash-mercado','flash-teatro','flash-anden','flash-vitrina'].includes(demo);
  const trial=worldDemo||movement||['flash-alfarera','flash-mecanico','flash-molino'].includes(demo);
  const preview=objectDemo||trial||['flash-reparto','flash-cabina','flash-cartero','flash-maquinista','flash-relojera','flash-actor','flash-rail','flash-cafe','flash-slide','flash-dj','flash-carrusel','flash-faroles'].includes(demo);
  let controller, base, unpaired, available, supportsPsx, supportsRetro, supportsObject, chosen = streetPreview||preview||Object.hasOwn(briefs,style);
  const planPanel=el('.ai-plan'), objectPanel=el('.ai-object-plan');
  let opening=false;
  const showPlan=mountPlan(planPanel,()=>opening||controller||chatBusy(),data=>{
    current.textContent='Versión local · '+data.pieces+' piezas';
    outcome.textContent='';
    steps.replaceChildren();
    usage.hidden=true;
    back.hidden=false;
  });
  const openButton=el('[data-load-plan]'),input=el('[data-local-plan]');
  const blocked=()=>controller||chatBusy()||state.generationId;
  openButton.onclick=()=>{if(!opening&&!blocked())input.click();};
  input.onchange=async()=>{
    const file=input.files[0];
    input.value='';
    if(!file||opening||blocked())return;
    opening=openButton.disabled=true;
    progress.hidden=false;
    const before=current.textContent;
    current.textContent='Leyendo plano local…';
    try{
      const plan=await readPlan(file);
      if(blocked())throw Error('Termina primero la edición activa.');
      const result=await replay(plan);
      mode.value=direct ? (plan.command==='design_actor'?'actor':'set') : 'edit';
      // Do not turn a pre-filled example into a request to edit this file.
      if(sampleBrief(prompt.value))prompt.value='';
      prompt.placeholder='Pide a Flash que edite la escena…';
      objectPanel.hidden=remix.hidden=usage.hidden=true;
      steps.replaceChildren();
      progress.dataset.state='done';
      current.textContent='Plano local · '+result.pieces+' piezas';
      outcome.textContent='Abierto sin llamar a Flash. Ctrl+Z recupera la escena anterior.';
      back.hidden=false;
      showPlan(plan,plan,false);
      if (direct) keyFlow.remember(mode.value,plan);
    }catch(error){
      current.textContent=before||'No se pudo abrir el plano';
      outcome.textContent=error.message;
    }finally{
      opening=openButton.disabled=false;
      update();
      progress.scrollIntoView({block:'nearest'});
    }
  };
  if(preview) {
    progress.hidden=false;
    current.textContent='Abriendo el plano guardado de Flash…';
    // Trial plans are editor examples only. Do not include them in the MCP tool or the live request.
    const source=objectDemo ? import('../../data/psx/object-plans.json') :
      viewDemo ? import('../../data/psx/flash-views.json') :
      worldDemo ? import('../../data/psx/flash-worlds.json') :
      movement ? import('../../data/psx/flash-motion.json') :
      trial ? import('../../data/psx/flash-trials.json') : import('../../data/psx/retro-plans.json');
    void source.then(async ({default:plans})=>{
      const blocked=()=>opening||controller||chatBusy()||state.generationId||state.userObjects.children.length;
      if (blocked()) return;
      const entry=plans[demo];
      // This is an authored local variation. Keep the model's original
      // payload and usage separate from the added steering assembly.
      const moving=demo==='flash-cartero'&&params.get('motion')==='local';
      if (objectDemo) {
        const variants=objectVariants(entry,params.get('detail')==='psx');
        await replayObject({design:variants.versions[variants.active]}, blocked);
        offerObject(objectPanel,entry,()=>controller||chatBusy(),(label,pieces)=>{
          current.textContent=label+' · '+pieces+' piezas';
        },variants);
        if (direct && entry.program && variants.active==='fitted') keyFlow.remember('object',entry,entry.prompt);
      } else {
        const plan=moving?(await import('../../data/psx/manillar-local.json')).default:
          worldDemo?previewWorld(entry.plan,params):entry.plan;
        if(blocked())return;
        const data=await replay(plan);
        current.textContent=trial?'Plano de Flash · Reproducción local · '+data.pieces+' piezas':
          moving?'Giro del manillar · Prueba local sobre el diseño de Flash':
          'DeepSeek Flash · '+data.pieces+' piezas'+(data.fitCount?' · '+data.fitCount+(data.fitCount===1?' ajuste local':' ajustes locales'):data.cargo?.length?' · Carga ajustada en local':data.interiors?' · Interior ajustado en local':'');
        showPlan(plan,worldDemo?entry.plan:plan);
        if (direct) keyFlow.remember(plan.command==='design_actor'?'actor':'set',plan,entry.prompt);
        if(worldDemo&&plan!==entry.plan)current.textContent='Plano de Flash · Variante local · '+data.pieces+' piezas';
      }
      outcome.textContent=moving?'La dirección y el agarre se han vinculado en local. Pulsa «Probar giro» o cambia el recorrido y aplica el plano.':entry.prompt;
      if(!moving)showUsage(entry.usage);
      if(trial)usage.querySelector('summary').prepend('Sesión original · ');
      if(viewDemo){
        outcome.textContent=entry.prompt+' · '+viewNotes[demo];
      }else if(worldDemo){
        outcome.textContent=entry.prompt+' · Abre «Ambiente», cambia la paleta y pulsa «Aplicar en local». No se gastan tokens.';
      }else if(trial){
        const action=movement?'Probar movimiento':'Probar giro';
        outcome.textContent=entry.prompt+' · Pulsa «'+action+'». '+
          (entry.plan.args.snap===false?'Flash eligió la colocación literal. Prueba «Ver con ajustes» en Montaje para apoyar los pies.':
            'El editor aplica los ajustes de montaje actuales sin gastar tokens.');
      }
      back.hidden=false;
      update();
    }).catch(error=>{current.textContent='No se pudo abrir la demo';outcome.textContent=error.message;});
  }
  // Keep the open scene untouched during the network call. The same validated
  // replay path as a saved plan applies a successful result as one undo step.
  let previous, elapsed, applying=false;
  const keyFlow = directWorkspace(el,{
    begin(local,target,visual,textReview) {
      if (!direct || opening || blocked() || document.body.dataset.workspace!=='ai') return;
      previous = [remix,planPanel,objectPanel,back].map(node=>node.hidden);
      for (const node of [remix,planPanel,objectPanel,back,usage]) node.hidden=true;
      controller = new AbortController();
      el('.ai-corrections').hidden=true;
      progress.hidden=false;
      steps.replaceChildren();
      outcome.textContent='';
      progress.dataset.state='running';
      current.textContent=local ? 'Comprobando el plano…' : target.label+(textReview?' está revisando los trazos…':visual?' está revisando la imagen…':' está diseñando…');
      connection.textContent=local ? 'Construcción local' : (target.device?'Petición desde tu equipo a ':'Una petición directa a ')+target.provider;
      const started=Date.now();
      if (!local) elapsed=setInterval(()=>{
        connection.textContent='Esperando a '+target.provider+' · '+Math.floor((Date.now()-started)/1000)+' s';
      },1000);
      update();
      if (local) stop.hidden=true;
      return controller;
    },
    async apply(profile, plan, job, camera) {
      job.signal.throwIfAborted();
      if (state.generationId || chatBusy()) throw Error('Termina la edición activa antes de abrir el plano.');
      applying=true;
      clearInterval(elapsed);
      connection.textContent='Plano validado en local';
      current.textContent='Montando las piezas…';
      stop.hidden=true;
      if (plan.design) {
        const options=objectVariants(plan);
        await replayObject(plan,()=>job.signal.aborted || state.generationId,camera);
        offerObject(objectPanel,plan,()=>controller||chatBusy(),null,options,keyFlow.switchLocal);
      } else {
        await replay(plan,undefined,undefined,camera);
        showPlan(plan,plan,false);
      }
      back.hidden=false;
    },
    restore({plan,edits}) {
      objectPanel.hidden=planPanel.hidden=remix.hidden=usage.hidden=true;
      if (plan.design) offerObject(objectPanel,plan,()=>controller||chatBusy(),null,null,keyFlow.switchLocal);
      else showPlan(plan,plan,false);
      showCorrections(el('.ai-corrections'),['raw','rawBare'].includes(plan.localVariant)?[]:edits);
      progress.dataset.state='done';
      current.textContent='Resultado anterior · '+objectCount();
      outcome.textContent='Has recuperado el resultado anterior sin otra petición.';
      update();
    },
    end({local, target, used, message, edits, profile, visual, textReview, trial, sample, link, appearance, choices, previousUsage}) {
      applying=false;
      clearInterval(elapsed);
      if (choices) {
        [remix.hidden,planPanel.hidden,objectPanel.hidden,back.hidden]=previous;
        progress.dataset.state='done';
        current.textContent=choices+(choices===1?' boceto disponible':' bocetos disponibles');
        outcome.textContent='Se conserva tu escena. Elige un boceto para abrirlo o desarrollar sus detalles.';
      } else if (message) {
        [remix.hidden,planPanel.hidden,objectPanel.hidden,back.hidden]=previous;
        progress.dataset.state='error';
        current.textContent=controller.signal.aborted?'Generación detenida':'Se conserva tu escena';
        outcome.textContent=(trial?.benchmark ? 'Grabación de '+trial.model+' · '+trial.round+'. ' : '')+message;
      } else {
        progress.dataset.state='done';
        const figure=profile==='actor' && !objectPanel.hidden;
        current.textContent=(textReview?'Revisión de trazos · ':visual?'Revisión visual · ':'')+(appearance?surfaceLabels[appearance]+' · 0 tokens':link?'Unión local · 0 tokens':local?'Plano local':
            used?.modelMismatch?'Respuesta del servidor local':target.label)+' · '+
          (figure?'Personaje por piezas':objectCount());
        showCorrections(el('.ai-corrections'),edits);
        outcome.textContent=(sample ? 'Ejemplo del taller · 0 tokens. Abre el programa para ver las piezas. ' :
          trial?.shotTrial ? (trial.extra?'Dos respuestas de ':'Respuesta de ')+trial.model+' · '+(trial.inputTokens+trial.outputTokens).toLocaleString(numberLocale())+
          ' tokens originales ('+trial.inputTokens+' de entrada y '+trial.outputTokens+' de salida). '+
          (trial.extra?'Pieza adicional incluida · '+(trial.extra.inputTokens+trial.extra.outputTokens)+' tokens. ':'')+
          'Reproducción local · 0 tokens. ':
          trial ? 'Respuesta guardada de '+trial.model+' · '+(trial.round?trial.round+' · ':'')+trial.outputTokens+
          ' tokens de salida originales. Reproducción local sin coste. '+(trial.focus?'Petición original «'+trial.focus+'» ':'') : '')+
          (!objectPanel.hidden && objectPanel.querySelector('[data-drawing]:not([hidden])')?
            'Geometría desde cero. Abre «Ver trazos y piezas» para revisar el dibujo y editarlo en el taller.':
            'Puedes editar el resultado o volver al estado anterior con Ctrl+Z.');
      }
      if (used?.modelMismatch) outcome.prepend('Pediste '+target.model+' y el servidor devolvió otro ID. Comprueba si es un alias antes de comparar. ');
      showDirectUsage(usage,used,target,previousUsage);
      controller=null;
      update();
      if (direct&&!choices) progress.scrollIntoView({block:'nearest'});
    },
  });

  function show(which) {
    if (controller || opening || (which !== 'chat' && chatBusy()) || (webOnly && which !== 'direct')) return;
    direct = which === 'direct';
    studio.hidden = which === 'chat';
    panel?.classList.toggle('rv-agent-hidden', !studio.hidden);
    for (const tab of [keyTab, flash, chat]) tab.setAttribute('aria-pressed', String(tab.dataset.mode === which));
    if (direct && !Object.hasOwn(briefs,mode.value)) mode.value='set';
    if (studio.hidden && !base) void connect();
    update();
  }
  keyTab.onclick = () => { chosen = true; show('direct'); };
  flash.onclick = () => { chosen = true; show('flash'); };
  chat.onclick = () => { chosen = true; show('chat'); };

  function update() {
    const running = Boolean(controller);
    const connected = Boolean(document.documentElement.dataset.editorSession);
    const count = state.userObjects?.children.length || 0;
    const fresh = mode.value !== 'edit' || direct;
    const profile = Object.hasOwn(briefs,mode.value) ? mode.value : 'set';
    el('.ai-another').hidden = !direct || running || back.hidden;
    studio.classList.toggle('is-direct',direct);
    el('.ai-cover .ai-eyebrow').textContent = direct ? 'RETROVISOR / API' : 'RETROVISOR / AI';
    el('.ai-cover p').textContent = direct ? 'Elige el modelo y construye en el editor' : 'Del texto al editor 3D';
    el('label[for=ai-mode]').hidden = mode.hidden = el('footer').hidden = direct;
    prompt.spellcheck = !direct;
    if (direct) prompt.placeholder = profile === 'actor' ? 'Un búho mecánico con ojos de reloj y una bufanda roja…' :
      profile === 'object' ? 'Un reloj de sobremesa con un sol de latón que gira…' : 'Un tren nocturno sobre un mar de nubes, estilo PS1…';
    const objectMode = mode.value==='object' || (mode.value==='edit' && !objectPanel.hidden);
    el('[data-object-demos]').hidden=!objectMode;
    el('[data-scene-demos]').hidden=objectMode || (direct && profile==='actor');
    el('.ai-examples').hidden=objectMode || (direct && profile==='actor');
    const needsUpdate = (mode.value === 'psx' && !supportsPsx) || (Object.hasOwn(retroBriefs,mode.value) && !supportsRetro)
      || (mode.value==='object' && !supportsObject);
    el('.ai-cover h2').textContent = mode.value === 'object' ? 'Crea un objeto' : mode.value === 'actor' ? 'Crea un personaje' : 'Crea una escena';
    for (const b of el('.ai-retro-picks').children) {
      b.disabled=running;
      b.setAttribute('aria-pressed',String(mode.value===b.dataset.profile));
    }
    send.hidden = running || direct;
    stop.hidden = !running || applying;
    keep.hidden = direct || !running || !state.generationId || !getHistoryStatus().canUndo || (fresh && !count);
    studio.classList.toggle('is-running', running);
    chat.disabled = keyTab.disabled = flash.disabled = running;
    stop.textContent = direct ? 'Cancelar petición' : 'Parar y volver al estado anterior';
    connection.hidden=direct && !running;
    mode.disabled = prompt.disabled = running;
    picker.update(direct && !running && !opening);
    for (const button of el('.ai-examples').children) button.disabled = running;
    send.disabled = direct || !available || !connected || needsUpdate || !prompt.value.trim() || (!fresh && !count);
    send.textContent = mode.value==='object'?'Crear objeto':mode.value==='actor'?'Crear personaje':fresh ? 'Crear escena' : 'Aplicar cambios';
    if (!running) el('.ai-preserve').textContent = mode.value==='object'
      ? 'Describe su silueta, sus materiales y qué debe moverse. Flash lo construye por piezas y puede corregir el montaje antes de insertarlo.'
      : mode.value==='actor'
      ? 'Describe a una persona, su ropa y el gesto. Después puedes cambiar la pose y el encuadre en local.'
      : mode.value==='set'
      ? 'Describe quién está ahí, qué ocurre y a qué hora. Elige PS1, PS2 o N64. Puedes cambiar el cielo, la luz y el clima en local.'
      : mode.value === 'psx'
      ? 'Describe el barrio, la luz y el vehículo en una frase. Flash diseña el plano y Retrovisor construye las piezas. Puedes deshacerlo todo.'
      : fresh
      ? (count ? 'La escena abierta se podrá recuperar con Deshacer.' : 'Flash empezará con el lienzo vacío.')
      : (count ? 'Se editará esta pestaña. Puedes deshacer toda la generación con Ctrl+Z.' : 'Primero abre una escena o elige Nueva escena.');
    if (direct && !running) el('.ai-preserve').textContent = count
      ? 'Se abrirá una escena nueva. Ctrl+Z recupera la anterior.' : '';
    retry.textContent = unpaired ? 'Vincular' : 'Volver a conectar';
    retry.hidden = direct || running || Boolean(available && connected && !needsUpdate);
    keyFlow.update({show:direct, profile, running, visible:document.body.dataset.workspace==='ai',
      available:!opening && !chatBusy() && !state.generationId});
    if (!running && !direct) {
      connection.dataset.ready = String(Boolean(available && connected && !needsUpdate));
      connection.textContent = unpaired ? 'Falta vincular este navegador con el programa local. Solo se hace una vez.'
        : !base ? 'Arranca el servicio local con npm run agent:dev.'
        : !available ? 'Necesitas OpenCode con una sesión de OpenCode Go y acceso a Flash. Reinicia el servicio si acabas de actualizar.'
        : needsUpdate ? 'Reinicia npm run agent:dev para activar este modo en el servicio local.'
        : !connected ? 'Esperando conexión con la escena…' : 'Editor conectado · OpenCode Go';
    }
  }
  for (const b of el('.ai-retro-picks').children) b.onclick=()=>{
    const key=b.dataset.profile;
    if (!prompt.value.trim() || sampleBrief(prompt.value))
      fillExample(prompt,direct&&keyFlow.isDrawing()?'':direct&&key==='actor'?characterBrief:briefs[key]);
    mode.value=key;
    update();
    prompt.focus();
  };
  for (const [title, brief, profile] of examples) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = title;
    button.onclick = () => {
      fillExample(prompt,brief);
      if (direct) mode.value = 'set';
      else if (profile) mode.value = profile;
      else if (title === 'Calle PSX') mode.value = 'psx';
      else if (mode.value === 'psx'||Object.hasOwn(briefs,mode.value)) mode.value = 'new';
      update();
      prompt.focus();
    };
    el('.ai-examples').append(button);
  }
  mode.onchange = prompt.oninput = update;
  prompt.onkeydown = event => {
    if (!direct && event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); form.requestSubmit(); }
  };
  el('.ai-another').onclick = () => {
    prompt.focus({preventScroll:true});
    prompt.select();
    form.scrollIntoView({block:'start'});
  };
  back.onclick = () => window.openSceneWorkspace();
  retry.onclick = () => void connect(true);
  stop.onclick = () => controller?.abort();
  keep.onclick = () => controller?.abort('keep');
  // Group callbacks can run before redo has restored its history cursor.
  on('scene:objects-changed', ()=>queueMicrotask(update));
  window.addEventListener('retrovisor:agent-status', update);
  window.addEventListener('retrovisor:workspace', event => {
    if (event.detail === 'ai') { update(); if (!direct && !base) void connect(); }
    else if (direct) { if (!applying) controller?.abort(); update(); }
  });

  form.onsubmit = async event => {
    event.preventDefault();
    if (direct || opening || controller || send.disabled || chatBusy()) return;
    const sessionId = document.documentElement.dataset.editorSession;
    if (!sessionId || !base) { update(); return; }
    const job = new AbortController();
    controller = job;
    let session, completed = false, responseText = '', timer, streetPlan, retroPlan, objectPlan;
    const hadPlan=!planPanel.hidden, hadObject=!objectPanel.hidden;
    objectPanel.hidden=true;
    planPanel.hidden=true;
    const hadVariations = !remix.hidden;
    progress.hidden = false;
    steps.replaceChildren();
    outcome.textContent = '';
    usage.hidden = remix.hidden = true;
    usage.open = false;
    back.hidden = true;
    progress.dataset.state = 'running';
    current.textContent = 'Iniciando DeepSeek Flash…';
    connection.textContent = 'Preparando el editor…';
    update();
    const started = Date.now();
    timer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - started) / 1000);
      connection.textContent = 'Generando · ' + Math.floor(elapsed / 60) + ':' + String(elapsed % 60).padStart(2, '0');
    }, 1000);
    try {
      const { startSceneSession } = await import('./scene-session.js');
      job.signal.throwIfAborted();
      session = startSceneSession(mode.value === 'edit' ? 'edit' : 'new');
      const response = await fetch(base + '/scene', {
        method: 'POST', signal: job.signal, headers: companionHeaders({ 'content-type': 'application/json' }),
        body: JSON.stringify({ sessionId, generationId: session.id, prompt: prompt.value.trim(), mode: mode.value }),
      });
      await readEvents(response, event => {
        if (event.type === 'error') throw new Error(event.message);
        if (event.type === 'started') current.textContent = 'Flash está preparando la composición…';
        if (event.type === 'step') {
          const line = document.createElement('li');
          const detail = event.name || (Number.isFinite(event.issues) ? event.issues + (event.issues === 1 ? ' aviso' : ' avisos') : '');
          line.textContent = (event.ok ? '✓ ' : '↻ ') + (labels[event.command] || 'Escena') + (detail ? ' · ' + detail : '');
          steps.append(line);
          steps.scrollTop = steps.scrollHeight;
          current.textContent = 'En directo · ' + objectCount();
          update();
        }
        if (event.usage) showUsage(event.usage);
        if (event.type === 'completed') {
          completed = true;
          responseText = event.message;
          streetPlan = event.streetPlan;
          retroPlan = event.retroPlan;
          objectPlan = event.objectPlan;
        }
      }).catch(error => {
        if (job.signal.reason !== 'keep') throw error;
      });
      const partial = job.signal.reason === 'keep';
      if (!partial && (!completed || job.signal.aborted)) throw new Error('Se interrumpió la conexión con Flash.');
      if (!session.finish(true)) throw new Error('Flash no dejó cambios en el editor.');
      progress.dataset.state = 'done';
      if (!partial) offerVariations(streetPlan);
      if (!partial) showPlan(retroPlan);
      if (!partial) offerObject(objectPanel, objectPlan, ()=>controller||chatBusy());
      current.textContent = (partial ? 'Resultado parcial' : objectPlan ? 'Objeto listo' : 'Escena lista') + ' · ' + objectCount();
      outcome.textContent = partial ? 'Has detenido Flash y conservado sus cambios. Puedes seguir editándolos o deshacerlos.' :
        plainSummary(responseText) || 'Puedes seguir editándola o exportarla en GLB.';
      back.hidden = false;
      mode.value = 'edit';
      prompt.value = '';
      prompt.placeholder = 'Añade detalles, cambia la iluminación o pide otro encuadre…';
    } catch (error) {
      session?.finish(false);
      remix.hidden = back.hidden = !hadVariations;
      planPanel.hidden=!hadPlan;
      objectPanel.hidden=!hadObject;
      if (hadPlan||hadObject) back.hidden=false;
      progress.dataset.state = 'error';
      current.textContent = job.signal.aborted ? 'Generación detenida' : 'No se pudo completar';
      outcome.textContent = job.signal.aborted ? 'Se ha recuperado la escena anterior.' : error.message;
    } finally {
      clearInterval(timer);
      controller = null;
      update();
      progress.scrollIntoView({ block: 'nearest' });
    }
  };
  if (direct && mode.value==='edit' && objectDemo) mode.value='object';
  else if (direct && demo==='flash-actor') mode.value='actor';
  const trialId=direct && !demo && params.get('trial');
  const realm=Object.hasOwn(sceneTrials,trialId)||Object.hasOwn(shotTrials.set,trialId);
  const recorded=realm || Object.hasOwn(shotTrials.actor,trialId) || Object.hasOwn(portraitTrials,trialId) || Object.hasOwn(paintTrials,trialId) || ['radio','lamp','owl','frog','mouse'].includes(trialId);
  if (recorded) mode.value=realm?'set':paintTrials[trialId] ?? (['radio','lamp'].includes(trialId)?'object':'actor');
  const assetId=direct && !demo && !recorded && params.get('asset');
  if (Object.hasOwn(assetExamples,assetId)) mode.value='object';
  if (webOnly) show('direct');
  else update();
  const empty=()=>!state.userObjects.children.length && !prompt.value.trim();
  if (recorded) void keyFlow.tryFlash(empty,trialId);
  else if (Object.hasOwn(assetExamples,assetId)) keyFlow.tryAsset(assetId,empty);
  else if (direct && !demo && !style && params.get('studio')==='ai' && empty() &&
    params.has('reto'))
    picker.choose(params.get('reto'));

  return {
    showChat() { chosen = true; show('chat'); },
    setStatus(url, info) {
      base = url;
      unpaired = Boolean(info?.unpaired);
      available = Boolean(info?.installed);
      supportsPsx = Boolean(info?.psx);
      supportsRetro = Boolean(info?.retro);
      supportsObject = Boolean(info?.object);
      if (!chosen && base) show(available ? 'flash' : 'chat');
      update();
    },
  };
}
