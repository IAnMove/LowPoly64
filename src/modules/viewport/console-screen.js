import { classicLooks } from '../shared/game-art.js';

// This is the final video signal. It is intentionally independent of
// lighting, mesh topology, texture generation, and whether an asset has a plan.
export function readScreen(value){
  if(value==null||value==='native')return 'native';
  if(!classicLooks.includes(value))throw Error('Pantalla de consola desconocida.');
  return value;
}

export function screenBuffer(screen,aspect) {
  const mode=classicLooks.indexOf(readScreen(screen));
  if(mode<0)return null;
  const short=screen==='dreamcast'?480:240;
  const ratio=Number.isFinite(aspect)&&aspect>0?Math.max(.125,Math.min(8,aspect)):4/3;
  return {mode,width:Math.round(short*Math.max(1,ratio)),height:Math.round(short*Math.max(1,1/ratio))};
}

export const screenOptions=`
  <option value="native">Original</option>
  <option value="psx">PSX · 240</option>
  <option value="n64">N64 · 240</option>
  <option value="dreamcast">Dreamcast · 480</option>`;
