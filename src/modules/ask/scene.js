// A place, from the reply of the model to the editor: the ground, sky, light and
// people of the stage, and each different thing drawn once and put where it goes.
import { MathUtils, PerspectiveCamera, Vector3, Box3 } from 'three';
import { prepareDirect } from '../agent/deepseek-plan.js';
import { initialFinish } from '../agent/direct-appearance.js';
import { retroSchemas } from '../retro/contract.js';
import { frameBounds } from '../viewport/scene-review.js';
import { mendDrawing } from './mend.js';

const { world, light, ground, actors } = retroSchemas.compose_set.properties;
const PERSON = actors.items.properties;
const MOST = { models: 12, copies: 40, people: 5 };

const isRecord = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const within = (value, low, high, other) => Number.isFinite(+value) && value !== '' && value !== null ? MathUtils.clamp(+value, low, high) : other;
const known = (field, value) => field.enum.includes(value) ? value : undefined;
const clean = record => Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined));
const color = value => /^#[0-9a-f]{6}$/i.test(value) ? value : undefined;

function readStage(answer, { art, seed = 1997 }) {
  const sky = isRecord(answer.world) ? answer.world : {}, room = isRecord(answer.room) ? answer.room : undefined;
  const look = clean({ art, ...Object.fromEntries(['horizon', 'weather', 'palette'].map(key => [key, known(world.properties[key], sky[key])])) });
  // The particles of the open air do not fall inside a room.
  if (room && /rain|snow|mist|dust|petals/.test(look.weather)) delete look.weather;
  // A distant sea or skyline is seen through clean air.
  if (look.weather !== 'mist') look.haze = 0.12;
  const args = { era: art === 'n64' ? 'n64' : art === 'psx' ? 'ps1' : 'ps2', seed, light: known(light, sky.light) ?? (room ? 'warm' : 'day'), ground: known(ground, sky.ground) ?? (room ? 'wood' : 'grass'), world: look };
  let size;
  if (room) {
    size = [within(room.w, 2, 24, 6), within(room.h, 2.2, 12, 2.8), within(room.d, 2, 24, 5)];
    args.items = [clean({ kind: 'room', x: 0, z: 0, size, color: color(room.wall) })];
  }
  const people = [answer.people ?? []].flat().filter(isRecord).slice(0, MOST.people).map(person => clean({
    x: within(person.x, -14, 14, 0), z: within(person.z, -16, 8, 1.5), yaw: within(person.yaw, -360, 360, 0),
    outfit: known(PERSON.outfit, person.outfit) ?? 'work', pose: known(PERSON.pose, person.pose) ?? 'stand', hat: known(PERSON.hat, person.hat),
    color: color(person.color), pants: color(person.pants), prop: 'none',
  }));
  if (people.length) args.actors = people;
  // The stage asks for something of its own: a foundation under the ground.
  if (!room && !people.length) args.items = [{ kind: 'box', x: 0, y: -0.6, z: 0, size: [0.4, 0.2, 0.4], fit: false }];
  return { args, size };
}

// "pine -6 -4.2 30 1.2 0", or the same as an object.
function readSpot(row, models) {
  const [name, ...rest] = typeof row === 'string' ? row.trim().split(/[\s,]+/) : isRecord(row) ? [row.id ?? row.model, row.x, row.z, row.turn ?? row.yaw, row.scale, row.y] : [row].flat();
  const model = Object.hasOwn(models, name) ? models[name] : undefined;
  if (!model || !Number.isFinite(+rest[0]) || !Number.isFinite(+rest[1])) return;
  return { model: name, x: within(rest[0], -30, 30, 0), z: within(rest[1], -40, 12, 0), turn: within(rest[2], -360, 360, 0), scale: within(rest[3], 0.2, 5, 1), y: within(rest[4], -5, 30, 0) };
}

// Where the protagonists go. A small thing in that place gives way.
function readSpots(answer, cast) {
  return cast.map(({ size = 1.7 }, i) => {
    const row = [answer.spots ?? []].flat()[i];
    const [x, z, turn, y] = typeof row === 'string' ? row.trim().split(/[\s,]+/) : isRecord(row) ? [row.x, row.z, row.turn ?? row.yaw, row.y] : [];
    if (!Number.isFinite(parseFloat(x)) || !Number.isFinite(parseFloat(z))) return;
    // Nobody asked for a protagonist seen from behind, nor for a lone one in profile.
    const most = cast.length > 1 ? 65 : 30;
    const way = within(turn, -360, 360, 0) % 360, side = way > 180 ? way - 360 : way < -180 ? way + 360 : way;
    return { x: within(x, -20, 20, 0), z: within(z, -20, 10, 0), turn: Math.max(-most, Math.min(most, Math.abs(side) > 110 ? Math.sign(side) * (180 - Math.abs(side)) : side)), y: within(y, 0, 20, 0), size };
  });
}

