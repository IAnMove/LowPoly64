import runtime from './runtime.js?raw';

const escape=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
// One file without external requests. It opens offline and by double click.
export function playablePage(data,spanish=true){
  const text=spanish?{hint:'Muévete con las flechas o WASD. Mayús corre, Espacio salta, E saluda, F ataca y C cambia de cámara.',jump:'Saltar',wave:'Saludar',attack:'Atacar',stage:'Escena jugable',pad:'Mando de movimiento',webgl:'Este navegador no tiene WebGL 2.'}:
    {hint:'Move with the arrows or WASD. Shift runs, Space jumps, E waves, F attacks and C changes camera.',jump:'Jump',wave:'Wave',attack:'Attack',stage:'Playable scene',pad:'Movement pad',webgl:'This browser has no WebGL 2.'};
  const json=JSON.stringify({...data,text}).replace(/</g,'\\u003c');
  return `<!DOCTYPE html><html lang="${spanish?'es':'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(data.title)}</title>
<style>*{box-sizing:border-box}html,body{height:100%;margin:0}body{background:#08090d;color:#e9e4d6;font:15px/1.45 system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden}
canvas{width:min(100vw,calc((100dvh - 96px)*${data.size[0]/data.size[1]}));aspect-ratio:${data.size[0]}/${data.size[1]};image-rendering:pixelated;outline:0;touch-action:none}
footer{width:min(100vw,900px);min-height:88px;padding:8px 16px;display:flex;gap:12px;align-items:center;justify-content:space-between}p{margin:0;max-width:60ch}
#pad{--x:0;--y:0;flex:none;width:76px;height:76px;border-radius:50%;background:#1d212b;touch-action:none;display:none;place-items:center}#pad::after{content:"";width:32px;height:32px;border-radius:50%;background:#e0b45a;transform:translate(calc(var(--x)*22px),calc(var(--y)*22px))}
div{display:flex;gap:6px}button{min-height:44px;padding:0 12px;border:0;background:#2a303d;color:inherit;font:inherit}@media(pointer:coarse){#pad{display:grid}p{display:none}}@media(max-width:520px){p{display:none}footer{justify-content:center}}</style></head>
<body><canvas tabindex="0" aria-label="${text.stage}"></canvas><footer><span id="pad" role="img" aria-label="${text.pad}"></span><p id="hint">${text.hint}</p><div><button data-act="jump">${text.jump}</button><button data-act="wave">${text.wave}</button><button data-act="attack">${text.attack}</button></div></footer>
<script>const DATA=${json};\n${runtime.replace(/<\/script/g,'<\\/script')}</script></body></html>`;
}
