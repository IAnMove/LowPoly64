import actor from './runtime-actor.js?raw';
import sound from './runtime-sound.js?raw';
import runtime from './runtime.js?raw';

const escape=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
// One file without external requests. It opens offline and by double click.
export function playablePage(data,spanish=true){
  const text=spanish?{hint:'Muévete con las flechas o WASD y corre con Mayús. E habla o saluda, Espacio salta, F ataca, R celebra, C cambia de cámara y M quita el sonido.',jump:'Saltar',wave:'Hablar',attack:'Atacar',cheer:'Celebrar',mute:'Sonido',talk:'Hablar con',next:'Seguir',stage:'Escena jugable',pad:'Mando de movimiento',webgl:'Este navegador no tiene WebGL 2.',lines:['¡Hola! Me llamo {name}.','Mantén Mayús para correr. Yo te espero aquí.']}:
    {hint:'Move with the arrows or WASD and run with Shift. E talks or waves, Space jumps, F attacks, R cheers, C changes camera and M mutes the sound.',jump:'Jump',wave:'Talk',attack:'Attack',cheer:'Cheer',mute:'Sound',talk:'Talk to',next:'Next',stage:'Playable scene',pad:'Movement pad',webgl:'This browser has no WebGL 2.',lines:['Hi! My name is {name}.','Hold Shift to run. I will wait here.']};
  const json=JSON.stringify({...data,text}).replace(/</g,'\\u003c'),code=[actor,sound,runtime].join('\n').replace(/<\/script/g,'<\\/script');
  return `<!DOCTYPE html><html lang="${spanish?'es':'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(data.title)}</title>
<style>*{box-sizing:border-box}[hidden]{display:none!important}html,body{height:100%;margin:0}body{background:#08090d;color:#e9e4d6;font:15px/1.45 system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden}
main{position:relative;width:min(100vw,calc((100dvh - 96px)*${data.size[0]/data.size[1]}));aspect-ratio:${data.size[0]}/${data.size[1]};container-type:inline-size}
canvas{display:block;width:100%;height:100%;image-rendering:pixelated;outline:0;touch-action:none}
#talk{position:absolute;left:4%;right:4%;bottom:5%;height:28%;padding:2.2cqw 3cqw;border:.5cqw solid #d9d2bd;border-radius:1.4cqw;background:linear-gradient(#1c2a55f2,#0b1026f2);color:#fff;text-align:left;font:600 max(14px,2.9cqw)/1.35 ui-monospace,Consolas,monospace}
#talk b{position:absolute;left:22.5cqw;top:-5.4cqw;color:#ffd97a;text-shadow:0 .3cqw 0 #000,0 0 1cqw #000;font-size:max(14px,3.1cqw)}#talk span{position:absolute;inset:2.2cqw 3cqw}#said{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}#talk i{position:absolute;right:2.4cqw;bottom:1.4cqw;font-style:normal;font-size:max(12px,2.1cqw);color:#ffd97a}
#talk::before{content:"";position:absolute;left:-.5cqw;bottom:calc(100% + .35cqw);width:22.5cqw;height:22.5cqw;border:.5cqw solid #d9d2bd;border-radius:1.4cqw;box-shadow:0 0 0 .2cqw #0b1026}
#near{position:absolute;translate:-50% -100%;padding:.2em .7em;border-radius:99px;background:#0b1026d9;color:#fff;font-size:max(12px,2.1cqw);white-space:nowrap;pointer-events:none}#near kbd{color:#ffd97a;font:inherit;font-weight:700}
footer{width:min(100vw,960px);min-height:88px;padding:8px 16px;display:flex;gap:12px;align-items:center;justify-content:space-between}#hint{margin:0;max-width:60ch}
#pad{--x:0;--y:0;flex:none;width:76px;height:76px;border-radius:50%;background:#1d212b;touch-action:none;display:none;place-items:center}#pad::after{content:"";width:32px;height:32px;border-radius:50%;background:#e0b45a;transform:translate(calc(var(--x)*22px),calc(var(--y)*22px))}
footer div{display:flex;flex:none;gap:6px}footer button{min-height:44px;padding:0 12px;border:0;background:#2a303d;color:inherit;font:inherit}footer button[data-act=talk]{background:#e0b45a;color:#14161c}#mute[aria-pressed=false]{text-decoration:line-through}
@media(pointer:coarse){#pad{display:grid}#hint{display:none}}@media(max-width:620px){#hint{display:none}footer{justify-content:center}footer div{flex:1;flex-wrap:wrap}}</style></head>
<body><main><canvas tabindex="0" aria-label="${text.stage}"></canvas><span id="near" hidden><kbd>E</kbd> ${text.talk} <span></span></span><button id="talk" hidden aria-hidden="true" tabindex="-1"><b></b><span></span><i>${text.next} ▸</i></button><output id="said"></output></main>
<footer><span id="pad" role="img" aria-label="${text.pad}"></span><p id="hint">${text.hint}</p><div><button data-act="talk" hidden>${text.wave}</button><button data-act="jump">${text.jump}</button><button data-act="attack">${text.attack}</button><button data-act="cheer">${text.cheer}</button><button id="mute" aria-pressed="true">${text.mute}</button></div></footer>
<script>const DATA=${json};\n${code}</script></body></html>`;
}
