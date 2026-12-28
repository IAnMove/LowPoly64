// A place, from the reply of the model to the editor: the ground, sky, light and
// people of the stage, and each different thing drawn once and put where it goes.
import { castJoins } from './joins.js';
import { Color, MathUtils, PerspectiveCamera, Vector3, Box3 } from 'three';
import { prepareDirect } from '../agent/deepseek-plan.js';
import { initialFinish } from '../agent/direct-appearance.js';
import { retroSchemas } from '../retro/contract.js';
import { frameBounds } from '../viewport/scene-review.js';
import { sameClay } from './clay-saved.js';
import { fromBase } from './origin.js';
import { mendDrawing } from './mend.js';
import { solids, spread } from './room.js';
import { sunk } from './surface.js';

const { world, light, ground, actors } = retroSchemas.compose_set.properties;
const PERSON = actors.items.properties;
const MOST = { models: 12, copies: 40, people: 5 };

const isRecord = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const within = (value, low, high, other) => Number.isFinite(+value) && value !== '' && value !== null ? MathUtils.clamp(+value, low, high) : other;
const known = (field, value) => field.enum.includes(value) ? value : undefined;
const clean = record => Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined));
const color = value => /^#[0-9a-f]{6}$/i.test(value) ? value : undefined;

function readStage(answer, { art, seed = 1997 }) {
  const sky = isRecord(answer.world) ? answer.world : {};
  // A cave has its own dark air; the papered walls of a room are not for it.
  const cave = isRecord(sky.air) && Boolean(color(sky.air.color)), room = [answer.room, sky.room].find(one => isRecord(one) && !cave);
  const look = clean({ art, ...Object.fromEntries(['horizon', 'weather', 'palette'].map(key => [key, known(world.properties[key], sky[key])])) });
  // The particles of the open air do not fall inside a room.
  if (room && /rain|snow|mist|dust|petals/.test(look.weather)) delete look.weather;
  // A distant sea or skyline is seen through clean air.
  if (look.weather !== 'mist') look.haze = 0.12;
  const args = { era: art === 'n64' ? 'n64' : art === 'psx' ? 'ps1' : 'ps2', seed, light: known(light, sky.light) ?? (room ? 'warm' : 'day'), ground: known(ground, sky.ground === 'rock' ? 'concrete' : sky.ground) ?? (room ? 'wood' : 'grass'), world: look };
  let size, air;
  // Under water, in a cave or on another planet the sky is none of the painted ones.
  if (cave) {
    air = { color: sky.air.color, far: within(sky.air.far, 12, 400, 120) };
    delete look.horizon;
  }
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
  const floor = { kind: sky.ground === 'rock' ? 'rock' : args.ground, colour: color(sky.floor), cave: cave && Boolean([answer.room, sky.room].find(isRecord)) };
  const den = floor.cave && [answer.room, sky.room].find(isRecord);
  floor.room = den ? [within(den.w, 6, 40, 16), within(den.h * 1.7, 6, 20, 11), within(den.d, 6, 40, 14)] : size;
  floor.wall = color((den || room)?.wall);
  return { args, size, air, floor };
}

// "pine -6 -4.2 30 1.2 0", or the same as an object.
function readSpot(row, models) {
  const [name, ...rest] = typeof row === 'string' ? row.trim().split(/[\s,]+/) : isRecord(row) ? [row.id ?? row.model, row.x, row.z, row.turn ?? row.yaw, row.scale, row.y] : [row].flat();
  const model = Object.hasOwn(models, name) ? models[name] : undefined;
  if (!model || !Number.isFinite(+rest[0]) || !Number.isFinite(+rest[1])) return;
  return { model: name, x: within(rest[0], -70, 70, 0), z: within(rest[1], -90, 20, 0), turn: within(rest[2], -360, 360, 0), scale: within(rest[3], 0.2, 5, 1), y: within(rest[4], -5, 80, 0) };
}

