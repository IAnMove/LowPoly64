/* One character: a skinned GLB with a single picture, its clips and its pose. */
/* exported loadActor, kit */
// ── Small matrix kit, column major ─────────────────────────────────
const kit = {
  mul: (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
  compose: ([x, y, z], [i, j, k, w], [sx, sy, sz] = [1, 1, 1]) => new Float32Array([
    (1 - 2 * (j * j + k * k)) * sx, 2 * (i * j + k * w) * sx, 2 * (i * k - j * w) * sx, 0,
    2 * (i * j - k * w) * sy, (1 - 2 * (i * i + k * k)) * sy, 2 * (j * k + i * w) * sy, 0,
    2 * (i * k + j * w) * sz, 2 * (j * k - i * w) * sz, (1 - 2 * (i * i + j * j)) * sz, 0, x, y, z, 1]),
  turn: (yaw) => [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)],
  // A camera on a circle around a point, for the portrait of who speaks.
  orbit: ([x, y, z], yaw, far, slope) => {
    const s = Math.sin(yaw), c = Math.cos(yaw), f = 1 / slope, n = far * .2, l = far * 4;
    return kit.mul(new Float32Array([f, 0, 0, 0, 0, f, 0, 0, 0, 0, (l + n) / (n - l), -1, 0, 0, 2 * l * n / (n - l), 0]),
      new Float32Array([c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, -(c * x - s * z), -y, -(s * x + c * z) - far, 1]));
  },
  picture: async (url) => { const i = new Image(); i.src = url; await i.decode(); return i; },
  texture: (gl, image, filter, mips) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    if (mips) gl.generateMipmap(gl.TEXTURE_2D);
    for (const [k, v] of [['MIN_FILTER', mips ? gl.LINEAR_MIPMAP_LINEAR : filter], ['MAG_FILTER', filter], ['WRAP_S', gl.CLAMP_TO_EDGE], ['WRAP_T', gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], v);
    return t;
  },
};

