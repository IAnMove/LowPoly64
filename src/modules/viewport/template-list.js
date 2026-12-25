import './template-catalog.css';
import { emit } from '../../event-bus.js';
import { getLang, t } from '../shared/i18n.js';
import englishNames from './template-names-en.js';
import { TEMPLATE_EDITION, figureLook, figureLooks, getCategories, setFigureLook, setTemplateEdition } from './template-catalog.js';

// The template list on the left panel. The models load with the first click.

const TEMPLATE_I18N = {
  // Furniture
  chair: 'tplSilla', table: 'tplMesa', bed: 'tplCama', bookshelf: 'tplEstanteria',
  desk: 'tplEscritorio', stool: 'tplTaburete',
  // Nature
  tree: 'tplArbol', rock: 'tplRoca', bush: 'tplArbusto', mushroom: 'tplSeta', flower: 'tplFlor',
  // Architecture
  house: 'tplCasa', door: 'tplPuerta', window: 'tplVentana', stairs: 'tplEscalera',
  fence: 'tplValla', bridge: 'tplPuente',
  // Props
  crate: 'tplCaja', barrel: 'tplBarril', chest: 'tplCofre', potion: 'tplPocion',
  sword: 'tplEspada', shield: 'tplEscudo', torch: 'tplAntorcha', 'lamp-post': 'tplFarola',
  coin: 'tplMoneda', key: 'tplLlave', lever: 'tplPalanca', button: 'tplBoton',
  breakable_tablet: 'tplCajaRompible', pressure_plate: 'tplPlacaPresion',
  // Characters
  villager: 'tplAldeano', merchant: 'tplMercader', guard: 'tplGuardia',
  hero: 'tplHeroe', knight: 'tplCaballero', knight_horse: 'tplCaballeroMontado',
  archer: 'tplArquero', mage: 'tplMago', bomber: 'tplBombardero', 'old-sage': 'tplViejoSabio',
  psx_warrior: 'tplPsxWarrior',
  swordsman_cm: 'tplEspadachinCM', archer_cm: 'tplArqueroCM',
  chicken_cm: 'tplGallinaCM', car_cm: 'tplCocheCM',
  // Monsters
  slime: 'tplSlime', skeleton: 'tplEsqueleto', bat: 'tplMurcielago',
};

const CATEGORY_I18N = {
  Mobiliario: 'catMobiliario', Naturaleza: 'catNaturaleza',
  Arquitectura: 'catArquitectura', Props: 'catProps', Personajes: 'catPersonajes',
  Monstruos: 'catMonstruos',
};

const CATEGORY_LABELS = {
  Mobiliario: { en: 'Furniture', es: 'Mobiliario' },
  Naturaleza: { en: 'Nature', es: 'Naturaleza' },
  Arquitectura: { en: 'Architecture', es: 'Arquitectura' },
  Props: { en: 'Props', es: 'Props' },
  Comida: { en: 'Food', es: 'Comida' },
  Videojuegos: { en: 'Gaming', es: 'Videojuegos' },
  Efectos: { en: 'Effects', es: 'Efectos' },
  Personajes: { en: 'Characters', es: 'Personajes' },
  Monstruos: { en: 'Monsters', es: 'Monstruos' },
  PSX: { en: 'PSX', es: 'PSX' },
  N64: { en: 'N64', es: 'N64' },
};

