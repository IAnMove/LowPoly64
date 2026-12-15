// Compact numeric notation for the same forms as the JSON editor.
// No expression evaluation. Tuples have fixed widths and bounded lengths.
export function formStatement(name, op, args, numbers, fail) {
  function tuples(items, width, minimum, maximum, note) {
    if (items.length % width || items.length < minimum*width || items.length > maximum*width)
      fail(op + ' expects ' + minimum + '..' + maximum + ' tuples ' + note + '.');
    const values = numbers(items);
    return Array.from({ length: values.length/width }, (_, i) => values.slice(i*width, (i+1)*width));
  }
  if (op === 'band') {
    if (args.length !== 3 && args.length !== 4) fail('Use band(parent,low,high[,thickness]).');
    const [low, high, thickness] = numbers(args.slice(1));
    return { name, shape: 'band', on: args[0], range: [low,high], ...(thickness != null ? {thickness} : {}) };
  }
  if (op === 'tube') {
    return { name, shape: op, wall: numbers(args.slice(0,1))[0], path: tuples(args.slice(1),4,2,16,'[x,y,z,diameter] after wall thickness') };
  }
  if (op === 'sweep') {
    return { name, shape: op, path: tuples(args, 4, 2, 16, '[x,y,z,diameter]') };
  }
  if (op === 'beam' || op === 'rod') {
    if (args.length === 7) {
      const coords = numbers(args);
      return { name, shape: op, from: coords.slice(0,3), to: coords.slice(3,6), width: coords[6] };
    }
    if (args.length !== 5) fail('Use rod(part,face,part,face,width) or rod(x,y,z,x,y,z,width).');
    return { name, shape: op, from: { to: args[0], face: args[1] }, to: { to: args[2], face: args[3] }, width: numbers([args[4]])[0] };
  }
  if (!['lathe','loft','loft5','extrude'].includes(op)) return;
  const part = { name, shape: op === 'loft5' ? 'loft' : op, size: numbers(args.slice(0,3)) };
  const rows = args.slice(3);
  if (op === 'lathe') part.profile = tuples(rows, 2, 3, 12, '[radius,height] after width,height,depth');
  else if (op === 'extrude') part.outline = tuples(rows, 2, 3, 48, '[x,y] after width,height,depth');
  else part.sections = tuples(rows, op === 'loft' ? 3 : 5, 2, 8, '[y,width,depth] or loft5 with dx,dz');
  return part;
}
