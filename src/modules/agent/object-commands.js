import { state } from '../shared/state.js';
import { getCategories } from '../viewport/templates.js';
import { objectCapabilities, OBJECT_EXAMPLES } from '../objects/object-examples.js';
import { reviseObject } from '../objects/object-design.js';
import { compileWorkshop } from '../objects/workshop.js';
import { buildObject, disposeObject, inspectObject, renderObjectViews } from '../objects/object-preview.js';
import { AgentCommandError, makeSuccessResult } from './tool-validation.js';
import { ensureAgentId } from './agent-object-ids.js';
import { summarizeObject } from './agent-scene-query.js';

const normalize = value => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[-_]/g, ' ');

function searchTemplates({ query, limit }) {
  const search = normalize(query.trim());
  const terms = search.split(/\s+/);
  const matches = [...getCategories().values()].flat().map(({ id, name, category, pieces }) => {
    const text = normalize(id + ' ' + name + ' ' + category);
    if (!terms.every(term => text.includes(term))) return null;
    const rank = normalize(id) === search || normalize(name) === search ? 0 : text.startsWith(search) ? 1 : 2;
    return { rank, template: { id, name, category, pieces: pieces.length } };
  }).filter(Boolean).sort((a, b) => a.rank - b.rank);
  return makeSuccessResult('search_templates', {
    total: matches.length, templates: matches.slice(0, limit).map(entry => entry.template),
  });
}

export function createObjectCommandHandlers({ syncUi }) {
  // Snapshots only hold bounded JSON. No WebGL resources survive a review.
  const previews = new Map();
  function readPreview(id) {
    if (!previews.has(id)) throw new AgentCommandError('PREVIEW_NOT_FOUND', 'Preview expired, already placed or from another session. Run preview_object again.');
    return previews.get(id);
  }
  return {
    get_object_capabilities: ({ example, component }) => makeSuccessResult('get_object_capabilities', objectCapabilities(example, component)),
    search_templates: searchTemplates,
    preview_object: ({ recipe, base, remove, render }) => {
      const source = Object.hasOwn(OBJECT_EXAMPLES, base) ? OBJECT_EXAMPLES[base] : base && readPreview(base);
      const design = typeof recipe === 'string' ? compileWorkshop(recipe,source,remove) : reviseObject(source, recipe, remove);
      const group = buildObject(design);
      try {
        const previewId = 'preview_' + crypto.randomUUID();
        const result = makeSuccessResult('preview_object', {
          previewId, inScene: false, name: group.name, ...inspectObject(group),
          views: render ? renderObjectViews(group,448,448,render==='all'?['three-quarter','front','profile','back']:undefined) : [],
        });
        if (result.ok) {
          previews.set(previewId, design);
          if (previews.size > 12) previews.delete(previews.keys().next().value);
        }
        return result;
      } finally {
        disposeObject(group);
      }
    },
    commit_object: async ({ preview_id, position, finishes, ground_stride }) => {
      const generation = state.generationId;
      const { insertObjectRecipe } = await import('../viewport/json-import.js');
      if (generation !== state.generationId) throw new AgentCommandError('SCENE_BUSY', 'This generation has ended.');
      const group = insertObjectRecipe(readPreview(preview_id), position, { finishes, groundStride: ground_stride });
      previews.delete(preview_id);
      const id = ensureAgentId(group);
      const parts = group.children.map(child => ({ name: child.name, id: ensureAgentId(child) }));
      syncUi();
      return makeSuccessResult('commit_object', {
        ...summarizeObject(group, 'full'), inScene: group.parent === state.userObjects,
        parts: parts.slice(0, 100), totalParts: parts.length,
      }, { changedIds: [id] });
    },
  };
}