const SUBSECTION_LABELS = {
  seating: { en: 'Seating', es: 'Asientos' },
  surfaces: { en: 'Tables and Surfaces', es: 'Mesas y Superficies' },
  storage: { en: 'Storage', es: 'Almacenaje' },
  rest: { en: 'Beds and Rest', es: 'Descanso' },
  generalFurniture: { en: 'Other Furniture', es: 'Otros Muebles' },

  modularRivers: { en: 'Modular Rivers', es: 'Rios Modulares' },
  waterLandmarks: { en: 'Waterfalls and Water', es: 'Cascadas y Agua' },
  cavesLandmarks: { en: 'Caves and Cliffs', es: 'Cuevas y Acantilados' },
  plants: { en: 'Plants and Trees', es: 'Plantas y Arboles' },
  mushrooms: { en: 'Mushrooms', es: 'Setas' },
  rocksCrystals: { en: 'Rocks and Crystals', es: 'Rocas y Cristales' },
  woodland: { en: 'Logs and Stumps', es: 'Troncos y Tocones' },
  generalNature: { en: 'Other Nature', es: 'Otra Naturaleza' },

  modularWalls: { en: 'Modular Walls', es: 'Murallas Modulares' },
  modularHouses: { en: 'Modular Houses', es: 'Casas Modulares' },
  modularRoads: { en: 'Modular Roads', es: 'Carreteras Modulares' },
  buildingParts: { en: 'Parts and Modules', es: 'Piezas y Modulos' },
  levelTraversal: { en: 'Platforms and Traversal', es: 'Plataformas y Recorrido' },
  buildings: { en: 'Buildings', es: 'Edificios' },
  towersLandmarks: { en: 'Towers and Landmarks', es: 'Torres y Referentes' },
  outdoorStructures: { en: 'Outdoor Structures', es: 'Estructuras Exteriores' },
  generalArchitecture: { en: 'Other Architecture', es: 'Otra Arquitectura' },

  pickupsRewards: { en: 'Pickups and Rewards', es: 'Pickups y Recompensas' },
  containers: { en: 'Containers and Breakables', es: 'Contenedores y Rompibles' },
  switchesTraps: { en: 'Switches and Traps', es: 'Interruptores y Trampas' },
  gearWeapons: { en: 'Gear and Weapons', es: 'Equipo y Armas' },
  worldProps: { en: 'World Props', es: 'Props de Escena' },
  vehicles: { en: 'Vehicles', es: 'Vehiculos' },
  generalProps: { en: 'Other Props', es: 'Otros Props' },

  fruit: { en: 'Fruit', es: 'Fruta' },
  bakerySweets: { en: 'Bakery and Sweets', es: 'Panaderia y Dulces' },
  savoryMeals: { en: 'Meals and Savory', es: 'Platos y Salado' },

  consoles: { en: 'Consoles', es: 'Consolas' },
  controllers: { en: 'Controllers', es: 'Mandos' },
  handhelds: { en: 'Handhelds', es: 'Portatiles' },
  mediaAccessories: { en: 'Media and Accessories', es: 'Soportes y Accesorios' },

  combatEffects: { en: 'Combat FX', es: 'FX de Combate' },
  elementalEffects: { en: 'Elemental FX', es: 'FX Elementales' },
  magicEffects: { en: 'Magic and Energy', es: 'Magia y Energia' },
  trailsBursts: { en: 'Trails and Bursts', es: 'Estelas y Rafagas' },

  heroesNpcs: { en: 'Heroes and NPCs', es: 'Heroes y NPCs' },
  animalsCompanions: { en: 'Animals and Companions', es: 'Animales y Companeros' },
  characterModels: { en: 'Character Models', es: 'Modelos CM' },
  referencesStudies: { en: 'References and Studies', es: 'Referencias y Estudios' },
  molds: { en: 'Molds and Bases', es: 'Moldes y Bases' },
  retroCast: { en: 'Retro Styled', es: 'Estilo Retro' },
  generalCharacters: { en: 'Other Characters', es: 'Otros Personajes' },

  undeadSpirits: { en: 'Undead and Spirits', es: 'No Muertos y Espiritus' },
  beastsCritters: { en: 'Beasts and Critters', es: 'Bestias y Bichos' },
  oddities: { en: 'Oddities', es: 'Rarezas' },
  generalMonsters: { en: 'Other Monsters', es: 'Otros Monstruos' },

  psxCollection: { en: 'PSX Collection', es: 'Coleccion PSX' },
  n64Collection: { en: 'N64 Collection', es: 'Coleccion N64' },
  general: { en: 'General', es: 'General' },
};

const ASSET_ROLE_LABELS = {
  playable: { short: 'PLAY', en: 'Playable', es: 'Jugable' },
  characterModel: { short: 'CM', en: 'Character Model', es: 'Modelo CM' },
  companion: { short: 'COMP', en: 'Companion', es: 'Companero' },
  reference: { short: 'REF', en: 'Reference', es: 'Referencia' },
  mold: { short: 'MOLD', en: 'Mold', es: 'Molde' },
  study: { short: 'STUDY', en: 'Study', es: 'Estudio' },
};

