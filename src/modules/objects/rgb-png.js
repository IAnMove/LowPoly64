// A small RGB encoder shared by generated face art and offline previews.
const crcTable = Uint32Array.from({ length: 256 }, (_, i) => {
  for (let k = 0; k < 8; k++) i = (i >>> 1) ^ ((i & 1) ? 0xedb88320 : 0);
  return i >>> 0;
});

export function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

export function rgbPng(width, height, rgb, compress) {
  const header = new Uint8Array(13);
  const fields = new DataView(header.buffer);
  fields.setUint32(0,width);
  fields.setUint32(4,height);
  header[8]=8;
  header[9]=2;
  const stride=3*width;
  const pixels=new Uint8Array(height*(1+stride));
  for (let i=0;i<height;i++) pixels.set(rgb.subarray(i*stride,(i+1)*stride), i*(stride+1)+1);
  const image=compress(pixels,{level:4});
  const bytes=new Uint8Array(8+3*12+header.length+image.length);
  const data=new DataView(bytes.buffer);
  bytes.set([137,80,78,71,13,10,26,10]);
  let start=8;
  function chunk(name,body) {
    data.setUint32(start,body.length);
    for(let i=0;i<4;i++) bytes[start+4+i]=name.charCodeAt(i);
    bytes.set(body,start+8);
    const end=start+8+body.length;
    data.setUint32(end,crc32(bytes.subarray(start+4,end)));
    start=end+4;
  }
  chunk('IHDR',header);
  chunk('IDAT',image);
  chunk('IEND',new Uint8Array(0));
  return bytes;
}
