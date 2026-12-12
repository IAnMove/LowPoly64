import { OBJECT_EXAMPLES } from './object-examples.js';
import { validatePlan } from './design-plan.js';
import { compileObject } from './object-design.js';
import { COMPONENTS } from './object-components.js';
import { DEFAULT_STYLE_BUDGET } from '../viewport/style-budget.js';

const colors = {
  teal: '#168e90', red: '#cb3f45', orange: '#ec722d', yellow: '#f3be33', green: '#298661',
  blue: '#2862a6', purple: '#7946ac', pink: '#e57495', white: '#f7f5e8', black: '#293345',
  wood: '#a46340', silver: '#a8bdd2', gold: '#edb151', cream: '#ffe6b3',
};
const families = {
  robot: ['Orbit', 2.25, 1.8, 1.43, 'eyes', 'aerial', 'arms', 'feet'],
  rover: ['Rally', 2.45, 1.04, 3.12, 'lights', 'aerial', 'vents', 'wheels'],
  game: ['Comet', 2.05, 3.3, 1.68, 'screen', 'none', 'vents', 'plinth'],
  kiosk: ['Riviera', 3.1, 2.6, 2.05, 'window', 'roof', 'lamps', 'plinth'],
  tower: ['Costa', 1.62, 3.9, 1.62, 'window', 'beacon', 'none', 'plinth'],
};

// Spend the triangle budget on the silhouette first. Reduce small chamfers
// only when a combination of kits pushes a design over the style budget.
function fitDetails(recipe) {
  const { layout } = compileObject(recipe);
  let excess = layout.reduce((sum, row) => sum + row.triangles, 0) - DEFAULT_STYLE_BUDGET.maxTriangles;
  const get = name => recipe.parts.find(p => p.name === name);
  // Keep these lighter kits in the recipe so users can open and edit them.
  function simplify(part, name, pieces, triangles) {
    (recipe.modules ||= []).push({ name, parts:pieces });
    part.use = name;
    excess -= layout.find(row => row.name === part.name).triangles - triangles;
  }
  if (excess > 0 && get('sides')?.use === 'vent') {
    const [inset, slat] = structuredClone(COMPONENTS.vent.parts);
    slat.repeat.count = excess > 48 ? 2 : 3;
    slat.repeat.step[1] = .54 / (slat.repeat.count - 1);
    slat.size[1] = .105;
    simplify(get('sides'), 'sideGrille', [inset,slat], 24 * (1 + slat.repeat.count));
  }
  if (excess > 0 && get('panels')) {
    const rails = get('panels').repeat;
    rails.count = excess > 48 ? 3 : 5;
    rails.step[0] *= 8 / (rails.count - 1);
    excess -= 12 * (9 - rails.count);
  }
  for (const name of ['foot','base','cap','bumper','screen','ball','keys','counter','hood','visor']) {
    if (excess <= 0) break;
    const part = recipe.parts.find(p => p.name === name && p.shape === 'bevel');
    if (!part) continue;
    const row = layout.find(p => p.name === name);
    part.shape = 'box';
    excess -= row.triangles - 12 * row.pieces;
  }
  if (excess > 0 && get('wheels')) {
    const [tire,, hub] = structuredClone(COMPONENTS.wheel.parts);
    tire.shape = 'hex';
    hub.color = 'trim';
    hub.at[2] = .162;
    hub.size = [.43,.43,.055];
    simplify(get('wheels'), 'rallyWheel', [tire,hub], 4 * (24 + 12));
  }
  if (excess > 0 && get('awning')) {
    const stripes = structuredClone(COMPONENTS.awning.parts);
    for (const stripe of stripes) {
      stripe.size[0] *= 2;
      stripe.at[0] = stripe.color === 'accent' ? -.9 : -.3;
      stripe.repeat.count = 2;
      stripe.repeat.step[0] *= 2;
    }
    simplify(get('awning'), 'wideStripes', stripes, 8 * 12);
  }
  if (excess > 0 && get('coin')) {
    const coin = get('coin');
    delete coin.use;
    Object.assign(coin, { shape:'box', color:'trim' });
    excess -= 44;
  }
  if (excess > 0 && get('buttons')) get('buttons').shape = 'box';
  return recipe;
}

