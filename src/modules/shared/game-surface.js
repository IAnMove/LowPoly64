import { isGameArt } from './game-art.js';

// [roughness factor, metalness factor, normal strength]. A small, closed
// palette, shared by the workshop compiler, the character kit and glTF.
// Base colors and the model's own decals stay independent of these values.
const finishes = {
  plain:   [.82, 0, 0],
  metal:   [.51, .78, .48],
  rubber:  [.89, 0, .52],
  glass:   [.145, .24, 0],
  leather: [.72, 0, .56],
  stone:   [.94, 0, .88],
  cloth:   [.98, 0, .38],
  paint:   [.54, .09, .27],
  wood:    [.76, 0, .56],
  paper:   [.94, 0, .16],
  fur:     [.89, 0, .29],
  skin:    [.74, 0, .095],
  eye:     [.23, 0, 0],
  leaf:    [.71, 0, .34],
  light:   [.27, .04, 0],
};

export function gameSurface(look, kind, shade = 'native', decorated = false) {
  if (!isGameArt(look) || typeof kind !== 'string' || !Object.hasOwn(finishes, kind)) return;
  if (!['native', 'soft', 'hard'].includes(shade)) return;
  const [rough, metal, strength] = finishes[kind];
  const physical = look === 'ps3';
  const roughness = physical ? rough : Math.min(.98, .36 + rough * .69);
  const metalness = physical ? metal : metal * .27;
  const normalScale = physical ? (decorated && strength ? Math.max(.54, strength) : strength) : 0;
  const emission = kind === 'light' ? (physical ? .71 : .46) : 0;
  return { look, kind, shade, roughness, metalness, normalScale, emission, ...(decorated ? {decorated:true} : {}) };
}

export function gameDescription({ look, kind, shade, decorated }) {
  return { look, kind, shade, ...(decorated ? {decorated:true} : {}) };
}