const SUBSECTION_ORDER = {
  Mobiliario: ['seating', 'surfaces', 'storage', 'rest', 'generalFurniture'],
  Naturaleza: ['modularRivers', 'waterLandmarks', 'cavesLandmarks', 'plants', 'mushrooms', 'rocksCrystals', 'woodland', 'generalNature'],
  Arquitectura: ['modularWalls', 'modularHouses', 'modularRoads', 'buildingParts', 'levelTraversal', 'buildings', 'towersLandmarks', 'outdoorStructures', 'generalArchitecture'],
  Props: ['pickupsRewards', 'containers', 'switchesTraps', 'gearWeapons', 'worldProps', 'vehicles', 'generalProps'],
  Comida: ['fruit', 'bakerySweets', 'savoryMeals'],
  Videojuegos: ['consoles', 'controllers', 'handhelds', 'mediaAccessories'],
  Efectos: ['combatEffects', 'elementalEffects', 'magicEffects', 'trailsBursts'],
  Personajes: ['heroesNpcs', 'animalsCompanions', 'characterModels', 'referencesStudies', 'molds', 'retroCast', 'generalCharacters'],
  Monstruos: ['undeadSpirits', 'beastsCritters', 'oddities', 'generalMonsters'],
  PSX: ['characterModels', 'referencesStudies', 'molds', 'psxCollection'],
  N64: ['characterModels', 'referencesStudies', 'molds', 'n64Collection'],
};

function localizeLabel(labels, fallback = '') {
  if (!labels) return fallback;
  const lang = getLang();
  return labels[lang] || labels.en || fallback;
}

function getCategoryLabel(category) {
  return CATEGORY_I18N[category]
    ? t(CATEGORY_I18N[category])
    : localizeLabel(CATEGORY_LABELS[category], category);
}

function getTemplateLabel(template) {
  if (TEMPLATE_I18N[template.id]) return t(TEMPLATE_I18N[template.id]);
  return getLang() === 'en' && englishNames[template.id] || template.name;
}

/** Every name of the catalogue by id, in the current language. */
export const catalogNames = () => Object.fromEntries([...getCategories().values()].flat().map((template) => [template.id, getTemplateLabel(template)]));

function getTemplateListLabel(template) {
  const label = getTemplateLabel(template);
  const roleKey = normalizeAssetRoleKey(getTemplateAssetRole(template));
  if (roleKey === 'reference') {
    return label.replace(/^(referencia|reference)\s+/i, '').trim() || label;
  }
  if (roleKey === 'study') {
    return label.replace(/^(estudio|study)\s+/i, '').trim() || label;
  }
  if (roleKey === 'mold') {
    return label.replace(/^(molde|mold)\s+/i, '').trim() || label;
  }
  return label;
}

function hasToken(id, tokens) {
  return tokens.some((token) => id.includes(token));
}

function getTemplateAssetRole(template) {
  return template?.role ?? '';
}

function normalizeAssetRoleKey(role) {
  const compact = String(role || '').trim().toLowerCase().replace(/[\s_-]+/g, '');
  if (compact === 'charactermodel') return 'characterModel';
  return compact;
}

function getSubsectionFromAssetRole(category, assetRole) {
  const roleKey = normalizeAssetRoleKey(assetRole);
  if (!roleKey) return null;

  if (roleKey === 'characterModel') return 'characterModels';
  if (roleKey === 'companion') return 'animalsCompanions';
  if (roleKey === 'reference' || roleKey === 'study') return 'referencesStudies';
  if (roleKey === 'mold') return 'molds';
  if (roleKey === 'playable') {
    if (category === 'Personajes') return 'heroesNpcs';
    if (category === 'PSX') return 'psxCollection';
    if (category === 'N64') return 'n64Collection';
  }

  return null;
}

