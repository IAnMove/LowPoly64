// Voz de títere: convierte la frase en sílabas; cada una da un tono y una apertura de boca.
const AB = { a: 1, e: .72, i: .42, o: .8, u: .45 }, FO = { a: [800, 1250], e: [480, 1900], i: [300, 2300], o: [480, 900], u: [330, 750] };
const llano = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function silabas(frase, ritmo) {
  const R = []; let t = .12;
  for (const p of frase.split(/\s+/)) {
    for (const s of llano(p).match(/[^aeiou]*[aeiou]+/g) || []) { const v = s.match(/[aeiou]+/)[0], q = [...v].sort((a, b) => AB[b] - AB[a])[0], d = ritmo * (.85 + .12 * v.length + .12 * (p.length < 3)); R.push({ t, d, v: q, a: AB[q], s: /^[^aeiou]*[stcfzjxg]/.test(s) }); t += d; }
    t += ritmo * .22; if (/[.!?,:]$/.test(p)) { t += /,$/.test(p) ? .18 : .36; if (R.length) R.at(-1).fin = /\?$/.test(p) ? 1 : -1; }
  }
  R.total = t; return R;
}
export function hablar(ctx, S, voz, t0, dest = ctx.destination) {
  const o = ctx.createOscillator(), o2 = ctx.createOscillator(), sal = ctx.createGain(), env = ctx.createGain(), f1 = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), g2 = ctx.createGain();
  o.type = 'sawtooth'; o2.type = 'square'; f1.type = f2.type = 'bandpass'; f1.Q.value = 5; f2.Q.value = 8; g2.gain.value = .55; lp.type = 'lowpass'; lp.frequency.value = 3600; env.gain.value = 0; sal.gain.value = 1.8;
  const m2 = ctx.createGain(); m2.gain.value = .25; o2.connect(m2); for (const f of [f1, f2]) { o.connect(f); m2.connect(f); } f1.connect(env); f2.connect(g2).connect(env); env.connect(lp).connect(sal).connect(dest);
  const N = ctx.createBuffer(1, ctx.sampleRate * .08, ctx.sampleRate), d = N.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  S.forEach((s, i) => {
    const t = t0 + s.t, F = voz.tono * (1 + voz.onda * (.22 * Math.sin(i * 1.9) + .12 * Math.sin(i * .7)) + (s.fin === 1 ? .35 : s.fin ? -.15 : 0));
    for (const [q, r] of [[o, 1], [o2, .503]]) { q.frequency.setTargetAtTime(F * r * 1.06, t, .02); q.frequency.setTargetAtTime(F * r * (s.fin === 1 ? 1.3 : .92), t + s.d * .4, .05); }
    f1.frequency.setTargetAtTime(FO[s.v][0], t, .018); f2.frequency.setTargetAtTime(FO[s.v][1], t, .025);
    env.gain.setTargetAtTime(.9, t + .015, .014); env.gain.setTargetAtTime(0, t + s.d * .72, .028);
    if (s.s) { const n = ctx.createBufferSource(), h = ctx.createBiquadFilter(), g = ctx.createGain(); n.buffer = N; h.type = 'highpass'; h.frequency.value = 3200; g.gain.value = .09; n.connect(h).connect(g).connect(sal); n.start(Math.max(0, t - .03)); }
  });
  o.start(t0); o2.start(t0); o.stop(t0 + S.total + .4); o2.stop(t0 + S.total + .4); return () => { sal.gain.value = 0; try { o.stop(); o2.stop(); } catch {} };
}
