import { Vector3 } from 'three';

const EPS = 1e-6, axes = [0,1,2];
const round = (n) => +n.toFixed(7) || 0;
const center = (b, axis) => (b.min.getComponent(axis)+b.max.getComponent(axis))/2;
const width = (b, axis) => b.max.getComponent(axis)-b.min.getComponent(axis);
const boxOnly = (row) => row.part.shape === 'box' && row.boxes.length === 1 && !row.part.rotation?.some(Boolean);

// Two separately painted box skins can occupy the same plane over a finite
// area even though they are not duplicate shapes. Opposing faces at a joint
// are intentional. Only the detail with the smaller volume can be corrected.
export function skinIssue(row, rows) {
  if (!boxOnly(row) || row.part.attach) return;
  const { bounds:a, part, path } = row;
  const volume = (b) => width(b,0)*width(b,1)*width(b,2);
  const color = (r) => r.children[0].children[0].material.color.getHex();
  for (const support of rows) {
    if (row === support || !boxOnly(support) || color(row) === color(support)) continue;
    const b = support.bounds;
    if (volume(a) >= volume(b) - EPS) continue;
    const overlap = axes.map((i) => Math.min(a.max.getComponent(i),b.max.getComponent(i)) -
      Math.max(a.min.getComponent(i),b.min.getComponent(i)));
    if (overlap.some((v) => v < EPS)) continue;
    const dims = axes.filter((i) => ['min','max'].every((k) =>
      Math.abs(a[k].getComponent(i)-b[k].getComponent(i)) < EPS));
    if (dims.length !== 1) continue;
    const axis = dims[0];
    const area = overlap[(axis+1)%3] * overlap[(axis+2)%3];
    if (area < width(a,(axis+1)%3)*width(a,(axis+2)%3)*0.45) continue;
    const value = [...part.size];
    const clearance = round(Math.min(0.005,Math.max(0.0001,width(a,axis)*0.0005)));
    value[axis] = round(value[axis]+2*clearance);
    if (value[axis] > 100) continue;
    return {
      code:'COPLANAR_SKIN', piece:part.name, related:support.part.name, path:path+'/size', severity:'warning',
      measure:{ value:0, area:round(area), clearance, axis:'xyz'[axis], unit:'scene unit' },
      suggestion:'Two painted faces overlap. Increase the detail thickness slightly to avoid flicker.',
      patch:{ op:'replace', path:path+'/size', value },
    };
  }
}

// A repeating strip may start at its intended midpoint. Infer this only
// when a single, earlier box supports most copies and can fit the whole row.
export function rowIssue(row, rows) {
  const { part, boxes, bounds, path } = row;
  if (!part.repeat || part.repeat.rows || part.mirror || part.from || part.path || part.attach?.gap || boxes.length < 3) return;
  const moving = axes.filter((i) => part.repeat.step[i] !== 0);
  if (moving.length !== 1) return;
  const axis = moving[0];
  const possible = [];
  for (const support of rows.slice(0,row.i)) {
    if (!boxOnly(support) || (part.attach && part.attach.to !== support.part.name)) continue;
    const b = support.bounds.clone().expandByScalar(EPS);
    if (width(bounds,axis) > width(b,axis)) continue;
    const outside = [];
    boxes.forEach((box,i) => { if (!box.intersectsBox(b)) outside.push(i+1); });
    if (!outside.length || outside.length*2 >= boxes.length) continue;
    const shift = center(b,axis) - center(bounds,axis);
    const delta = new Vector3().setComponent(axis,shift);
    if (!boxes.every((box) => box.clone().translate(delta).intersectsBox(b))) continue;
    const value = [...(part.at ?? [0,0,0])];
    value[axis] = round(value[axis]+shift);
    if (Math.abs(value[axis]) > 500) continue;
    possible.push({
      code:'ROW_OUTSIDE', piece:part.name, related:support.part.name, path:path+'/at', severity:'warning',
      measure:{ value:round(Math.abs(shift)), delta:round(shift), axis:'xyz'[axis], copies:outside, unit:'scene unit' },
      suggestion:'Center the row on its support. Keep the size and spacing of individual copies.',
      patch:{ op:part.at ? 'replace':'add', path:path+'/at', value },
    });
  }
  if (possible.length === 1) return possible[0];
}
