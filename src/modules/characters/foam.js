// The foam puppets of the theatre, spoken to like any other creature: the
// stage and the GLB recorder only know one kind.
import { getLang } from '../shared/i18n.js';
import { puppetFromCard, readCard } from '../puppets/card.js';
import CARDS from '../puppets/cards.json';
import { CAST } from '../puppets/cast.js';
import { puppetBrief } from '../puppets/guide.js';
import { createPuppet } from '../puppets/puppet.js';
import { sheetGuide } from '../puppets/tailor/guide.js';
import { isSheet, readSheet } from '../puppets/tailor/read.js';
import { canPerch, perch, sewPuppet } from '../puppets/tailor/figure.js';

const alias = (target, names) => {
  for (const [name, [object, key]] of Object.entries(names)) Object.defineProperty(target, name, { enumerable: true, get: () => object[key], set: value => { object[key] = value; } });
  return target;
};

function asCreature(puppet) {
  const { f, root, body, neck, arms, rise } = puppet;
  for (const arm of arms) {
    Object.assign(arm, { lado: arm.side, mano: arm.hand, var1: arm.rod });
    arm.b = { ...arm.b, reposo: [...arm.b.rest] };
    arm.rod.visible = false;
  }
  const creature = {
    f: { nombre: f.name, que: f.what, frase: f.say, voz: { tono: f.voice.tone, onda: f.voice.wave, ritmo: f.voice.pace } },
    raiz: root, cuerpo: body, cuello: neck, brazos: arms, mirar: puppet.look,
    silaba: puppet.syllable,
    paso(dt, t) {
      for (const arm of arms) arm.b.rest = arm.b.reposo;
      puppet.step(dt, t);
      f.tick?.(puppet, t);
    },
    sube: alias({}, { x: [rise, 'x'], v: [rise, 'v'], meta: [rise, 'goal'] }),
    turno: 0, ojosMano: null,
  };
  return alias(creature, { habla: [puppet, 'talking'], energia: [puppet, 'energy'], bocaMano: [puppet, 'mouthByHand'], y0: [f.place, 1] });
}

export function foam() {
  const es = getLang() === 'es', n = es ? 0 : 1;
  const words = card => es ? card : { ...card, ...card.en };
  return {
    prompt: idea => ({ instructions: sheetGuide(), brief: puppetBrief(String(idea ?? '').slice(0, 3900)) }),
    read(answer) {
      let plan;
      try { plan = readCard(answer); } catch { /* Explained below. */ }
      if (!plan?.head && !plan?.heads && !plan?.cast) throw new Error('La respuesta no trae ninguna ficha de marioneta.');
      return { plan, notices: [] };
    },
    // Its body goes to the points of a thing that is made apart.
    perches: plan => isSheet(plan) && canPerch(readSheet(words(plan))),
    create(plan) {
      if (isSheet(plan)) {
        const sheet = readSheet(words(plan));
        return asCreature(plan.toca && canPerch(sheet) ? perch(sheet, plan.toca) : sewPuppet(sheet));
      }
      const made = CAST.find(f => f.id === plan.cast), f = made ? { ...made, what: made.what[n], say: made.say[n] } : puppetFromCard(words(plan));
      return asCreature(createPuppet({ ...f, place: [0, 0, 0] }));
    },
    examples: [
      ...CAST.map(f => ({ name: f.name, what: f.what[n], plan: { cast: f.id, nombre: f.name } })),
      ...Object.values(CARDS).map(card => ({ name: words(card).name, what: words(card).what, plan: card })),
    ],
  };
}
