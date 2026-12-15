import { Box3, Vector3 } from 'three';
import { copyCount } from './object-schema.js';
import { rowIssue, skinIssue } from './object-layout-checks.js';

const directions = ['left', 'right', 'bottom', 'top', 'back', 'front'];
const EPS = 1e-6;
const clean = (x) => +x.toFixed(7) || 0;
const single = (p) => !p.repeat && !p.radial && !p.mirror;
const fixed = (p) => p.shape === 'band' || p.from || p.path;

export function partRows(group, { design, layout }) {
  let index = 0;
  return layout.map((row, i) => {
    const part = design.parts[i];
    const children = group.children.slice(index, index += row.pieces);
    const copies=copyCount(part);
    const perCopy = children.length / copies;
    const boxes = Array.from({ length: copies }, (_, j) => {
      const box = new Box3();
      for (const child of children.slice(j * perCopy, (j + 1) * perCopy)) box.expandByObject(child, true);
      return box;
    });
    const bounds = boxes.reduce((box, b) => box.union(b), new Box3());
    return { part, children, boxes, bounds, perCopy, i, path: '/parts/' + i };
  });
}

// A pair of AABBs meeting at a plane is not enough. Compare the projected
// triangles that actually lie in that plane. This excludes empty sockets,
// round tangencies and faces that only share a corner or an edge.
function planarFaces(nodes, axis, distance) {
  const x = (axis + 1) % 3, y = (axis + 2) % 3, result = [];
  for (const node of nodes) {
    const mesh = node.children[0], geo = mesh.geometry;
    const positions = geo.attributes.position, indices = geo.index;
    const points = Array.from({ length: positions.count }, (_, i) => {
      const p = new Vector3().fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld).toArray();
      return Math.abs(p[axis] - distance) < EPS ? [p[x],p[y]] : null;
    });
    const at = (i) => points[indices ? indices.getX(i) : i];
    const count = indices?.count ?? points.length;
    for (let i = 0; i < count; i += 3) {
      const a = at(i), b = at(i+1), c = at(i+2);
      if (a && b && c && Math.abs((b[0]-a[0])*(c[1]-a[1]) - (c[0]-a[0])*(b[1]-a[1])) > EPS * EPS)
        result.push([a,b,c]);
    }
  }
  return result;
}

function overlaps(a, b) {
  for (const points of [a,b]) {
    for (let i = 0; i < 3; i++) {
      const u = points[i], v = points[(i+1) % 3];
      const x = v[1]-u[1], y = u[0]-v[0];
      const dot = (p) => p[0]*x + p[1]*y;
      const p = a.map(dot), q = b.map(dot);
      if (Math.min(Math.max(...p),Math.max(...q)) - Math.max(Math.min(...p),Math.min(...q)) <= EPS * Math.hypot(x,y))
        return false;
    }
  }
  return true;
}

function contact(row, support, copy = 0, targetCopy) {
  const box = row.boxes[copy];
  const slice = (r, c) => c == null ? r.children : r.children.slice(c*r.perCopy, (c+1)*r.perCopy);
  const pin = row.part.attach?.pin;
  let members = slice(support, targetCopy);
  let base = targetCopy == null ? support.bounds : support.boxes[targetCopy];
  if (pin) {
    members = members.filter((node)=>node.name.endsWith('__'+pin));
    if (!members.length) return;
    base = new Box3();
    for (const node of members) base.expandByObject(node,true);
  }
  const gaps = [0,1,2].map((i) => Math.max(
    box.min.getComponent(i) - base.max.getComponent(i), base.min.getComponent(i) - box.max.getComponent(i),
  ));
  const axis = gaps.findIndex((v) => v > EPS);
  if (axis < 0 || gaps.some((gap, i) => i !== axis && gap >= -EPS)) return;
  const distance = gaps[axis];
  if (distance > 0.5) return;
  const side = box.min.getComponent(axis) > base.max.getComponent(axis);
  const sign = side ? 1 : -1;
  const face = directions[2 * axis + (side ? 1 : 0)];
  // The declared face is for the source copy. A mirror legitimately meets
  // the opposite face. The caller verifies every reflected direction below.
  if (!copy && row.part.attach && row.part.attach.face !== face) return;
  const a = planarFaces(slice(row, copy), axis, (side ? box.min : box.max).getComponent(axis));
  const b = planarFaces(members, axis, (side ? base.max : base.min).getComponent(axis));
  if (a.some((tri) => b.some((other) => overlaps(tri, other)))) return { axis, sign, distance, face };
}