function seatIn(row, models) {
  const words = row.trim().split(/[\s,]+/), at = words.findIndex((word, i) => Object.hasOwn(models, word) && (/^(on|in|inside|at)$/i.test(words[i - 1] ?? '') || i === 0));
  return at < 0 ? undefined : [/^at$/i.test(words[at - 1] ?? '') ? 'at' : 'on', words[at], words.slice(at + 1).find(word => Number.isFinite(+word)) ?? words.slice(0, at).filter(word => Number.isFinite(+word))[2]];
}

// Two that share a stage and look in opposite directions are looking at each other.
function faceToFace(spots) {
  for (const spot of spots) if (spot?.on) {
    const mates = spots.filter(other => other?.on === spot.on);
    if (mates.length === 2 && Math.abs(mates[0].turn - mates[1].turn) > 110) [mates[0].turn, mates[1].turn] = [60, -60];
    else spot.turn = Math.max(-90, Math.min(90, spot.turn));
  }
  return spots;
}

// A double bass, a guitar: who plays it brings it in its hands, and the place must not have another in its way.
const HELD = /^(contrabajo|violonchelo|chelo|guitarra|violin|saxo|saxofon|trompeta|acordeon|flauta|doublebass|double_bass|bass|cello|guitar|sax|saxophone|trumpet|accordion|flute)\d*$/i;
export function handOver(answer) {
  const spots = [answer.spots ?? []].flat(), place = [answer.place ?? []].flat();
  const named = row => typeof row === 'string' ? /^\s*at\s+(\S+)/i.exec(row)?.[1] : undefined;
  if (!spots.some(row => HELD.test(named(row) ?? ''))) return answer;
  const gone = new Set();
  const moved = spots.map(row => {
    const id = named(row), at = HELD.test(id ?? '') && place.findIndex((one, i) => !gone.has(i) && typeof one === 'string' && one.trim().split(/[\s,]+/)[0] === id);
    if (typeof at !== 'number' || at < 0) return row;
    gone.add(at);
    const [, x, z, turn = 0, , y = 0] = place[at].trim().split(/[\s,]+/);
    return `${x} ${z} ${turn} ${y}`;
  });
  return { ...answer, spots: moved, place: place.filter((_, i) => !gone.has(i)) };
}

// Where the protagonists go. A small thing in that place gives way.
function readSpots(answer, cast, models = {}) {
  return cast.map(({ size = 1.7, flies }, i) => {
    const row = [answer.spots ?? []].flat()[i];
    // "on sofa 20", and also "robot on sofa 20" or "-0.9 0 20 on sofa": over one of the things of the place.
    const seat = typeof row === 'string' ? seatIn(row, models) : isRecord(row) && typeof row.on === 'string' ? ['on', row.on, row.turn] : undefined;
    if (seat && !flies && Object.hasOwn(models, seat[1])) return { x: 0, z: 0, y: 0, turn: within(seat[2], -180, 180, 0), size, [seat[0]]: seat[1] };
    const [x, z, turn, y] = typeof row === 'string' ? row.trim().split(/[\s,]+/) : isRecord(row) ? [row.x, row.z, row.turn ?? row.yaw, row.y] : [];
    if (!Number.isFinite(parseFloat(x)) || !Number.isFinite(parseFloat(z))) return flies ? { x: 0, z: 0, turn: 45, y: 0, size, flies } : undefined;
    // Nobody asked for a protagonist seen from behind, nor for a lone one in profile.
    const most = cast.length > 1 || flies ? 65 : 30;
    const way = within(turn, -360, 360, 0) % 360, side = way > 180 ? way - 360 : way < -180 ? way + 360 : way;
    let face = Math.max(-most, Math.min(most, Math.abs(side) > 110 ? Math.sign(side) * (180 - Math.abs(side)) : side));
    // A flight seen from the front is only a head.
    if (flies && Math.abs(face) < 30) face = face < 0 ? -45 : 45;
    return { x: within(x, -45, 45, 0), z: within(z, -60, 16, 0), turn: face, y: within(y, 0, 60, 0), size, ...(flies && { flies }) };
  });
}

