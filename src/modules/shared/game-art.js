// The art pass is independent of the recipe vocabulary and scene rig.
// Both new looks use the full-size PS2 rig. No new actor data is required.
export const gameLooks = ['ps2plus', 'ps3'];
export const isGameArt = (look) => gameLooks.includes(look);
export const isPainted = (look) => look === 'ps2' || isGameArt(look);
export const classicLooks = ['psx', 'n64', 'dreamcast'];
export const consoleEra = (look) => look === 'psx' ? 'ps1'
  : look === 'n64' ? 'n64' : look === 'dreamcast' ? 'ps2'
  : isPainted(look) ? 'ps2' : undefined;
