import { kit, finishSurface } from './kit.js';
import { finishedModels } from './catalog.js';
import { furniture } from './furniture.js';
import { architecture } from './architecture.js';
import { nature } from './nature.js';
import { gaming } from './gaming.js';
import { props } from './props.js';
import { food } from './food.js';
import { effects } from './effects.js';
import { characters } from './characters.js';
import { monsters } from './monsters.js';

const detailers = {
  Mobiliario: furniture,
  Arquitectura: architecture,
  Naturaleza: nature,
  Props: props,
  Comida: food,
  Videojuegos: gaming,
  Efectos: effects,
  N64: characters,
  PSX: characters,
  Personajes: characters,
  Monstruos: monsters,
};

// Only the bundled catalog goes through this pass, after slot conversion.
// Saved scenes, imported models and user-generated recipes are never restyled.
export function finishTemplate(template) {
  const { id, category, pieces } = template;
  if (template.finish === false || !Array.isArray(pieces) || !pieces.length) return;
  if (!Object.hasOwn(finishedModels, category) || !finishedModels[category].has(id)) return;
  detailers[category](id, kit(pieces), template);
  fitMotion(template);
  for (const piece of pieces) finishSurface(piece, category);
  // Newly authored details export in their parent's CharacterModel slot.
  const slots = template._archetypeMeta?.slotMap;
  if (slots) {
    const owner = new Map(
      Object.entries(slots).flatMap(([slot, names]) => names.map((name) => [name, slot])),
    );
    for (const piece of pieces) {
      if (owner.has(piece.name)) continue;
      const slot = slots[piece.name] ? piece.name : owner.get(piece.parent) || Object.keys(slots)[0];
      if (slot) {
        slots[slot].push(piece.name);
        owner.set(piece.name, slot);
      }
    }
  }
}

// These tracks store absolute values. Preserve each key's displacement or
// scale ratio from frame zero when its resting geometry has changed.
const restTracks = {
  waterfall_cliff: ['FALL_CENTER.position', 'FALL_MAIN.scale'],
  palm_tree: ['LEAF_N.rotation', 'LEAF_S.rotation'],
  wizard_tower: ['CRYSTAL.position'],
  mouse: ['NOSE.scale'],
  rat: ['NOSE.scale'],
  red_coin: ['COIN.rotation'],
};

function fitMotion({ id, pieces, animations }) {
  if (!Object.hasOwn(restTracks, id)) return;
  for (const clip of animations || [])
    for (const { target, property, keyframes } of clip.tracks) {
      if (!restTracks[id].includes(target + '.' + property) || !keyframes.length) continue;
      const piece = pieces.find((p) => p.name === target);
      const base = keyframes[0].value;
      const rest = property === 'position' ? piece.pivot || piece.position : piece[property] || [1, 1, 1];
      for (const key of keyframes) {
        if (id === 'red_coin') key.value = [Math.PI / 2, 0, key.value[1]];
        else
          key.value = key.value.map((x, i) =>
            property === 'scale' ? (rest[i] * x) / base[i] : rest[i] + (x - base[i]),
          );
      }
    }
}