export function readScene(answer, { art, brief, cast = [] }, notes = []) {
  if (!isRecord(answer) || !isRecord(answer.models)) throw Error('Faltan los modelos de la escena («models»).');
  answer = handOver(answer);
  // The people of the place, written among its things.
  if (Array.isArray(answer.models.people)) answer = { ...answer, people: answer.people ?? answer.models.people, models: Object.fromEntries(Object.entries(answer.models).filter(([id]) => id !== 'people')) };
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
      models[id] = { size: within(model.size, 0.05, 80, 1), design: plan.design, under: sunk(draw), ...(isRecord(model.points) && { points: model.points }) };
    } catch (error) {
      why = error;
      notes.push('Se ha dejado fuera «' + id.slice(0, 40) + '».');
    }
  }
  const spots = faceToFace(readSpots(answer, cast, models));
  castJoins(answer.joins, cast, models).forEach((touch, i) => { if (touch.length) spots[i] = { x: 0, z: 0, y: 0, turn: 0, size: cast[i].size ?? 1.7, ...spots[i], touch }; });
  const gives = p => spots.some(spot => spot && !spot.on && !spot.at && models[p.model].size * p.scale < spot.size && Math.hypot(p.x - spot.x, p.z - spot.z) < spot.size * 0.35);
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
    stage.floor.shore = shore;
  }
  return { name, ...stage, models, place, spots };
}

function stand(group, spot, size, under = 0) {
  let box = new Box3().setFromObject(group, true);
  const measure = box.getSize(new Vector3());
  group.scale.multiplyScalar(size * spot.scale / Math.max(measure.x, measure.y, measure.z, 0.01));
  group.rotation.y += MathUtils.degToRad(spot.turn);
  group.position.set(spot.x, 0, spot.z);
  group.updateWorldMatrix(true, true);
  box = new Box3().setFromObject(group, true);
  group.position.y += spot.y - box.min.y - (spot.y ? 0 : under) * (box.max.y - box.min.y);
  group.updateWorldMatrix(true, true);
}

// From the front and a little above, with everything that is near.
function aim(boxes, size, main) {
  // A city is seen from farther than a kitchen.
  const near = new Box3(), reach = Math.max(9, 0.6 * Math.max(0, ...boxes.map(({ min, max }) => Math.abs(min.x + max.x) / 2)));
  for (const box of boxes) {
    const middle = box.getCenter(new Vector3());
    if (middle.z > -reach && Math.abs(middle.x) < reach) near.union(box);
  }
  if (size) near.intersect(new Box3(new Vector3(-size[0] / 2, 0, -size[2] / 2), new Vector3(size[0] / 2, size[1], size[2] / 2)));
  if (near.isEmpty()) near.set(new Vector3(-3, 0, -3), new Vector3(3, 2, 3));
  near.max.y = Math.min(near.max.y, near.min.y + Math.max(7, reach * 0.9, main ? main.max.y - near.min.y : 0));
  if (main) near.union(main);
  const camera = new PerspectiveCamera(38, 1.25, 0.1, 500), middle = near.getCenter(new Vector3());
  camera.position.copy(middle).add(size ? new Vector3(0.12, 0.12, 1) : new Vector3(0.3, 0.22, 1));
  camera.lookAt(middle);
  camera.updateMatrixWorld(true);
  return frameBounds(camera, near, 0.94);
}

// A lamp, a candle or a fire that was drawn lights what is around it.
function glows(groups) {
  const lamps = [];
  for (const group of groups) group.traverse(node => {
    if (!node.isMesh || node.material.name !== 'light') return;
    const box = new Box3().setFromObject(node), at = box.getCenter(new Vector3()), size = box.getSize(new Vector3()), wide = Math.max(size.x, size.y, size.z);
    // The windows of a whole building are not one lamp.
    if (wide > 3.5 || lamps.some(lamp => lamp.at.distanceTo(at) < 1.2)) return;
    lamps.push({ at: at.add(new Vector3(0, 0.15, 0.25)), color: '#' + node.material.emissive.clone().lerp(new Color('#ffffff'), 0.2).getHexString(), wide });
  });
  return lamps.sort((a, b) => a.at.length() - b.at.length()).slice(0, 8).map(({ at, color, wide }) => ({ at: at.toArray().map(v => Math.round(v * 100) / 100), color, // A street lamp has to reach the floor; a candle only its table.
    intensity: Math.round(Math.min(30, Math.max(3 + wide * 4, 1.6 * at.y ** 2))), range: Math.min(20, Math.max(5 + wide * 4, at.y * 3.5)) }));
}

