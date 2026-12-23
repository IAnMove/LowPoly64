// Escribe un GLB (glTF 2.0) a mano: solo lo que hace falta para una marioneta con huesos, texturas y clips.
const TIPO = { Float32Array: 5126, Uint32Array: 5125, Uint16Array: 5123, Int16Array: 5122, Uint8Array: 5121 };
const POR = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

export class Glb {
  constructor() { this.trozos = []; this.largo = 0; this.j = { asset: { version: '2.0', generator: 'Taller de marionetas' }, scene: 0, scenes: [], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [], textures: [], images: [], samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }], skins: [], animations: [] }; this.ext = new Set(); }
  vista(datos, destino) {
    const b = new Uint8Array(datos.buffer, datos.byteOffset, datos.byteLength), v = { buffer: 0, byteOffset: this.largo, byteLength: b.length };
    if (destino) v.target = destino;
    this.trozos.push(b); this.largo += b.length; const falta = (4 - this.largo % 4) % 4; if (falta) { this.trozos.push(new Uint8Array(falta)); this.largo += falta; }
    return this.j.bufferViews.push(v) - 1;
  }
  dato(a, type, { destino, normalizado, rango } = {}) {
    const n = POR[type], q = { bufferView: this.vista(a, destino), componentType: TIPO[a.constructor.name], count: a.length / n, type };
    if (normalizado) q.normalized = true;
    if (rango) { q.min = Array(n).fill(Infinity); q.max = Array(n).fill(-Infinity); for (let i = 0; i < a.length; i++) { const k = i % n; if (a[i] < q.min[k]) q.min[k] = a[i]; if (a[i] > q.max[k]) q.max[k] = a[i]; } }
    return this.j.accessors.push(q) - 1;
  }
  textura(bytes, mimeType, name) { const image = this.j.images.push({ bufferView: this.vista(bytes), mimeType, name }) - 1; return this.j.textures.push({ sampler: 0, source: image }) - 1; }
  usa(...e) { e.forEach(x => this.ext.add(x)); }
  fin() {
    const j = this.j; if (this.ext.size) j.extensionsUsed = [...this.ext]; j.buffers = [{ byteLength: this.largo }];
    for (const k of Object.keys(j)) if (Array.isArray(j[k]) && !j[k].length) delete j[k];
    let t = new TextEncoder().encode(JSON.stringify(j)); const relleno = (4 - t.length % 4) % 4, total = 12 + 8 + t.length + relleno + 8 + this.largo, s = new Uint8Array(total), d = new DataView(s.buffer);
    d.setUint32(0, 0x46546c67, true); d.setUint32(4, 2, true); d.setUint32(8, total, true); d.setUint32(12, t.length + relleno, true); d.setUint32(16, 0x4e4f534a, true); s.set(t, 20); s.fill(32, 20 + t.length, 20 + t.length + relleno);
    let o = 20 + t.length + relleno; d.setUint32(o, this.largo, true); d.setUint32(o + 4, 0x004e4942, true); o += 8; for (const b of this.trozos) { s.set(b, o); o += b.length; }
    return s;
  }
}

// PNG propio: el del lienzo estropea el color donde la transparencia es baja.
const TABLA = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
export async function png(rgba, w, h) {
  const f = new Uint8Array(h * (w * 4 + 1));
  for (let y = 0; y < h; y++) { const o = y * (w * 4 + 1); f[o] = 1; for (let x = 0; x < w * 4; x++) { const v = rgba[y * w * 4 + x]; f[o + 1 + x] = x < 4 ? v : v - rgba[y * w * 4 + x - 4]; } }
  const z = new Uint8Array(await new Response(new Blob([f]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  const bloque = (n, d) => { const b = new Uint8Array(12 + d.length), v = new DataView(b.buffer); v.setUint32(0, d.length); for (let i = 0; i < 4; i++) b[4 + i] = n.charCodeAt(i); b.set(d, 8); let c = 0xffffffff; for (let i = 4; i < 8 + d.length; i++) c = TABLA[(c ^ b[i]) & 255] ^ c >>> 8; v.setUint32(8 + d.length, ~c >>> 0); return b; };
  const cab = new Uint8Array(13), v = new DataView(cab.buffer); v.setUint32(0, w); v.setUint32(4, h); cab.set([8, 6, 0, 0, 0], 8);
  return new Uint8Array(await new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), bloque('IHDR', cab), bloque('IDAT', z), bloque('IEND', new Uint8Array())]).arrayBuffer());
}
export async function jpg(rgba, w, h, calidad = .92) {
  const c = new OffscreenCanvas(w, h), d = new Uint8ClampedArray(rgba); for (let i = 3; i < d.length; i += 4) d[i] = 255;
  c.getContext('2d').putImageData(new ImageData(d, w, h), 0, 0); return new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: calidad })).arrayBuffer());
}