function getTemplateSubsection(category, template) {
  const id = String(template?.id || '').toLowerCase();
  const assetRoleSubsection = getSubsectionFromAssetRole(category, getTemplateAssetRole(template));
  if (assetRoleSubsection) return assetRoleSubsection;

  switch (category) {
    case 'Mobiliario':
      if (hasToken(id, ['chair', 'bench', 'stool'])) return 'seating';
      if (hasToken(id, ['table', 'desk', 'altar'])) return 'surfaces';
      if (hasToken(id, ['bookshelf', 'cabinet'])) return 'storage';
      if (hasToken(id, ['bed'])) return 'rest';
      return 'generalFurniture';

    case 'Naturaleza':
      if (hasToken(id, ['river_segment'])) return 'modularRivers';
      if (hasToken(id, ['waterfall'])) return 'waterLandmarks';
      if (hasToken(id, ['cave_entrance', 'cliff'])) return 'cavesLandmarks';
      if (hasToken(id, ['tree', 'palm_tree', 'bush', 'flower', 'cactus'])) return 'plants';
      if (hasToken(id, ['mushroom'])) return 'mushrooms';
      if (hasToken(id, ['rock', 'crystal'])) return 'rocksCrystals';
      if (hasToken(id, ['log', 'stump'])) return 'woodland';
      return 'generalNature';

    case 'Arquitectura':
      if (hasToken(id, ['wall_kit'])) return 'modularWalls';
      if (hasToken(id, ['house_kit'])) return 'modularHouses';
      if (hasToken(id, ['road_segment'])) return 'modularRoads';
      if (hasToken(id, ['door', 'window', 'stairs', 'wall', 'fence', 'column', 'floor_tile', 'archway', 'gate', 'star_door'])) return 'buildingParts';
      if (hasToken(id, ['bridge', 'rotating_bridge', 'floating_platform', 'warp_pipe'])) return 'levelTraversal';
      if (hasToken(id, ['tower', 'guard_tower', 'wizard_tower', 'lighthouse', 'observatory', 'windmill', 'watermill'])) return 'towersLandmarks';
      if (hasToken(id, ['house', 'cottage', 'townhouse', 'shop', 'tavern', 'inn', 'library', 'warehouse', 'blacksmith', 'barn', 'chapel', 'dojo', 'gatehouse', 'manor', 'temple'])) return 'buildings';
      if (hasToken(id, ['well'])) return 'outdoorStructures';
      return 'generalArchitecture';

    case 'Props':
      if (hasToken(id, ['coin', 'red_coin', 'star_pickup', 'key', 'potion', 'treasure_pile', 'checkpoint'])) return 'pickupsRewards';
      if (hasToken(id, ['crate', 'barrel', 'chest', 'breakable_tablet', 'item_box', 'question_block'])) return 'containers';
      if (hasToken(id, ['button', 'pressure_plate', 'lever', 'crystal_switch', 'spike_trap', 'spring_pad', 'bumper'])) return 'switchesTraps';
      if (hasToken(id, ['sword', 'shield', 'bomb', 'cannon'])) return 'gearWeapons';
      if (hasToken(id, ['torch', 'lamp-post', 'signpost', 'ladder', 'campfire', 'portal'])) return 'worldProps';
      if (hasToken(id, ['car_cm'])) return 'vehicles';
      return 'generalProps';

    case 'Comida':
      if (hasToken(id, ['apple', 'banana', 'cherries', 'coconut', 'dragonfruit', 'fig', 'grapes', 'kiwi', 'lemon', 'lime', 'mango', 'orange', 'peach', 'pear', 'pineapple', 'plum', 'pomegranate', 'strawberry', 'watermelon'])) return 'fruit';
      if (hasToken(id, ['bread', 'baguette', 'croissant', 'cupcake', 'donut', 'pancake', 'pretzel', 'ice_cream', 'cheese'])) return 'bakerySweets';
      return 'savoryMeals';

    case 'Videojuegos':
      if (hasToken(id, ['console'])) return 'consoles';
      if (hasToken(id, ['controller', 'remote'])) return 'controllers';
      if (hasToken(id, ['cartridge', 'disc', 'memory_card', 'vmu'])) return 'mediaAccessories';
      if (hasToken(id, ['handheld', '3ds', 'vita', 'psp', 'nintendo_ds', 'game_boy'])) return 'handhelds';
      return 'mediaAccessories';

    case 'Efectos':
      if (hasToken(id, ['slash', 'hit_flash', 'shockwave', 'explosion', 'lightning'])) return 'combatEffects';
      if (hasToken(id, ['fire', 'ice', 'water', 'lava', 'poison', 'snow'])) return 'elementalEffects';
      if (hasToken(id, ['healing', 'magic_shield', 'energy_orb', 'teleport', 'sparkle'])) return 'magicEffects';
      return 'trailsBursts';

    case 'Personajes':
      if (id === 'knight_horse') return 'characterModels';
      if (id === 'chicken_cm') return 'animalsCompanions';
      if (id.includes('_mold')) return 'molds';
      if (id.includes('_reference') || id.includes('_study') || id.includes('voxel_test')) return 'referencesStudies';
      if (id.endsWith('_cm')) return 'characterModels';
      if (hasToken(id, ['cat', 'dog', 'mouse', 'rat', 'squirrel', 'horse'])) return 'animalsCompanions';
      if (id.startsWith('psx_') || id.startsWith('n64_')) return 'retroCast';
      if (hasToken(id, ['hero', 'knight', 'archer', 'mage', 'guard', 'merchant', 'villager', 'bomber', 'sage', 'princess', 'ranger', 'dragoon', 'revenant'])) return 'heroesNpcs';
      return 'generalCharacters';

    case 'Monstruos':
      if (hasToken(id, ['skeleton', 'ghost'])) return 'undeadSpirits';
      if (hasToken(id, ['bat', 'spiked_beetle', 'masked_critter'])) return 'beastsCritters';
      if (hasToken(id, ['slime', 'eye_turret'])) return 'oddities';
      return 'generalMonsters';

    case 'PSX':
      if (id.includes('_mold')) return 'molds';
      if (id.includes('_reference') || id.includes('_study')) return 'referencesStudies';
      if (id.endsWith('_cm')) return 'characterModels';
      return 'psxCollection';

    case 'N64':
      if (id.includes('_mold')) return 'molds';
      if (id.includes('_reference') || id.includes('_study')) return 'referencesStudies';
      if (id.endsWith('_cm')) return 'characterModels';
      return 'n64Collection';

    default:
      return 'general';
  }
}