// All details are editable parts. Dimensions are computed from the chassis,
// keeping the same front, side and support kits usable at different scales.
export function assemblePlan(plan) {
  validatePlan(plan);
  const body = colors[plan.paint];
  const trim = plan.trim === plan.paint ? colors.cream : colors[plan.trim];
  const palette = { body, trim, shadow: '#17263a', light: '#fff9d9',
    accent: ['orange', 'red', 'yellow', 'wood'].includes(plan.paint) ? '#26c5cc' : '#ff7540' };
  if (Object.hasOwn(OBJECT_EXAMPLES, plan.base)) {
    const recipe = structuredClone(OBJECT_EXAMPLES[plan.base]);
    recipe.palette = { ...recipe.palette, ...palette };
    return recipe;
  }
  const [name, w, h, d, ...defaults] = families[plan.base];
  const [front, top, sides, stand] = ['front', 'top', 'sides', 'stand']
    .map((key, i) => plan[key] === 'auto' ? defaults[i] : plan[key]);
  const recipe = { name, palette, parts: [] };
  const parts = recipe.parts;
  const piece = (name,shape,size,at,color,props) => parts.push({ name,shape,size,at,color,...props });
  const kit = (name,use,size,at,props) => parts.push({ name,use,size,at,...props });
  const pair = { mirror: 'x' };
  const row = (count, x) => ({ repeat: { count, step: [x, 0, 0] } });
  const X = w/2, Z = d/2;
  const tower = plan.base === 'tower', game = plan.base === 'game', kiosk = plan.base === 'kiosk';
  const rover = plan.base === 'rover';
  const y = game ? h * .68 : kiosk ? h * .58 : tower ? h * .73 : h * .59;
  const fh = Math.min(h * .51, 1.24), fw = w * .78;
  if (tower) {
    piece('shaft','loft',[w,h,d],[0,h/2,0],'body',{ sections: [[0,1,1],[.64,.79,.79],[1,.79,.79]] });
    for (const [i, height] of [.22,.49,.87].entries()) {
      const width = w * (1.02 - Math.min(.21, height*.33));
      piece('band'+i,'box',[width,.21,width],[0,h*height,0],'trim');
    }
    piece('door','bevel',[.57,.93,.14],[0,.46,Z-.03],'shadow');
    piece('knob','box',[.085,.09,.08],[.18,.43,Z+.06],'trim');
  } else {
    piece('shell','bevel',[w,h,d],[0,h/2,0],'body');
    piece('belt','box',[w+.027,.085,d+.026],[0,h*.14,0],'trim');
    if (!game) piece('cap',rover ? 'bevel' : 'box',[w+.03,.12,d+.03],[0,h-.05,0],'trim');
  }
  const z = tower ? Z*.79 : Z;
  const faceW = tower ? fw*.65 : fw;
  const faceH = tower ? .83 : fh;
  if (front === 'window') {
    kit('front','window',[faceW,faceH,.15],[0,y,z+.06]);
  } else if (front === 'grille' || front === 'gauge') {
    const gauge = front === 'gauge';
    kit('front', gauge ? 'dialGauge' : 'vent',[gauge ? faceH : faceW,faceH,.18],[0,y,z+.08]);
  } else {
    piece('visor','bevel',[faceW,faceH,.16],[0,y,z+.065],'shadow');
    if (front === 'screen') {
      piece('screen','bevel',[faceW*.87,faceH*.8,.066],[0,y,z+.16],'accent');
      piece('shine','box',[faceW*.19,.04,.018],[-faceW*.25,y+faceH*.24,z+.197],'light');
      piece('pixels','box',[faceW*.07,.085,.02],[faceW*.14,y-faceH*.19,z+.196],'shadow',row(3,faceW*.1));
      if (game) {
        piece('pilot','box',[.31,.08,.019],[-.24,y-.04,z+.196],'light');
        piece('wings','box',[.065,.16,.019],[-.36,y-.08,z+.196],'light',row(2,.24));
        piece('nose','box',[.08,.18,.019],[-.24,y+.04,z+.196],'light');
      }
    } else {
      const diameter = Math.min(faceW*.34,faceH*.76);
      kit('optics',front === 'eyes' ? 'eye' : 'lamp',[diameter,diameter,.18],[faceW*.24,y,z+.23],pair);
    }
  }
  if (game) {
    piece('hood','bevel',[w+.06,.39,d+.37],[0,h-.16,.16],'shadow');
    piece('marquee','box',[w*.88,.24,.045],[0,h-.16,Z+.36],'trim');
    piece('keys','bevel',[w,.26,.69],[0,h*.41,Z+.23],'trim');
    piece('stick','cylinder',[.084,.23,.084],[-.55,h*.41+.23,Z+.32],'shadow');
    piece('ball','bevel',[.22,.22,.22],[-.55,h*.41+.37,Z+.32],'accent');
    piece('buttons','hex',[.18,.067,.18],[.12,h*.41+.16,Z+.35],'body',row(3,.26));
    kit('coin','panel',[.5,.45,.09],[0,.79,Z+.04]);
    piece('slot','box',[.23,.055,.035],[0,.85,Z+.096],'shadow');
  } else if (kiosk) {
    kit('awning','awning',[w+.28,.5,.92],[0,h-.29,Z+.39]);
    piece('counter','bevel',[w*.94,.15,.64],[0,y-fh*.5-.06,Z+.21],'trim');
    piece('panels','box',[.065,.49,.047],[-w*.38,.61,Z+.012],'trim',row(9,w*.095));
  } else if (rover) {
    piece('cab','taper',[w*.84,.68,d*.58],[0,h+.33,-.13],'body');
    piece('windshield','box',[w*.61,.45,.09],[0,h+.355,d*.247-.13],'shadow',{rotation:[-20,0,0]});
    piece('bumper','bevel',[w+.16,.21,.26],[0,.09,Z+.076],'shadow');
  } else if (!tower) {
    piece('voice','box',[.115,.09,.05],[-.39,.395,Z+.016],'shadow',row(5,.195));
    piece('badge','box',[.17,.12,.055],[.79,.39,Z+.018],'accent');
  }
  const side = tower ? X*.885 : X;
  if (sides === 'arms') {
    piece('shoulder','box',[.45,.26,.46],[side+.15,h*.57,0],'shadow',pair);
    piece('arm','box',[.35,.72,.43],[side+.45,h*.48,0],'trim',pair);
    piece('claw','box',[.28,.29,.33],[side+.46,h*.48-.46,0],'accent',pair);
  } else if (sides === 'fins') {
    if (tower) {
      piece('buttress','extrude',[.48,1.53,.66],[X+.074,.75,0],'trim',
        { ...pair, outline:[[-.5,-.5],[.5,-.5],[.45,-.25],[-.14,.5],[-.5,.5]] });
      piece('footing','box',[.52,.22,.72],[X+.08,.12,0],'shadow',pair);
    } else if (game) {
      piece('bolt','extrude',[d*.49,h*.4,.06],[side+.02,h*.52,0],'trim',
        { ...pair, rotation:[0,90,0],outline:[[-.5,.04],[.21,.5],[.48,.5],[.1,.12],[.5,.12],[-.37,-.5],[-.09,.04]] });
    } else if (kiosk) {
      piece('shutter','box',[.12,1.07,1.36],[side+.04,h*.57,0],'shadow',pair);
      for (const [i, height] of [1.14,1.47,1.8].entries())
        piece('slat'+i,'box',[.12,.24,1.2],[side+.126,height,0],'trim',{ ...pair,rotation:[0,0,19] });
    } else {
      piece('fin','extrude',[d*.67,Math.min(1,h*.64),.18],[side+.044,h*.56,-d*.06],'trim',
        { ...pair, rotation:[0,90,0],outline:[[-.5,-.5],[.5,-.5],[.5,.32],[.35,.5],[-.5,.08]] });
      piece('stripe','box',[.056,.1,d*.49],[side+.14,h*.48,-d*.06],'accent',pair);
    }
  } else if (sides !== 'none') {
    const sh = Math.min(.66,h*.52);
    kit('sides',sides === 'lamps' ? 'lamp' : 'vent',[sides === 'lamps' ? sh : d*.59,sh,.145],
      [side+.049,h*.52,0],{ ...pair, rotation:[0,90,0] });
  }
  const roofY = h + (rover ? .67 : game ? .035 : .006);
  if (top === 'beacon') {
    piece('deck','hex',[w*1.23,.19,d*1.2],[0,roofY+.065,0],'shadow');
    piece('glow','cylinder',[1.02,.79,1.02],[0,roofY+.53,0],'light');
    piece('frame','box',[.077,.81,.075],[.4,roofY+.54,.35],'trim',{mirror:'xz'});
    piece('dome','cone',[1.62,.52,1.62],[0,roofY+1.16,0],'body');
    piece('spire','hex',[.09,.37,.09],[0,roofY+1.45,0],'shadow');
    piece('signal','box',[.7,.18,.14],[0,roofY+.55,.544],'accent');
    recipe.motion = { target: 'signal', pivot: 'glow', kind: 'spin', axis: 'y', seconds: 3 };
  } else if (top === 'rotor') {
    piece('mast','hex',[.22,.39,.22],[0,roofY+.18,0],'trim');
    piece('rotor','box',[w*1.36,.088,.24],[0,roofY+.365,0],'shadow');
    piece('hub','hex',[.31,.21,.31],[0,roofY+.385,0],'accent');
    recipe.motion = { target:'rotor',kind:'spin',axis:'y',seconds:1.2 };
  } else if (top === 'aerial') {
    piece('socket','hex',[.31,.15,.31],[w*.23,roofY+.05,0],'shadow');
    piece('antenna','cylinder',[.073,.51,.073],[w*.23,roofY+.37,0],'trim');
    piece('tip','hex',[.19,.19,.19],[w*.23,roofY+.67,0],'accent');
  } else if (top === 'roof') kit('roof','roof',[w+.45,.7,d+.38],[0,roofY+.33,0]);
  else if (top === 'handle') kit('handle','handle',[w*.56,.47,.22],[0,roofY+.22,0]);
  else if (top === 'plant') {
    kit('pot','planter',[.77,.55,.75],[0,roofY+.26,0]);
    kit('sprout','sprig',[.69,.83,.61],[0,roofY+.88,0]);
  }
  if (stand === 'wheels') {
    const diameter = Math.min(1.14,d*.62);
    piece('axle','box',[w+.31,.21,.18],[0,-.021,d*.249],'shadow',{mirror:'z'});
    kit('wheels','wheel',[diameter,diameter,.35],[X+.12,-.023,d*.249],{mirror:'xz',rotation:[0,90,0]});
    if (rover && !recipe.motion) recipe.motion = { target:'wheels', kind:'spin', independent:true, axis:'x', seconds:1.8 };
  } else if (stand === 'feet') {
    piece('foot','bevel',[w*.29,.31,d*.78],[w*.264,-.14,0],'shadow',pair);
  } else if (stand === 'plinth') {
    piece('base','bevel',[w+.29,.31,d+.26],[0,-.13,0],'shadow');
  }
  return fitDetails(recipe);
}