// The painted floor and walls of the stage give way to sculpted ones.
async function layGround(floor, groups) {
  const [{ groundGlb }, { clayGroup }, { state }, { registerImportedGroup }] = await Promise.all([import('./ground.js'), import('./clay-saved.js'), import('../shared/state.js'), import('../viewport/json-import.js')]);
  const boxes = groups.map(group => new Box3().setFromObject(group)).filter(({ min }) => min.y < 0.3), near = boxes.map(({ min, max }) => Math.hypot((min.x + max.x) / 2, (min.z + max.z) / 2)).sort((a, b) => a - b);
  const reach = MathUtils.clamp((near[Math.floor(near.length * 0.8)] ?? 8) * 1.25, 7, 40), [w, h, d] = floor.room ?? [];
  const bytes = await groundGlb({ ...floor, reach, boxes: groups.flatMap(group => solids(group).parts).filter(({ min }) => min.y < 0.3).map(({ min, max }) => [min.x, min.z, max.x, max.z]) });
  // What the walls hide is known by three thin boxes.
  const walls = floor.room ? [[[-w / 2 - 0.1, 0, -d / 2], [-w / 2, h, d / 2]], [[w / 2, 0, -d / 2], [w / 2 + 0.1, h, d / 2]], [[-w / 2, 0, -d / 2 - 0.1], [w / 2, h, -d / 2]]] : [];
  const group = await clayGroup(bytes, { design: { name: 'Suelo', ground: true, boxes: walls, parts: [] }, name: 'Suelo' });
  for (const old of [...state.userObjects.children]) {
    const own = ['Suelo', 'room'].includes(old.name) || floor.shore !== undefined && old.name === 'river';
    if (own && !groups.includes(old)) state.userObjects.remove(old);
  }
  registerImportedGroup(group, group.name, { quiet: true });
}

// Before building, a thing is about as wide and as tall as its largest measure.
const guess = ({ x, y, z, scale }, { size }) => {
  const half = size * scale * 0.4;
  return new Box3(new Vector3(x - half, y, z - half), new Vector3(x + half, y + half * 1.6, z + half));
};

/** The box of the big thing that the request names, the lighthouse or the organ, to have it in the picture. */
export function landmarkOf(place, models, groups, wish) {
  const plain = text => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), said = plain(wish).split(/[^a-z]+/).filter(word => word.length > 3);
  const named = new Set(place.map(({ model }) => model).filter(id => models[id].size > 3 && plain(id).split(/[^a-z]+/).some(part => part.length > 3 && said.includes(part))));
  if (named.size !== 1) return;
  const { name } = models[[...named][0]].design, own = groups.filter(group => group.name === name || group.name === [...named][0]);
  if (own.length !== 1) return;
  own[0].updateMatrixWorld(true);
  return new Box3().setFromObject(own[0]);
}