function getAssetRoleLabel(role) {
  const roleKey = normalizeAssetRoleKey(role);
  const labels = ASSET_ROLE_LABELS[roleKey];
  if (!labels) return null;
  return {
    short: labels.short,
    title: localizeLabel(labels, labels.short),
  };
}

function sortTemplatesByLabel(templates) {
  return [...templates].sort((a, b) => getTemplateListLabel(a).localeCompare(getTemplateListLabel(b)));
}

function getSubsectionGroups(category, templates) {
  const groups = new Map();

  templates.forEach((template) => {
    const subsection = getTemplateSubsection(category, template);
    if (!groups.has(subsection)) groups.set(subsection, []);
    groups.get(subsection).push(template);
  });

  const order = SUBSECTION_ORDER[category] || [];
  return [...groups.entries()]
    .sort(([a], [b]) => {
      const indexA = order.indexOf(a);
      const indexB = order.indexOf(b);
      const safeA = indexA === -1 ? Number.MAX_SAFE_INTEGER : indexA;
      const safeB = indexB === -1 ? Number.MAX_SAFE_INTEGER : indexB;
      if (safeA !== safeB) return safeA - safeB;
      return localizeLabel(SUBSECTION_LABELS[a], a).localeCompare(localizeLabel(SUBSECTION_LABELS[b], b));
    })
    .map(([key, items]) => [key, sortTemplatesByLabel(items)]);
}

