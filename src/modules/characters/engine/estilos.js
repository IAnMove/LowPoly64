// El estilo va aparte: el mismo personaje sale de espuma, de cripta o cute. Cada uno decide proporciones, telas, colores, ojos y luz.
const lim = (v, a, b) => Math.max(a, Math.min(b, v));
export const aRGB = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255), aHex = c => '#' + c.map(v => Math.round(lim(v, 0, 1) * 255).toString(16).padStart(2, '0')).join('');
const hsl = ([r, g, b]) => { const M = Math.max(r, g, b), m = Math.min(r, g, b), l = (M + m) / 2, d = M - m; if (!d) return [0, 0, l]; const s = d / (1 - Math.abs(2 * l - 1)), h = M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h, s, l]; };
const rgb = ([h, s, l]) => { const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(h % 2 - 1)), m = l - c / 2, q = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][Math.floor(h) % 6]; return q.map(v => v + m); };
const tinte = f => c => { const q = hsl(aRGB(c)); return aHex(rgb(f(q))); };
export const ESTILOS = {
  dibujo: { nombre: 'Dibujo animado', cabeza: 1.18, pierna: 1, brazo: 1, grosor: 1.02, mano: 1.05, ojo: 1.05, abreOjos: .5, hunde: .38, boca: 1, cuello: .9, rubor: .5,
    color: tinte(([h, s, l]) => [h, lim(s * 1.08, 0, .9), lim(l * 1.02, .08, .92)]), grano: .12, arruga: 0,
    materia: m => ({ ...m, arr: 0, por: .02, gri: 0, san: .35, rug: Math.max(.42, m.rug ?? .5) }),
    ojos: o => o.brillo ? o : { ...o, iris2: undefined, blanco: '#fbf8f2', pupila: o.pupila || 'redonda', tam: .62, abarca: .8, venas: 0, chispa: 1 }, dedo: .19, dedos: 4, grosorDedo: .044, garra: 0, pelo: .9 },
  espuma: { nombre: 'Espuma', cabeza: 1.12, pierna: .9, brazo: 1, grosor: 1.12, mano: 1.15, ojo: 1.15, hunde: .3, boca: 1.15, cuello: 1,
    color: tinte(([h, s, l]) => [h, lim(s * 1.15, 0, .92), lim(l, .1, .88)]), forro: { nap: .03, capas: 12, grano: 3.2, dentro: 0x5c1220 }, dentro: 0x5c1220, grano: .5,
    materia: m => ({ ...m, arr: 0, por: .05, gri: 0, esc: 0, san: .15 }), arruga: 0,
    ojos: o => o.brillo ? o : { iris: '#0d0b0d', iris2: '#0d0b0d', blanco: '#f6f1e6', pupila: 'nada', abarca: .5, venas: 0, chispa: 0 }, dedo: .2, dedos: 4, grosorDedo: .05, garra: 0, pelo: 1 },
  cripta: { nombre: 'Cripta', cabeza: 1, pierna: 1.05, brazo: 1.12, grosor: .92, mano: 1.1, ojo: .95, hunde: .6, boca: 1.1, cuello: 1.1,
    color: tinte(([h, s, l]) => [h, s * .72, lim(l * .82, .05, .74)]), grano: 1, arruga: 1, materia: m => m, humedo: .35,
    ojos: o => ({ venas: .5, abarca: .85, ...o }), dedo: .27, dedos: 4, grosorDedo: .034, garra: .09, pelo: 1.15 },
  cute: { nombre: 'Cute', cabeza: 1.42, pierna: .62, brazo: .72, grosor: 1.25, mano: .95, ojo: .84, separa: 1.28, abreOjos: .7, hunde: .3, boca: .62, cuello: .5, bajaOjos: .16, rubor: 1,
    color: tinte(([h, s, l]) => [h, lim(s * .95 + .04, 0, .85), lim(.3 + l * .66, .16, .93)]), forro: { nap: .017, capas: 9, grano: 4.6, dentro: 0x9c3a4c }, dentro: 0x9c3a4c, grano: .4, arruga: 0,
    materia: m => ({ ...m, arr: 0, por: 0, gri: 0, esc: 0, san: .4, rug: Math.min(m.rug ?? .5, .5) }),
    ojos: o => o.brillo ? { ...o, chispa: 1 } : { iris: '#3a2430', iris2: '#1c1018', blanco: '#2a1a22', pupila: 'redonda', tam: .72, abarca: 1.35, venas: 0, chispa: 1 }, dedo: .1, dedos: 3, grosorDedo: .055, garra: 0, pelo: .75 },
};
