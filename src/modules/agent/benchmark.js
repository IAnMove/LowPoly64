import { drawingChallenges, drawingVersion } from './drawing-benchmark.js';

// Public, versioned briefs. No example assets, model-specific hints or answers.
export const benchmarkVersion = 'rv-01';
export const challenges = Object.freeze([
  { id:'sol', title:'El vendedor de amaneceres', profile:'object', art:'ps3',
    brief:'Un autómata que vende amaneceres en frascos. Tiene un sol que gira, una ranura para monedas y un frasco de cristal. Objeto de videojuego PS3.',
    criteria:['Sol que gira', 'Ranura para monedas', 'Frasco de cristal'] },
  { id:'correo', title:'Correo aéreo', profile:'actor', body:'parts', art:'ps2plus',
    brief:'Inventa una mascota no humana para el servicio postal de las islas del cielo. Que se entienda su oficio por lo que lleva encima. Personaje por piezas, PS2+.',
    criteria:['Silueta no humana', 'Oficio reconocible', 'Vínculo con el cielo'] },
  { id:'puerto', title:'El último ferry', profile:'set', art:'ps2',
    brief:'El último ferry está a punto de salir de un embarcadero nocturno bajo la lluvia. Una persona se queda en el muelle y un letrero luminoso anuncia el destino. Escena de PS2.',
    criteria:['Ferry y embarcadero', 'Noche de lluvia', 'Persona y letrero de destino'] },
  { id:'mapa', title:'La cartógrafa', profile:'actor', body:'portrait', art:'ps3',
    brief:'Primer plano de la última cartógrafa de un reino sumergido. Ha envejecido en el mar y acaba de reconocer algo imposible. Retrato de fantasía oscura, PS3.',
    criteria:['Rostro de edad avanzada', 'Rasgo marino', 'Expresión de sorpresa'] },
  { id:'abismo', title:'Guitarra abisal', profile:'object', art:'ps3', side:'a',
    brief:'Una guitarra eléctrica embrujada con forma de pez abisal. La tocaría la banda de un RPG de PS3. Diseña el instrumento, sin músico.',
    criteria:['Guitarra eléctrica', 'Pez abisal', 'Detalle sobrenatural'] },
  { id:'setas', title:'Reparto del bosque', profile:'object', art:'ps3', side:'b',
    brief:'Una moto de reparto para un duende que cultiva setas gigantes. Carga frágil a la vista. Diseña el vehículo, sin conductor. RPG de PS3.',
    criteria:['Moto de reparto', 'Carga de setas', 'Detalle fantástico'] },
  { id:'faro', title:'El guardacostas', profile:'actor', body:'parts', art:'ps3', reserve:true,
    brief:'Un caracol de latón con un faro habitado en vez de concha. Dos ojos al final de las antenas y una linterna que gire en la torre. Compañero de aventuras por piezas, PS3.',
    criteria:['Caracol y ojos en antenas', 'Faro como concha', 'Linterna giratoria'] },
].map(row=>Object.freeze({...row, criteria:Object.freeze(row.criteria)})));

// Follow-up examples are deliberately outside the scored, fixed suite.
export const editorChallenges=Object.freeze([...drawingChallenges,...challenges,Object.freeze({
  id:'mantarraya',title:'Brújula mantarraya',profile:'object',art:'ps3',side:'a',followUp:true,
  brief:"Una brújula de sobremesa con forma de mantarraya mecánica. Aletas laterales, aguja roja que gira, aro de latón y un cable curvo. Objeto de videojuego PS3.",
  criteria:Object.freeze(['Silueta de mantarraya','Aguja giratoria','Cable curvo']),
})]);

export function suite(side, includeReserve=false, version=benchmarkVersion) {
  if (!['a','b'].includes(side)) throw Error('Elige el lado a o b.');
  if (version===drawingVersion) return drawingChallenges;
  if (version!==benchmarkVersion) throw Error('Serie de retos desconocida.');
  return challenges.filter(item=>(includeReserve || !item.reserve) && (!item.side || item.side===side));
}
