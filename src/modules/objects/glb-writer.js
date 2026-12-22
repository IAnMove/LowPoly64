// A self-contained glTF 2.0 container. Buffers, images and animation samples
// are embedded. The editor and Node use this same binary writer.
import { crc32 } from './rgb-png.js';

const littleEndian = new Uint8Array(new Uint16Array([1]).buffer)[0]===1;
function bytesOf(array) {
  const bytes=new Uint8Array(array.buffer);
  if (!littleEndian) {
    const stride=array.BYTES_PER_ELEMENT;
    for (let i=0;i<bytes.length;i+=stride) bytes.subarray(i,i+stride).reverse();
  }
  return bytes;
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
    blocks.push({ bytes, offset:length });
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
    const bytes = bytesOf(array);
    const key = [type,target,small,limits,bytes.length,crc32(bytes)].join(':');
    // The checksum is a lookup hint only. Compare every byte before
    // sharing an accessor, even for model-authored colliding inputs.
    const bucket = seen.get(key) ?? [];
    for (const prior of bucket)
      if (bytes.every((b,i)=>prior.bytes[i]===b)) return prior.index;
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
    bucket.push({bytes,index});
    seen.set(key,bucket);
    return index;
  }

  // Many short float lists, such as the keys of an animation, share one view.
  function pool() {
    const lists = [], known = new Map();
    let size = 0;
    return {
      add(values, width, limits = false) {
        const array = new Float32Array(values), bytes = bytesOf(array), key = width + ':' + limits + ':' + bytes.length + ':' + crc32(bytes);
        const twin = (known.get(key) ?? []).find((l) => bytes.every((b, i) => l.bytes[i] === b));
        if (twin) return twin.index;
        const data = { bufferView: -1, ...(size ? { byteOffset: size } : {}), componentType: 5126, count: array.length / width, type: [null, 'SCALAR', 'VEC2', 'VEC3', 'VEC4'][width] };
        if (limits) { data.min = [Math.min(...array)]; data.max = [Math.max(...array)]; }
        const list = { bytes, data, offset: size, index: doc.accessors.push(data) - 1 };
        size += bytes.length; lists.push(list); known.set(key, [...(known.get(key) ?? []), list]);
        return list.index;
      },
      close() {
        if (!lists.length) return;
        const all = new Uint8Array(size);
        for (const l of lists) all.set(l.bytes, l.offset);
        const view = block(all);
        for (const l of lists) l.data.bufferView = view;
      },
    };
  }

  function finish() {
    doc.buffers = [{ byteLength: length }];
    const json = new TextEncoder().encode(JSON.stringify(doc));
    const padded = (json.length + 3) & ~3;
    const binStart = 28 + padded;
    const bytes = new Uint8Array(binStart + length);
    const data = new DataView(bytes.buffer);
    data.setUint32(0,0x46546c67,true); // glTF
    data.setUint32(4,2,true);
    data.setUint32(8,bytes.length,true);
    data.setUint32(12,padded,true);
    data.setUint32(16,0x4e4f534a,true); // JSON
    bytes.set(json,20);
    bytes.fill(0x20,20+json.length,20+padded);
    data.setUint32(20+padded,length,true);
    data.setUint32(24+padded,0x004e4942,true); // BIN
    for (const item of blocks) bytes.set(item.bytes,binStart+item.offset);
    return bytes;
  }
  return { doc, block, accessor, pool, finish };
}
