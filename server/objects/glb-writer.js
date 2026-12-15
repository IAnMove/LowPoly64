// A self-contained glTF 2.0 container. Buffers, images and animation samples
// are embedded. No DOM, file reader, resource loader or generated identifier.
import { createHash } from 'node:crypto';
import { endianness } from 'node:os';

function chunk(bytes, tag, padding = 0) {
  const size = (bytes.length + 3) & ~3;
  const result = Buffer.alloc(8 + size, padding);
  result.writeUInt32LE(size);
  result.write(tag, 4, 'ascii');
  bytes.copy(result, 8);
  return result;
}

export function glbWriter(name) {
  const doc = {
    asset: { version: '2.0', generator: 'Retrovisor Object API' },
    scene: 0, scenes: [{ name, nodes: [] }],
    nodes: [], meshes: [], materials: [], bufferViews: [], accessors: [],
  };
  const blocks = [], seen = new Map();
  let length = 0;
  function block(bytes, target) {
    const index = doc.bufferViews.push({
      buffer: 0, byteOffset: length, byteLength: bytes.length, ...(target ? { target } : {}),
    }) - 1;
    const pad = (4 - (bytes.length % 4)) % 4;
    blocks.push(bytes, Buffer.alloc(pad));
    length += bytes.length + pad;
    return index;
  }

  // Repeated components share vertex/index data. Animation times may also
  // be shared, but never alias an ARRAY_BUFFER as a sampler input.
  function accessor(values, size, target, limits = false) {
    const indices = target === 34963;
    const type = [null, 'SCALAR', 'VEC2', 'VEC3', 'VEC4'][size];
    const small = indices && !values.some((i) => i >= 65535);
    const array = small ? new Uint16Array(values) : indices ? new Uint32Array(values) : new Float32Array(values);
    const bytes = Buffer.from(array.buffer);
    if (endianness() === 'BE') small ? bytes.swap16() : bytes.swap32();
    const key = [type, target, small, limits, createHash('sha256').update(bytes).digest('hex')].join(':');
    if (seen.has(key)) return seen.get(key);
    const data = { bufferView: block(bytes, target), componentType: small ? 5123 : indices ? 5125 : 5126,
      count: values.length / size, type };
    if (limits) {
      data.min = Array(size).fill(Infinity);
      data.max = Array(size).fill(-Infinity);
      for (let i = 0; i < values.length; i++) {
        const value = Math.fround(values[i]), k = i % size;
        data.min[k] = Math.min(data.min[k], value);
        data.max[k] = Math.max(data.max[k], value);
      }
    }
    const index = doc.accessors.push(data) - 1;
    seen.set(key, index);
    return index;
  }

  function finish() {
    doc.buffers = [{ byteLength: length }];
    const json = chunk(Buffer.from(JSON.stringify(doc)), 'JSON', 0x20);
    const bin = chunk(Buffer.concat(blocks, length), 'BIN\0');
    const header = Buffer.alloc(12);
    header.write('glTF');
    header.writeUInt32LE(2, 4);
    header.writeUInt32LE(12 + json.length + bin.length, 8);
    return Buffer.concat([header, json, bin]);
  }
  return { doc, block, accessor, finish };
}