export async function buildScene({ name, args, size, air, floor, models, place, spots = [] }, { make, say } = {}) {
  const [{ executeAgentCommand }, { startSceneSession }, { insertObjectRecipe, registerImportedGroup }, { editCamera, editLighting }] = await Promise.all([
    import('../agent/agent-command-api.js'), import('../agent/scene-session.js'), import('../viewport/json-import.js'), import('../viewport/scene-settings.js'),
  ]);
  // Each thing is finished once, before the stage opens. What stands far or is small needs less.
  const finished = {}, used = [...new Set(place.map(spot => spot.model))];
  if (make) for (const [i, id] of used.entries()) {
    say?.(`${i + 1}/${used.length}`);
    const { design } = models[id], rich = (design.parts?.length ?? 0) > 14;
    finished[id] = await make(design, { texture: rich ? 1024 : 512, triangles: rich ? 12000 : 5000 });
  }
  const session = startSceneSession('new', name || 'Escena');
  try {
    // The haze of the stage is measured from the distance of its camera.
    const { position, target, fov } = aim(place.map(spot => guess(spot, models[spot.model])), size);
    const stage = await executeAgentCommand('compose_set', { ...args, camera: [...position, ...target].map(v => Math.round(v * 100) / 100), fov });
    if (!stage.ok) throw Error(stage.error?.message || 'No se ha podido montar el lugar.');
    if (air) {
      const tone = new Color(air.color), mix = (other, share) => '#' + tone.clone().lerp(new Color(other), share).getHexString();
      editLighting({ sky: mix('#000000', 0.25), horizon: air.color, fog: [air.far * 0.15, air.far], ambient: mix('#ffffff', 0.55), world: undefined });
    }
    const groups = [];
    for (const spot of place) {
      const { design, size: measure, under } = models[spot.model];
      const clay = finished[spot.model], group = clay ? sameClay(clay) : insertObjectRecipe(design, [0, 0, 0], { quiet: true });
      if (clay) registerImportedGroup(group, group.name, { quiet: true });
      stand(group, spot, measure, under);
      groups.push(group);
    }
    // Inside a room the furniture stands against walls and under shelves on purpose.
    if (!size) spread(groups.map(solids)).forEach(({ x, z }, i) => {
      groups[i].position.x += x;
      groups[i].position.z += z;
      groups[i].updateWorldMatrix(true, true);
    });
    if (make && floor && args.ground !== 'none') {
      await layGround(floor, groups);
      const points = args.light === 'day' && !air ? [] : glows(groups);
      if (points.length) editLighting({ points });
    }
    // Who goes on something goes where that has ended up, one beside the other.
    for (const id of new Set(spots.map(spot => spot?.on).filter(Boolean))) {
      const copies = place.flatMap((spot, i) => spot.model === id ? [groups[i]] : []), seated = spots.filter(spot => spot?.on === id);
      seated.forEach((spot, i) => {
        const group = copies[i % copies.length];
        if (!group) return;
        const beside = Math.floor(i / copies.length) - (Math.ceil(seated.length / copies.length) - 1) / 2, whole = new Box3().setFromObject(group), at = whole.getCenter(new Vector3());
        spot.host = whole;
        spot.wide = whole.getSize(new Vector3());
        spot.x = at.x + Math.cos(group.rotation.y) * beside * spot.size;
        spot.z = at.z - Math.sin(group.rotation.y) * beside * spot.size;
      });
    }
    // Whose body has its points in one of the things: that very copy, or one for each.
    const taken = {}, touched = {};
    for (const spot of spots) if (spot?.touch) {
      const [{ model, copy }] = spot.touch, copies = place.flatMap((one, i) => one.model === model ? [groups[i]] : []), same = spots.filter(other => other?.touch?.some(({ point }) => spot.touch.some(mine => mine.point === point && mine.model === model)));
      const turn = same.length > 1 && !copy ? taken[model] = (taken[model] ?? -1) + 1 : copy;
      if (copies.length) Object.assign(spot, { thing: copies[Math.min(turn, copies.length - 1)], points: touched[model] ??= fromBase(models[model].points, models[model].design) });
    }
    // Who plays or uses something goes behind it.
    for (const spot of spots) if (spot?.at) {
      const i = place.findIndex(({ model }) => model === spot.at);
      if (i >= 0) Object.assign(spot, { host: new Box3().setFromObject(groups[i]), piece: groups[i] });
    }
    // The thing that makes the place, the one drawn with most care, is seen whole.
    const worth = id => models[id].design.parts?.length ?? 0, chief = place.map((spot, i) => i).filter(i => Math.hypot(place[i].x, place[i].z) < 8).sort((a, b) => worth(place[b].model) - worth(place[a].model))[0];
    const boxes = groups.map(group => new Box3().setFromObject(group)), view = aim(boxes, size, size ? undefined : boxes[chief]);
    if (view) editCamera(view);
    session.finish(true);
    return groups;
  } catch (error) {
    session.finish(false);
    throw error;
  }
}
