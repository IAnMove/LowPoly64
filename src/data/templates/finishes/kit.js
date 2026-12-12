import { bevel } from '../../../modules/viewport/bevel.js';

export const TAU = Math.PI * 2;
export const pair = [-1, 1];
export const sidename = (sign) => (sign < 0 ? 'L' : 'R');
export const warm = '#edb75d';
export const brass = '#ce884a';
export const ink = '#293346';
export const wood = '#884a32';
export const oak = '#ba7040';
export const ivory = '#ffe5ae';

export function mix(from, to, amount) {
  const channels = (hex) =>
    hex
      .slice(1)
      .match(/../g)
      .map((s) => parseInt(s, 16));
  const b = channels(to);
  return (
    '#' +
    channels(from)
      .map((a, i) =>
        Math.round(a + (b[i] - a) * amount)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}

// All detailing uses normal editor primitives. Names remain stable for the
// animation tracks and the source definition is never changed in place.
export function kit(pieces) {
  const index = new Map(pieces.map((p) => [p.name, p]));
  const get = (name) => index.get(name);
  function put(name, geometry, position, color, props = {}) {
    const p = get(name) ?? { name };
    if (!get(name)) {
      pieces.push(p);
      index.set(name, p);
    }
    delete p.scale;
    delete p.rotation;
    delete p.vertexColors;
    Object.assign(p, { geometry, position, color }, props);
    return p;
  }
  const box = (name, [width, height, depth], at, color, props) =>
    put(name, { type: 'cube', params: { width, height, depth } }, at, color, props);
  const cut = (name, size, at, color, props, fraction) => put(name, bevel(size, fraction), at, color, props);
  const drum = (name, top, bottom, height, at, color, props, segments = 10) =>
    put(
      name,
      {
        type: 'cylinder',
        params: { radiusTop: top, radiusBottom: bottom, height, radialSegments: segments },
      },
      at,
      color,
      props,
    );
  const oval = (name, radii, at, color, props, n = 6, rows = 4) =>
    put(name, { type: 'sphere', params: { radius: 1, widthSegments: n, heightSegments: rows } }, at, color, {
      scale: radii,
      ...props,
    });
  const wheel = (name, radius, tube, at, color, props, n = 12) =>
    put(
      name,
      { type: 'torus', params: { radius, tube, radialSegments: 4, tubularSegments: n } },
      at,
      color,
      props,
    );
  const turn = (name, points, at, color, props, segments = 10) =>
    put(name, { type: 'lathe', params: { points, segments } }, at, color, props);
  const rail = (name, a, b, width, color, props) => {
    const [x, y, z] = b.map((v, i) => v - a[i]);
    return box(
      name,
      [width, Math.hypot(x, y, z), width],
      a.map((v, i) => (v + b[i]) / 2),
      color,
      { rotation: [Math.atan2(z, y), 0, Math.atan2(-x, Math.hypot(y, z))], ...props },
    );
  };
  return { pieces, get, put, box, cut, drum, oval, wheel, turn, rail };
}

// A Three material multiplies vertex color by albedo in linear space. Old
// templates often stored the same pigment twice, crushing shadow detail.
// Use a neutral light ramp, keeping authored face maps and painted vertices.
export function finishSurface(p, category) {
  // The face palette already specifies each triangle's final pigment.
  if (p.faceColors?.length && !p.texture && !p.vertexColors) {
    p.color = '#ffffff';
    return;
  }
  if (
    p.texture ||
    p.decal ||
    p.faceColors ||
    Array.isArray(p.vertexColors) ||
    ['plane', 'label'].includes(p.geometry?.type) ||
    !/^#[a-f0-9]{6}$/i.test(p.color)
  )
    return;
  const dark = Math.max(
    ...p.color
      .slice(1)
      .match(/../g)
      .map((x) => parseInt(x, 16)),
  );
  if (dark < 65) p.color = mix(p.color, '#3c4964', 0.48 * (1 - dark / 75));
  if (p.materialType === 'Basic') return;
  const bottom =
    category === 'Comida'
      ? '#e7c2ac'
      : category === 'Naturaleza'
        ? '#b7c5c6'
        : category === 'Videojuegos'
          ? '#d4dae8'
          : '#c8c9da';
  p.vertexColors = { top: '#ffffff', bottom };
}

export function chamfer(p, fraction = 0.14) {
  if (p?.geometry?.type !== 'cube' || p.texture || p.faceColors || Array.isArray(p.vertexColors)) return;
  const { width, height, depth } = p.geometry.params;
  if (Math.min(width, height, depth) >= 0.04) p.geometry = bevel([width, height, depth], fraction);
}