function mountIssue(row, rows) {
  const { part, path } = row, ref = part.attach;
  if (fixed(part) || ref?.gap > 0 || part.radial) return;
  // An implicit connection is only a guess. Never pull a part off another
  // socket, hinge, thin support or later sibling to close a different gap.
  if (!ref) {
    if (!single(part)) return;
    const padded = row.bounds.clone().expandByScalar(EPS);
    if (rows.some((other) => other !== row && other.boxes.some((box) => padded.intersectsBox(box)))) return;
  }
  const targetCopy = ref?.copy == null ? undefined : ref.copy - 1;
  const supports = ref ? rows.filter((s) => s.part.name === ref.to) : rows.slice(0, row.i);
  const candidates = [];
  for (const support of supports) {
    if (!ref) {
      if (!single(support.part) || fixed(support.part)) continue;
      const volume = (box) => {
        const { x, y, z } = box.getSize(new Vector3());
        return x*y*z;
      };
      if (volume(row.bounds) > volume(support.bounds)) continue;
    }
    const hit = contact(row, support, 0, targetCopy);
    if (!hit) continue;
    const { distance, axis, sign, face } = hit;
    const limit = ref ? 0.5 : Math.min(0.12, row.boxes[0].getSize(new Vector3()).getComponent(axis) * 0.4);
    if (distance > limit + EPS) continue;
    if (ref && (part.at?.[axis] ?? 0) * sign < EPS) continue;
    if (ref?.surface && Math.abs(distance-part.at[axis]*sign)>EPS) continue;
    // Do not move an entire repeated assembly unless every copy meets the
    // same physical support after applying the shared translation.
    if (!row.boxes.every((_, i) => {
      const other = i ? contact(row, support, i, targetCopy) : hit;
      if (!other || other.axis !== axis || Math.abs(other.distance - distance) > EPS) return false;
      const flip = part.mirror === 'xz' ? (axis === 0 ? i & 2 : axis === 2 ? i & 1 : 0)
        : part.mirror === 'xyz'[axis] && (i & 1);
      return other.sign === (flip ? -sign : sign);
    })) continue;
    const at = [...(part.at ?? [0,0,0])];
    at[axis] = clean(at[axis] - sign * distance);
    candidates.push({
      code: 'MOUNT_GAP', piece: part.name, related: support.part.name, path: path + '/at', severity: 'warning',
      measure: { value: clean(distance), unit: 'scene unit', axis: 'xyz'[axis], face },
      suggestion: 'Bring the mounting faces into contact or set attach.gap for a planned clearance.',
      patch: { op: part.at ? 'replace' : 'add', path: path + '/at', value: at },
    });
  }
  // An ambiguous nearby support is not sufficient evidence to snap.
  if (candidates.length === 1) return candidates[0];
}

function diameter(body, t) {
  if (body.shape === 'taper') return 1 - 0.28*t;
  if (body.shape !== 'lathe') return 1-t;
  const i = body.profile.findIndex(([,y]) => y >= t);
  if (i <= 0) return body.profile[i < 0 ? body.profile.length - 1 : 0][0];
  const [r0,y0] = body.profile[i-1], [r1,y1] = body.profile[i];
  return r0 + (r1-r0)*(t-y0)/(y1-y0);
}

// Infer a decorative stripe only when its coaxial sleeve is partly exposed
// and partly buried. Small axles and intentional internal supports are excluded.
function bandIssue(row, rows) {
  const { part, path } = row;
  if (!single(part) || part.attach?.gap || !['cylinder','box'].includes(part.shape)) return;
  for (const support of rows.slice(0, row.i)) {
    const p = support.part;
    if (!single(p) || !(part.shape === 'box' ? ['pyramid','taper'] : ['lathe','cone']).includes(p.shape)) continue;
    const a = row.children[0], b = support.children[0];
    if (a.quaternion.angleTo(b.quaternion) > 1e-5 || part.size[1] > p.size[1]*0.4) continue;
    const delta = a.position.clone().sub(b.position).applyQuaternion(b.quaternion.clone().invert());
    if (Math.hypot(delta.x,delta.z) > EPS) continue;
    const range = [-1,1].map((s) => clean(0.5 + (delta.y + s*part.size[1]/2)/p.size[1]));
    if (range[0] < 0 || range[1] > 1 || range[1] - range[0] < 0.0001) continue;
    const levels = [...range, ...(p.profile ?? []).map(([,t]) => t).filter((t) => t > range[0] && t < range[1])];
    const overlap = levels.flatMap((t) => [0,2].map((i) => (p.size[i]*diameter(p,t) - part.size[i])/2));
    const buried = Math.max(...overlap), visible = -Math.min(...overlap);
    if (buried < EPS || visible < EPS || range.some((t) => diameter(p,t) < EPS)) continue;
    const value = { name: part.name, shape: 'band', on: p.name, range,
      thickness: clean(Math.max(0.001, Math.min(0.05, 0.008*Math.min(p.size[0], p.size[2])))), color: part.color ?? 'body' };
    return {
      code: 'BAND_EMBEDDED', piece: part.name, related: p.name, path, severity: 'warning',
      measure: { value: clean(buried), exposed: clean(visible), unit: 'scene unit', range },
      suggestion: part.print ? 'Adapt the printed artwork manually before changing the sleeve geometry.'
        : 'Replace the straight sleeve by a band following the body profile.',
      ...(!part.print ? {patch:{op:'replace',path,value}} : {}),
    };
  }
}

export function fitIssues(rows) {
  return rows.flatMap((row) => {
    const issue = bandIssue(row, rows) ?? rowIssue(row, rows) ?? skinIssue(row, rows) ?? mountIssue(row, rows);
    return issue ? [issue] : [];
  });
}
