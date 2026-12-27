// Asks the model for each part of a request and puts the result in the scene.
// Every part goes through the validators that the rest of the editor uses.
import { Vector3 } from 'three';
import { state } from '../shared/state.js';
import { selectMesh } from '../viewport/selection.js';
import { frameBounds } from '../viewport/scene-review.js';
import { editCamera } from '../viewport/scene-settings.js';
import { design } from './design.js';
import { askModel } from './model.js';
import { KEYS, bounds, lengthwise, present, resize, settle } from './place.js';
import { flat, joinsOf, pointTrouble } from './joins.js';
import { besideHolder, hang, hangHigh, inArms, missed, placedAt, pointOf, press, roomFor, shelter, touching } from './touch.js';
import { freshVersion, withVersion } from './variety.js';
import { inItsLanguage } from './words.js';
import { buildScene, landmarkOf } from './scene.js';
import { carrying } from './carry.js';
import { sameClay } from './clay-saved.js';
import { freshTake, withTake } from '../characters/takes.js';
import { apartNote, joinNote, withoutTwins } from './apart.js';

// The characters made of pieces arrive with their own folder. Without it a
// character is drawn from scratch, like an object.
const [loadCharacters] = Object.values(import.meta.glob('../characters/api.js'));
export const characterTools = () => loadCharacters?.();

// A name, a colour and a phrase are not a character yet.
const hasBody = plan => ['cuerpo', 'cabeza', 'cabezas', 'brazos', 'piernas'].some(key => plan?.[key] && typeof plan[key] === 'object' && Object.keys(plan[key]).length) && Object.values(plan).filter(value => value && typeof value === 'object').length > 1;

// With its reasoning a reply costs far more than what it says.
const says = ({ value }) => JSON.stringify(value).length, hurried = answer => answer.usage?.output > 0 && says(answer) > 1.3 * answer.usage.output;
const CALMLY = '\n\nThink it over with care before you write: every part, its measures and what makes it recognisable. Then give the full design, with all its details.';
const empty = () => !state.userObjects.children.length;
// One family: two grown up, and the rest smaller and smaller.
const FAMILY = [1, 0.88, 0.6, 0.48, 0.4];
export const busy = () => Boolean(state.generationId || state.animationMode || state.transformControls?.dragging);

// The finish of the puppets. If it cannot be made, the object is there with its pieces.
async function sculpted(oven, design, options) {
  try { return await oven?.make(design, options); }
  catch (error) { console.warn('Retrovisor clay', error); }
}

async function addDrawing(plan, alone, ready) {
  if (alone) {
    const { replayObject } = await import('../agent/flash-object-panel.js');
    await replayObject(plan, undefined, undefined, ready);
    const group = state.userObjects.children.at(-1);
    present(group);
    return group;
  }
  const { insertObjectRecipe, registerImportedGroup } = await import('../viewport/json-import.js');
  if (!ready) return insertObjectRecipe(plan.design, [0, 0, 0], { quiet: true });
  registerImportedGroup(ready, ready.name, { quiet: true });
  return ready;
}

