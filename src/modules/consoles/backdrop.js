import * as T from 'three';
import { modelKit } from './sculpt.js';
import { sign } from './station.js';

// Distant scenery and weather are preview layers. Keep them separate from
// the editable models so framing the selection stays useful in the editor.
function landscape(kit) {
  const { part, post, rock, box, random } = kit;
  part('MAR', 0, 0, 0, () => {
    box('#2bbfd5', 0, -1.806, -1, 166, 0.1, 56);
    for (let i = 0; i < 425; i++) {
      const x = (random() - 0.5) * 58,
        z = random() * 36 - 30;
      box(i % 4 ? '#4ce0e4' : '#a0fbef', x, -1.746, z, 0.32 + random() * 1.89, 0.017, 0.06 + random() * 0.16);
    }
  });
  for (let k = 0; k < 15; k++) {
    const x = (k - 7) * 4.87,
      z = -22 - random() * 14;
    part('COLINAS', x, -2, z, () => {
      const height = 2.41 + 5.4 * random();
      rock('#69b6b6', 0, 0.17, 0, 6.561, height * 0.82, 4.277, [0, 0.5, 0]);
      rock('#91d889', 0, height * 0.396, 0, 4.491, height * 0.487, 3.35, [0.11, 0, 0.09]);
    });
  }
  for (let k = 0; k < 12; k++) {
    const x = (k - 5.5) * 7.38,
      z = -17 - random() * 14,
      y = 3.82 + random() * 2.96;
    part('NUBE', x, y, z, () => {
      for (let j = -2; j <= 2; j++)
        rock('#fffde8', j * 0.915, -0.137 * Math.abs(j), 0, 1.446, 1.391 - 0.404 * Math.abs(j), 1.226);
    });
  }
  for (const [x, z, r] of [
    [-8.86, -8.6, 1.66],
    [6.272, -13.458, 2.31],
    [12.735, -11.44, 2.298],
    [0.76, -16.877, 1.42],
    [-16.1, -16, 3.316],
  ]) {
    part('ISLOTE', x, -1.729, z, () => {
      post('#83a084', 0, 0.259 * r, 0, r, 0.961 * r, 0.61 * r, 9);
      post('#a8d951', 0, 0.565 * r, 0, r, 0.924 * r, 0.164 * r, 9);
      for (let i = -1; i <= 1; i++) {
        const h = (1.21 - 0.224 * Math.abs(i)) * r;
        post('#499954', i * r * 0.48, 0.625 * r + h * 0.31, 0, 0.35 * r, 0, h, 7);
        post('#72bf51', i * r * 0.48, 0.763 * r + h * 0.48, 0, 0.281 * r, 0, h * 0.95, 7);
      }
    });
  }
}
function city(kit) {
  const { part, box, glow, post, beam, random } = kit;
  for (let row = 0; row < 3; row++) {
    for (let i = -9; i <= 9; i++) {
      const depth = -9 - row * 7.6 - random() * 3,
        x = i * (1.759 + row * 0.898);
      part('TORRE', x, 0, depth, () => {
        const w = 1.32 + row * 0.862 + random() * 0.89,
          h = 0.3 + random() * 3.85 + row * 0.639;
        const tone = ['#191b3e', '#2e2952', '#4e3868'][row];
        box(tone, 0, (h - 5) / 2, 0, w, h + 5, 2.15);
        box(tone, w * 0.211, h + 0.176, 0, w * 0.275, 0.42, 1.735);
        for (let n = 0; n < 8; n++) {
          const win = random();
          for (let j = -2; j <= 2; j++)
            if (random() > 0.46) {
              glow(
                win < 0.32 ? '#cf8cb7' : win < 0.66 ? '#f6b672' : '#669fce',
                j * w * 0.158,
                h - 0.315 - 0.411 * n,
                1.086,
                w * 0.087,
                0.143,
                0.024,
              );
            }
        }
        if (i % 3 === 0) {
          post(tone, 0, h + 0.585, 0, 0.055, 0.039, 1.29, 4);
          glow('#ff2c68', 0, h + 1.271, 0, 0.115, 0.189, 0.129);
        }
        if (i % 4 === 1) glow('#ed4e98', -0.419 * w, h - 1, 1.126, 0.126, 2.257, 0.024);
      });
    }
  }
  for (const x of [-8.06, 8.236]) {
    part('NEON', x, 5.068, -7.73, () => {
      box('#211d40', 0, 0, 0, 2.76, 1.305, 0.292);
      sign(glow, x > 0 ? 'ION' : 'VEX', x > 0 ? '#21dedb' : '#ff60ae', 0, 0.095, 0.167, 0.193);
      glow('#ce4a9f', 0, -0.494, 0.16, 2.312, 0.052, 0.035);
      for (const s of [1, -1]) box('#0f1b32', s * 0.86, -1.851, 0, 0.14, 2.512, 0.14);
    });
  }
  for (const z of [-6.3, -8.92])
    part('CATENARIA', 0, 0, z, () => {
      for (const x of [-9, 0, 9]) {
        box('#171632', x, 1.773, 0, 0.127, 6.087, 0.151);
        box('#222446', x, 4.478, 0, 1.031, 0.149, 0.197);
        for (const s of [-1, 1]) glow('#ff5a7e', x + s * 0.473, 4.578, 0, 0.098, 0.161, 0.1);
      }
      for (let i = -12; i < 12; i++) {
        const point = (j) => [j * 1.5, 4.59 - 0.506 * Math.abs(Math.sin((j * Math.PI) / 6)), 0];
        beam('#1c1b33', point(i), point(i + 1), 0.034);
      }
    });
  part('TREN', -40, 0, -5.363, () => {
    for (let i = -2; i <= 2; i++) {
      const center = 5.46 * i;
      box('#182539', center, 0.677, 0, 5.441, 1.899, 1.302);
      box('#7695ad', center, 1.293, 0, 5.296, 2.167, 1.6);
      box('#364968', center, 2.416, 0, 5.319, 0.224, 1.713);
      glow('#fa5670', center, 0.814, 0.811, 5.276, 0.208, 0.062);
      for (let n = -3; n <= 3; n++) {
        const x = center + n * 0.703;
        if (Math.abs(n) === 2) box('#273550', x, 1.22, 0.837, 0.596, 1.948, 0.075);
        glow(Math.abs(n) === 2 ? '#88dee9' : '#fff0a9', x, 1.606, 0.898, 0.514, 0.657, 0.063);
      }
    }
  });
}
function backdropMeshes(kit) {
  const root = new T.Group();
  const material = new T.MeshBasicMaterial({ vertexColors: true });
  const ink = new T.Color();
  for (const { name, position, geometry, faceColors } of kit.definition.pieces) {
    const points = [],
      colors = [];
    geometry.faces.forEach((f, i) => {
      ink.set(faceColors[i]);
      for (const id of f) {
        points.push(...geometry.vertices[id]);
        colors.push(ink.r, ink.g, ink.b);
      }
    });
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(points, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    const mesh = new T.Mesh(geo, material);
    mesh.name = name;
    mesh.position.fromArray(position);
    root.add(mesh);
  }
  return root;
}
export function backdrop(id, variant) {
  const night = id === 'ps1',
    snow = variant === 'snow',
    autumn = variant === 'autumn';
  const kit = modelKit(
    'Panorama',
    night ? 107 : 164,
    autumn
      ? {
          '#69b6b6': '#957295',
          '#91d889': '#ad879e',
          '#fffde8': '#ffdfb3',
          '#2bbfd5': '#559fb6',
          '#a8d951': '#e7ab48',
          '#499954': '#a7453b',
          '#72bf51': '#ea8e37',
          '#4ce0e4': '#ecb1a9',
        }
      : snow
        ? { '#191b3e': '#24466a', '#2e2952': '#365986', '#4e3868': '#5d81b2' }
        : {},
  );
  if (night) city(kit);
  else landscape(kit);
  const root = backdropMeshes(kit);
  const train = root.getObjectByName('TREN');
  const sky = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      depthWrite: false,
      depthTest: false,
      uniforms: {
        high: { value: new T.Color(snow ? '#193677' : autumn ? '#d66a9c' : night ? '#392251' : '#268cea') },
        low: { value: new T.Color(snow ? '#83d9dd' : autumn ? '#ffeb78' : night ? '#ff6b91' : '#fff6c6') },
      },
      vertexShader: 'varying vec2 xy;void main(){xy=uv;gl_Position=vec4(position.xy,1.,1.);}',
      fragmentShader: `varying vec2 xy;
    uniform vec3 high,low;
    void main(){
      vec3 sky=mix(low,high,smoothstep(.59,1.05,xy.y));
      gl_FragColor=vec4(sky,1.);
      #include <colorspace_fragment>
    }`,
    }),
  );
  sky.frustumCulled = false;
  sky.renderOrder = -100;
  root.add(sky);
  if (night || autumn) {
    const moon = new T.Mesh(
      new T.CircleGeometry(1.113, 20),
      new T.MeshBasicMaterial({ color: snow ? '#ecffff' : '#ffdaa1', fog: false }),
    );
    moon.position.set(autumn ? 1.781 : 4.975, autumn ? 4.661 : 5.201, -14.25);
    root.add(moon);
  }
  const stars = [];
  const rain = night && !snow;
  for (let i = 0; i < (night ? 460 : 58); i++) {
    const x = kit.random() * 20 - 10,
      y = kit.random() * 8,
      z = kit.random() * 13 - 8;
    stars.push(x, y, z);
    if (rain) stars.push(x + 0.024, y + 0.177, z);
  }
  const particles = new T.BufferGeometry();
  particles.setAttribute('position', new T.Float32BufferAttribute(stars, 3));
  const dust = rain
    ? new T.LineSegments(
        particles,
        new T.LineBasicMaterial({ color: '#90bde8', transparent: true, opacity: 0.32, depthWrite: false }),
      )
    : new T.Points(
        particles,
        new T.PointsMaterial({
          color: snow ? '#ffffff' : autumn ? '#ff9229' : '#ffffbb',
          size: snow ? 0.067 : autumn ? 0.104 : 0.049,
          transparent: true,
          opacity: snow ? 0.833 : 0.91,
          depthWrite: false,
        }),
      );
  root.add(dust);
  return {
    root,
    animate(t, dt) {
      if (train) train.position.x = Math.min(43, -46 + ((t + 1.1) % 12) * 10.17);
      const pos = particles.attributes.position;
      for (let i = 0; i < pos.count; i += rain ? 2 : 1) {
        const y = (pos.getY(i) + dt * (rain ? -5.65 : snow ? -1.04 : autumn ? -0.81 : 0.26) + 8) % 8;
        const x = stars[i * 3] + (rain ? y * 0.136 : 0.368 * Math.sin(i + t * 0.77));
        pos.setY(i, y);
        pos.setX(i, x);
        if (rain) {
          pos.setX(i + 1, x + 0.024);
          pos.setY(i + 1, y + 0.177);
        }
      }
      pos.needsUpdate = true;
    },
  };
}
