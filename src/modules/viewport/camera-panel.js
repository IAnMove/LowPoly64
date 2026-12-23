import { on, off } from '../../event-bus.js';
import { state } from '../shared/state.js';
import { getLang } from '../shared/i18n.js';
import { showToast } from '../shared/ui-helpers.js';
import { cameraMark, cameraPath, filmOptions } from './camera-path.js';
import { screenOptions } from './console-screen.js';
import { filmTarget, filmFrames, downloadVideo } from './video-frames.js';
import { videoSupported } from './video-webm.js';
import './camera-panel.css';

const tr=(a,b)=>getLang()==='es'?a:b;
const title=()=>tr('Filmar cámara','Camera movie');
const action=()=>tr('Descargar vídeo','Download video');
const play=()=>tr('Ver movimiento','Preview move');
const prompt=()=>tr('Mueve la vista hasta el final de la toma y vuelve a «Filmar cámara».',
  'Move the view to the end of the shot, then open Camera movie again.');
let mark;
const identity=()=>state.userObjects.children.map(item=>item.uuid).join(':');

function layout(){
  return `
    <header><h2 id="rv-take-title">${title()}</h2><button type="button" data-close>${tr('Cerrar','Close')} ×</button></header>
    <div class="rv-take-body">
      <div class="rv-take-preview">
        <div><canvas aria-label="${tr('Vista previa de la cámara','Camera preview')}"></canvas></div>
        <input data-position type="range" min="0" max="1000" value="0" aria-label="${tr('Instante de la toma','Scrub the shot')}">
        <footer><button type="button" data-play>${play()}</button><output data-time></output></footer>
      </div>
      <article>
        <fieldset>
          <label>${tr('Movimiento','Motion')}
            <select data-path>
              <option value="push">${tr('Acercamiento','Push in')}</option>
              <option value="arc">${tr('Arco corto','Short arc')}</option>
              <option value="orbit">${tr('Vuelta completa','Full orbit')}</option>
              ${mark?'<option value="marks">'+tr('De A a B','From A to B')+'</option>':''}
            </select>
          </label>
          <label>${tr('Formato','Format')}
            <select data-size>
              <option value="landscape">16:9 · 1280 × 720</option>
              <option value="portrait">9:16 · 720 × 1280</option>
              <option value="classic">4:3 · 960 × 720</option>
            </select>
          </label>
          <label>${tr('Pantalla del vídeo','Video display')}
            <select data-monitor>${screenOptions}</select>
          </label>
          <label>${tr('Segundos','Seconds')}
            <input data-length required type="number" min="3" max="18" value="6" step=".1">
          </label>
          <button type="button" data-mark>${mark?tr('Borrar inicio A','Clear start A'):tr('Marcar esta vista como inicio A','Set this view as start A')}</button>
          <p data-help></p>
        </fieldset>
        <button type="button" data-record disabled>${action()}</button>
        <p data-status role="status"></p>
      </article>
    </div>`;
}

