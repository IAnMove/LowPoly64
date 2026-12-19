import { glbWriter } from '../../src/modules/objects/glb-writer.js';

// In GLTFExporter, canvas encoders finish in an arbitrary order. Their
// buffer views are appended as they finish. Keep the images in document
// order so repeat runs on the same renderer have comparable hashes.
// This is only for our own freshly exported scenes, never imported GLBs.
export function orderedScene(bytes) {
  const size=bytes.readUInt32LE(12);
  const doc=JSON.parse(bytes.toString('utf8',20,20+size));
  const images=doc.images??[];
  if(images.length<2)return bytes;
  const views=doc.bufferViews;
  const start=views.length-images.length;
  const ids=images.map(img=>img.bufferView);
  const bin=bytes.subarray(28+size);
  // Only permute a distinct suffix of self-contained image views. A
  // different writer may interleave buffers, share them or refer to URIs.
  if(start<0 || doc.buffers?.length!==1 || doc.buffers[0].byteLength!==bin.length ||
      new Set(ids).size!==images.length || ids.some(id=>!Number.isInteger(id)||id<start||id>=views.length) ||
      doc.accessors?.some(a=>a.sparse || a.bufferView>=start) ||
      views.some(v=>v.buffer!==0||v.extensions|| !Number.isInteger(v.byteLength) ||
        v.byteLength<=0 || (v.byteOffset??0)<0 || (v.byteOffset??0)+v.byteLength>bin.length))
    return bytes;
  const writer=glbWriter('');
  Object.assign(writer.doc,doc,{bufferViews:[]});
  function append(view) {
    const offset=view.byteOffset??0;
    const index=writer.block(bin.subarray(offset,offset+view.byteLength),view.target);
    writer.doc.bufferViews[index]={...view,...writer.doc.bufferViews[index]};
    return index;
  }
  for(const view of views.slice(0,start))append(view);
  for(const image of images)image.bufferView=append(views[image.bufferView]);
  return Buffer.from(writer.finish());
}
