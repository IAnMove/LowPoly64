/* A fixed-camera scene in the way of the first survival games. The picture
   and its depth were rendered once. Only the character is drawn live. */
/* global DATA */
(async () => {
  const $ = (s) => document.querySelector(s), canvas = $('canvas'), [W, H] = DATA.size;
  canvas.width = W; canvas.height = H;
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true });
  if (!gl) { $('#hint').textContent = DATA.text.webgl; return; }

  // ── Small matrix kit, column major ───────────────────────────────
  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
  const compose = ([x, y, z], [i, j, k, w], [sx, sy, sz] = [1, 1, 1]) => new Float32Array([
    (1 - 2 * (j * j + k * k)) * sx, 2 * (i * j + k * w) * sx, 2 * (i * k - j * w) * sx, 0,
    2 * (i * j - k * w) * sy, (1 - 2 * (i * i + k * k)) * sy, 2 * (j * k + i * w) * sy, 0,
    2 * (i * k + j * w) * sz, 2 * (j * k - i * w) * sz, (1 - 2 * (i * i + j * j)) * sz, 0, x, y, z, 1]);
  const program = (vs, fs) => {
    const p = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s, '#version 300 es\nprecision highp float;' + source); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p); return p;
  };
  const uniform = (p, n) => gl.getUniformLocation(p, n);
  const picture = async (url) => { const i = new Image(); i.src = url; await i.decode(); return i; };
  const texture = (image, filter) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    for (const [k, v] of [['MIN_FILTER', filter], ['MAG_FILTER', filter], ['WRAP_S', gl.CLAMP_TO_EDGE], ['WRAP_T', gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], v);
    return t;
  };

  // ── Backgrounds ──────────────────────────────────────────────────
  const cameras = [];
  for (const c of DATA.cameras) {
    const [color, depth] = await Promise.all([picture(c.color), picture(c.depth)]);
    const probe = document.createElement('canvas'); probe.width = W; probe.height = H;
    const context = probe.getContext('2d', { willReadFrequently: true }); context.drawImage(depth, 0, 0);
    const bytes = context.getImageData(0, 0, W, H).data, values = new Float32Array(W * H);
    for (let i = 0; i < values.length; i++) values[i] = (bytes[i * 4] * 65536 + bytes[i * 4 + 1] * 256 + bytes[i * 4 + 2]) / 16777215;
    cameras.push({ ...c, vp: mul(c.projection, c.view), color: texture(color, gl.LINEAR), depth: texture(depth, gl.NEAREST), values });
  }
  const back = program(`out vec2 uv;void main(){vec2 p=vec2(gl_VertexID%2,gl_VertexID/2);uv=vec2(p.x,1.-p.y);gl_Position=vec4(p*2.-1.,0,1);}`,
    `in vec2 uv;uniform sampler2D color,depth;out vec4 o;void main(){o=vec4(texture(color,uv).rgb,1);vec3 d=floor(texture(depth,uv).rgb*255.+.5);gl_FragDepth=dot(d,vec3(65536,256,1))/16777215.;}`);

  // ── The character: one skinned GLB with a single texture ─────────
  const raw = Uint8Array.from(atob(DATA.glb), (c) => c.charCodeAt(0)), size = new DataView(raw.buffer).getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(raw.subarray(20, 20 + size))), start = 28 + size;
  const read = (id) => {
    const a = doc.accessors[id], v = doc.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type];
    const T = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType], from = start + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return new T(raw.slice(from, from + a.count * n * T.BYTES_PER_ELEMENT).buffer);
  };
  const body = doc.nodes.find((n) => n.mesh !== undefined), { attributes, indices } = doc.meshes[body.mesh].primitives[0];
  const skin = doc.skins?.[0], joints = skin?.joints ?? [], inverse = skin ? read(skin.inverseBindMatrices) : [];
  const parent = new Map(); doc.nodes.forEach((n, i) => n.children?.forEach((c) => parent.set(c, i)));
  const clips = Object.fromEntries((doc.animations ?? []).map((a) => [a.name, { loop: a.extras?.loop !== false, channels: a.channels.map((c) => ({ ...c.target, times: read(a.samplers[c.sampler].input), values: read(a.samplers[c.sampler].output) })) }]));
  const image = doc.bufferViews[doc.images[0].bufferView];
  const coat = texture(await picture(URL.createObjectURL(new Blob([raw.slice(start + image.byteOffset, start + image.byteOffset + image.byteLength)], { type: 'image/png' }))), gl.NEAREST);
  const positions = read(attributes.POSITION); let low = Infinity, high = -Infinity, reach = 0;
  for (let i = 0; i < positions.length; i += 3) { low = Math.min(low, positions[i + 1]); high = Math.max(high, positions[i + 1]); reach = Math.max(reach, Math.abs(positions[i]) * .6); }
  const scale = DATA.height / (high - low);
  const lights = DATA.light.points.slice(0, 6);
  const actor = program(`layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec2 t;layout(location=3)in vec4 j;layout(location=4)in vec4 w;
    uniform mat4 vp,model,bones[${Math.max(1, joints.length)}];out vec2 uv;out vec3 normal,at;out float far;
    void main(){mat4 s=${skin ? 'bones[int(j.x)]*w.x+bones[int(j.y)]*w.y+bones[int(j.z)]*w.z+bones[int(j.w)]*w.w' : 'mat4(1)'};mat4 m=model*s;vec4 q=m*vec4(p,1);at=q.xyz;normal=mat3(m)*n;uv=t;gl_Position=vp*q;far=gl_Position.w;}`,
  `in vec2 uv;in vec3 normal,at;in float far;uniform sampler2D coat;uniform vec3 ambient,sun,way;uniform vec4 lamp[7];uniform vec3 glow[7],mist;uniform vec2 haze;out vec4 o;
    void main(){vec3 n=normalize(normal),c=pow(texture(coat,uv).rgb,vec3(2.2)),l=ambient*(.8+.2*n.y)+sun*max(0.,dot(n,way));
    for(int i=0;i<${lights.length};i++){vec3 d=lamp[i].xyz-at;float r=length(d);l+=glow[i]*max(0.,dot(n,d/r))/max(r*r,.05)*pow(max(0.,1.-pow(r/lamp[i].w,4.)),2.);}
    o=vec4(mix(pow(min(c*l/3.14159,1.),vec3(1./2.2)),mist,smoothstep(haze.x,haze.y,far)),1);}`);
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const attribute = (slot, id, n, type) => { if (id === undefined) return; const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, read(id), gl.STATIC_DRAW); gl.enableVertexAttribArray(slot); gl.vertexAttribPointer(slot, n, type, false, 0, 0); };
  attribute(0, attributes.POSITION, 3, gl.FLOAT); attribute(1, attributes.NORMAL, 3, gl.FLOAT); attribute(2, attributes.TEXCOORD_0, 2, gl.FLOAT);
  attribute(3, attributes.JOINTS_0, 4, gl.UNSIGNED_BYTE); attribute(4, attributes.WEIGHTS_0, 4, gl.FLOAT);
  const index = Uint32Array.from(read(indices)); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  const blob = program(`uniform mat4 vp;uniform vec4 spot;out vec2 q;void main(){q=vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.;gl_Position=vp*vec4(spot.x+q.x*spot.w,spot.y+.015,spot.z+q.y*spot.w,1);gl_Position.z-=.0006*gl_Position.w;}`,
    `in vec2 q;out vec4 o;void main(){o=vec4(0,0,0,.5*smoothstep(1.,.15,length(q)));}`);

  const pose = (state, dt) => {
    // Cross-fade between the last clip and the current one.
    state.blend = Math.min(1, state.blend + dt / .14);
    const values = new Map();
    const apply = (name, time, weight) => {
      const clip = clips[name]; if (!clip) return;
      for (const { node, path, times, values: v } of clip.channels) {
        const end = times.at(-1), t = clip.loop ? time % end : Math.min(time, end), n = path === 'rotation' ? 4 : 3;
        let k = 0; while (k < times.length - 2 && times[k + 1] < t) k++;
        const u = Math.max(0, Math.min(1, (t - times[k]) / (times[k + 1] - times[k]))), key = node + path, old = values.get(key), out = [];
        for (let c = 0; c < n; c++) { const x = v[k * n + c] * (1 - u) + v[(k + 1) * n + c] * u; out.push(old ? old[c] * (1 - weight) + x * weight : x); }
        values.set(key, out);
      }
    };
    if (state.blend < 1) apply(state.before, state.beforeTime, 1);
    apply(state.clip, state.time, state.blend);
    const world = new Map();
    const matrix = (i) => {
      if (world.has(i)) return world.get(i);
      const n = doc.nodes[i], q = values.get(i + 'rotation') ?? n.rotation ?? [0, 0, 0, 1], l = Math.hypot(...q);
      const m = compose(values.get(i + 'translation') ?? n.translation ?? [0, 0, 0], q.map((x) => x / l), n.scale), up = parent.get(i);
      const r = up === undefined ? m : mul(matrix(up), m); world.set(i, r); return r;
    };
    const out = new Float32Array(16 * Math.max(1, joints.length));
    joints.forEach((id, k) => out.set(mul(matrix(id), inverse.subarray(k * 16, k * 16 + 16)), k * 16));
    return out;
  };

  // ── Walkable floor ───────────────────────────────────────────────
  const g = DATA.grid, floors = new Float32Array(Uint8Array.from(atob(g.floor), (c) => c.charCodeAt(0)).buffer);
  const floorAt = (x, z) => { const i = Math.floor((x - g.x) / g.cell), k = Math.floor((z - g.z) / g.cell); return i < 0 || k < 0 || i >= g.nx || k >= g.nz ? NaN : floors[k * g.nx + i]; };
  const free = (x, z, y) => [[0, 0], [.16, 0], [-.16, 0], [0, .16], [0, -.16]].every(([a, b]) => Math.abs(floorAt(x + a, z + b) - y) < .42);

  const me = { x: DATA.start[0], z: DATA.start[1], yaw: DATA.start[2], clip: 'idle', before: 'idle', time: 0, beforeTime: 0, blend: 1 };
  me.y = floorAt(me.x, me.z); let view = 0, bad = 0, heading = 0, held = false, action, frames = 0;
  const project = (c, x, y, z) => { const m = c.vp, w = m[3] * x + m[7] * y + m[11] * z + m[15]; return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, (m[2] * x + m[6] * y + m[10] * z + m[14]) / w * .5 + .5, w]; };
  const seen = (c) => [.15, .5, .9].filter((h) => {
    const [x, y, d, w] = project(c, me.x, me.y + h * DATA.height, me.z);
    if (w <= 0 || Math.abs(x) > .94 || Math.abs(y) > .96) return false;
    return d <= c.values[Math.min(H - 1, Math.floor((.5 - y / 2) * H)) * W + Math.min(W - 1, Math.floor((x / 2 + .5) * W))] + 1e-4;
  }).length;
  const keys = new Set(), stick = { x: 0, y: 0, run: false };
  const names = { ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ShiftLeft: 'run', ShiftRight: 'run' };
  const moves = { Space: 'jump', KeyE: 'wave', KeyF: 'attack' };
  const act = (name) => { if (!action && clips[name]) { play(name); action = { name, end: clips[name].channels[0].times.at(-1) }; } };
  const play = (name) => { if (me.clip === name || !clips[name]) return; Object.assign(me, { before: me.clip, beforeTime: me.time, clip: name, time: 0, blend: 0 }); };
  addEventListener('keydown', (e) => { if (names[e.code]) keys.add(names[e.code]); else if (moves[e.code]) act(moves[e.code]); else if (e.code === 'KeyC') { view = (view + 1) % cameras.length; bad = -2; } else return; e.preventDefault(); });
  addEventListener('keyup', (e) => keys.delete(names[e.code])); addEventListener('blur', () => keys.clear());
  document.querySelectorAll('[data-act]').forEach((b) => { b.onclick = () => act(b.dataset.act); });
  const pad = $('#pad');
  const drag = (e) => { const r = pad.getBoundingClientRect(); stick.x = (e.clientX - r.left) / r.width * 2 - 1; stick.y = 1 - (e.clientY - r.top) / r.height * 2; const l = Math.hypot(stick.x, stick.y); stick.run = l > .8; if (l > 1) { stick.x /= l; stick.y /= l; } pad.style.setProperty('--x', stick.x); pad.style.setProperty('--y', -stick.y); };
  const release = () => { stick.x = stick.y = 0; pad.style.setProperty('--x', 0); pad.style.setProperty('--y', 0); };
  pad.onpointerdown = (e) => { pad.setPointerCapture(e.pointerId); drag(e); }; pad.onpointermove = (e) => { if (pad.hasPointerCapture(e.pointerId)) drag(e); }; pad.onpointerup = pad.onpointercancel = release;

  function step(dt) {
    let x = stick.x + keys.has('r') - keys.has('l'), y = stick.y + keys.has('u') - keys.has('d'); const l = Math.hypot(x, y);
    const moving = l > .2 && (!action || action.name === 'jump'), run = keys.has('run') || stick.run;
    // The direction of a held key survives a camera cut, as in the originals.
    if (!moving) held = false; else if (!held) { held = true; heading = cameras[view].bearing; }
    if (moving) {
      const want = Math.atan2(x, y) + heading, turn = Math.atan2(Math.sin(want - me.yaw), Math.cos(want - me.yaw)); me.yaw += turn * Math.min(1, dt * 12);
      const speed = (run ? 3.1 : 1.35) * DATA.height / 1.7 * dt, dx = Math.sin(me.yaw) * speed, dz = Math.cos(me.yaw) * speed;
      if (free(me.x + dx, me.z + dz, me.y)) { me.x += dx; me.z += dz; } else if (free(me.x + dx, me.z, me.y)) me.x += dx; else if (free(me.x, me.z + dz, me.y)) me.z += dz;
      const f = floorAt(me.x, me.z); if (Number.isFinite(f)) me.y += (f - me.y) * Math.min(1, dt * 14);
    }
    me.time += dt; me.beforeTime += dt;
    if (action && me.time >= action.end) action = undefined;
    if (!action) play(moving ? run ? 'run' : 'walk' : 'idle');
    const now = seen(cameras[view]); bad = now === 3 ? Math.min(bad, 0) : bad + dt;
    if (bad > (now ? .6 : .2)) { const best = cameras.map((c, i) => [i === view ? now : seen(c), i]).sort((a, b) => b[0] - a[0])[0]; if (best[0] > now) { view = best[1]; bad = 0; } }
  }
  function draw(dt) {
    const c = cameras[view]; gl.viewport(0, 0, W, H); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.useProgram(back); gl.depthFunc(gl.ALWAYS); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, c.color); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, c.depth);
    gl.uniform1i(uniform(back, 'color'), 0); gl.uniform1i(uniform(back, 'depth'), 1); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.depthFunc(gl.LEQUAL);
    gl.useProgram(blob); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    gl.uniformMatrix4fv(uniform(blob, 'vp'), false, c.vp); gl.uniform4f(uniform(blob, 'spot'), me.x, me.y, me.z, Math.max(.24, reach * scale)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.depthMask(true); gl.disable(gl.BLEND);
    gl.useProgram(actor); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, coat); gl.uniform1i(uniform(actor, 'coat'), 0);
    gl.uniformMatrix4fv(uniform(actor, 'vp'), false, c.vp);
    gl.uniformMatrix4fv(uniform(actor, 'model'), false, mul(compose([me.x, me.y, me.z], [0, Math.sin(me.yaw / 2), 0, Math.cos(me.yaw / 2)], [scale, scale, scale]), compose([0, -low, 0], [0, 0, 0, 1])));
    gl.uniformMatrix4fv(uniform(actor, 'bones'), false, pose(me, dt));
    gl.uniform3fv(uniform(actor, 'ambient'), DATA.light.ambient); gl.uniform3fv(uniform(actor, 'sun'), DATA.light.sun); gl.uniform3fv(uniform(actor, 'way'), DATA.light.way);
    if (lights.length) { gl.uniform4fv(uniform(actor, 'lamp'), lights.flatMap((p) => [...p.at, p.range])); gl.uniform3fv(uniform(actor, 'glow'), lights.flatMap((p) => p.color)); }
    gl.uniform3fv(uniform(actor, 'mist'), DATA.fog.color); gl.uniform2f(uniform(actor, 'haze'), DATA.fog.near, DATA.fog.far);
    gl.bindVertexArray(vao); gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_INT, 0); gl.bindVertexArray(null);
  }
  let last = 0;
  const frame = (t) => { const dt = Math.min(.05, (t - last) / 1000); last = t; step(dt); draw(dt); frames++; requestAnimationFrame(frame); };
  draw(0); canvas.focus();
  // Lets a test walk without waiting for real time.
  window.playable = { me, get view() { return view; }, get frames() { return frames; }, act, advance(seconds, held = []) { keys.clear(); held.forEach((k) => keys.add(k)); for (let t = 0; t < seconds; t += 1 / 30) step(1 / 30); keys.clear(); draw(0); } };
  if (!window.playableStill) requestAnimationFrame(frame);
})();
