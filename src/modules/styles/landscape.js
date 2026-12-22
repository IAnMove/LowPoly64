// The simple landscape behind the ink engraving: plain shapes, so the lines say it all.
import * as T from 'three';

const made = {};
const shape = kind =>
  (made[kind] ??= {
    ball: () => new T.SphereGeometry(1, 48, 32),
    cone: () => new T.ConeGeometry(1, 1, 48, 12).translate(0, 0.5, 0),
    cyl: () => new T.CylinderGeometry(0.8, 1, 1, 32, 8).translate(0, 0.5, 0),
    disc: () => new T.CylinderGeometry(1, 1.03, 1, 96, 1).translate(0, -0.5, 0),
  }[kind]());
const PROPS = [
  {
    at: [-0.98, 0, -0.62],
    p: [
      ['cyl', [0, 0, 0], [0.065, 0.5, 0.065], 'trunk'],
      ['ball', [0, 0.66, 0], [0.27, 0.25, 0.26], 'tree'],
      ['ball', [-0.17, 0.52, 0.06], [0.17, 0.16, 0.17], 'tree'],
      ['ball', [0.17, 0.56, 0.05], [0.18, 0.17, 0.17], 'tree'],
    ],
  },
  {
    at: [1.04, 0, -0.72],
    p: [
      ['cyl', [0, 0, 0], [0.055, 0.25, 0.055], 'trunk'],
      ['cone', [0, 0.18, 0], [0.31, 0.42, 0.31], 'tree'],
      ['cone', [0, 0.42, 0], [0.25, 0.38, 0.25], 'tree'],
      ['cone', [0, 0.66, 0], [0.18, 0.34, 0.18], 'tree'],
    ],
  },
  {
    at: [0.86, 0, 0.34],
    p: [
      ['ball', [0, 0.05, 0], [0.13, 0.1, 0.11], 'hill'],
      ['ball', [0.13, 0.03, 0.05], [0.08, 0.06, 0.07], 'hill'],
    ],
  },
  {
    at: [-0.86, 0, 0.36],
    p: [
      ['cyl', [0, 0, 0], [0.035, 0.13, 0.035], 'cloud'],
      ['ball', [0, 0.14, 0], [0.105, 0.075, 0.105], 'sun'],
    ],
  },
  {
    at: [-1.0, 1.36, -1.25],
    p: [
      ['ball', [0, 0, 0], [0.21, 0.14, 0.13], 'cloud'],
      ['ball', [-0.2, -0.03, 0], [0.15, 0.1, 0.1], 'cloud'],
      ['ball', [0.2, -0.03, 0], [0.16, 0.11, 0.1], 'cloud'],
    ],
  },
  {
    at: [1.22, 1.18, -1.4],
    p: [
      ['ball', [0, 0, 0], [0.17, 0.12, 0.11], 'cloud'],
      ['ball', [0.17, -0.02, 0], [0.13, 0.09, 0.09], 'cloud'],
      ['ball', [-0.15, -0.03, 0], [0.11, 0.08, 0.08], 'cloud'],
    ],
  },
  { at: [0.68, 1.42, -1.75], p: [['ball', [0, 0, 0], [0.19, 0.19, 0.12], 'sun']] },
  { at: [-1.25, -0.1, -1.55], p: [['ball', [0, 0, 0], [0.95, 0.5, 0.4], 'hill']] },
  { at: [1.15, -0.1, -1.7], p: [['ball', [0, 0, 0], [1.05, 0.38, 0.4], 'hill']] },
];

export function landscape(look, make) {
  const root = new T.Group(),
    materials = {};
  const add = (to, kind, at, size, color) => {
    const m = new T.Mesh(shape(kind), (materials[color] ??= make(look[color])));
    m.position.set(...at);
    m.scale.set(...size);
    m.castShadow = m.receiveShadow = true;
    to.add(m);
  };
  add(root, 'disc', [0, -0.004, 0], [1.42, 0.085, 1], 'floor');
  for (const { at, p } of PROPS) {
    const group = new T.Group();
    group.position.set(...at);
    p.forEach(part => add(group, ...part));
    root.add(group);
  }
  return root;
}
