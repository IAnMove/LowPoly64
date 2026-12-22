// Each style gets its own little set, built in its own material.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const G = {};
const shape = pts => {
  const s = new T.Shape();
  pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  return s;
};
const star = (n = 5, q = 0.45) =>
  shape(
    Array.from({ length: n * 2 }, (_, i) => {
      const a = (i * Math.PI) / n + Math.PI / 2,
        r = i % 2 ? q : 1;
      return [Math.cos(a) * r, Math.sin(a) * r];
    }),
  );
const moon = () => {
  const s = new T.Shape();
  s.absarc(0, 0, 1, 0.6, Math.PI * 2 - 0.6, false);
  s.absarc(0.55, 0, 0.62, Math.PI * 2 - 1.15, 1.15, true);
  return s;
};
const heart = () => {
  const s = new T.Shape();
  s.moveTo(0, -0.9);
  s.bezierCurveTo(-1.4, 0.1, -0.7, 1.1, 0, 0.45);
  s.bezierCurveTo(0.7, 1.1, 1.4, 0.1, 0, -0.9);
  return s;
};
const hill = seed => {
  const p = [[-1, -0.6]];
  for (let i = 0; i <= 40; i++) {
    const x = -1 + i / 20;
    p.push([x, 0.12 * Math.sin(x * 4.1 + seed) + 0.07 * Math.sin(x * 9.3 + seed * 2.3)]);
  }
  p.push([1, -0.6]);
  return shape(p);
};
const waves = () => {
  const s = new T.Shape();
  s.moveTo(-1, -0.3);
  s.lineTo(-1, 0);
  for (let i = 0; i < 16; i++) {
    const x = -1 + i / 8;
    s.quadraticCurveTo(x + 0.02, 0.055, x + 0.0625, 0.05);
    s.quadraticCurveTo(x + 0.105, 0.045, x + 0.125, 0);
  }
  s.lineTo(1, -0.3);
  return s;
};
const leaf = () => {
  const s = new T.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(0.55, 0.5, 0, 1.2);
  s.quadraticCurveTo(-0.55, 0.5, 0, 0);
  return s;
};
const ext = (s, d = 0.25, b = 0.06) =>
  new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelSegments: 4, curveSegments: 24 }).translate(
    0,
    0,
    -d / 2,
  );
const lathe = p =>
  new T.LatheGeometry(
    p.map(([x, y]) => new T.Vector2(x, y)),
    64,
  );
const MAKE = {
  ball: () => new T.SphereGeometry(1, 44, 30),
  cone: () => new T.ConeGeometry(1, 1, 40, 10).translate(0, 0.5, 0),
  cyl: () => new T.CylinderGeometry(1, 1, 1, 48, 6).translate(0, 0.5, 0),
  trunk: () => new T.CylinderGeometry(0.75, 1, 1, 28, 8).translate(0, 0.5, 0),
  box: () => new RoundedBoxGeometry(1, 1, 1, 5, 0.06),
  slab: () => new T.BoxGeometry(1, 1, 1, 4, 2, 4),
  tor: () => new T.TorusGeometry(1, 0.3, 18, 48),
  ring: () => new T.TorusGeometry(1, 0.07, 12, 72),
  pill: () => new T.CapsuleGeometry(1, 2, 10, 24),
  star: () => ext(star()),
  sun: () => ext(star(14, 0.76), 0.2, 0.02),
  moon: () => ext(moon(), 0.2, 0.03),
  heart: () => ext(heart(), 0.35, 0.16),
  leaf: () => ext(leaf(), 0.05, 0.02),
  hillA: () => ext(hill(0.4), 0.1, 0),
  hillB: () => ext(hill(2.6), 0.1, 0),
  hillC: () => ext(hill(4.4), 0.1, 0),
  waves: () => ext(waves(), 0.1, 0),
  lowball: () => new T.IcosahedronGeometry(1, 1),
  lowcone: () => new T.ConeGeometry(1, 1, 6, 1).translate(0, 0.5, 0),
  lowcyl: () => new T.CylinderGeometry(0.8, 1, 1, 6, 1).translate(0, 0.5, 0),
  lowbox: () => new T.BoxGeometry(1, 1, 1),
  bead: () =>
    lathe([
      [0, 0],
      [0.45, 0.0],
      [0.55, 0.08],
      [0.35, 0.2],
      [0.55, 0.34],
      [0.72, 0.5],
      [0.55, 0.66],
      [0.3, 0.74],
      [0.2, 0.8],
      [0.34, 0.9],
      [0.2, 1],
      [0, 1.02],
    ]),
  vase: () =>
    lathe([
      [0, 0],
      [0.34, 0],
      [0.36, 0.04],
      [0.32, 0.1],
      [0.55, 0.35],
      [0.62, 0.55],
      [0.52, 0.75],
      [0.28, 0.88],
      [0.22, 0.96],
      [0.3, 1.06],
      [0.34, 1.1],
      [0.28, 1.09],
      [0.18, 0.98],
      [0, 0.9],
    ]),
  rocket: () =>
    lathe([
      [0, 0],
      [0.42, 0.02],
      [0.5, 0.1],
      [0.62, 0.4],
      [0.6, 0.7],
      [0.46, 0.98],
      [0.24, 1.24],
      [0.06, 1.42],
      [0, 1.5],
    ]),
  top: () =>
    lathe([
      [0, 0],
      [0.05, 0.04],
      [0.12, 0.2],
      [0.6, 0.42],
      [0.95, 0.62],
      [0.95, 0.7],
      [0.55, 0.84],
      [0.16, 0.92],
      [0.1, 1.2],
      [0.14, 1.26],
      [0, 1.3],
    ]),
  frame: () => {
    const s = shape([
        [-2.4, -0.9],
        [2.4, -0.9],
        [2.4, 2.6],
        [-2.4, 2.6],
      ]),
      h = new T.Path();
    h.moveTo(-1.02, 0.02);
    h.lineTo(1.02, 0.02);
    h.lineTo(1.02, 1.02);
    h.bezierCurveTo(1.0, 1.36, 0.62, 1.5, 0, 1.52);
    h.bezierCurveTo(-0.62, 1.5, -1.0, 1.36, -1.02, 1.02);
    h.lineTo(-1.02, 0.02);
    s.holes.push(h);
    return ext(s, 0.03, 0);
  },
  drape: () => {
    const g = new T.PlaneGeometry(1, 1, 160, 24),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i);
      p.setZ(i, (Math.sin(x * 40 + Math.sin(x * 13) * 1.4) * 0.5 + 0.5) * 0.13 * (1 - 0.25 * (y + 0.5)));
    }
    g.computeVertexNormals();
    return g;
  },
};
const geo = k => (G[k] ??= MAKE[k]());

