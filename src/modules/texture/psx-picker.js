import { getLang, onLangChange } from '../shared/i18n.js';
import { state } from '../shared/state.js';
import { getEditableMeshes } from '../shared/ui-helpers.js';
import { ensureAgentId } from '../agent/agent-object-ids.js';
import { executeAgentCommand } from '../agent/agent-command-api.js';
import { validTexture } from '../agent/scene-schema.js';
import { paintPsxPanel } from './psx-paint.js';

const presets = [
  ['facade','Fachada','Facade','#816c84'], ['tower','Torre','Tower','#586280'],
  ['shop','Escaparate','Shop','#ed9743'], ['road','Asfalto mojado','Wet road','#55465a'],
  ['neon','Neón','Neon','#ff2277','HOTEL'], ['svg','Símbolo SVG','SVG symbol','#1473bc','M16 1L20 11L31 12L23 20L25 31L16 25L7 31L9 20L1 12L12 11Z'],
  ['glass','Cristal','Glass','#365580'], ['metal','Metal','Metal','#777a92'],
  ['wood','Madera','Wood','#975b37'], ['concrete','Hormigón','Concrete','#82808b'],
  ['tile','Baldosas','Tiles','#79717a'], ['brick','Ladrillo','Brick','#a45037'],
  ['none','Quitar textura','Remove texture','#ffffff'],
];
let mounted = false;
export function openPsxPicker() {
  const panel=document.getElementById('psx-textures');
  const select=panel.querySelector('#psx-pattern'), tint=panel.querySelector('#psx-tint');
  const mark=panel.querySelector('#psx-mark'), sample=panel.querySelector('#psx-sample');
  const apply=panel.querySelector('#psx-apply'), status=panel.querySelector('#psx-message');
  const label=(es,en)=>getLang()==='es'?es:en;
  const style=()=>select.value+(mark.hidden?'':':'+mark.value.trim());
  function render() {
    const n=getEditableMeshes(state.selectedMesh).length;
    const valid=validTexture(style());
    const clear=select.value==='none';
    apply.disabled=!valid || !n;
    apply.textContent=label('Aplicar a '+n+(n===1?' pieza':' piezas'),'Apply to '+n+(n===1?' part':' parts'));
    tint.hidden=sample.hidden=clear;
    status.textContent=valid ? (select.value==='svg'?label('Trazado relleno en 32 × 32','Filled path on a 32 × 32 grid'):'')
      : label('Revisa el texto o el trazado.','Check the label or path.');
    const ctx=sample.getContext('2d');
    ctx.clearRect(0,0,128,64);
    if (!valid || clear) return;
    const w=select.value==='svg'?64:128;
    ctx.drawImage(paintPsxPanel(style(),tint.value,w,64,12,10),64-w/2,0);
  }
  function change() {
    const [, , ,color,text]=presets[select.selectedIndex];
    tint.value=color;
    mark.value=text || '';
    mark.hidden=!text;
    mark.maxLength=select.value==='svg'?160:16;
    mark.setAttribute('aria-label',select.value==='svg'?label('Trazado SVG','SVG path'):label('Rótulo','Sign text'));
    render();
  }
  if (!mounted) {
    mounted=true;
    function translate() {
      const current=select.value;
      select.replaceChildren(...presets.map(([kind,es,en])=>new Option(label(es,en),kind)));
      select.value=current || presets[0][0];
      select.setAttribute('aria-label',label('Textura PSX','PSX texture'));
      tint.setAttribute('aria-label',label('Tinte PSX','PSX tint'));
      render();
    }
    translate();
    onLangChange(translate);
    select.onchange=change;
    tint.oninput=mark.oninput=render;
    apply.onclick=async()=>{
      const selected=state.selectedMesh;
      if (!selected || state.generationId) return;
      const target=selected.isMesh && selected.parent?.userData.isPivot ? selected.parent : selected;
      const data={id:ensureAgentId(target),texture:style()};
      if (select.value!=='none') data.color=tint.value;
      const result=await executeAgentCommand('update_object_appearance',data);
      status.textContent=result.ok ? label('Aplicado · Ctrl+Z para deshacer','Applied · Ctrl+Z to undo') : result.error.message;
    };
    panel.addEventListener('psx-selection',render);
    change();
  }
  render();
}
