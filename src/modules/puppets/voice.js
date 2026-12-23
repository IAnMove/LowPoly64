// A puppet's voice: the sentence becomes syllables, each with a pitch and an opening of the mouth.
const AB = { a: 1, e: 0.72, i: 0.42, o: 0.8, u: 0.45 },
  FO = { a: [800, 1250], e: [480, 1900], i: [300, 2300], o: [480, 900], u: [330, 750] };
const plain = (s) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
export function syllables(say, pace) {
  const R = [];
  let t = 0.12;
  for (const p of say.split(/\s+/)) {
    for (const s of plain(p).match(/[^aeiou]*[aeiou]+/g) || []) {
      const v = s.match(/[aeiou]+/)[0],
        q = [...v].sort((a, b) => AB[b] - AB[a])[0],
        d = pace * (0.85 + 0.12 * v.length + 0.12 * (p.length < 3));
      R.push({ t, d, v: q, a: AB[q], s: /^[^aeiou]*[stcfzjxg]/.test(s) });
      t += d;
    }
    t += pace * 0.22;
    if (/[.!?,:]$/.test(p)) {
      t += /,$/.test(p) ? 0.18 : 0.36;
      if (R.length) R.at(-1).fin = /\?$/.test(p) ? 1 : -1;
    }
  }
  R.total = t;
  return R;
}
export function speak(ctx, S, voice, t0, dest = ctx.destination) {
  const o = ctx.createOscillator(),
    o2 = ctx.createOscillator(),
    out = ctx.createGain(),
    env = ctx.createGain(),
    f1 = ctx.createBiquadFilter(),
    f2 = ctx.createBiquadFilter(),
    lp = ctx.createBiquadFilter(),
    g2 = ctx.createGain();
  o.type = 'sawtooth';
  o2.type = 'square';
  f1.type = f2.type = 'bandpass';
  f1.Q.value = 5;
  f2.Q.value = 8;
  g2.gain.value = 0.55;
  lp.type = 'lowpass';
  lp.frequency.value = 3600;
  env.gain.value = 0;
  out.gain.value = 1.8;
  const m2 = ctx.createGain();
  m2.gain.value = 0.25;
  o2.connect(m2);
  for (const f of [f1, f2]) {
    o.connect(f);
    m2.connect(f);
  }
  f1.connect(env);
  f2.connect(g2).connect(env);
  env.connect(lp).connect(out).connect(dest);
  const N = ctx.createBuffer(1, ctx.sampleRate * 0.08, ctx.sampleRate),
    d = N.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  S.forEach((s, i) => {
    const t = t0 + s.t,
      F = voice.tone * (1 + voice.wave * (0.22 * Math.sin(i * 1.9) + 0.12 * Math.sin(i * 0.7)) + (s.fin === 1 ? 0.35 : s.fin ? -0.15 : 0));
    for (const [q, r] of [
      [o, 1],
      [o2, 0.503],
    ]) {
      q.frequency.setTargetAtTime(F * r * 1.06, t, 0.02);
      q.frequency.setTargetAtTime(F * r * (s.fin === 1 ? 1.3 : 0.92), t + s.d * 0.4, 0.05);
    }
    f1.frequency.setTargetAtTime(FO[s.v][0], t, 0.018);
    f2.frequency.setTargetAtTime(FO[s.v][1], t, 0.025);
    env.gain.setTargetAtTime(0.9, t + 0.015, 0.014);
    env.gain.setTargetAtTime(0, t + s.d * 0.72, 0.028);
    if (s.s) {
      const n = ctx.createBufferSource(),
        h = ctx.createBiquadFilter(),
        g = ctx.createGain();
      n.buffer = N;
      h.type = 'highpass';
      h.frequency.value = 3200;
      g.gain.value = 0.09;
      n.connect(h).connect(g).connect(out);
      n.start(Math.max(0, t - 0.03));
    }
  });
  o.start(t0);
  o2.start(t0);
  o.stop(t0 + S.total + 0.4);
  o2.stop(t0 + S.total + 0.4);
  return () => {
    out.gain.value = 0;
    try {
      o.stop();
      o2.stop();
    } catch {}
  };
}