export function openCameraPanel(look){
  if(document.getElementById('rv-take'))return;
  if(!state.userObjects?.children.length)return showToast(tr('Añade un objeto a la escena.','Add an object to your scene.'));
  if(state.generationId||state.animationPlaying||state.animationMode||state.transformControls?.dragging||state.renderingVideo)
    return showToast(tr('Termina la edición o detén la reproducción antes de filmar.','Finish editing or stop playback before filming.'));
  const scene=identity();
  if(mark?.scene!==scene)mark=undefined;
  const dialog=document.createElement('dialog');
  dialog.id='rv-take';
  dialog.setAttribute('aria-labelledby','rv-take-title');
  dialog.innerHTML=layout();
  document.body.append(dialog);
  const el=k=>dialog.querySelector('[data-'+k+']');
  const mode=el('path'),format=el('size'),screen=el('monitor'),length=el('length');
  const preview=el('play'),slider=el('position'),time=el('time'),markView=el('mark');
  const canvas=dialog.querySelector('canvas'),fieldset=dialog.querySelector('fieldset');
  const record=el('record'),status=el('status'),help=el('help');
  const context=canvas.getContext('2d',{alpha:false});
  const base=state.camera.clone(false),aim=state.orbitControls.target.clone();
  const here=cameraMark(base,aim);
  const output=state.stage?.consoleScreen??'native';
  screen.value=output==='native'&&['n64','psx','dreamcast'].includes(look)?look:output;
  if(mark)mode.value='marks';

  let target,path,job,frame,supported=false,ready=false;
  const stop=()=>{
    cancelAnimationFrame(frame);frame=undefined;
    preview.textContent=play();
  };
  const seconds=()=>length.validity.valid&&length.value?length.valueAsNumber:6;
  function paint(){
    if(!dialog.open||!target)return;
    const t=Number(slider.value)/1000;
    try{
      const rgba=target.read(path(t),screen.value);
      const data=new ImageData(new Uint8ClampedArray(rgba.buffer),canvas.width,canvas.height);
      context.putImageData(data,0,0);
      time.textContent=(seconds()*t).toFixed(1)+' / '+seconds()+' s';
      ready=true;
    }catch{
      stop();ready=false;
      status.textContent=tr('No se pudo dibujar la toma.','Could not render the shot.');
    }
    record.disabled=!supported||!ready||!length.checkValidity();
  }
  function setup(){
    stop();
    if(!dialog.open)return;
    const {width,height}=filmOptions(format.value,seconds());
    const w=width/2,h=height/2;
    if(!target||canvas.width!==w||canvas.height!==h){
      target?.dispose();
      canvas.width=w;canvas.height=h;
      target=filmTarget(w,h);
    }
    path=cameraPath(base,aim,width/height,mode.value,mark?.start);
    help.textContent=mark?
      tr('A es tu vista guardada. B es la que tienes al abrir esta ventana.','A is your saved view. B is the view when you open this window.'):
      tr('Para elegir dos vistas, marca el inicio, coloca la cámara al final y vuelve a abrir este panel.',
        'For a custom move, set the start, move to the end view and reopen this panel.');
    paint();
  }
  const note=()=>tr('WebM · 24 fps · Solo se mueve la cámara. Vídeo local sin sonido.',
    'WebM · 24 fps · Camera motion only. Silent video made on this device.');
  const close=()=>dialog.close();
  function cleanup(){
    job?.abort();stop();
    target?.dispose();target=undefined;
    document.removeEventListener('visibilitychange',visibility);
    off('scene:objects-changed',close);
    off('scene:lighting',close);
    dialog.remove();
  }
  function visibility(){if(document.hidden){stop();job?.abort();}}
  dialog.addEventListener('close',cleanup,{once:true});
  dialog.addEventListener('keydown',e=>e.stopPropagation());
  document.addEventListener('visibilitychange',visibility);
  on('scene:objects-changed',close);
  on('scene:lighting',close);
  el('close').onclick=close;
  slider.oninput=()=>{stop();paint();};
  length.oninput=()=>{stop();paint();};
  mode.onchange=format.onchange=screen.onchange=setup;
  markView.onclick=()=>{
    if(mark){
      mark=undefined;
      mode.querySelector('[value=marks]').remove();
      markView.textContent=tr('Marcar esta vista como inicio A','Set this view as start A');
      setup();
    }else{
      mark={start:here,scene};
      close();showToast(prompt());
    }
  };
  preview.onclick=()=>{
    if(frame!==undefined){stop();return;}
    if(!length.reportValidity())return;
    if(+slider.value>=1000)slider.value=0;
    const start=performance.now()-Number(slider.value)*seconds();
    preview.textContent=tr('Pausa','Pause');
    const tick=now=>{
      slider.value=Math.min(1000,(now-start)/seconds());
      paint();
      if(+slider.value>=1000||!ready){stop();return;}
      frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
  };
  record.onclick=async()=>{
    if(job){job.abort();return;}
    if(!ready||!supported||!length.reportValidity())return;
    stop();
    const options=filmOptions(format.value,seconds());
    job=new AbortController();
    const {signal}=job;
    fieldset.disabled=slider.disabled=preview.disabled=true;
    record.textContent=tr('Cancelar vídeo','Cancel video');
    try{
      const blob=await filmFrames(options,path,{
        screen:screen.value,signal,progress:(i,n)=>{
          status.textContent=tr('Fotograma ','Frame ')+i+' / '+n;
        },
      });
      signal.throwIfAborted();
      if(!dialog.open||identity()!==scene)return;
      downloadVideo(blob,'retrovisor-camara');
      status.textContent=tr('Vídeo preparado','Video ready')+' · '+(blob.size/1e6).toFixed(1)+' MB';
    }catch{
      status.textContent=signal.aborted?tr('Grabación cancelada.','Recording cancelled.'):
        tr('No se pudo completar el vídeo. Prueba una toma más corta.','Could not finish the video. Try a shorter shot.');
    }finally{
      job=undefined;
      fieldset.disabled=slider.disabled=preview.disabled=false;
      record.textContent=action();
    }
  };
  dialog.showModal();
  try{setup();}catch{
    close();showToast(tr('Revisa la posición de cámara y el punto de mira.','Check your camera and target.'));
    return;
  }
  videoSupported(filmOptions(format.value,seconds())).then(ok=>{
    if(!dialog.open)return;
    supported=ok;
    status.textContent=ok?note():tr('Puedes previsualizar la toma. Para grabarla usa un navegador compatible con WebCodecs y VP8.',
      'Preview is available. Recording requires a browser with WebCodecs and VP8.');
    record.disabled=!supported||!ready||!length.checkValidity();
  });
}
