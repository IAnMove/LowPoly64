/* A fixed-camera scene in the way of the first survival games. The picture
   and its depth were rendered once. The characters are drawn live. */
/* global DATA, kit, loadActor, playableSound */
(async () => {
  const $ = (s) => document.querySelector(s), canvas = $('canvas'), [W, H] = DATA.size;
  canvas.width = W; canvas.height = H;
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, stencil: true, preserveDrawingBuffer: true });
  if (!gl) { $('#hint').textContent = DATA.text.webgl; return; }
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, sound = playableSound();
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

  // ── Backgrounds: the picture, its depth, and the same picture unlit ─
  const cameras = [];
  for (const c of DATA.cameras) {
    const [color, depth, dim] = await Promise.all([c.color, c.depth, c.dim ?? c.color].map(kit.picture));
    const probe = document.createElement('canvas'); probe.width = W; probe.height = H;
    const context = probe.getContext('2d', { willReadFrequently: true }); context.drawImage(depth, 0, 0);
    const bytes = context.getImageData(0, 0, W, H).data, values = new Float32Array(W * H);
    for (let i = 0; i < values.length; i++) values[i] = (bytes[i * 4] * 65536 + bytes[i * 4 + 1] * 256 + bytes[i * 4 + 2]) / 16777215;
    cameras.push({ ...c, vp: kit.mul(c.projection, c.view), color: kit.texture(gl, color, gl.LINEAR), dim: kit.texture(gl, dim, gl.LINEAR), depth: kit.texture(gl, depth, gl.NEAREST), values });
  }
  const back = program(`out vec2 uv;void main(){vec2 p=vec2(gl_VertexID%2,gl_VertexID/2);uv=vec2(p.x,1.-p.y);gl_Position=vec4(p*2.-1.,0,1);}`,
    `in vec2 uv;uniform sampler2D color,dim,depth;uniform float flame;out vec4 o;void main(){vec3 lit=texture(color,uv).rgb,low=texture(dim,uv).rgb;o=vec4(low+(lit-low)*flame,1);vec3 d=floor(texture(depth,uv).rgb*255.+.5);gl_FragDepth=dot(d,vec3(65536,256,1))/16777215.;}`);

  // ── Characters ───────────────────────────────────────────────────
  const hero = await loadActor(gl, DATA.glb, DATA.height), cast = [];
  for (const c of DATA.cast ?? []) cast.push(Object.assign(await loadActor(gl, c.glb, DATA.height * (c.tall ?? 1)), { name: c.name, home: c.at[2], at: c.at, rest: 4 + 5 * Math.random() }));
  const actors = [hero, ...cast], lights = DATA.light.points.slice(0, 6), bones = Math.max(...actors.map((a) => a.bones));
  const skinning = `layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec2 t;layout(location=3)in vec4 j;layout(location=4)in vec4 w;
    uniform mat4 vp,model,bones[${bones}];mat4 pose(){return model*(bones[int(j.x)]*w.x+bones[int(j.y)]*w.y+bones[int(j.z)]*w.z+bones[int(j.w)]*w.w);}`;
  const actor = program(`${skinning}out vec2 uv;out vec3 normal,at;out float far;void main(){mat4 m=pose();vec4 q=m*vec4(p,1);at=q.xyz;normal=mat3(m)*n;uv=t;gl_Position=vp*q;far=gl_Position.w;}`,
    `in vec2 uv;in vec3 normal,at;in float far;uniform sampler2D coat;uniform vec3 ambient,sun,way;uniform vec4 lamp[7];uniform vec3 glow[7],mist;uniform vec2 haze;out vec4 o;
    void main(){vec3 n=normalize(normal),c=pow(texture(coat,uv).rgb,vec3(2.2)),l=ambient*(.8+.2*n.y)+sun*max(0.,dot(n,way));
    for(int i=0;i<${lights.length};i++){vec3 d=lamp[i].xyz-at;float r=length(d);l+=glow[i]*max(0.,dot(n,d/r))/max(r*r,.05)*pow(max(0.,1.-pow(r/lamp[i].w,4.)),2.);}
    o=vec4(mix(pow(min(c*l/3.14159,1.),vec3(1./2.2)),mist,smoothstep(haze.x,haze.y,far)),1);}`);
  // The body laid flat on the floor, away from the main light.
  const shade = program(`${skinning}uniform vec3 lean;void main(){vec4 q=pose()*vec4(p,1);q.xz-=lean.xy*max(0.,q.y-lean.z);q.y=lean.z+.012;gl_Position=vp*q;gl_Position.z-=.0006*gl_Position.w;}`, 'uniform float dark;out vec4 o;void main(){o=vec4(0,0,0,dark);}');
  const blob = program(`uniform mat4 vp;uniform vec4 spot;out vec2 q;void main(){q=vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.;gl_Position=vp*vec4(spot.x+q.x*spot.w,spot.y+.015,spot.z+q.y*spot.w,1);gl_Position.z-=.0006*gl_Position.w;}`,
    `in vec2 q;out vec4 o;void main(){o=vec4(0,0,0,.42*smoothstep(1.,.15,length(q)));}`);
  const motes = program(`uniform mat4 vp;uniform vec3 lo,hi;uniform float time;out float a;float h(float n){return fract(sin(n)*43758.5453);}
    void main(){float i=float(gl_VertexID);vec3 s=vec3(h(i*1.7+.1),h(i*2.3+.7),h(i*3.1+.3));vec3 q=mix(lo,hi,fract(s+vec3(.011,.008,.009)*time*(.4+s.zxy)))+.14*sin(time*(.3+s)+6.28*s.yzx);
    gl_Position=vp*vec4(q,1);gl_PointSize=clamp(${(H * .02).toFixed(1)}/gl_Position.w,1.5,6.);a=.35+.35*sin(time*(.5+s.x)+i);}`, 'in float a;uniform vec3 tint;out vec4 o;void main(){o=vec4(tint*a*smoothstep(1.,.2,length(gl_PointCoord*2.-1.)),1);}');

  // ── Walkable floor ───────────────────────────────────────────────
  const g = DATA.grid, floors = new Float32Array(Uint8Array.from(atob(g.floor), (c) => c.charCodeAt(0)).buffer);
  const floorAt = (x, z) => { const i = Math.floor((x - g.x) / g.cell), k = Math.floor((z - g.z) / g.cell); return i < 0 || k < 0 || i >= g.nx || k >= g.nz ? NaN : floors[k * g.nx + i]; };
  const { me } = hero, body = .42 * DATA.height / 1.6;
  const free = (x, z, y) => [[0, 0], [.16, 0], [-.16, 0], [0, .16], [0, -.16]].every(([a, b]) => Math.abs(floorAt(x + a, z + b) - y) < .42)
    // Nobody walks through a neighbour, but whoever stands too near can leave.
    && cast.every(({ me: n }) => Math.hypot(x - n.x, z - n.z) > Math.min(body, Math.hypot(me.x - n.x, me.z - n.z)));
  const stand = (who, [x, z, yaw]) => Object.assign(who.me, { x, z, yaw, y: floorAt(x, z) });
  stand(hero, DATA.start); cast.forEach((n) => stand(n, n.at));
  const box = { lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] };
  floors.forEach((y, q) => { if (Number.isFinite(y)) [g.x + (q % g.nx) * g.cell, y, g.z + Math.floor(q / g.nx) * g.cell].forEach((v, k) => { box.lo[k] = Math.min(box.lo[k], v); box.hi[k] = Math.max(box.hi[k], v + (k === 1 ? 2.2 : 0)); }); });

  let view = 0, bad = 0, heading = 0, held = false, action, frames = 0, clock = 0, near, talk;
  const project = (c, x, y, z) => { const m = c.vp, w = m[3] * x + m[7] * y + m[11] * z + m[15]; return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, (m[2] * x + m[6] * y + m[10] * z + m[14]) / w * .5 + .5, w]; };
  const seen = (c) => [.15, .5, .9].filter((h) => {
    const [x, y, d, w] = project(c, me.x, me.y + h * DATA.height, me.z);
    if (w <= 0 || Math.abs(x) > .94 || Math.abs(y) > .96) return false;
    return d <= c.values[Math.min(H - 1, Math.floor((.5 - y / 2) * H)) * W + Math.min(W - 1, Math.floor((x / 2 + .5) * W))] + 1e-4;
  }).length;

  // ── Talking ──────────────────────────────────────────────────────
  const panel = $('#talk'), words = panel.querySelector('span'), call = $('#near'), key = $('[data-act=talk]');
  const face = (who, x, z, k) => { const want = Math.atan2(x - who.me.x, z - who.me.z), turn = Math.atan2(Math.sin(want - who.me.yaw), Math.cos(want - who.me.yaw)); who.me.yaw += turn * k; };
  const speak = () => {
    if (!talk) {
      if (!near) return;
      const lines = near.lines.length ? near.lines : DATA.text.lines.map((l) => l.replace('{name}', near.name));
      talk = { who: near, lines, line: 0, shown: 0, pitch: 170 + [...near.name].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 251, 7) };
      action = undefined; hero.play('idle'); panel.hidden = false; panel.querySelector('b').textContent = near.name; call.hidden = true; near.play('talk');
    } else if (talk.shown < talk.lines[talk.line].length) { talk.shown = talk.lines[talk.line].length; }
    else if (++talk.line < talk.lines.length) { talk.shown = 0; sound.page(); talk.who.play('talk'); }
    else { talk.who.play('wave'); talk.who.rest = 6; panel.hidden = true; talk = undefined; return; }
    $('#said').textContent = near.name + ': ' + talk.lines[talk.line];
    words.textContent = talk.lines[talk.line].slice(0, Math.floor(talk.shown));
  };

  // ── Controls ─────────────────────────────────────────────────────
  const keys = new Set(), stick = { x: 0, y: 0, run: false };
  const names = { ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ShiftLeft: 'run', ShiftRight: 'run' };
  const moves = { Space: 'jump', KeyE: 'talk', KeyF: 'attack', KeyR: 'cheer', Enter: 'talk' };
  const act = (name) => {
    if (talk || name === 'talk' && near) { speak(); return; }
    if (name === 'talk') name = 'wave';
    if (!action && hero.clips[name]) { hero.play(name); action = { name, end: hero.clips[name].loop ? 2 : hero.clips[name].end }; if (name === 'jump' || name === 'attack') sound.whoosh(); }
  };
  const wake = () => sound.start(DATA.cameras.some((c) => c.dim)); addEventListener('pointerdown', wake); addEventListener('keydown', wake);
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('button') && (e.code === 'Space' || e.code === 'Enter')) return;
    if (names[e.code]) keys.add(names[e.code]); else if (moves[e.code]) { if (!e.repeat) act(moves[e.code]); } else if (e.code === 'KeyC') { view = (view + 1) % cameras.length; bad = -2; } else if (e.code === 'KeyM') $('#mute').click(); else return;
    e.preventDefault();
  });
  addEventListener('keyup', (e) => keys.delete(names[e.code])); addEventListener('blur', () => keys.clear());
  document.querySelectorAll('[data-act]').forEach((b) => { b.onclick = () => { act(b.dataset.act); canvas.focus(); }; });
  panel.onclick = speak; $('#mute').onclick = (e) => e.currentTarget.setAttribute('aria-pressed', String(!sound.mute()));
  const pad = $('#pad');
  const drag = (e) => { const r = pad.getBoundingClientRect(); stick.x = (e.clientX - r.left) / r.width * 2 - 1; stick.y = 1 - (e.clientY - r.top) / r.height * 2; const l = Math.hypot(stick.x, stick.y); stick.run = l > .8; if (l > 1) { stick.x /= l; stick.y /= l; } pad.style.setProperty('--x', stick.x); pad.style.setProperty('--y', -stick.y); };
  const release = () => { stick.x = stick.y = 0; pad.style.setProperty('--x', 0); pad.style.setProperty('--y', 0); };
  pad.onpointerdown = (e) => { pad.setPointerCapture(e.pointerId); drag(e); }; pad.onpointermove = (e) => { if (pad.hasPointerCapture(e.pointerId)) drag(e); }; pad.onpointerup = pad.onpointercancel = release;

  function neighbours(dt) {
    let best = 1.45 * DATA.height / 1.6; near = talk?.who;
    for (const n of cast) {
      const far = Math.hypot(n.me.x - me.x, n.me.z - me.z), close = far < 2.6 * DATA.height / 1.6;
      if (!talk && far < best) { best = far; near = n; }
      if (talk?.who === n) face(n, me.x, me.z, Math.min(1, dt * 6)); else if (close) face(n, me.x, me.z, Math.min(1, dt * 2)); else face(n, n.me.x + Math.sin(n.home), n.me.z + Math.cos(n.home), Math.min(1, dt * 2));
      if (close && !n.met) { n.met = true; n.rest = 0; }
      n.tick(dt); n.rest -= dt;
      const clip = n.clips[n.me.clip];
      if (talk?.who === n) { if (talk.shown >= talk.lines[talk.line].length) n.play('idle'); }
      else if (n.me.clip === 'idle' ? n.rest <= 0 : clip && n.me.time > (clip.loop ? n.me.clip === 'dance' ? 6 : 2.4 : clip.end)) { n.play(n.me.clip === 'idle' ? close || Math.random() < .5 ? 'wave' : Math.random() < .5 && n.clips.dance ? 'dance' : 'cheer' : 'idle'); n.rest = 9 + 9 * Math.random(); }
    }
    if (talk) {
      face(hero, talk.who.me.x, talk.who.me.z, Math.min(1, dt * 8));
      const line = talk.lines[talk.line], before = Math.floor(talk.shown); talk.shown = Math.min(line.length, talk.shown + dt * 32);
      if (Math.floor(talk.shown) !== before) { words.textContent = line.slice(0, Math.floor(talk.shown)); if (Math.floor(talk.shown / 3) !== Math.floor(before / 3) && /\p{L}/u.test(line[before] ?? '')) sound.voice(talk.pitch); }
    }
    key.hidden = !near; const shown = near && !talk; call.hidden = !shown;
    if (shown) { const [x, y] = project(cameras[view], near.me.x, near.me.y + DATA.height * 1.12, near.me.z); call.style.left = Math.max(22, Math.min(78, x * 50 + 50)) + '%'; call.style.top = Math.max(8, 50 - y * 50) + '%'; call.querySelector('span').textContent = near.name; }
  }
  function step(dt) {
    clock += dt;
    let x = stick.x + keys.has('r') - keys.has('l'), y = stick.y + keys.has('u') - keys.has('d'); const l = Math.hypot(x, y);
    const moving = !talk && l > .2 && (!action || action.name === 'jump'), run = keys.has('run') || stick.run;
    // The direction of a held key survives a camera cut, as in the originals.
    if (!moving) held = false; else if (!held) { held = true; heading = cameras[view].bearing; }
    if (moving) {
      const want = Math.atan2(x, y) + heading, turn = Math.atan2(Math.sin(want - me.yaw), Math.cos(want - me.yaw)); me.yaw += turn * Math.min(1, dt * 12);
      const speed = (run ? 3.1 : 1.35) * DATA.height / 1.7 * dt, dx = Math.sin(me.yaw) * speed, dz = Math.cos(me.yaw) * speed;
      if (free(me.x + dx, me.z + dz, me.y)) { me.x += dx; me.z += dz; } else if (free(me.x + dx, me.z, me.y)) me.x += dx; else if (free(me.x, me.z + dz, me.y)) me.z += dz;
      const f = floorAt(me.x, me.z); if (Number.isFinite(f)) me.y += (f - me.y) * Math.min(1, dt * 14);
    }
    const stride = hero.clips[me.clip]?.end / 2, foot = Math.floor(me.time / stride);
    hero.pace(moving && !action ? (run ? 3.1 : 1.35) * DATA.height / 1.7 : 0);
    hero.tick(dt);
    // Two footfalls in every cycle.
    if (moving && !action && (me.clip === 'walk' || me.clip === 'run') && Math.floor(me.time / stride) !== foot) sound.foot(run);
    if (action && me.time >= action.end) { if (action.name === 'jump') sound.foot(true); action = undefined; }
    if (!action) hero.play(moving ? run ? 'run' : 'walk' : 'idle');
    neighbours(dt);
    const now = seen(cameras[view]); bad = now === 3 ? Math.min(bad, 0) : bad + dt;
    if (bad > (now ? .6 : .2)) { const best = cameras.map((c, i) => [i === view ? now : seen(c), i]).sort((a, b) => b[0] - a[0])[0]; if (best[0] > now) { view = best[1]; bad = 0; } }
  }

  // ── Drawing ──────────────────────────────────────────────────────
  const { way, sun, ambient } = DATA.light, sum = (v) => v[0] + v[1] + v[2], share = sum(sun) / (sum(sun) + sum(ambient) + 1e-6);
  const slope = Math.min(1.2, Math.hypot(way[0], way[2]) / Math.max(.05, way[1])), flat = Math.hypot(way[0], way[2]) || 1;
  const strongest = lights[0]?.color ?? ambient, peak = Math.max(...strongest, 1e-6), tint = strongest.map((v) => .22 + .4 * v / peak);
  const waver = calm || !DATA.cameras.some((c) => c.dim) ? 0 : strongest[0] > strongest[2] * 1.3 ? .16 : .04;
  const put = (p, who, vp, place) => { gl.uniformMatrix4fv(uniform(p, 'vp'), false, vp); gl.uniformMatrix4fv(uniform(p, 'model'), false, place); gl.uniformMatrix4fv(uniform(p, 'bones'), false, who.pose); gl.bindVertexArray(who.vao); gl.drawElements(gl.TRIANGLES, who.count, gl.UNSIGNED_INT, 0); gl.bindVertexArray(null); };
  const light = (l, points, flame, fog) => {
    gl.uniform3fv(uniform(actor, 'ambient'), l.ambient); gl.uniform3fv(uniform(actor, 'sun'), l.sun); gl.uniform3fv(uniform(actor, 'way'), l.way);
    if (lights.length) { gl.uniform4fv(uniform(actor, 'lamp'), lights.flatMap((p) => [...p.at, p.range])); gl.uniform3fv(uniform(actor, 'glow'), lights.flatMap((p) => p.color.map((v) => points ? v * flame : 0))); }
    gl.uniform3fv(uniform(actor, 'mist'), DATA.fog.color); gl.uniform2f(uniform(actor, 'haze'), fog ? DATA.fog.near : 1e6, fog ? DATA.fog.far : 2e6);
  };
  const bind = (slot, texture) => { gl.activeTexture(gl.TEXTURE0 + slot); gl.bindTexture(gl.TEXTURE_2D, texture); };
  function draw() {
    const c = cameras[view], flame = 1 - waver * (.5 + .28 * Math.sin(clock * 11.3) * Math.sin(clock * 3.7) + .22 * Math.sin(clock * 23.1 + 1.3 * Math.sin(clock * 5.1)));
    gl.viewport(0, 0, W, H); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.clear(gl.STENCIL_BUFFER_BIT);
    gl.useProgram(back); gl.depthFunc(gl.ALWAYS); bind(0, c.color); bind(1, c.depth); bind(2, c.dim); gl.uniform1i(uniform(back, 'color'), 0); gl.uniform1i(uniform(back, 'depth'), 1); gl.uniform1i(uniform(back, 'dim'), 2); gl.uniform1f(uniform(back, 'flame'), flame);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    gl.useProgram(blob); gl.uniformMatrix4fv(uniform(blob, 'vp'), false, c.vp);
    for (const { me: a, radius } of actors) { gl.uniform4f(uniform(blob, 'spot'), a.x, a.y, a.z, radius); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    if (share > .15) {
      // Darken each pixel once, however many triangles land on it.
      gl.useProgram(shade); gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR); gl.uniform1f(uniform(shade, 'dark'), .5 * share);
      for (const a of actors) { gl.uniform3f(uniform(shade, 'lean'), way[0] / flat * slope, way[2] / flat * slope, a.me.y); put(shade, a, c.vp, a.place); }
      gl.disable(gl.STENCIL_TEST);
    }
    gl.depthMask(true); gl.disable(gl.BLEND);
    gl.useProgram(actor); gl.uniform1i(uniform(actor, 'coat'), 0); light(DATA.light, true, flame, true);
    for (const a of actors) { bind(0, a.coat); put(actor, a, c.vp, a.place); }
    if (!calm) { gl.useProgram(motes); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.uniformMatrix4fv(uniform(motes, 'vp'), false, c.vp); gl.uniform3fv(uniform(motes, 'lo'), box.lo); gl.uniform3fv(uniform(motes, 'hi'), box.hi); gl.uniform1f(uniform(motes, 'time'), clock); gl.uniform3fv(uniform(motes, 'tint'), tint); gl.drawArrays(gl.POINTS, 0, 60); gl.depthMask(true); gl.disable(gl.BLEND); }
    if (talk) {
      // The portrait of whoever speaks, in the frame above the words.
      const s = Math.round(H * .3), at = [Math.round(W * .04), Math.round(H * .33)];
      gl.enable(gl.SCISSOR_TEST); gl.scissor(...at, s, s); gl.viewport(...at, s, s); gl.clearColor(.09, .12, .2, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(actor); bind(0, talk.who.coat); light({ ambient: [1.5, 1.55, 1.75], sun: [2.3, 2.15, 1.9], way: [.42, .55, .72] }, false, 0, false);
      put(actor, talk.who, talk.who.portrait, kit.compose([0, 0, 0], [0, 0, 0, 1])); gl.disable(gl.SCISSOR_TEST);
    }
  }
  let last = 0;
  const frame = (t) => { const dt = Math.min(.05, (t - last) / 1000); last = t; step(dt); draw(); frames++; requestAnimationFrame(frame); };
  neighbours(0); draw(); canvas.focus();
  // Lets a test walk without waiting for real time.
  window.playable = { me, cast, get view() { return view; }, get frames() { return frames; }, get near() { return near?.name; }, get talking() { return talk && talk.lines[talk.line]; }, act, stand: (x, z, yaw = 0) => stand(hero, [x, z, yaw]), free: (x, z) => free(x, z, floorAt(x, z)),
    advance(seconds, held = []) { keys.clear(); held.forEach((k) => keys.add(k)); for (let t = 0; t < seconds; t += 1 / 30) step(1 / 30); keys.clear(); draw(); } };
  if (!window.playableStill) requestAnimationFrame(frame);
})();