function renderEditionPicker(container, es) {
  const picker = document.getElementById('template-editions');
  if (!picker) return;
  picker.replaceChildren();
  picker.setAttribute('aria-label', es ? 'Edición del catálogo' : 'Catalog edition');
  for (const [id, label, title] of [
    ['retro', 'Retro', es ? 'Personajes con piel, cara y movimientos. Lo demás, de Taller' : 'Characters with skin, face and motion. The rest is Workshop'],
    ['workshop', es ? 'Taller' : 'Workshop', es ? 'Modelos con acabados y detalles de Taller' : 'Detailed Workshop models'],
    ['studio', es ? 'Estudio' : 'Studio', es ? 'Modelos alternativos de Estudio' : 'Alternate Studio models'],
  ]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.templateEdition = id;
    button.textContent = label;
    button.title = title;
    button.setAttribute('aria-pressed', String(id === TEMPLATE_EDITION));
    button.onclick = () => {
      if (id === TEMPLATE_EDITION) return;
      setTemplateEdition(id);
      const url = new URL(location.href);
      if (id === 'retro') url.searchParams.delete('catalog');
      else url.searchParams.set('catalog', id);
      history.replaceState(history.state, '', url);
      generateTemplateListUI(container);
      picker.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
    };
    picker.append(button);
  }
  renderLookPicker(picker, es);
}

function renderLookPicker(picker, es) {
  document.getElementById('figure-looks')?.remove();
  if (TEMPLATE_EDITION !== 'retro') return;
  const looks = document.createElement('div');
  looks.id = 'figure-looks';
  looks.setAttribute('role', 'group');
  looks.setAttribute('aria-label', es ? 'Consola de los personajes' : 'Console look of the characters');
  for (const [id, label, title] of figureLooks) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.figureLook = id;
    button.textContent = label;
    button.title = title;
    button.setAttribute('aria-pressed', String(id === figureLook()));
    button.onclick = () => {
      setFigureLook(id);
      for (const other of looks.children) other.setAttribute('aria-pressed', String(other === button));
    };
    looks.append(button);
  }
  picker.after(looks);
}

