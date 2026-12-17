// Minimal editable designs for the shape IDs in capabilities(). Rendering
// the same examples makes the image index and the schema agree by construction.
export function exampleForShape(shape) {
  const part={name:'piece',shape};
  const parts=[part];
  switch (shape) {
    case 'box': case 'bevel': case 'taper': case 'wedge':
      part.size=[2,1.3,1.55];
      if (shape==='bevel') part.chamfer=0.21;
      break;
    case 'lathe':
      part.size=[1.6,2,1.6];
      part.profile=[[0,0],[.62,.02],[1,.3],[.85,.56],[.34,.82],[.52,.98],[.44,1]];
      break;
    case 'extrude':
      part.size=[2,2,.48];
      part.outline=[[-1,-1],[1,-1],[1,.42],[.4,1],[-.4,1],[-1,.42]];
      part.holes=[[[-.57,-.54],[-.57,.32],[.57,.32],[.57,-.54]]];
      break;
    case 'loft':
      part.size=[1.9,2,1.4];
      part.sections=[[0,1,.92],[.3,.86,1],[.72,.44,.7,.21,0],[1,.6,.82,.16,0]];
      break;
    case 'solid':
      part.size=[2,2,1.35];
      part.ops=[{op:'cut',size:[1.15,1.6,1.8],at:[0,-.4,0]},
        {op:'add',size:[2.3,.24,1.6],at:[0,.95,0]}];
      break;
    case 'beam': case 'rod':
      part.from=[-1,-.8,0]; part.to=[1,.8,0]; part.width=.45;
      break;
    case 'sweep':
      part.path=[[-1,.65,0,.4],[-.8,-.25,0,.5],[0,-.65,0,.66],[.8,-.25,0,.5],[1,.65,0,.4]];
      break;
    case 'tube':
      part.path=[[0,-.9,0,1],[0,.05,0,1],[.23,.41,.28,1],[.8,.41,1.05,1]];
      part.wall=.12;
      break;
    case 'stroke':
      parts.unshift({name:'body',shape:'sphere',size:[2,1.8,1.5]});
      Object.assign(part,{on:'body',width:.09,points:[[-.6,.24],[-.2,-.12],[.2,-.12],[.6,.24]],color:'trim'});
      break;
    case 'band':
      parts.unshift({name:'body',shape:'cone',size:[2,2,2]});
      Object.assign(part,{on:'body',range:[.28,.53],color:'trim'});
      break;
    case 'ring': case 'hoop':
      part.size=[2,2,shape==='ring' ? .4 : .07];
      break;
    default:
      part.size=[2,2,2];
  }
  return {format:'retrovisor-object',version:1,name:shape,parts};
}
