import { Box3, Vector3 } from 'three';

const fmt = (n) => String(+n.toFixed(4));
const xml = (value) =>
  String(value)
    .replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])
    .replace(/[\u0000-\u001f]/g, ' ');
const cross = (a, b, p) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);

// Clip a projected edge against the triangle's half planes and depth plane.
// Only the interval behind the triangle is hidden. This also works for a
// hole exposing geometry further back and for interpenetrating assemblies.
function occlusion(a, b, t) {
  let start = 0,
    end = 1;
  const { points: p, normal: n } = t;
  for (let i = 0; i < 4; i++) {
    const v = p[i % 3],
      w = p[(i + 1) % 3];
    const signed = (x) =>
      i === 3 ? n.x * (v.x - x.x) + n.y * (v.y - x.y) + n.z * (v.z - x.z) - 1e-5 : cross(v, w, x);
    const f = signed(a),
      g = signed(b);
    if (f < 0 && g < 0) return;
    if (f < 0) start = Math.max(start, f / (f - g));
    if (g < 0) end = Math.min(end, f / (f - g));
    if (end <= start) return;
  }
  return [start, end];
}

function linework(triangles, project) {
  const edges = new Map(),
    faces = [];
  for (const triangle of triangles) {
    const points = triangle.map(project);
    const [a, b, c] = points;
    if (cross(a, b, c) <= 1e-8) continue;
    const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    faces.push({ points, normal, box: new Box3().setFromPoints(points) });
    for (let i = 0; i < 3; i++) {
      const p = points[i],
        q = points[(i + 1) % 3];
      const key = [p, q]
        .map((v) => v.toArray().map(fmt).join(','))
        .sort()
        .join('/');
      const edge = edges.get(key);
      if (!edge) edges.set(key, { p, q, normal, count: 1, crease: false });
      else {
        edge.count++;
        if (edge.normal.dot(normal) < 0.99999) edge.crease = true;
      }
    }
  }
  const lines = [];
  for (const { p, q, count, crease } of edges.values()) {
    if (count > 1 && !crease) continue;
    const bounds = new Box3().setFromPoints([p, q]);
    let visible = [[0, 1]];
    for (const t of faces) {
      const { min, max } = t.box;
      if (
        max.z <= bounds.min.z ||
        min.x > bounds.max.x ||
        max.x < bounds.min.x ||
        min.y > bounds.max.y ||
        max.y < bounds.min.y
      )
        continue;
      const clip = occlusion(p, q, t);
      if (!clip) continue;
      const [from, to] = clip;
      visible = visible.flatMap(([a, b]) => {
        if (from >= b || to <= a) return [[a, b]];
        return [...(from > a ? [[a, from]] : []), ...(to < b ? [[to, b]] : [])];
      });
      if (!visible.length) break;
    }
    const xy = (t) => fmt(p.x + (q.x - p.x) * t) + ' ' + fmt(-p.y - (q.y - p.y) * t);
    for (const [a, b] of visible) if (b - a > 1e-6) lines.push('M' + xy(a) + 'L' + xy(b));
  }
  return lines.join('');
}

export function workshopDrawing(group, es = true) {
  const bounds = new Box3().setFromObject(group, true);
  const center = bounds.getCenter(new Vector3());
  const [w, h, d] = bounds.getSize(new Vector3()).toArray();
  const scale = 320 / Math.max(w, h, d);
  const triangles = [];
  group.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const {
      index,
      attributes: { position },
    } = mesh.geometry;
    const vertex = (i) =>
      new Vector3()
        .fromBufferAttribute(position, index ? index.getX(i) : i)
        .applyMatrix4(mesh.matrixWorld)
        .sub(center)
        .multiplyScalar(scale);
    for (let i = 0; i < (index?.count ?? position.count); i += 3) {
      if (triangles.length >= 3200)
        throw new Error(
          es ? 'El plano admite hasta 3200 triángulos.' : 'Drawings support up to 3200 triangles.',
        );
      triangles.push([vertex(i), vertex(i + 1), vertex(i + 2)]);
    }
  });
  const labels = es ? ['ALZADO', 'PERFIL DERECHO', 'PLANTA'] : ['FRONT', 'RIGHT SIDE', 'TOP'];
  const views = [
    [w, h, (p) => p],
    [d, h, (p) => new Vector3(-p.z, p.y, p.x)],
    [w, d, (p) => new Vector3(p.x, -p.z, p.y)],
  ];
  const panels = views.map(([width, height, project], i) => {
    const a = (width * scale) / 2,
      b = (height * scale) / 2;
    return (
      '<g transform="translate(' +
      (245 + i * 465) +
      ' 300)">' +
      '<text y="-193" font-weight="bold">' +
      labels[i] +
      '</text>' +
      '<path d="' +
      linework(triangles, project) +
      '" stroke="#173042" stroke-width="1.35" stroke-linejoin="round" fill="none"/>' +
      '<path d="M-' +
      a +
      ' ' +
      (b + 5) +
      'V185 M' +
      a +
      ' ' +
      (b + 5) +
      'V185 M-' +
      a +
      ' 180 H' +
      a +
      ' M' +
      (a + 5) +
      ' -' +
      b +
      'H185 M' +
      (a + 5) +
      ' ' +
      b +
      'H185 M180 -' +
      b +
      'V' +
      b +
      '" stroke="#158178" fill="none"/>' +
      '<text y="201">' +
      fmt(width) +
      '</text><text transform="translate(199 0) rotate(-90)">' +
      fmt(height) +
      '</text></g>'
    );
  });
  const title = xml(group.name);
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="1420" height="560" viewBox="0 0 1420 560">' +
    '<title>' +
    title +
    '</title><rect width="1420" height="560" fill="#fafcf9"/>' +
    '<path d="M28 76 H1392 M28 526 H1392 M478 89 V514 M943 89 V514" stroke="#abc5c2"/>' +
    '<g font-family="monospace" fill="#155e5b" font-size="15"><text x="33" y="52" font-size="22">' +
    title +
    '</text>' +
    '<text x="1386" y="51" text-anchor="end">RETROVISOR  /  ' +
    (es ? 'UNIDADES DE ESCENA' : 'SCENE UNITS') +
    '</text>' +
    '<g text-anchor="middle">' +
    panels.join('') +
    '</g></g></svg>'
  );
}
