import { characterModelToPieces } from './character-model.js';
import workshopScenery from '../../data/workshop-bases.json';
import workshopCharacters from '../../data/workshop-characters.json';
import { GENERATED_CHARACTER_MOLDS } from '../../data/templates/generated-character-molds.js';
import { finishTemplate } from '../../data/templates/finishes/index.js';

const workshopBases = { ...workshopScenery, ...workshopCharacters };
const CATEGORY_ORDER = ['Mobiliario', 'Naturaleza', 'Arquitectura', 'Props', 'Comida', 'Videojuegos', 'Efectos', 'Personajes', 'PSX', 'N64', 'Monstruos'];
const CATEGORY_BY_FOLDER = {
  furniture: 'Mobiliario',
  nature: 'Naturaleza',
  architecture: 'Arquitectura',
  props: 'Props',
  food: 'Comida',
  foods: 'Comida',
  gaming: 'Videojuegos',
  videogames: 'Videojuegos',
  effects: 'Efectos',
  characters: 'Personajes',
  monsters: 'Monstruos',
};
const CATEGORY_ALIASES = {
  furniture: 'Mobiliario',
  nature: 'Naturaleza',
  architecture: 'Arquitectura',
  props: 'Props',
  food: 'Comida',
  foods: 'Comida',
  comida: 'Comida',
  gaming: 'Videojuegos',
  videojuegos: 'Videojuegos',
  videogames: 'Videojuegos',
  effects: 'Efectos',
  characters: 'Personajes',
  monsters: 'Monstruos',
  psx: 'PSX',
  n64: 'N64',
  characters_es: 'Personajes',
  mobiliario: 'Mobiliario',
  naturaleza: 'Naturaleza',
  arquitectura: 'Arquitectura',
  efectos: 'Efectos',
  personajes: 'Personajes',
  monstruos: 'Monstruos',
};
const AUTO_PROP_CATEGORIES = new Set(['Mobiliario', 'Naturaleza', 'Arquitectura', 'Props', 'Comida', 'Videojuegos', 'Efectos']);

function cloneTemplateData(value) {
  return JSON.parse(JSON.stringify(value));
}

function getFileStem(sourcePath) {
  const normalizedPath = sourcePath.replace(/\\/g, '/');
  const filename = normalizedPath.split('/').pop() || '';
  return filename.replace(/\.json$/i, '');
}

function getFolderName(sourcePath) {
  const normalizedPath = sourcePath.replace(/\\/g, '/');
  const parts = normalizedPath.split('/');
  return parts.length >= 2 ? parts[parts.length - 2].toLowerCase() : '';
}

function normalizeCategory(category, sourcePath) {
  if (typeof category === 'string' && category.trim()) {
    const key = category.trim().toLowerCase().replace(/\s+/g, '_');
    return CATEGORY_ALIASES[key] || category.trim();
  }
  return CATEGORY_BY_FOLDER[getFolderName(sourcePath)] || '';
}

function compareTemplates(a, b) {
  const categoryIndexA = CATEGORY_ORDER.indexOf(a.category);
  const categoryIndexB = CATEGORY_ORDER.indexOf(b.category);
  const safeCategoryIndexA = categoryIndexA === -1 ? Number.MAX_SAFE_INTEGER : categoryIndexA;
  const safeCategoryIndexB = categoryIndexB === -1 ? Number.MAX_SAFE_INTEGER : categoryIndexB;

  if (safeCategoryIndexA !== safeCategoryIndexB) {
    return safeCategoryIndexA - safeCategoryIndexB;
  }

  return a.id.localeCompare(b.id);
}

