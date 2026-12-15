export const wheelDesign = {
  format: 'retrovisor-object', version: 1, name: 'Banco de rodaje',
  parts: [
    { name: 'chassis', shape: 'box', size: [2,1.8,3], at: [3,0.9,-2] },
    { name: 'tire', use: 'wheel', at: [0.03,0,0], attach: { to: 'chassis', face: 'right', self: 'back' } },
    { name: 'sensor', shape: 'box', color: 'accent', size: [0.42,0.32,0.24],
      attach: { to: 'chassis', face: 'left', self: 'right', gap: 0.02 } },
  ],
  motion: { kind: 'spin', axis: 'x', target: 'tire', seconds: 2 },
};

export const bandDesign = {
  format: 'retrovisor-object', version: 1, name: 'Baliza de puerto',
  palette: { body: '#d34a29', trim: '#fff2d6', accent: '#e7aa3a' },
  parts: [
    { name: 'tower', shape: 'cone', size: [2,2,2], at: [3,1,-1] },
    { name: 'stripe', shape: 'cylinder', size: [1,0.32,1], at: [3,1,-1], color: 'trim' },
    { name: 'base', shape: 'bevel', size: [2.4,0.18,2.4], attach: { to: 'tower', face: 'bottom' }, color: 'shadow' },
    { name: 'cap', shape: 'cylinder', size: [0.4,0.16,0.4], attach: { to: 'tower', face: 'top' }, at: [0,-0.16,0], color: 'accent' },
  ],
};

export const printDesign = {
  format:'retrovisor-object',version:1,name:'Puesto de prensa',
  parts:[
    {name:'banner',shape:'box',size:[5,1,.1],color:'#a52d23',print:{pattern:'sign',text:'ПРЕССА'}},
    {name:'pane',shape:'box',size:[3,2,.1],color:'#94b8ca',attach:{to:'banner',face:'bottom'},print:{pattern:'pane'}},
    {name:'mag',shape:'box',size:[1,1.5,.1],color:'#7e3411',attach:{to:'pane',face:'left'},print:{pattern:'cover',text:'RETRO'}},
    {name:'knobs',shape:'box',size:[1,.7,.1],color:'#64725c',attach:{to:'pane',face:'right'},print:{pattern:'panel'}},
  ],
  motion:{target:'knobs',kind:'hinge',axis:'y',pivotFace:'left',amount:-65,seconds:2},
};

export const radioDesign = {
  format:'retrovisor-object',version:1,name:'Radio',
  parts:[
    {name:'body',shape:'bevel',size:[4,2,1],color:'#18645f'},
    {name:'speaker',shape:'box',size:[0.6,0.65,0.09],at:[-0.65,0,0],
      color:'#262434',attach:{to:'body',face:'front'},print:{pattern:'vent'}},
    {name:'dial',shape:'box',size:[1,0.42,0.13],at:[0.72,0.34,0],
      color:'#936140',attach:{to:'body',face:'front',gap:0.02},print:{pattern:'panel'}},
    {name:'brand',shape:'box',size:[1.2,0.37,0.1],at:[0.92,-0.42,0],
      color:'#233443',attach:{to:'body',face:'front'},print:{pattern:'sign',text:'FARO'}},
  ],
};

export const radioReference = {
  anchor:'body',tolerance:0.02,
  views:{
    front:{body:[100,100,500,300],speaker:[130,130,270,270],dial:[310,130,470,180]},
  },
};
