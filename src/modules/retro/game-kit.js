import { gameSurface } from '../shared/game-surface.js';
import { useGameMaterial } from '../shared/game-material.js';
import { surfaceShade, gameNormals } from '../viewport/game-normals.js';

// Prefer the actual skin supplied by the actor or set builder. Names are
// a fallback for small, untextured fittings such as clasps and jewellery.
function kindOf(style, name) {
  if (/^(face|skin|pinna|concha|nape)/.test(style)) return 'skin';
  if (/^(tress|fur)/.test(style)) return 'fur';
  if (/^(sash|wool|knit|canopy|canvas|damask|galloon|heraldry|cloth)/.test(style)) return 'cloth';
  if (/^(leather|paper|rubber)$/.test(style)) return style;
  if (/^(glass|panorama|pane|stained|shop-glass|rose-glass|arch-glass|ice|enamel-jewel)/.test(style)) return 'glass';
  if (/^(metal|rust|patina|brass)/.test(style)) return 'metal';
  if (/^(timber|birch|wood)/.test(style)) return 'wood';
  if (/^(concrete|porphyry|stone|tiles|facade|paving)/.test(style)) return 'stone';
  if (/broche|hebilla|joya|corona|metal|acero|oro\b|remache|cadena|pendiente|armadura|hojalata|bronce|bisagra|llave/i.test(name)) return 'metal';
  if (/cristal|vidrio|gema|zafiro/i.test(name)) return 'glass';
  if (/bota|guante|cinturón|bolso/i.test(name)) return 'leather';
  if (/cabello|pelo|mechón|flequillo|trenza/i.test(name)) return 'fur';
  if (/mano|dedo|nariz|cuello|oreja|pulgar/i.test(name)) return 'skin';
  return 'paint';
}

export function finishGameKit(groups, map) {
  const visited = new WeakSet();
  for (const group of groups) group.traverse(mesh => {
    if (!mesh.isMesh || !mesh.material?.isMeshLambertMaterial) return;
    const style = mesh.material.map?.userData.gameStyle ?? '';
    const kind = kindOf(style, mesh.parent?.name ?? mesh.name);
    const round = ['skin', 'fur', 'cloth', 'leather'].includes(kind);
    const shade = style.startsWith('face') ? 'native' : surfaceShade(mesh, round);
    if (!visited.has(mesh.geometry)) {
      gameNormals(mesh.geometry, shade);
      visited.add(mesh.geometry);
    }
    useGameMaterial(mesh, gameSurface(map.world.art, kind, shade), map.createMaterial);
  });
}
