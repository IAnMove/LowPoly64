// A small theatre: velvet curtain, painted wooden board and studio light with a back light.
import * as THREE from 'three';
import { sculpt, box, ellipsoid } from './mesh.js';
import { fleece } from './fabric.js';

function roomLight(r) {
  const s = new THREE.Scene(),
    p = (c, i, w, h, x, y, z) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide }),
      );
      m.position.set(x, y, z);
      m.lookAt(0, 0, 0);
      s.add(m);
    };
  s.background = new THREE.Color(0x2a1a14);
  p(0xfff0dc, 9, 5, 4, -6, 6, 7);
  p(0xffd9b0, 3, 3, 6, 9, 2, 4);
  p(0xbfd4ff, 4, 7, 2, 0, 8, -7);
  return new THREE.PMREMGenerator(r).fromScene(s, 0.03).texture;
}
export function buildSet(scene, r) {
  scene.background = new THREE.Color(0x5a1420);
  scene.environment = roomLight(r);
  scene.environmentIntensity = 0.42;
  const key = new THREE.DirectionalLight(0xffe6c8, 2.7);
  key.position.set(-4.5, 6.5, 8);
  key.target.position.set(0, 0.8, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -5.5, right: 5.5, top: 4.5, bottom: -4, near: 1, far: 22 });
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.035;
  key.shadow.radius = 5;
  const fill = new THREE.HemisphereLight(0xffe9d6, 0x8a3a3a, 0.75),
    c1 = new THREE.DirectionalLight(0xffd0a0, 2.4),
    c2 = new THREE.DirectionalLight(0xa9c8ff, 1.9);
  c1.position.set(6, 5, -5);
  c2.position.set(-6, 4.5, -4.5);
  scene.add(key, key.target, fill, c1, c2);

  // The curtain and its folds.
  const g = new THREE.PlaneGeometry(30, 14, 660, 20),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      k = 0.5 + 0.5 * Math.cos(x * 0.33);
    p.setZ(
      i,
      Math.sin(x * 5.2 + Math.sin(x * 1.7) * 1.3 + y * 0.05) * 0.17 +
        Math.sin(x * 11 + y * 0.12) * 0.04 +
        k * 0.1 +
        Math.max(0, Math.abs(x) - 5.5) ** 2 * 0.11,
    );
  }
  g.computeVertexNormals();
  const tm = new THREE.MeshPhysicalMaterial({
      color: 0xb87612,
      roughness: 0.95,
      sheen: 0.6,
      sheenRoughness: 0.45,
      sheenColor: 0xffb850,
      envMapIntensity: 0.3,
    }),
    curtain = new THREE.Mesh(g, tm);
  curtain.position.set(0, 2.2, -2.75);
  curtain.receiveShadow = true;
  scene.add(curtain);

  // The board: painted planks with a felt edge.
  const t = document.createElement('canvas');
  t.width = 2048;
  t.height = 512;
  const c = t.getContext('2d');
  c.fillStyle = '#0f5a5e';
  c.fillRect(0, 0, 2048, 512);
  for (let y = 0; y < 512; y += 128) {
    c.fillStyle = `rgba(${y % 256 ? '255,255,255' : '0,20,30'},.06)`;
    c.fillRect(0, y, 2048, 128);
    for (let i = 0; i < 90; i++) {
      c.strokeStyle = `rgba(${i % 2 ? '0,30,35' : '120,210,200'},${0.05 + Math.random() * 0.1})`;
      c.lineWidth = 0.5 + Math.random() * 1.6;
      const v = y + 4 + Math.random() * 120;
      c.beginPath();
      c.moveTo(0, v);
      for (let x = 0; x <= 2048; x += 64) c.lineTo(x, v + Math.sin(x * 0.004 + i) * 4);
      c.stroke();
    }
    c.fillStyle = 'rgba(0,15,20,.75)';
    c.fillRect(0, y, 2048, 4);
  }
  const tx = new THREE.CanvasTexture(t);
  tx.colorSpace = THREE.SRGBColorSpace;
  tx.anisotropy = 8;
  tx.wrapS = THREE.RepeatWrapping;
  tx.repeat.set(2, 2);
  tx.wrapT = THREE.RepeatWrapping;
  const board = new THREE.Mesh(new THREE.BoxGeometry(14, 6, 0.16), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.6 }));
  board.position.set(0, -3.1, 1.12);
  board.castShadow = board.receiveShadow = true;
  scene.add(board);
  const edge = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.13, 14, 10, 24),
    new THREE.MeshPhysicalMaterial({ color: 0xb3202c, roughness: 0.95, sheen: 1, sheenColor: 0xff8a80, sheenRoughness: 0.5 }),
  );
  edge.rotation.z = Math.PI / 2;
  edge.position.set(0, -0.06, 1.12);
  edge.castShadow = edge.receiveShadow = true;
  scene.add(edge);
  const u = { uTono: { value: 0 }, uLargoPelo: { value: 1 } },
    ball = sculpt({ pieces: [{ d: ellipsoid(0, 0, 0, 0.12, 0.12, 0.12), c: 0xffcf4a }], box: [-0.2, -0.2, -0.2, 0.2, 0.2, 0.2], cell: 0.015 });
  for (let i = -8; i <= 8; i++) {
    const b = fleece(ball, u, {}, { nap: 0.05, layers: 12, grain: 2.4 });
    b.position.set(i * 0.8, -0.3, 1.24);
    scene.add(b);
  }
  return { curtain };
}
