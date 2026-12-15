import { bases, fields, roles, resolveCast, compactCast } from './catalog.js';

const baseRules = {
  pipa: /molin(er[oa]|o)|mill keeper|windmill/,
  vega: /tecnic[oa] de senales|signal technician|anden 0?7|platform 0?7/,
  nima: /viajer|desiert|travell?er|desert/,
  mora: /botanic|jardiner|gardener|florist/,
  tilo: /pilot|aviador|correo|postman|mensajer|courier/,
  vera: /mecanic|mechanic|ingenier|engineer/,
  basalto: /capataz|foreman|estibador|dockworker/,
  luma: /\b(mag[oa]|hechicer\w*|bruj[oa]|witch|wizard|mage)\b/,
  bruno: /mariner|capitan|sailor|captain/,
  rio: /montanis|senderis|hiker|alpinis/,
  ciro: /buz[oa]|diver|submarinis/,
  nova: /guardabosque|ranger|forestal/,
};
const rules = {
  hair: {
    bald: /calv[oa]|bald|sin pelo/,
    braids: /trenza|braid/,
    low_pony: /coleta baja|low pony/,
    ponytail: /coleta|ponytail/,
    spikes: /puntas|pincho|spik/,
    slick: /hacia atras|slick/,
    buzz: /rapad|buzz/,
    bob: /melena|bob\b/,
    short: /pelo corto|short hair/,
  },
  head: {
    broad: /mandibula ancha|wide jaw|cara ancha/,
    square: /cara cuadrada|square face/,
    round: /cara redonda|round face/,
    long: /cara alargada|long face/,
  },
  eyes: {
    sleepy: /adormilad|somnolient|sleepy/,
    narrow: /mirada seria|ojos (?:finos|estrechos)|narrow eyes/,
    wide: /ojos grandes|big eyes|wide eyes/,
  },
  mouth: {
    grin: /de oreja a oreja|dientes|grin/,
    frown: /enfad|enojad|angry|frown/,
    pout: /puchero|pout/,
    neutral: /seria|serio|serious|neutral/,
    smile: /sonri|smil/,
  },
  ears: { point: /orejas puntiagudas|point(?:y|ed) ears|elf[oa]?\b/, round: /orejas redondas|round ears/ },
  hat: {
    none: /sin (?:sombrero|gorra|gorro)|no hat/,
    acorn: /bellota|acorn/,
    headset: /auriculares|cascos de audio|head(phone|set)/,
    goggles: /gafas de (?:aviador|piloto)|goggles/,
    leaf: /hoja en (?:el |su )?(?:pelo|cabello)|leaf (?:clip|in)/,
    band: /cinta en la frente|headband/,
    witch: /sombrero (?:de )?(?:bruj|mag)|witch hat/,
    sailor: /gorra de mariner|sailor hat/,
    beanie: /gorro|beanie/,
    cap: /gorra|\bcap\b/,
  },
  glasses: {
    none: /sin (?:gafas|parche)|no glasses/,
    patch: /parche|eye ?patch/,
    round: /gafas redondas|round glasses/,
    square: /gafas cuadradas|square glasses/,
  },
  outfit: {
    petals: /petalo|petal dress/,
    flight: /aviacion|chaqueta de vuelo|flight jacket/,
    poncho: /poncho/,
    jacket: /chaqueta|cazadora|jacket/,
    overalls: /mono de trabajo|peto|overalls/,
    apron: /delantal|apron/,
    coat: /abrigo|coat\b/,
    tunic: /tunic/,
  },
  pack: {
    none: /sin (?:mochila|carga|maceta|equipaje)|no (?:backpack|pack)|without (?:a )?(?:bag|backpack)/,
    radio: /\bradio\b|transmisor|transmitter/,
    pod: /mochila de semillas|semillero|seed pod/,
    wicker: /mimbre|wicker|mochila|backpack/,
    flowers: /maceta|flower ?pot/,
    mail: /saca|correo postal|bolsa de cartas|mailbag/,
    tank: /deposito|bombona|air tank/,
    roll: /esterilla|bedroll/,
  },
  belt: {
    buckle: /sin (?:linterna|farol)|no lantern|hebilla|buckle/,
    lantern: /linterna|farol|lantern/,
    seeds: /semilla|seeds/,
    tools: /herramienta|tools|llave inglesa/,
    pouch: /bolsill|pouch/,
  },
  badge: {
    anchor: /ancla|anchor/,
    star: /estrella|star\b/,
    wheel: /rueda|wheel/,
    wings: /\balas\b|wings/,
    sun: /\bsol\b|\bsun\b/,
    leaf: /emblema de hoja|leaf badge/,
  },
  scarf: { none: /sin (?:bufanda|panuelo)|no scarf/, collar: /cuello alto|high collar/ },
  skin: {
    umber: /piel oscura|dark skin/,
    deep: /piel ebano|ebony skin/,
    copper: /piel cobriza|copper skin/,
    peach: /piel clara|fair skin/,
    olive: /piel oliva|olive skin/,
    honey: /piel miel|honey skin/,
  },
  detail: { lite: /liger[oa]|livian[oa]|pocos (?:poligonos|triangulos)|\blite\b|lightweight/ },
};
const colors = {
  navy: 'azul marino|navy',
  red: 'roj[oa]|red',
  orange: 'naranja|orange',
  brown: 'castan[oa]|marron|brown',
  yellow: 'amarill[oa]|rubio|rubia|yellow|blond[e]?',
  green: 'verde|green',
  teal: 'turquesa|teal|turquoise',
  blue: 'azul|blue',
  purple: 'violeta|morad[oa]|purple|violet',
  cream: 'crema|cream',
  white: 'blanc[oa]|white',
  black: 'negr[oa]|black',
  grey: 'gris|gr[ae]y',
  pink: 'rosa|pink',
  mint: 'menta|mint',
};
const colorWords = Object.values(colors).join('|');
const items = {
  hairColor: 'pelo|cabello|melena|coleta|trenzas?|hair|braids?|ponytail',
  jacket:
    'ropa|traje|uniforme|vestido|poncho|tunica|cazadora|chaqueta|camisa|abrigo|sombrero|outfit|clothes|jacket|coat|tunic|hat',
  scarf: 'bufanda|panuelo|scarf',
  pants: 'pantalon(?:es)?|pants|trousers',
  boots: 'botas?|zapatos?|boots?|shoes?',
};
function readColor(text, words) {
  const forward = new RegExp(
    '\\b(?:' +
      words +
      ') (?:de color |color |de rayas |cort[oa] |larg[oa] |baja |con puntas )?(' +
      colorWords +
      ')s?\\b',
  );
  const reverse = new RegExp('\\b(' + colorWords + ')s? (?:spiky |long |short |striped )?(?:' + words + ')\\b');
  const value = forward.exec(text)?.[1] || reverse.exec(text)?.[1];
  return value && Object.keys(colors).find((k) => new RegExp('^(?:' + colors[k] + ')$').test(value));
}

