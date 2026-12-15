// Small motifs, not complete models. All dimensions are local, +Z faces the
// viewer. Every pin is a normal named part in the same grammar as a custom kit.
const motif = (es, en, parts) => ({ es, en, parts });
const p = (name, shape, size, at, color, extra) => ({ name, shape, size, at, color, ...extra });
const box = (name, size, at, color, extra) => p(name, 'box', size, at, color, extra);
const cut = (name, size, outline, at, color, extra) => p(name, 'extrude', size, at, color, { outline, ...extra });
const disk = (name, d, h, z, color, extra) =>
  p(name, 'cylinder', [d, h, d], [0, 0, z], color, { rotation: [90, 0, 0], ...extra });
const around = (count) => ({ radial: { axis: 'z', count } });
const row = (count, step) => ({ repeat: { count, step, centered: true } });
const both = { mirror: 'x' };
const diamond = [[0,-1],[1,0],[0,1],[-1,0]];
const arch = [[-1,0],[1,0],[.924,.383],[.707,.707],[.383,.924],[0,1],[-.383,.924],[-.707,.707],[-.924,.383]];

export const ORNAMENTS = {
  fanlight: motif('Montante en abanico', 'Fanlight', [
    cut('lintel', [2,1,.15], arch, [0,.5,0], 'trim'),
    cut('glass', [1.8,.9,.03], arch, [0,.49,.088], 'body'),
    ...[-60,-30,0,30,60].map((angle, i) => box('spoke'+i, [.04,.88,.04],
      [-.44*Math.sin(angle*Math.PI/180),.06+.44*Math.cos(angle*Math.PI/180),.12], 'trim', {rotation:[0,0,angle]})),
    cut('sun', [.56,.28,.05], arch, [0,.19,.15], 'light'),
    box('sill', [2.12,.09,.27], [0,.03,.046], 'shadow'),
  ]),
  sunburst: motif('Sol de latón', 'Brass sunburst', [
    disk('mount', 1.26,.085,0,'body'),
    cut('ray', [.21,.55,.09], [[0,0],[1,1],[0,4],[-1,1]], [0,.47,.075], 'trim', around(12)),
    disk('medal', .62,.12,.128,'shadow'),
    p('rim', 'hoop', [.58,.58,.07], [0,0,.19], 'trim'),
    cut('gem', [.27,.43,.09], diamond, [0,0,.225], 'accent'),
  ]),
  fluting: motif('Estrías y filetes', 'Fluted trim', [
    box('bed', [1,1.56,.16], [0,0,0], 'body'),
    p('rib','hex',[.085,1.49,.08],[0,0,.09],'trim',row(7,[.137,0,0])),
    box('fillet',[1.08,.085,.24],[0,0,.018],'accent',row(2,[0,1.47,0])),
    box('cap',[1.17,.094,.28],[0,0,.018],'trim',row(2,[0,1.62,0])),
  ]),
  crown: motif('Remate escalonado', 'Stepped crest', [
    cut('steps',[1.85,.78,.28],[[-5,0],[5,0],[5,1],[3,1],[3,2],[1,2],[1,3],[-1,3],[-1,2],[-3,2],[-3,1],[-5,1]],
      [0,.39,0],'body'),
    box('plinth',[2,.12,.4],[0,.03,.02],'trim'),
    box('side',[.065,.42,.055],[.405,.285,.158],'trim',both),
    cut('stone',[.27,.55,.09],diamond,[0,.45,.17],'accent'),
    cut('spark',[.12,.32,.045],diamond,[0,.45,.225],'light'),
  ]),

  porthole: motif('Ojo de buey', 'Riveted porthole', [
    disk('flange',1.45,.16,0,'body'),
    disk('seal',1.09,.12,.098,'shadow'),
    disk('glass',.91,.068,.17,'accent'),
    p('rim','hoop',[1.08,1.08,.08],[0,0,.167],'trim'),
    disk('bolt',.098,.07,.106,'trim',{at:[0,.616,.106],...around(8)}),
    box('glint',[.334,.063,.016],[-.14,.185,.21],'light',{rotation:[0,0,28]}),
  ]),
  radiator: motif('Disipador de aletas', 'Heatsink fins', [
    p('core','bevel',[1.58,.85,.27],[0,0,0],'shadow'),
    box('fin',[.09,.95,.27],[0,0,.15],'body',row(8,[.184,0,0])),
    box('strap',[1.6,.062,.1],[0,0,.265],'trim',row(2,[0,.53,0])),
    box('badge',[.32,.16,.04],[.414,-.257,.328],'accent'),
  ]),
  cageLight: motif('Luz enjaulada', 'Caged light', [
    p('glass','cylinder',[.45,.84,.45],[0,0,0],'light'),
    p('sleeve','cylinder',[.65,.135,.65],[0,0,0],'body',row(2,[0,.863,0])),
    p('guard','hex',[.046,.82,.046],[.27,0,0],'shadow',{radial:{axis:'y',count:6}}),
    p('belt','hoop',[.591,.591,.05],[0,0,0],'trim',{rotation:[90,0,0]}),
    p('cap','taper',[.45,.185,.45],[0,.54,0],'accent'),
  ]),
  hazard: motif('Placa de precaución', 'Hazard plate', [
    p('back','bevel',[1.92,.55,.145],[0,0,0],'body'),
    box('stripes',[1.56,.35,.04],[0,0,.08],'accent',{print:{pattern:'stripe',ink:'#1b1721'}}),
    disk('rivet',.086,.04,.074,'trim',{at:[.87,0,.074],...both}),
  ]),

  crystal: motif('Cristal tallado', 'Cut crystal', [
    p('crown','hex',[.97,.16,.97],[0,.065,0],'trim'),
    p('socket','hex',[.77,.25,.77],[0,.235,0],'shadow'),
    p('spire','loft',[.5,1.46,.51],[0,1.05,0],'accent',
      {sections:[[0,.55,.55],[.16,1,1],[.7,.85,.85],[1,.025,.025]]}),
    p('shard','pyramid',[.34,.87,.4],[.373,.634,.053],'body',{rotation:[0,0,-24],...both}),
    cut('glint',[.097,.58,.043],diamond,[-.063,.987,.226],'light'),
  ]),
  plume: motif('Pluma escalonada', 'Tiered plume', [
    cut('vane',[.83,1.81,.135],[[-1,0],[0,0],[1,.7],[.3,.7],[1.6,1.8],[.8,1.8],[2,3.8],[-.65,2],[-.65,1.2],[-1,1.4]],
      [0,0,0],'body'),
    cut('inlay',[.42,1.19,.042],[[-1,-1],[.55,.7],[1,1.6],[-.8,.44]],[.02,.18,.079],'accent'),
    box('shaft',[.052,1.8,.078],[-.128,-.149,.124],'trim',{rotation:[0,0,-18]}),
    cut('tip',[.16,.33,.06],diamond,[-.382,-.927,.167],'light'),
  ]),
  aureole: motif('Aureola orbital', 'Orbital halo', [
    p('outer','hoop',[1.9,1.9,.12],[0,0,0],'trim'),
    p('inner','hoop',[1.49,1.49,.08],[0,0,0],'body'),
    cut('star',[.24,.61,.09],diamond,[0,.856,.05],'accent',around(4)),
    cut('light',[.111,.29,.076],diamond,[0,.871,.116],'light',around(4)),
  ]),
  lotus: motif('Roseta de loto', 'Lotus rosette', [
    cut('petal',[.48,.825,.105],[[0,0],[1,2],[.86,3],[0,4],[-.86,3],[-1,2]],[0,.54,0],'body',around(8)),
    cut('leaf',[.215,.54,.064],diamond,[0,.464,.081],'trim',around(8)),
    disk('heart',.55,.235,.06,'accent'),
    disk('center',.29,.072,.191,'light'),
  ]),

  crt: motif('Monitor de fósforo', 'CRT display', [
    p('shell','bevel',[1.65,1.18,.54],[0,0,0],'body'),
    box('gasket',[1.43,.95,.083],[0,.028,.268],'shadow'),
    box('screen',[1.29,.824,.063],[0,.049,.337],'accent',{print:{pattern:'pixels',rows:[
      '77777777777777777777','7777b77777777777b777','777777777aa777777777',
      '77777777aaaa77777777','7777077aaaaaa7770077','ddd000ddaaaa0dd0000d',
      'dd00000d0aa000000000','70077000000000770077','7777777b0b0bb7777777',
      '77b77777b0b077777777','77777bb007770bbbb777','77777777777777777777',
    ]}}),
    box('led',[.158,.048,.045],[.591,-.507,.27],'light'),
    box('slot',[.063,.05,.043],[-.47,-.507,.27],'trim',row(4,[.115,0,0])),
  ]),
  equalizer: motif('Ecualizador', 'Equalizer', [
    box('panel',[1.63,.88,.09],[0,0,0],'shadow'),
    ...[.28,.47,.65,.34,.54,.412,.18].map((h,i) => box('bar'+i,[.14,h,.046],
      [(i-3)*.207,-.34+h*.5,.057], i%2?'accent':'trim')),
    box('baseline',[1.5,.04,.024],[0,-.377,.054],'body'),
  ]),
  lightbar: motif('Barra de neón', 'Strip light', [
    p('chassis','bevel',[2,.34,.29],[0,0,0],'shadow'),
    box('lens',[1.7,.17,.082],[0,0,.156],'accent'),
    box('core',[1.6,.069,.023],[0,0,.204],'light'),
    box('band',[.128,.33,.37],[.867,0,.03],'trim',both),
  ]),
  keypad: motif('Botonera', 'Keypad', [
    p('tray','bevel',[1.22,1.32,.185],[0,0,0],'body'),
    box('well',[1.047,1.132,.044],[0,0,.103],'shadow'),
    box('key',[.259,.245,.102],[0,.141,.155],'trim',{repeat:{count:3,step:[.33,0,0],
      rows:2,rowStep:[0,.345,0],centered:true},colors:['trim','light','trim','light','trim','light']}),
    box('enter',[.59,.231,.111],[-.164,-.362,.151],'accent'),
    box('dot',[.259,.231,.111],[.33,-.362,.151],'trim'),
  ]),
};