export function generateTemplateListUI(container) {
  container.innerHTML = '';
  const consoles = document.createElement('section');
  consoles.className = 'grid grid-cols-2 gap-2 mb-4';
  const es = getLang() === 'es';
  renderEditionPicker(container, es);
  for (const [id, system, title] of [
    ['n64', 'N64', es ? 'Isla Bellota' : 'Acorn Island'],
    ['ps1', 'PS1', es ? 'Andén 07' : 'Platform 07'],
  ]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'retro-button bg-zinc-900 border border-zinc-600 hover:border-[#ffcc00] min-w-0';
    button.dataset.consoleTemplate = id;
    button.innerHTML = `<img src="/console-previews/${id}.webp" alt="" loading="lazy" class="w-full">
      <span class="block py-1 text-[10px] text-[#ffcc00]">▶ ${system}</span>
      <span class="block pb-2 text-[8px] leading-4">${title}</span>`;
    button.onclick = () => window.openConsoleTemplate(id);
    consoles.append(button);
  }
  const shortcuts = document.getElementById('console-shortcuts');
  if (shortcuts) shortcuts.replaceChildren(consoles);
  else container.append(consoles);
  const categories = getCategories();

  categories.forEach((templates, category) => {
    const section = document.createElement('div');
    section.className = 'mb-3';

    const catLabel = getCategoryLabel(category);
    const header = document.createElement('button');
    header.className = 'w-full text-left text-[#ffcc00] text-xs mb-2 tracking-widest flex justify-between items-center cursor-pointer hover:text-white';
    header.innerHTML = `<span>${catLabel.toUpperCase()} <span class="text-zinc-500 text-[9px]">(${templates.length})</span></span><span class="toggle-arrow">&#9660;</span>`;

    const body = document.createElement('div');
    body.className = 'flex flex-col gap-2';

    getSubsectionGroups(category, templates).forEach(([subsectionKey, subsectionTemplates]) => {
      const subsection = document.createElement('div');
      subsection.className = 'rounded border border-zinc-800 bg-zinc-950/40 p-2';

      const subsectionHeader = document.createElement('div');
      subsectionHeader.className = 'flex items-start justify-between gap-2 text-[9px] mb-2 uppercase tracking-wide text-[#00d0ff]';
      subsectionHeader.innerHTML = `<span class="min-w-0 leading-3 whitespace-normal break-words">${localizeLabel(SUBSECTION_LABELS[subsectionKey], subsectionKey)}</span><span class="shrink-0 text-zinc-500">(${subsectionTemplates.length})</span>`;

      const list = document.createElement('div');
      list.className = 'flex flex-col gap-1';

      subsectionTemplates.forEach((tpl) => {
        const label = getTemplateListLabel(tpl);
        const fullLabel = getTemplateLabel(tpl);
        const roleLabel = getAssetRoleLabel(getTemplateAssetRole(tpl));
        const btn = document.createElement('button');
        btn.className = 'template-catalog-item retro-button bg-zinc-800 hover:bg-[#ffcc00] hover:text-black text-left text-[10px] leading-4 border border-zinc-700';
        btn.type = 'button';
        btn.dataset.templateId = tpl.id;
        btn.title = roleLabel ? `${fullLabel} - ${roleLabel.title}` : fullLabel;

        const text = document.createElement('span');
        text.className = 'min-w-0 flex-1 whitespace-normal break-words';
        text.textContent = label;

        const meta = document.createElement('span');
        meta.className = 'flex shrink-0 items-center gap-1 pt-[1px]';

        if (roleLabel) {
          const badge = document.createElement('span');
          badge.className = 'border border-[#00d0ff] px-1 text-[8px] leading-3 text-[#00d0ff]';
          badge.textContent = roleLabel.short;
          meta.appendChild(badge);
        }

        const arrow = document.createElement('span');
        arrow.className = 'text-[#ffcc00]';
        arrow.textContent = '>';
        meta.appendChild(arrow);

        const labels = document.createElement('span');
        labels.className = 'template-catalog-labels';
        labels.append(text, meta);

        const thumbnail = document.createElement('img');
        thumbnail.className = 'template-catalog-thumbnail';
        const drawn = TEMPLATE_EDITION === 'retro' && tpl.figure;
        const folder = drawn ? 'retro/' : TEMPLATE_EDITION === 'studio' ? 'studio/' : '';
        thumbnail.src = '/template-thumbnails/' + folder + encodeURIComponent(tpl.id) + '.webp';
        thumbnail.alt = '';
        thumbnail.width = 144; thumbnail.height = 112;
        thumbnail.loading = 'lazy'; thumbnail.decoding = 'async';
        thumbnail.draggable = false;
        btn.append(labels, thumbnail);
        btn.onclick = drawn
          ? async () => (await import('./figure-catalog.js')).pickFigure(btn, tpl.id, { name: label })
          : async () => {
            // The first click loads the models. The list may change meanwhile.
            const edition = TEMPLATE_EDITION;
            const { addTemplate } = await import('./templates.js');
            addTemplate(tpl.id, edition);
            emit('scene:objects-changed');
          };
        list.appendChild(btn);
      });

      subsection.appendChild(subsectionHeader);
      subsection.appendChild(list);
      body.appendChild(subsection);
    });

    header.onclick = () => {
      body.classList.toggle('hidden');
      header.querySelector('.toggle-arrow').innerHTML = body.classList.contains('hidden') ? '&#9654;' : '&#9660;';
    };

    section.appendChild(header);
    section.appendChild(body);
    container.appendChild(section);
  });
  const search = document.getElementById('template-search');
  if (!search) return;
  const fold = text => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  search.oninput = () => {
    const terms = fold(search.value.trim()).split(/\s+/);
    let matches = 0;
    for (const section of container.querySelectorAll(':scope > div')) {
      const body = section.lastElementChild;
      const category = section.firstElementChild.textContent;
      let total = 0;
      for (const sub of body.children) {
        let count = 0;
        for (const item of sub.querySelectorAll('[data-template-id]')) {
          const label = fold([item.dataset.templateId, item.title, item.textContent, category].join(' '));
          item.hidden = !terms.every(term => label.includes(term));
          if (!item.hidden) count++;
        }
        sub.hidden = !count;
        total += count;
      }
      section.hidden = !total;
      if (search.value && total && body.classList.contains('hidden')) section.firstElementChild.click();
      matches += total;
    }
    document.getElementById('template-empty').hidden = matches > 0;
  };
  if (search.value) search.oninput();
}
