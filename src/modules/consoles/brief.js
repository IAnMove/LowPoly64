import { readCastBrief } from '../character-studio/cast/planner.js';
import { bases } from '../character-studio/cast/catalog.js';
import { consoleRecipe, consoleTemplates } from './templates.js';

// Keep console and environment out of the model's vocabulary. Explicit
// changes take priority over the free choices returned by the cast planner.
export function prepareConsoleBrief(current, brief) {
  const id = current.console;
  const text = brief
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  let variant = current.variant;
  if (id === 'n64') {
    if (/\botono\b|autumn|\bfall\b|calabaza|pumpkin/.test(text)) variant = 'autumn';
    else if (/primavera|spring/.test(text)) variant = 'spring';
  } else {
    if (/sin nieve|no snow|lluv|llov|\brain(?:y|ing)?\b/.test(text)) variant = 'rain';
    else if (/nieve|neva|snow/.test(text)) variant = 'snow';
  }
  const fixed = readCastBrief(brief);
  const explicit = bases.find((name) => new RegExp('\\b' + name + '\\b', 'i').test(brief));
  const base = explicit || fixed.base || current.cast.base || consoleTemplates[id].hero;
  const caption = brief.trim() + ' · base ' + base;
  const apply = (choices = {}) =>
    consoleRecipe(
      id,
      {
        ...(base === current.cast.base ? current.cast : {}),
        ...choices,
        ...fixed,
        base,
      },
      variant,
    );
  return { caption, apply, matched: !!explicit || Object.keys(fixed).length > 0 || variant !== current.variant };
}