function normalizeTemplateDefinition(rawTemplate, sourcePath, edition) {
  if (!rawTemplate || typeof rawTemplate !== 'object' || Array.isArray(rawTemplate)) {
    console.warn(`Template file "${sourcePath}" does not export an object`);
    return null;
  }

  // The studio models were rebuilt independently. Applying a workshop finish
  // to those parts can duplicate details or target a pivot that no longer exists.
  const key = sourcePath.slice('../../data/templates/'.length);
  const alternate = Object.hasOwn(workshopBases, key);
  const base = edition === 'workshop' && alternate && rawTemplate.finish !== false
    ? workshopBases[key] : rawTemplate;
  const template = cloneTemplateData(base);
  template._templateEdition = edition;
  if (typeof template.id !== 'string' || !template.id.trim()) {
    template.id = getFileStem(sourcePath);
  }

  template.category = normalizeCategory(template.category, sourcePath);

  if (typeof template.name !== 'string' || !template.name.trim()) {
    console.warn(`Template file "${sourcePath}" is missing name`);
    return null;
  }

  if (typeof template.id !== 'string' || !template.id.trim() || typeof template.category !== 'string' || !template.category.trim()) {
    console.warn(`Template file "${sourcePath}" is missing id or category and could not be inferred`);
    return null;
  }

  // Support CharacterModel format: convert slots to pieces, preserve metadata
  if (template.archetype && Array.isArray(template.slots)) {
    try {
      const { pieces, slotMap } = characterModelToPieces(template);
      template.pieces = pieces;
      template._archetypeMeta = {
        archetype: template.archetype,
        slotMap,
        animationProfile: template.animationProfile || null,
        skeletonId: template.skeletonId || null,
        slotBindings: template.slotBindings || null,
      };
    } catch (e) {
      console.warn(`Template file "${sourcePath}" CharacterModel conversion failed:`, e);
      return null;
    }
  }

  // Common models use the same finished rig in both editions.
  if (edition === 'workshop' || !alternate) finishTemplate(template);
  if (!template._archetypeMeta && Array.isArray(template.pieces) && template.pieces.length > 0) {
    const explicitArchetype = typeof template.archetype === 'string' && template.archetype.trim()
      ? template.archetype.trim()
      : null;
    const shouldAutoProp = !explicitArchetype && AUTO_PROP_CATEGORIES.has(template.category);

    if (explicitArchetype === 'PROP' || shouldAutoProp) {
      template._archetypeMeta = {
        archetype: 'PROP',
        slotMap: {
          BODY: template.pieces.map((piece, index) => piece.name || `PIECE_${index + 1}`),
        },
        animationProfile: template.animationProfile || 'PROP_BASIC',
        skeletonId: template.skeletonId || 'PROP_SIMPLE',
      };
    }
  }

  if (!Array.isArray(template.pieces) || template.pieces.length === 0) {
    console.warn(`Template file "${sourcePath}" must include a non-empty pieces array`);
    return null;
  }

  return template;
}

const templateModules = import.meta.glob('../../data/templates/**/*.json', { eager: true });
const generatedTemplates = GENERATED_CHARACTER_MOLDS.map((template, index) => [
  `../../data/templates/generated/${template.id || `generated_${index + 1}`}.json`,
  template,
]);

const registries = new Map();

export function getTemplateRegistry(edition = TEMPLATE_EDITION) {
  // Retro shows Workshop models. Only its characters are built another way.
  if (edition === 'retro') edition = 'workshop';
  if (edition !== 'workshop' && edition !== 'studio') throw new RangeError('Unknown template edition');
  if (!registries.has(edition)) {
    const registry = [...Object.entries(templateModules), ...generatedTemplates]
      .map(([sourcePath, mod]) => normalizeTemplateDefinition(mod.default ?? mod, sourcePath, edition))
      .filter(Boolean)
      .sort(compareTemplates);
    registries.set(edition, registry);
  }
  return registries.get(edition);
}

// ES module live bindings keep insertions, the agent and batch export in sync.
// Existing instances already own their meshes and animation clips.
const asked = new URLSearchParams(globalThis.location?.search).get('catalog');
export let TEMPLATE_EDITION = ['studio', 'workshop'].includes(asked) ? asked : 'retro';
export let TEMPLATE_REGISTRY = getTemplateRegistry(TEMPLATE_EDITION);

export function setTemplateEdition(edition) {
  TEMPLATE_REGISTRY = getTemplateRegistry(edition);
  TEMPLATE_EDITION = edition;
}