// The one who draws sometimes names the point after the hand or the foot that goes there.
const given = (points, point, body) => { const names = Object.keys(points ?? {}), has = name => names.find(one => flat(one) === flat(name)); return has(point) ?? has(body) ?? point; };
// Where each part of the body of a protagonist goes on a thing of its place.
function pointsIn(spot) {
  if (!spot?.thing) return;
  const at = Object.fromEntries(spot.touch.map(({ body, point }) => [body, pointOf(spot.thing, given(spot.points, point, body), spot.points)]));
  return Object.keys(at).some(body => body !== 'facing') ? at : undefined;
}
// Where each part of the body of a copy goes, in the world.
function pointsFor(part, i) {
  const own = joinsOf(part, i), at = {};
  // Three frogs on "Log.top", or a monkey and a parrot, are one beside the other, and not all in one place.
  const main = ({ body }) => ['seat', 'feet', 'belly', 'bottom'].includes(body), mine = own.find(main), row = mine ? (part.host.guests ?? [part]).flatMap(other => Array.from({ length: other.count }, (_, n) => ({ other, n, size: 0.75 * (other.size ?? 1), join: joinsOf(other, n).find(main) }))).filter(({ join }) => join && join.hostCopy === mine.hostCopy && flat(join.point) === flat(mine.point)) : [], place = row.findIndex(({ other, n }) => other === part && n === i);
  for (const { body, point, hostCopy } of own) at[body] = pointOf(part.host.groups[hostCopy] ?? part.host.groups[0], given(part.host.points, point, body), part.host.points);
  if (row.length > 1 && place >= 0) {
    const { x, z } = bounds(part.host.groups[mine.hostCopy] ?? part.host.groups[0]).getSize(new Vector3()), sum = list => list.reduce((all, one) => all + one.size, 0), all = sum(row), step = Math.min(1, 0.8 * Math.max(x, z) / all) * (sum(row.slice(0, place)) + row[place].size / 2 - all / 2);
    for (const body of Object.keys(at)) at[body] = at[body].clone().add(x >= z ? new Vector3(step, 0, 0) : new Vector3(0, 0, step));
  }
  // Under an umbrella one looks out, not at its stick.
  const hand = part.host.covers && Object.values(at)[0];
  if (hand) at.facing ??= hand.clone().add(new Vector3(0, 0, 1));
  return Object.keys(at).some(body => body !== 'facing') ? at : undefined;
}
// The host may still move: who is joined to it goes with it.
function keepPlace(part, i, host, group) {
  group.updateMatrixWorld(true);
  (part.placed ??= [])[i] = { host, matrix: host.matrixWorld.clone().invert().multiply(group.matrixWorld) };
}
// The body adapts to the points: it is built already sitting, with its hands and its feet there.
async function joined(part, i, at, plan, size, add, host, ways = []) {
  if (at.held) {
    const group = await add({ ...plan, monta: undefined });
    resize(group, size);
    inArms(group, host, at.held);
    keepPlace(part, i, host, group);
    return group;
  }
  // Who lies keeps lying, and goes down on that point.
  if ((at.belly || at.back) && (part.pose === 'lying' || /tumbado/.test(plan.cuerpo?.postura ?? ''))) {
    const group = await add({ ...plan, monta: undefined, cuerpo: { ...plan.cuerpo, postura: 'tumbado' } }), own = bounds(group).getSize(new Vector3()), room = bounds(host).getSize(new Vector3());
    resize(group, size);
    if (own.z > own.x * 1.2 && room.x > room.z) group.rotation.y += Math.PI / 2.6;
    group.updateMatrixWorld(true);
    placedAt(group, 'bottom', at.belly ?? at.back);
    keepPlace(part, i, host, group);
    return group;
  }
  const own = Number(plan.altura);
  const tall = Math.max(0.2, Math.min(6, own > 0 && (!size || own > 0.5 * size && own < 1.6 * size) ? own : size ?? 1.6)), [way] = ways, { touch, matrix, ahead, hangs } = touching(host, at, tall, way, part.pose === 'hanging');
  // Whoever says nothing else looks the way of the driver.
  ways.push(ahead);
  const group = await add({ ...plan, altura: tall, monta: undefined, toca: touch });
  matrix.decompose(group.position, group.quaternion, group.scale);
  group.position.y += group.userData.lift ?? 0;
  group.updateMatrixWorld(true);
  if (hangs) hang(group, at);
  if (at.belly && touch.abraza) press(group, at.belly, ahead);
  keepPlace(part, i, host, group);
  part.missed = { ...part.missed, [i]: missed(group, at) };
  return group;
}