export function decorate(style, { make, shells, rim }) {
  const root = new T.Group(),
    mats = {},
    id = style.id,
    rims = {};
  let to = root;
  const mat = (c, s = 0) => (mats[c + s] ??= make(c, s));
  const add = (k, p, s, c, r = [0, 0, 0], o = {}) => {
    if (typeof s === 'number') s = [s, s, s];
    const m = new T.Mesh(geo(k), mat(c));
    m.position.set(...p);
    m.scale.set(...s);
    m.rotation.set(...r);
    m.castShadow = id !== 'shadow' && !o.still;
    m.receiveShadow = true;
    to.add(m);
    if (id === 'paper' && !o.bare) {
      const e = new T.Mesh(m.geometry, (rims[o.rim ?? 0.014] ??= rim('#f6efdf', o.rim ?? 0.014)));
      e.position.copy(m.position);
      e.scale.copy(m.scale);
      e.rotation.copy(m.rotation);
      to.add(e);
    }
    if (shells && !o.bald)
      for (let i = shells > 5 ? 2 : 1; i <= shells; i += shells > 5 ? 2 : 1) {
        const f = new T.Mesh(m.geometry, mat(c, i));
        f.position.copy(m.position);
        f.scale.copy(m.scale);
        f.rotation.copy(m.rotation);
        f.receiveShadow = true;
        to.add(f);
      }
    return m;
  };
  const put = (x, y, z, f, s = 1, ry = 0, flat = 0) => {
    const g = new T.Group();
    g.position.set(x, y, z);
    g.scale.set(s, s, flat || s);
    g.rotation.y = ry;
    to.add(g);
    const b = to;
    to = g;
    f();
    to = b;
    return g;
  };
  const cluster = (n, rx, ry, r, cols, seed = 1) => {
    for (let i = 0; i < n; i++) {
      const a = i * 2.399 + seed,
        q = Math.sqrt((i + 0.5) / n),
        k = r * (0.8 + (0.4 * ((i * 7 * seed) % 5)) / 5);
      add(
        'ball',
        [Math.cos(a) * q * rx, Math.sin(a) * q * ry, (1 - q) * rx * 0.5 + ((i * 3) % 4) * 0.012],
        [k, k * 0.94, k * 0.9],
        cols[i % cols.length],
      );
    }
  };
  const flower = (x, z, h, c, mid) =>
    put(x, 0, z, () => {
      add('cyl', [0, 0, 0], [0.012, h, 0.012], '#4c8f35');
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        add('ball', [Math.cos(a) * 0.052, h + Math.sin(a) * 0.052, 0.01], [0.032, 0.032, 0.018], c);
      }
      add('ball', [0, h, 0.025], [0.03, 0.03, 0.02], mid);
      add('leaf', [0, 0.02, 0], [0.05, 0.07, 0.05], '#5fa63d', [0, 0, -0.9]);
    });

  const S = {
    clay() {
      add('box', [0, -0.1, -0.35], [5.2, 0.2, 2.7], '#86b83c');
      add('box', [0, -0.3, -0.35], [5.3, 0.22, 2.8], '#8a5a35');
      put(-1.02, 0, -0.5, () => {
        add('trunk', [0, -0.02, 0], [0.085, 0.62, 0.085], '#8f5730');
        add('pill', [-0.1, 0.42, 0.02], [0.028, 0.055, 0.028], '#8f5730', [0, 0, 0.9]);
        put(0, 0.8, 0, () => cluster(15, 0.26, 0.25, 0.125, ['#4a9a3c', '#5cad45', '#3f8a38'], 2));
        for (const [x, y] of [
          [-0.14, 0.74],
          [0.13, 0.9],
          [0.06, 0.66],
        ])
          add('ball', [x, y, 0.27], 0.036, '#d63a2e');
      });
      put(1.1, 0, -0.66, () => {
        add('trunk', [0, -0.02, 0], [0.07, 0.3, 0.07], '#8f5730');
        for (const [y, s] of [
          [0.2, 0.33],
          [0.42, 0.27],
          [0.63, 0.2],
          [0.82, 0.13],
        ]) {
          add('cone', [0, y, 0], [s, 0.34, s], '#2f7f58');
          for (let i = 0; i < 7; i++) {
            const a = i * 0.9 + y * 5;
            add('ball', [Math.cos(a) * s * 0.93, y + 0.02, Math.sin(a) * s * 0.93], 0.03, '#3b9468');
          }
        }
      });
      put(0.86, 0, 0.36, () => {
        add('pill', [0, 0.045, 0], [0.045, 0.06, 0.045], '#e8b06a', [0, 0, Math.PI / 2]);
        add('ball', [-0.13, 0.09, 0], 0.05, '#e8b06a');
        for (const x of [-0.02, 0.02]) {
          add('cyl', [-0.14 + x, 0.12, 0], [0.007, 0.07, 0.007], '#e8b06a');
          add('ball', [-0.14 + x, 0.195, 0], 0.014, '#2a1c16');
        }
        for (let i = 0; i < 20; i++) {
          const a = i * 0.62,
            r = 0.1 - i * 0.0044;
          add(
            'ball',
            [0.04 + Math.cos(a) * r, 0.13 + Math.sin(a) * r, 0],
            [0.03 - i * 0.0004, 0.03 - i * 0.0004, 0.058 - i * 0.0008],
            i % 2 ? '#d9603f' : '#e67a4d',
          );
        }
      });
      flower(-0.8, 0.36, 0.17, '#f2f0ea', '#f2b92e');
      flower(-0.94, 0.2, 0.24, '#e76f9a', '#f6d04a');
      flower(-0.64, 0.5, 0.11, '#f3c22e', '#c2522c');
      flower(1.12, 0.05, 0.2, '#f2f0ea', '#f2b92e');
      for (let i = 0; i < 34; i++) {
        const a = i * 2.39,
          x = (((i * 37) % 50) / 50 - 0.5) * 3.1,
          z = 0.62 - (((i * 23) % 30) / 30) * 1.1;
        if (Math.abs(x) < 0.45 && z > -0.35) continue;
        add('cone', [x, -0.01, z], [0.014, 0.05 + 0.03 * (i % 3), 0.014], i % 2 ? '#6fa332' : '#9ccb4b', [0.15 * Math.sin(a), 0, 0.3 * Math.cos(a)]);
      }
      add('ball', [-1.35, -0.2, -1.45], [1.0, 0.62, 0.4], '#6fa838');
      add('ball', [1.25, -0.2, -1.55], [1.1, 0.52, 0.4], '#5a9640');
      put(-0.8, 1.36, -1.5, () => cluster(8, 0.27, 0.1, 0.12, ['#f7f3e8', '#ece7da'], 3));
      put(1.2, 1.24, -1.6, () => cluster(6, 0.2, 0.08, 0.1, ['#f7f3e8', '#ece7da'], 1));
      put(0.56, 1.42, -1.95, () => {
        add('ball', [0, 0, 0], [0.2, 0.2, 0.09], '#f7c52f');
        for (let i = 0; i < 11; i++) {
          const a = (i * Math.PI * 2) / 11;
          add('pill', [Math.cos(a) * 0.31, Math.sin(a) * 0.31, 0], [0.025, 0.03, 0.02], '#f3a32a', [0, 0, a + Math.PI / 2]);
        }
      });
    },
    felt() {
      // A hand puppet theatre: the edge of the stage hides the hand.
      add('drape', [0, 1.1, -1.05], [4.6, 3, 1], '#6d1a35', [0, 0, 0], { bald: 1 });
      add('drape', [-1.18, 1.0, 0.1], [0.78, 2.8, 1.5], '#c23a35', [0, 0, 0.04], { bald: 1 });
      add('drape', [1.18, 1.0, 0.1], [0.78, 2.8, 1.5], '#c23a35', [0, 0, -0.04], { bald: 1 });
      for (const x of [-1.05, 1.05]) {
        add('tor', [x * 1.05, 0.82, 0.24], [0.2, 0.05, 0.17], '#e2ae3c', [(Math.PI / 2) * 0.0, 0, 0]);
        add('ball', [x * 0.9, 0.72, 0.36], [0.05, 0.07, 0.05], '#e2ae3c');
      }
      add('box', [0, 0.1, 0.52], [3.6, 0.7, 0.16], '#2f6f66');
      add('box', [0, 0.455, 0.52], [3.7, 0.07, 0.26], '#e2ae3c');
      for (let i = -6; i <= 6; i++) {
        add('ball', [i * 0.2, 0.385, 0.62], 0.03, '#f4ead6');
      }
      for (let i = -3; i <= 3; i++) add(i % 2 ? 'star' : 'heart', [i * 0.36, 0.2, 0.625], [0.085, 0.085, 0.05], i % 2 ? '#f4ead6' : '#e0584a');
      for (let i = -4; i <= 4; i++) add('ball', [i * 0.34, 1.7, 0.2], [0.2, 0.2, 0.06], i % 2 ? '#c23a35' : '#e2ae3c');
      for (const [x, y, k, c] of [
        [-0.62, 1.34, 'star', '#f2c14b'],
        [0.66, 1.28, 'moon', '#f4ead6'],
        [0.42, 1.46, 'star', '#f2c14b'],
      ]) {
        add(k, [x, y, -0.72], [0.1, 0.1, 0.1], c, [0, 0, x * 0.3]);
        add('cyl', [x, y + 0.09, -0.72], [0.004, 0.8, 0.004], '#f4ead6', [0, 0, 0], { bald: 1 });
      }
      put(-0.7, 0.48, -0.55, () => {
        add('trunk', [0, 0, 0], [0.05, 0.3, 0.05], '#8a5a3a');
        add('ball', [0, 0.42, 0], [0.22, 0.26, 0.16], '#4f9a68');
        add('ball', [0.02, 0.5, 0.12], [0.1, 0.1, 0.08], '#63b07a');
      });
      put(0.76, 0.46, -0.6, () => {
        for (const [y, s] of [
          [0, 0.24],
          [0.2, 0.19],
          [0.38, 0.13],
        ])
          add('cone', [0, y, 0], [s, 0.3, s], '#3f8a63');
      });
    },
    tin() {
      // A shelf in a toy shop window.
      for (let i = -9; i <= 9; i++) add('slab', [i * 0.3, 1.4, -1.62], [0.152, 4, 0.02], i % 2 ? '#efe0bd' : '#c9533f', [0, 0, 0], { still: 1 });
      add('box', [0, -0.09, -0.35], [4.8, 0.18, 2.5], '#7a3b22');
      add('box', [0, -0.16, 0.86], [4.8, 0.1, 0.08], '#d8a83c');
      put(-1.02, 0, -0.42, () => {
        add('rocket', [0, 0.13, 0], [0.3, 0.6, 0.3], '#d8412f');
        add('ring', [0, 0.36, 0], [0.186, 0.186, 0.3], '#e0ae3a', [Math.PI / 2, 0, 0]);
        add('ring', [0, 0.6, 0], [0.172, 0.172, 0.3], '#e0ae3a', [Math.PI / 2, 0, 0]);
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2 + 0.5;
          add('leaf', [Math.cos(a) * 0.13, 0.3, Math.sin(a) * 0.13], [0.3, -0.26, 0.4], '#2f6fa8', [0, -a, -0.35]);
        }
        add('ball', [0, 0.52, 0.17], [0.055, 0.055, 0.03], '#dfe8f0');
        add('cyl', [0, 1.02, 0], [0.008, 0.12, 0.008], '#e0ae3a');
      });
      put(1.0, 0, -0.4, () => {
        for (let i = 0; i < 3; i++) {
          const c = ['#2c7a58', '#e6c14a', '#c9402e'][i],
            w = [0.4, 0.32, 0.24][i],
            y = [0.16, 0.46, 0.7][i];
          add('box', [i * 0.03 - 0.02, y, 0], [w, [0.31, 0.26, 0.2][i], w], c, [0, 0.35 + i * 0.4, 0]);
          add('star', [i * 0.03 - 0.02, y, w * 0.5], [w * 0.2, w * 0.2, 0.04], '#f3ead2', [0, 0.0, 0.1 * i]);
        }
      });
      put(0.8, 0, 0.36, () => add('top', [0, 0, 0], [0.17, 0.22, 0.17], '#2f6fa8', [0.12, 0, -0.22]));
      put(0.8, 0, 0.36, () => add('ring', [0.03, 0.142, 0], [0.163, 0.163, 0.2], '#e0ae3a', [Math.PI / 2, 0.22, 0]));
      put(-0.78, 0.13, 0.34, () => {
        add('ball', [0, 0, 0], 0.13, '#e6c14a');
        add('ring', [0, 0, 0], [0.128, 0.128, 0.35], '#c9402e', [0, 0.6, 0]);
        add('ring', [0, 0, 0], [0.128, 0.128, 0.35], '#c9402e', [Math.PI / 2, 0, 0.2]);
      });
      for (const [x, y] of [
        [-0.55, 1.36],
        [0.52, 1.42],
        [1.16, 1.22],
      ]) {
        add('star', [x, y, -1.35], [0.12, 0.12, 0.05], '#2f6fa8', [0, 0, x]);
      }
    },
    paper() {
      const L = (k, p, s, c, r, o) => add(k, p, s, c, r, o);
      L('hillA', [0, 0.62, -1.7], [2.6, 1.3, 0.2], '#f0b9a0');
      L('hillB', [0.2, 0.42, -1.38], [2.5, 1.1, 0.2], '#df7f62');
      L('hillC', [0, 0.2, -1.06], [2.4, 0.9, 0.2], '#5d9e86');
      L('sun', [0.46, 1.18, -1.88], [0.3, 0.3, 0.1], '#f4c743');
      L('ball', [0.46, 1.18, -1.8], [0.16, 0.16, 0.01], '#fbe08a');
      const cloud = (x, y, z, s) =>
        put(
          x,
          y,
          z,
          () => {
            for (const [a, b, r] of [
              [-0.2, 0, 0.12],
              [0, 0.05, 0.17],
              [0.2, 0, 0.13],
              [0.05, -0.03, 0.14],
            ])
              L('ball', [a, b, a * 0.2], [r, r * 0.8, 0.02], '#fdf9ee', [0, 0, 0], { rim: 0.01 });
            L('cyl', [0, 0.12, -0.03], [0.004, 1, 0.004], '#8a7a66', [0, 0, 0], { bare: 1 });
          },
          s,
        );
      cloud(-0.6, 1.18, -1.2, 1.1);
      cloud(0.92, 0.98, -0.95, 0.8);
      put(-0.82, -0.02, -0.62, () => {
        L('trunk', [0, 0, 0], [0.06, 0.5, 0.01], '#9a5638');
        L('ball', [0, 0.66, 0.03], [0.28, 0.3, 0.02], '#2f7f68');
        for (let i = 0; i < 13; i++) {
          const a = i * 2.4,
            q = Math.sqrt(i / 13) * 0.22;
          L(
            'leaf',
            [Math.cos(a) * q, 0.6 + Math.sin(a) * q * 1.05, 0.07 + i * 0.002],
            [0.075, 0.085, 0.05],
            i % 2 ? '#57a985' : '#3c9276',
            [0, 0, a],
            { rim: 0.006 },
          );
        }
      });
      put(0.86, -0.02, -0.58, () => {
        L('trunk', [0, 0, 0], [0.045, 0.3, 0.01], '#9a5638');
        for (const [y, s, c] of [
          [0.18, 0.3, '#2d6e73'],
          [0.4, 0.24, '#3a8286'],
          [0.6, 0.17, '#4b979a'],
        ])
          L('cone', [0, y, y * 0.12], [s, 0.34, 0.02], c);
      });
      L('waves', [0, 0.02, -0.32], [2.3, 0.8, 0.2], '#e9b44c');
      L('hillB', [0, -0.05, 0.42], [2.2, 0.8, 0.2], '#c9582f');
      L('slab', [0, -0.24, 0.3], [5, 0.46, 0.02], '#e9b44c', [0, 0, 0], { bare: 1 });
      for (let i = 0; i < 15; i++) {
        const x = -1.05 + i * 0.15;
        if (Math.abs(x) < 0.0) continue;
        L(
          'leaf',
          [x, -0.09 + 0.03 * Math.sin(i * 2), 0.5],
          [0.1, 0.13 + 0.05 * (i % 3), 0.05],
          i % 2 ? '#2f7f68' : '#4a9a7c',
          [0, 0, 0.3 * Math.sin(i * 3.1)],
          { rim: 0.006 },
        );
      }
      L('frame', [0, -0.06, 0.72], [1, 1, 1], '#8e2f3a', [0, 0, 0], { rim: 0.022 });
      for (const x of [-0.93, 0.93]) L('star', [x, 1.36, 0.76], [0.07, 0.07, 0.03], '#f4c743', [0, 0, x], { rim: 0.008 });
    },
    crochet() {
      add('box', [0, -0.09, -0.35], [5, 0.18, 2.6], '#f0e2c8');
      const ball = (x, z, r, c) =>
        put(x, r, z, () => {
          for (let i = 0; i < 16; i++) {
            const a = i * 1.13;
            add('tor', [0, 0, 0], [r * 0.8, r * 0.8, r * 0.5], c, [a, a * 1.7, a * 0.6], { bald: 1 });
          }
          add('ball', [0, 0, 0], r * 0.985, c, [0, 0, 0], { bald: 1 });
        });
      ball(-0.98, -0.42, 0.27, '#c9546a');
      ball(-0.66, -0.86, 0.21, '#e6b04a');
      ball(0.8, 0.36, 0.12, '#4f8fa8');
      for (const r of [0.35, -0.25]) {
        add('cyl', [-0.98, 0.3, -0.42], [0.012, 0.75, 0.012], '#d6b07a', [0.1, 0, r], { bald: 1 });
        const e = new T.Vector3(0, 0.75, 0).applyEuler(new T.Euler(0.1, 0, r));
        add('ball', [-0.98 + e.x, 0.3 + e.y, -0.42 + e.z], 0.03, '#c9546a', [0, 0, 0], { bald: 1 });
      }
      put(1.05, 0, -0.55, () => {
        add('cyl', [0, 0, 0], [0.17, 0.2, 0.17], '#c97a52');
        add('tor', [0, 0.2, 0], [0.165, 0.165, 0.12], '#c97a52', [Math.PI / 2, 0, 0]);
        add('ball', [0, 0.44, 0], [0.15, 0.27, 0.15], '#5f9e7a');
        add('ball', [0.17, 0.46, 0], [0.065, 0.11, 0.065], '#5f9e7a', [0, 0, -0.5]);
        add('ball', [-0.16, 0.38, 0], [0.06, 0.09, 0.06], '#5f9e7a', [0, 0, 0.6]);
        for (const [x, y] of [
          [0, 0.72],
          [0.21, 0.57],
        ])
          add('ball', [x, y, 0.02], [0.055, 0.045, 0.055], '#ef8fa6');
      });
      put(-0.8, 0, 0.34, () => {
        add('cyl', [0, 0, 0], [0.045, 0.12, 0.045], '#fbf3e2');
        add('ball', [0, 0.14, 0], [0.12, 0.09, 0.12], '#d9584e');
      });
      for (let i = -5; i <= 5; i++) {
        const x = i * 0.27,
          y = 1.34 + 0.011 * i * i;
        add('cone', [x, y, -1.5], [0.1, -0.2, 0.03], ['#c9546a', '#e6b04a', '#5f9e7a', '#4f8fa8'][(i + 8) % 4], [0, 0, 0]);
        add('ball', [x + 0.13, y + 0.01, -1.5], 0.022, '#fbf3e2', [0, 0, 0], { bald: 1 });
      }
    },
    porcelain() {
      const wood = (k, p, s, c = '#2a0f0b', r = [0, 0, 0]) => {
        const m = new T.Mesh(geo(k), new T.MeshPhysicalMaterial({ color: c, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08 }));
        m.position.set(...p);
        m.scale.set(...s);
        m.rotation.set(...r);
        m.castShadow = m.receiveShadow = true;
        to.add(m);
      };
      wood('cyl', [0, -0.09, -0.05], [0.92, 0.09, 0.66]);
      wood('cyl', [0, -0.17, -0.05], [1.02, 0.08, 0.74], '#1a0907');
      wood('box', [0, -0.26, -0.4], [6, 0.16, 3.2], '#0d0605');
      add('cyl', [0, 0.8, -1.42], [0.86, 0.06, 0.86], '#e8e6dc', [Math.PI / 2, 0, 0]);
      add('vase', [-1.18, -0.18, -0.45], [0.36, 0.62, 0.36], '#e8e6dc');
      add('vase', [1.2, -0.18, -0.42], [0.3, 0.4, 0.3], '#2a3f7c');
      const gold = new T.MeshPhysicalMaterial({ color: '#e0a63a', metalness: 1, roughness: 0.28 });
      const twig = (x, y, z, pts) => {
        const c = new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p)));
        const m = new T.Mesh(new T.TubeGeometry(c, 40, 0.009, 8), gold);
        m.position.set(x, y, z);
        m.castShadow = true;
        to.add(m);
        pts.slice(1).forEach((p, i) => {
          for (let k = 0; k < 5; k++) {
            const a = k * 1.257 + i;
            add('ball', [x + p[0] + Math.cos(a) * 0.036, y + p[1] + Math.sin(a) * 0.036, z + p[2] + 0.01], [0.026, 0.026, 0.014], '#e8e6dc');
          }
          const b = new T.Mesh(geo('ball'), gold);
          b.scale.setScalar(0.014);
          b.position.set(x + p[0], y + p[1], z + p[2] + 0.025);
          to.add(b);
        });
      };
      twig(-1.18, 0.46, -0.45, [
        [0, 0, 0],
        [0.06, 0.22, 0],
        [-0.04, 0.42, 0.03],
        [0.1, 0.6, 0],
        [0.28, 0.72, 0],
      ]);
      twig(-1.18, 0.46, -0.45, [
        [0, 0, 0],
        [-0.1, 0.18, 0.05],
        [-0.22, 0.3, 0.05],
      ]);
      twig(1.2, 0.22, -0.42, [
        [0, 0, 0],
        [-0.03, 0.2, 0],
        [0.05, 0.36, 0.03],
        [-0.06, 0.52, 0],
      ]);
    },
    wood() {
      // A small travelling stage.
      for (let i = -8; i <= 8; i++) add('box', [i * 0.33, -0.06, -0.35], [0.325, 0.12, 2.5], i % 2 ? '#8a5a34' : '#7c4f2d');
      for (let i = -8; i <= 8; i++) add('box', [i * 0.33, 0.95, -1.62], [0.325, 3.2, 0.07], i % 2 ? '#27506b' : '#2b5873', [0, 0, 0]);
      add('moon', [0.62, 1.2, -1.5], [0.2, 0.2, 0.12], '#e9c766', [0, 0, 0.5]);
      for (const [x, y, s] of [
        [-0.72, 1.36, 0.07],
        [-0.25, 1.52, 0.05],
        [0.18, 1.4, 0.05],
        [1.12, 1.4, 0.06],
        [-1.2, 1.08, 0.05],
      ])
        add('star', [x, y, -1.52], [s, s, 0.08], '#e9c766', [0, 0, x * 2]);
      put(0, 0, -1.36, () => {
        add('hillA', [0, 0.34, 0], [2.4, 1.0, 0.5], '#3f6b45');
        add('hillB', [0.1, 0.16, 0.12], [2.4, 0.9, 0.5], '#5a8248');
      });
      const tree = (x, z, s) =>
        put(
          x,
          0,
          z,
          () => {
            add('cyl', [0, 0, 0], [0.14, 0.035, 0.14], '#7a4524');
            add('trunk', [0, 0, 0], [0.035, 0.3, 0.035], '#7a4524');
            for (const [y, w] of [
              [0.18, 0.25],
              [0.38, 0.205],
              [0.57, 0.155],
              [0.74, 0.1],
            ])
              add('cone', [0, y, 0], [w, 0.26, w], '#3f7a48');
            add('ball', [0, 1.02, 0], 0.036, '#c8402c');
          },
          s,
        );
      tree(-1.0, -0.55, 1.05);
      tree(1.12, -0.7, 0.9);
      put(0.86, 0, 0.32, () => {
        add('bead', [0, 0, 0], [0.16, 0.26, 0.16], '#c8402c');
      });
      put(-0.8, 0, 0.36, () => {
        add('box', [0, 0.09, 0], [0.17, 0.17, 0.17], '#d9a53c', [0, 0.5, 0]);
        add('ball', [0.17, 0.055, 0.05], 0.055, '#c8402c');
      });
      add('box', [0, -0.1, 0.9], [4.6, 0.22, 0.07], '#8f2f24');
      for (let i = -7; i <= 7; i++) add('ball', [i * 0.24, -0.06, 0.94], [0.035, 0.035, 0.02], '#e9c766');
    },
    shadow() {
      const k = '#120604',
        F = (x, y, z, f, s = 1) => put(x, y, z, f, s, 0, 0.03);
      F(-0.98, -0.04, -0.8, () => {
        add('trunk', [0, 0, 0], [0.06, 0.72, 0.05], k);
        for (const [r, l] of [
          [0.7, 0.36],
          [-0.75, 0.34],
          [0.25, 0.4],
        ])
          add('trunk', [0, 0.5, 0], [0.028, l, 0.03], k, [0, 0, r]);
        for (let i = 0; i < 52; i++) {
          const a = i * 2.399,
            q = Math.sqrt((i + 2) / 54);
          add('leaf', [Math.cos(a) * q * 0.44, 0.88 + Math.sin(a) * q * 0.36, 0], [0.075, 0.085, 0.1], i % 4 ? k : '#6b2a10', [
            0,
            0,
            a - Math.PI / 2,
          ]);
        }
      });
      F(1.05, -0.04, -0.85, () => {
        for (const [x, w, h] of [
          [-0.22, 0.09, 0.55],
          [0.22, 0.09, 0.55],
          [0, 0.15, 0.62],
        ]) {
          add('slab', [x, h / 2, 0], [w * 2, h, 0.1], k);
          add('ball', [x, h + 0.04, 0], [w * 1.05, w * 1.15, 0.1], k);
          add('cone', [x, h + w * 1.0, 0], [0.018, 0.15, 0.05], k);
          add('ball', [x, h * 0.62, 2], [w * 0.36, w * 0.62, 0.02], '#ff9a2e');
          add('slab', [x, h * 0.5, 2], [w * 0.72, h * 0.2, 0.02], '#ff9a2e');
        }
        add('slab', [0, 0.16, 0], [0.9, 0.32, 0.1], k);
        for (let i = -4; i <= 4; i++) add('slab', [i * 0.1, 0.34, 0], [0.05, 0.05, 0.1], k);
      });
      F(0, 0, -1.0, () => {
        add('hillA', [0, 0.06, 0], [2.2, 0.7, 0.5], '#1c0a05');
      });
      F(0.42, 1.22, -1.1, () => {
        for (const [x, y, s] of [
          [0, 0, 1],
          [0.24, 0.1, 0.8],
          [0.42, -0.03, 0.7],
        ]) {
          add('leaf', [x, y, 0], [0.1 * s, 0.11 * s, 0.1], k, [0, 0, 1.05]);
          add('leaf', [x, y, 0], [0.1 * s, 0.11 * s, 0.1], k, [0, 0, -1.05]);
        }
      });
      F(0, -0.06, 0.25, () => {
        add('slab', [0, -0.24, 0], [5, 0.5, 0.2], k);
        for (let i = -9; i <= 9; i++) {
          add('ball', [i * 0.17, -0.12, 6], [0.034, 0.034, 0.02], '#ff9a2e');
          add('leaf', [i * 0.17 + 0.085, -0.18, 6], [0.045, 0.09, 0.02], '#d8481c');
        }
      });
      F(0, 0, 0.2, () => {
        add('slab', [0, 1.62, 0], [5, 0.16, 0.2], k);
        for (let i = -9; i <= 9; i++) add('ball', [i * 0.17, 1.54, 0], [0.085, 0.07, 0.1], k);
        for (let i = -9; i <= 9; i++) add('ball', [i * 0.17, 1.55, 6], [0.022, 0.022, 0.02], '#ff9a2e');
      });
    },
    psx() {
      for (let x = -5; x < 5; x++)
        for (let z = -5; z < 3; z++) add('lowbox', [x * 0.42 + 0.21, -0.1, z * 0.42], [0.42, 0.2, 0.42], (x + z) & 1 ? '#e0a63f' : '#b8552f');
      const tree = (x, z, s, c) =>
        put(
          x,
          0,
          z,
          () => {
            add('lowcyl', [0, 0, 0], [0.075, 0.45, 0.075], '#8a4a2c');
            add('lowball', [0, 0.62, 0], [0.29, 0.27, 0.27], c);
            add('lowball', [0.16, 0.82, 0.02], 0.18, c);
          },
          s,
        );
      tree(-1.02, -0.5, 1, '#2f9a7c');
      put(1.08, 0, -0.62, () => {
        add('lowcyl', [0, 0, 0], [0.06, 0.2, 0.06], '#8a4a2c');
        for (const [y, w] of [
          [0.15, 0.32],
          [0.42, 0.25],
          [0.66, 0.17],
        ])
          add('lowcone', [0, y, 0], [w, 0.4, w], '#2f8a8a');
      });
      put(-0.62, 0, -1.5, () => {
        add('lowcyl', [0, 0, 0], [0.26, 0.95, 0.26], '#8d6fb8');
        add('lowcone', [0, 0.95, 0], [0.36, 0.42, 0.36], '#d84f3c');
        add('lowbox', [0.38, 0.28, 0], [0.6, 0.56, 0.3], '#7d60a8');
        for (let i = 0; i < 3; i++) add('lowbox', [0.2 + i * 0.2, 0.6, 0.1], [0.1, 0.12, 0.1], '#7d60a8');
        add('lowbox', [0, 0.62, 0.24], [0.09, 0.16, 0.04], '#f7cf4a');
      });
      add('lowball', [1.2, -0.2, -1.8], [1.0, 0.7, 0.5], '#5a3f94');
      add('lowball', [-1.5, -0.2, -1.9], [0.9, 0.6, 0.5], '#5a3f94');
      add('lowball', [0.66, 1.26, -1.9], 0.21, '#f7d25a');
      for (const [x, y] of [
        [-0.9, 1.3],
        [-0.2, 1.48],
        [1.2, 1.1],
        [0.2, 1.2],
        [-1.3, 1.0],
      ])
        add('star', [x, y, -1.95], [0.045, 0.045, 0.05], '#fff0b8');
      for (const [x, z] of [
        [-0.78, 0.35],
        [0.84, 0.33],
      ]) {
        add('ring', [x, 0.17, z], [0.1, 0.12, 0.5], '#f7cf4a', [0, 0.5, 0]);
      }
    },
  };
  S[id]();
  return root;
}