export function readScene(answer, { art, brief, cast = [] }, notes = []) {
  if (!isRecord(answer) || !isRecord(answer.models)) throw Error('Faltan los modelos de la escena («models»).');
  const look = art === 'natural' ? undefined : known(world.properties.art, art), models = {};
  let why;
  for (const [id, model] of Object.entries(answer.models).slice(0, MOST.models)) {
    const draw = Array.isArray(model) ? model : model?.draw;
    if (!Array.isArray(draw)) continue;
    const drawing = { name: id, palette: model.palette ?? answer.palette, draw };
    const build = input => initialFinish(prepareDirect('object', input, [], { free: true, art, technique: 'paint', brief: id }), { brief: id, override: art });
    try {
      let plan;
      try { plan = build(drawing); }
      catch (error) { plan = mendDrawing(drawing, build); if (!plan) throw error; }
      models[id] = { size: within(model.size, 0.05, 40, 1), design: plan.design };
    } catch (error) {
      why = error;
      notes.push('Se ha dejado fuera «' + id.slice(0, 40) + '».');
    }
  }
  const spots = readSpots(answer, cast);
  const gives = p => spots.some(spot => spot && models[p.model].size * p.scale < spot.size && Math.hypot(p.x - spot.x, p.z - spot.z) < spot.size * 0.35);
  const place = [answer.place ?? []].flat().map(row => readSpot(row, models)).filter(Boolean).filter(p => !gives(p)).slice(0, MOST.copies);
  // Half a place is not the place that was asked.
  if (!place.length || Object.keys(models).length < Object.keys(answer.models).length / 2)
    throw why ?? Error('Falta dónde va cada modelo («place»).');
  const name = typeof answer.name === 'string' ? answer.name.slice(0, 48) : String(brief ?? '').slice(0, 48);
  const stage = readStage(answer, { art: look });
  if (stage.args.world.horizon === 'sea' && !stage.size && stage.args.ground !== 'water') {
    // The floor reaches the horizon: the water starts behind the last thing.
    const shore = Math.max(-30, Math.min(-5, ...place.map(({ model, z, scale }) => z - models[model].size * scale / 2 - 1.5)));
    stage.args.paths = Array.from({ length: 4 }, (_, i) => ({ kind: 'river', points: [[-90, shore - 9 - i * 17.5], [90, shore - 9 - i * 17.5]], width: 18 }));
    delete stage.args.items;
  }
  return { name, ...stage, models, place, spots };
}

function stand(group, spot, size) {
  let box = new Box3().setFromObject(group, true);
  const measure = box.getSize(new Vector3());
  group.scale.multiplyScalar(size * spot.scale / Math.max(measure.x, measure.y, measure.z, 0.01));
  group.rotation.y += MathUtils.degToRad(spot.turn);
  group.position.set(spot.x, 0, spot.z);
  group.updateWorldMatrix(true, true);
  box = new Box3().setFromObject(group, true);
  group.position.y += spot.y - box.min.y;
  group.updateWorldMatrix(true, true);
}

// From the front and a little above, with everything that is near.
function aim(boxes, size) {
  const near = new Box3();
  for (const box of boxes) {
    const middle = box.getCenter(new Vector3());
    if (middle.z > -9 && Math.abs(middle.x) < 9) near.union(box);
  }
  if (size) near.intersect(new Box3(new Vector3(-size[0] / 2, 0, -size[2] / 2), new Vector3(size[0] / 2, size[1], size[2] / 2)));
  if (near.isEmpty()) near.set(new Vector3(-3, 0, -3), new Vector3(3, 2, 3));
  near.max.y = Math.min(near.max.y, near.min.y + 7);
  const camera = new PerspectiveCamera(38, 1.25, 0.1, 500), middle = near.getCenter(new Vector3());
  camera.position.copy(middle).add(size ? new Vector3(0.12, 0.26, 1) : new Vector3(0.3, 0.22, 1));
  camera.lookAt(middle);
  camera.updateMatrixWorld(true);
  return frameBounds(camera, near, 0.94);
}

// Before building, a thing is about as wide and as tall as its largest measure.
const guess = ({ x, y, z, scale }, { size }) => {
  const half = size * scale * 0.4;
  return new Box3(new Vector3(x - half, y, z - half), new Vector3(x + half, y + half * 1.6, z + half));
};

export async function buildScene({ name, args, size, models, place }) {
  const [{ executeAgentCommand }, { startSceneSession }, { insertObjectRecipe }, { editCamera }] = await Promise.all([
    import('../agent/agent-command-api.js'), import('../agent/scene-session.js'), import('../viewport/json-import.js'), import('../viewport/scene-settings.js'),
  ]);
  const session = startSceneSession('new', name || 'Escena');
  try {
    // The haze of the stage is measured from the distance of its camera.
    const { position, target, fov } = aim(place.map(spot => guess(spot, models[spot.model])), size);
    const stage = await executeAgentCommand('compose_set', { ...args, camera: [...position, ...target].map(v => Math.round(v * 100) / 100), fov });
    if (!stage.ok) throw Error(stage.error?.message || 'No se ha podido montar el lugar.');
    const groups = [];
    for (const spot of place) {
      const { design, size: measure } = models[spot.model];
      const group = insertObjectRecipe(design, [0, 0, 0], { quiet: true });
      stand(group, spot, measure);
      groups.push(group);
    }
    const view = aim(groups.map(group => new Box3().setFromObject(group)), size);
    if (view) editCamera(view);
    session.finish(true);
    return groups;
  } catch (error) {
    session.finish(false);
    throw error;
  }
}