// Builds one part. In a scene, `cast` says who comes later and `spots` receives their places.
// `say` reports the step, `ask` counts the requests.
export async function buildPart(part, { style, look, signal, say, count, together, cast, wish, spots = [], parts = [part], deep = false, oven }) {
  const ask = async (question, why) => {
    const asked = inItsLanguage(question, wish ?? part.brief, parts.language), slow = deep;
    say(why ?? (slow ? 'think' : 'design'));
    let answer;
    try {
      answer = await askModel(asked, { signal, deep: slow });
      // It is asked to think, and sometimes it answers at once, with a poor design: it gets one more chance.
      if (slow && !why && hurried(answer)) {
        count(answer.usage);
        const second = await askModel({ ...asked, brief: asked.brief + CALMLY }, { signal, deep: slow }).catch(error => { if (signal.aborted) throw error; });
        // When neither was thought over, the one that says more.
        if (second && !(hurried(second) && says(second) < says(answer))) answer = second;
        else { count(second?.usage); answer = { ...answer, usage: undefined }; }
      }
    }
    catch (error) {
      // Thinking can take all the room or all the time. The quick answer is better than none.
      if (!slow || signal.aborted || !/length|^(invalid|timeout|network|50\d|400|422)$/.test(error.code ?? '')) throw error;
      deep = false;
      if (error.usage) count(error.usage);
      say('design');
      answer = await askModel(asked, { signal });
    }
    count(answer.usage);
    say('build');
    if (busy()) throw Error('Termina la edición abierta y vuelve a intentarlo.');
    return answer;
  };
  // Things and places vary too: the same request never gives the same one.
  const version = async () => {
    say('imagine');
    return freshVersion(async question => { const answer = await askModel(question, { signal, short: true }); count(answer.usage); return answer; }, part.brief, { signal });
  };
  if (part.kind === 'scene') {
    const plan = await design('set', withVersion(part.brief, await version()), look, ask, cast);
    signal.throwIfAborted();
    await buildScene(plan, { make: oven && ((design, options) => sculpted(oven, design, options)), say: text => say('finish', text) });
    spots.push(...plan.spots);
    spots.room = Boolean(plan.size);
    spots.landmark = landmarkOf(plan.place.filter(({ model }) => !plan.spots.some(spot => spot?.on === model)), plan.models, [...state.userObjects.children], wish ?? part.brief);
    spots.things = Object.keys(plan.models).join(' ');
    return [...state.userObjects.children];
  }
  // Before the first one sits, the thing gets the size that all of them need.
  if (part.how === 'joined' && part.host.groups?.length === 1 && !part.host.roomy && part.host.kind === 'object') {
    part.host.roomy = true;
    const seats = parts.filter(other => other.how === 'joined' && other.host === part.host && other.kind === 'character').flatMap(other => Array.from({ length: other.count }, (_, i) => ({ ...pointsFor(other, i), tall: other.size ?? 1.6 }))).filter(({ seat }) => seat);
    roomFor(part.host.groups[0], seats.map(one => ({ ...one, hands: one.hands ?? one['right hand'] })));
  }
  const built = [], tools = part.kind === 'character' && await characterTools();
  let make, drawnFrom, size = together ? part.size : undefined;
  if (tools) {
    // The same sentence gives another individual each time.
    say('imagine');
    const take = await freshTake({ askModel: async (question, options) => { const answer = await askModel(question, options); count(answer.usage); return answer; } }, part.brief, { signal, about: part.is ? `${part.name} (${part.is}${part.age ? ', ' + part.age : ''})` : parts.length > 1 ? part.name : undefined });
    const look = await tools.openStyle(tools.styleOf(style)), free = !look.puppet && (part.carries || part.holds), question = look.prompt(withTake(part.brief, take, { parts: !look.puppet }) + (free ? `\n\nIt carries "${free}"${part.holds ? ' in its arms' : ' together with others'}. That is made apart: do not model it and leave the hands empty.` : '') + (look.puppet ? '' : joinNote(part, parts)) + (cast ? '\n\nIts place is made apart, with the furniture and the ground: no "monta", "suelo" nor "delante" for a table, a counter, a sofa, a chair, a stage or a rock that belongs to the place. "monta" is only for what it drives or rides.' : ''));
    const read = async why => {
      const card = look.read((await ask(question, why)).value);
      if (!look.puppet && !hasBody(card.plan)) throw Object.assign(Error('La ficha del personaje ha llegado casi vacía.'), { code: 'bare' });
      return card;
    };
    let answer;
    try { answer = await read(); }
    catch (error) {
      // A card sometimes arrives broken or with little more than a name: it is asked for once more.
      if (signal.aborted || (error.code && !['invalid', 'bare'].includes(error.code))) throw error;
      if (error.code === 'invalid') count(error.usage);
      // It answered without thinking, although it was asked to: thinking again brings the same empty card.
      if (error.code === 'bare') deep = false;
      answer = await read('fix');
    }
    const plan = free ? carrying(answer.plan) : look.puppet ? answer.plan : withoutTwins(answer.plan, { made: parts.filter(other => other !== part && other.kind !== 'character').map(({ name, is = '', brief }) => `${name} ${is} ${brief}`).concat(spots.things ?? []).join(' '), brief: part.brief, pose: part.pose, mates: parts.filter(other => other.kind === 'character' && (other !== part || part.count > 1)).map(({ name, is = '' }) => `${name} ${is}`).join(' '), seat: ['on', 'up'].includes(part.how) && part.host ? `${part.host.name} ${part.host.is ?? ''} ${part.host.brief}` : '' });
    // What it uses is already in the place.
    if (cast && spots[part.first ?? 0]?.host && Array.isArray(plan.extras)) plan.extras = plan.extras.filter(piece => !/^(delante|suelo)$/.test(piece?.en ?? ''));
    // Who plays the piano of the place sits as high as its keys.
    if (cast && KEYS.test(spots[part.first ?? 0]?.at ?? '') && !look.puppet) {
      if (!plan.monta && /sentad/.test(plan.cuerpo?.postura ?? '')) plan.monta = 'taburete';
      plan.brazos = [plan.brazos ?? {}].flat().map(arms => ({ ...arms, pose: 'teclas', hace: 'toca' }));
    }
    // A character that brings its own height keeps it, unless it was asked much bigger. In a place, the things around were measured for the size of the request.
    if (Number(plan.altura) > 0 && !(size > plan.altura * (cast ? 1.3 : 2))) size = undefined;
    make = i => {
      const spot = spots[(part.first ?? 0) + i], there = !look.puppet && !part.host?.groups && pointsIn(spot), at = there || part.host?.groups && !look.puppet && pointsFor(part, i), host = there ? spot.thing : at && (part.host.groups[joinsOf(part, i)[0].hostCopy] ?? part.host.groups[0]), ways = at && ((there ? spot : part.host).ways ??= []);
      if (!at) return tools.addCharacter(plan, { style, position: [0, 0, 0], onProgress: text => say('build', text) });
      return joined(part, i, at, plan, part.size, touch => tools.addCharacter(touch, { style, position: [0, 0, 0], onProgress: text => say('build', text) }), host, ways);
    };
  } else {
    const plan = await design(part.kind === 'character' ? 'actor' : 'object', withVersion(part.brief, await version()) + apartNote(part, parts), look, ask, undefined, plan => pointTrouble(plan, part, parts));
    part.points = plan.points;
    drawnFrom = plan.free?.extents?.length ? 100 * Math.min(...plan.free.extents.map(({ center, size }) => center[1] - size[1] / 2)) : undefined;
    let first;
    make = async () => {
      if (oven && !built.length) say('finish');
      const ready = built.length ? first && sameClay(first) : first = await sculpted(oven, plan.design, together ? { texture: 1024, triangles: 14000 } : {});
      signal.throwIfAborted();
      return addDrawing(plan, !together && !built.length && empty(), ready);
    };
  }
  for (let i = 0; i < part.count; i++) {
    signal.throwIfAborted();
    const others = [...state.userObjects.children];
    const group = await make(i);
    if (part.placed?.[i]) selectMesh(group);
    else if (part.kind === 'object' && part.host?.groups && joinsOf(part, i).length) {
      const [{ hostCopy, point, body }] = joinsOf(part, i), host = part.host.groups[hostCopy] ?? part.host.groups[0];
      resize(group, size);
      placedAt(group, body, pointOf(host, point, part.host.points), part.points);
      keepPlace(part, i, host, group);
      selectMesh(group);
    } else if (others.length) {
      settle(group, others, size, spots[(part.first ?? 0) + i]);
      // The properties panel reads the place and the size when it selects.
      selectMesh(group);
    } else if (tools) {
      resize(group, size);
      const box = bounds(group), eye = state.camera.clone(false);
      // A body longer than wide, as that of a dog, is not understood from the front.
      if (lengthwise(group)) { eye.position.set(1, 0.3, 0.75); eye.lookAt(0, 0, 0); eye.updateMatrixWorld(true); }
      const view = frameBounds(eye, box, 1.2);
      if (view) editCamera(view);
    } else if (together) resize(group, size);
    // A trapeze drawn from its bar up goes down to the floor when it is made, and its points with it.
    if (part.kind === 'object' && part.points && !i && drawnFrom !== undefined) {
      const moved = 100 * (bounds(group).min.y - group.position.y) / group.scale.y - drawnFrom;
      if (Math.abs(moved) > 6) part.points = Object.fromEntries(Object.entries(part.points).map(([name, at]) => [name, Array.isArray(at) ? [at[0], at[1] + moved, at[2]] : at]));
    }
    if (part.covers) {
      shelter(group, pointOf(group, parts.find(other => other.host === part && other.joins)?.joins[0].point, part.points), part.covers.flatMap(one => Array(one.count).fill(one.size ?? 1.6)));
      part.lifted = group.position.y;
    }
    const hanger = part.kind === 'object' && parts.find(other => other.host === part && other.pose === 'hanging' && other.joins?.some(({ body }) => /hand/.test(body)));
    if (hanger) {
      hangHigh(group, pointOf(group, hanger.joins.find(({ body }) => /hand/.test(body)).point, part.points), hanger.size ?? 1.6);
      part.lifted = group.position.y;
    }
    if (part.how === 'sheltered' && part.host.groups) {
      resize(group, size);
      besideHolder(group, part.host.groups[0], i + parts.filter(other => other.host === part.host && other.how === 'sheltered').indexOf(part));
      keepPlace(part, i, part.host.groups[0], group);
    }
    // Father, mother and little ones.
    if (part.family && i) { group.scale.multiplyScalar(FAMILY[Math.min(i, FAMILY.length - 1)]); group.updateMatrixWorld(true); }
    built.push(group);
  }
  return built;
}