// Capture only what was said. Missing choices are left to the selected base
// and the model. Explicit constraints are re-applied after decoding.
export function readCastBrief(brief) {
  const text = brief
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const fixed = {};
  const name =
    brief.trim().match(/^(\p{Lu}[\p{L}-]{0,39}),/u)?.[1] ||
    brief.match(/(?:se llama|llamad[oa]|named|called)\s+([\p{L}][\p{L}-]{0,39})/iu)?.[1];
  if (name) fixed.name = name;
  const base =
    bases.find((id) => text.startsWith(id + ',') || text === id) ||
    bases.find((id) => baseRules[id].test(text)) ||
    bases.find((id) => new RegExp('\\b(?:base|como|like) ' + id + '\\b').test(text));
  if (base) fixed.base = base;
  const ps = /psx|ps1|play ?station/.test(text);
  const n64 = /n64|nintendo ?64/.test(text);
  if (ps)
    fixed.body = /robust|pesad[oa]|heavy|corpulent/.test(text)
      ? 'psx_heavy'
      : /delgad|slim|esbelt/.test(text)
        ? 'psx_slim'
        : /chibi|cabezon/.test(text)
          ? 'psx_chibi'
          : base && resolveCast({ base }).body.startsWith('psx')
            ? resolveCast({ base }).body
            : 'psx_heroic';
  else if (n64)
    fixed.body = /redondit|cuerpo redondo|round body|chubby/.test(text)
      ? 'n64_round'
      : /clasic|classic/.test(text)
        ? 'n64_classic'
        : base && resolveCast({ base }).body === 'n64_round'
          ? 'n64_round'
          : 'n64_classic';
  for (const [key, options] of Object.entries(rules)) {
    const choice = Object.keys(options).find((k) => options[k].test(text));
    if (choice) fixed[key] = choice;
  }
  for (const [key, words] of Object.entries(items)) {
    const color = readColor(text, words);
    if (color && fields[key].includes(color)) fixed[key] = color;
  }
  return fixed;
}

export function constrainCast(brief) {
  const fixed = readCastBrief(brief);
  const options = {
    base: bases,
    eyes: fields.eyes,
    mouth: fields.mouth,
    skin: fields.skin,
    jacket: fields.jacket,
    scarf: fields.scarf,
    badge: fields.badge,
  };
  const properties = {};
  for (const [key, values] of Object.entries(options)) {
    if (!fixed[key]) properties[key] = { type: 'string', enum: key === 'base' ? values : ['auto', ...values] };
  }
  // Even a completely specified brief can request a constrained answer.
  if (!Object.keys(properties).length) properties.base = { type: 'string', enum: [fixed.base] };
  const schema = { type: 'object', additionalProperties: false, required: Object.keys(properties), properties };
  const instructions = [
    'Diseña un personaje original de videojuego retro. Devuelve solo un objeto JSON. Elige una base por oficio si se pide. Elige los demás rasgos para darle personalidad. auto conserva la decisión artística de la base.',
    bases.map((k) => k + ' = ' + roles[k].join('/')).join(', '),
    'Ya resuelto: ' + JSON.stringify(fixed),
    ...Object.entries(properties).map(([k, s]) => k + ' = ' + s.enum.join(' | ')),
    'Ejemplos de criterio: para una mecánica seria usa vera y ojos narrow. Para un piloto sonriente, tilo y boca grin. Para una viajera del desierto, nima. Respeta las claves del esquema.',
  ].join('\n');
  return { schema, fixed, instructions };
}
export function finishCastPlan(raw, { fixed, schema }) {
  if (
    !raw ||
    typeof raw !== 'object' ||
    Array.isArray(raw) ||
    Object.keys(raw).some((k) => !Object.hasOwn(schema.properties, k)) ||
    schema.required.some((k) => !schema.properties[k].enum.includes(raw[k]))
  ) {
    throw Object.assign(new Error('Respuesta de reparto incompleta o desconocida.'), { code: 'INVALID_CAST' });
  }
  const plan = { ...Object.fromEntries(Object.entries(raw).filter(([, v]) => v !== 'auto')), ...fixed };
  const resolved = resolveCast(plan);
  if (resolved.jacket === resolved.pants && !fixed.pants)
    plan.pants = resolved.jacket === 'navy' ? 'black' : 'navy';
  return compactCast(plan);
}