const loadActor = async (gl, base64, height) => {
  const { mul, compose } = kit;
  const raw = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)), size = new DataView(raw.buffer).getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(raw.subarray(20, 20 + size))), start = 28 + size;
  const read = (id) => {
    const a = doc.accessors[id], v = doc.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type];
    const T = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType], from = start + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return new T(raw.slice(from, from + a.count * n * T.BYTES_PER_ELEMENT).buffer);
  };
  const body = doc.nodes.find((n) => n.mesh !== undefined), { attributes, indices } = doc.meshes[body.mesh].primitives[0];
  const skin = doc.skins?.[0], joints = skin?.joints ?? [], inverse = skin ? read(skin.inverseBindMatrices) : [];
  const parent = new Map(); doc.nodes.forEach((n, i) => n.children?.forEach((c) => parent.set(c, i)));
  const clips = Object.fromEntries((doc.animations ?? []).map((a) => {
    const channels = a.channels.map((c) => { const s = a.samplers[c.sampler]; return { ...c.target, step: s.interpolation === 'STEP', times: read(s.input), values: read(s.output) }; });
    return [a.name, { loop: a.extras?.loop !== false, speed: a.extras?.speed ?? 0, end: Math.max(...channels.map((c) => c.times.at(-1))), channels }];
  }));
  const image = doc.bufferViews[doc.images[0].bufferView], sharp = doc.samplers?.[0]?.magFilter !== 9729;
  const coat = kit.texture(gl, await kit.picture(URL.createObjectURL(new Blob([raw.slice(start + image.byteOffset, start + image.byteOffset + image.byteLength)], { type: 'image/png' }))), sharp ? gl.NEAREST : gl.LINEAR, !sharp);
  const positions = read(attributes.POSITION), owner = attributes.JOINTS_0 === undefined ? [] : read(attributes.JOINTS_0), skull = joints.findIndex((id) => doc.nodes[id].name === 'head');
  const all = [Infinity, -Infinity], face = { lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] }; let reach = 0;
  const measure = (use) => { for (let i = 0; i < positions.length / 3; i++) if (use(i)) for (let k = 0; k < 3; k++) { const v = positions[i * 3 + k]; face.lo[k] = Math.min(face.lo[k], v); face.hi[k] = Math.max(face.hi[k], v); } };
  for (let i = 0; i < positions.length; i += 3) { all[0] = Math.min(all[0], positions[i + 1]); all[1] = Math.max(all[1], positions[i + 1]); reach = Math.max(reach, Math.abs(positions[i]) * .6); }
  const [low, high] = all, scale = height / (high - low);
  measure(skull < 0 ? (i) => positions[i * 3 + 1] > high - (high - low) * .4 : (i) => owner[i * 4] === skull);
  if (face.lo[0] === Infinity) measure(() => true);

  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const attribute = (slot, id, n, type) => { if (id === undefined) return; const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, read(id), gl.STATIC_DRAW); gl.enableVertexAttribArray(slot); gl.vertexAttribPointer(slot, n, type, false, 0, 0); };
  attribute(0, attributes.POSITION, 3, gl.FLOAT); attribute(1, attributes.NORMAL, 3, gl.FLOAT); attribute(2, attributes.TEXCOORD_0, 2, gl.FLOAT);
  attribute(3, attributes.JOINTS_0, 4, gl.UNSIGNED_BYTE); attribute(4, attributes.WEIGHTS_0, 4, gl.FLOAT);
  // Without weights every point follows the first bone, which never moves.
  if (!skin) gl.vertexAttrib4f(4, 1, 0, 0, 0);
  const index = Uint32Array.from(read(indices)); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
  gl.bindVertexArray(null);

  const me = { x: 0, y: 0, z: 0, yaw: 0, clip: 'idle', before: 'idle', time: 0, beforeTime: 0, blend: 1, rate: 1 };
  const play = (name) => { if (me.clip === name || !clips[name]) return; Object.assign(me, { before: me.clip, beforeTime: me.time, clip: name, time: 0, blend: 0 }); };
  const pose = () => {
    const values = new Map();
    const apply = (name, time, weight) => {
      const clip = clips[name]; if (!clip) return;
      const t = clip.loop ? time % clip.end : Math.min(time, clip.end);
      for (const { node, path, step, times, values: v } of clip.channels) {
        const n = path === 'rotation' ? 4 : 3, key = node + path;
        if (step) { let k = 0; while (k < times.length - 1 && times[k + 1] <= t) k++; if (weight > .5) values.set(key, [...v.subarray(k * n, k * n + n)]); continue; }
        let k = 0; while (k < times.length - 2 && times[k + 1] < t) k++;
        const u = Math.max(0, Math.min(1, (t - times[k]) / (times[k + 1] - times[k]))), old = values.get(key), out = [];
        for (let c = 0; c < n; c++) { const x = v[k * n + c] * (1 - u) + v[(k + 1) * n + c] * u; out.push(old ? old[c] * (1 - weight) + x * weight : x); }
        values.set(key, out);
      }
    };
    // Cross-fade between the last clip and the current one.
    if (me.blend < 1) apply(me.before, me.beforeTime, 1);
    apply(me.clip, me.time, me.blend);
    const world = new Map();
    const matrix = (i) => {
      if (world.has(i)) return world.get(i);
      const n = doc.nodes[i], q = values.get(i + 'rotation') ?? n.rotation ?? [0, 0, 0, 1], l = Math.hypot(...q);
      const m = compose(values.get(i + 'translation') ?? n.translation ?? [0, 0, 0], q.map((x) => x / l), values.get(i + 'scale') ?? n.scale), up = parent.get(i);
      const r = up === undefined ? m : mul(matrix(up), m); world.set(i, r); return r;
    };
    const out = new Float32Array(16 * Math.max(1, joints.length)); if (!joints.length) out.set(compose([0, 0, 0], [0, 0, 0, 1]));
    joints.forEach((id, k) => out.set(mul(matrix(id), inverse.subarray(k * 16, k * 16 + 16)), k * 16));
    return out;
  };
  const extras = doc.scenes?.[0]?.extras ?? {};
  return {
    me, clips, play, coat, vao, count: index.length, bones: Math.max(1, joints.length), radius: Math.max(.24, reach * scale), lines: extras.says ?? [],
    // The feet keep pace with the ground: speed is how fast the clip walks.
    pace(speed) { const own = (clips[me.clip]?.speed ?? 0) * scale; me.rate = own && speed ? Math.max(.6, Math.min(1.7, speed / own)) : 1; },
    tick(dt) { me.time += dt * me.rate; me.beforeTime += dt; me.blend = Math.min(1, me.blend + dt / .14); me.matrices = undefined; },
    get pose() { return me.matrices ??= pose(); },
    get place() { return mul(compose([me.x, me.y, me.z], kit.turn(me.yaw), [scale, scale, scale]), compose([0, -low, 0], [0, 0, 0, 1])); },
    // Head and shoulders, in the space of the model itself.
    get portrait() {
      const c = face.lo.map((v, k) => (v + face.hi[k]) / 2), tall = face.hi[1] - face.lo[1], wide = Math.max(tall, (face.hi[0] - face.lo[0]) * .9);
      return kit.orbit([c[0], c[1] - tall * .06, c[2]], .38, wide * 2.6, .25);
    },
  };
};
