// Five-bit rows. Glyphs live in the geometry package so labels have identical
// pixels in Node, Blender and the browser regardless of the installed fonts.
const rows = {
  ' ':[0,0,0,0,0,0,0], '-':[0,0,0,31,0,0,0], '.':[0,0,0,0,0,6,6],
  ':':[0,6,6,0,6,6,0], '+':[0,4,4,31,4,4,0], '!':[4,4,4,4,4,0,4],
  '?':[14,17,1,2,4,0,4], '&':[12,18,20,8,21,18,13], '/':[1,1,2,4,8,16,16],
  '0':[14,17,19,21,25,17,14], '1':[4,12,4,4,4,4,14], '2':[14,17,1,2,4,8,31],
  '3':[30,1,1,14,1,1,30], '4':[2,6,10,18,31,2,2], '5':[31,16,16,30,1,1,30],
  '6':[14,16,16,30,17,17,14], '7':[31,1,2,4,8,8,8], '8':[14,17,17,14,17,17,14],
  '9':[14,17,17,15,1,1,14], A:[14,17,17,31,17,17,17], B:[30,17,17,30,17,17,30],
  C:[15,16,16,16,16,16,15], D:[30,17,17,17,17,17,30], E:[31,16,16,30,16,16,31],
  F:[31,16,16,30,16,16,16], G:[15,16,16,23,17,17,15], H:[17,17,17,31,17,17,17],
  I:[14,4,4,4,4,4,14], J:[7,2,2,2,2,18,12], K:[17,18,20,24,20,18,17],
  L:[16,16,16,16,16,16,31], M:[17,27,21,21,17,17,17], N:[17,25,25,21,19,19,17],
  O:[14,17,17,17,17,17,14], P:[30,17,17,30,16,16,16], Q:[14,17,17,17,21,18,13],
  R:[30,17,17,30,20,18,17], S:[15,16,16,14,1,1,30], T:[31,4,4,4,4,4,4],
  U:[17,17,17,17,17,17,14], V:[17,17,17,17,17,10,4], W:[17,17,17,21,21,21,10],
  X:[17,17,10,4,10,17,17], Y:[17,17,10,4,4,4,4], Z:[31,1,2,4,8,16,31],
  Б:[31,16,16,30,17,17,30], Г:[31,16,16,16,16,16,16], Д:[6,10,10,10,10,31,17],
  Ж:[21,21,21,14,21,21,21], З:[14,17,1,6,1,17,14], И:[17,19,19,21,25,25,17],
  Л:[7,9,9,9,9,9,17], П:[31,17,17,17,17,17,17], У:[17,17,10,4,4,8,16],
  Ф:[4,14,21,21,21,14,4], Ц:[18,18,18,18,18,31,1], Ч:[17,17,17,15,1,1,1],
  Ш:[21,21,21,21,21,21,31], Щ:[21,21,21,21,21,31,1], Ъ:[24,8,8,14,9,9,14],
  Ы:[17,17,17,29,21,21,29], Ь:[16,16,16,30,17,17,30], Э:[14,17,1,7,1,17,14],
  Ю:[18,21,21,29,21,21,18], Я:[15,17,17,15,5,9,17],
};
const same = {А:'A',В:'B',Е:'E',К:'K',М:'M',Н:'H',О:'O',Р:'P',С:'C',Т:'T',Х:'X'};

export function letters(text) {
  return [...text.toUpperCase().replaceAll('_',' ').normalize('NFD').replace(/[\u0300-\u036f]/g,'')]
    .map((letter)=>rows[same[letter] ?? letter] ?? rows['?']);
}

export function paintText(chars, color, x, y, width, height, fill) {
  if (!chars.length) return;
  const n=chars.length*6-1;
  const scale=Math.max(1,Math.min(Math.floor(width/n),Math.floor(height/7)));
  const sx=Math.min(scale*2,Math.max(scale,Math.floor(width/n)));
  const sy=Math.min(scale*2,Math.max(scale,Math.floor(height/7)));
  const ox=Math.round(x+(width-n*sx)/2), oy=Math.round(y+(height-7*sy)/2);
  chars.forEach((glyph,i)=>glyph.forEach((bits,j)=>{
    for (let k=0;k<5;k++) if ((bits >> (4-k)) & 1) fill(ox+(6*i+k)*sx,oy+j*sy,sx,sy,color);
  }));
}

// Trace the built-in Latin and Cyrillic glyphs as strokes. Orthogonal
// neighbours take precedence so the inside corners of an E stay open.
export function strokeText(chars, x, y, width, height, line) {
  const count = chars.length;
  if (!count) return;
  const sy = Math.min(height / 7.4, width / (count * 4.7));
  const sx = Math.min(width / (count * 6.35 - 1), sy * 1.18);
  const x0 = x + (width - (count * 6.35 - 2.35) * sx) / 2;
  const y0 = y + (height - sy * 6) / 2;
  const radius = Math.max(.55, Math.min(sx,sy) * .49);
  for (const [i, glyph] of chars.entries()) {
    const set = (u, v) => u>=0 && u<5 && v>=0 && v<7 && (glyph[v] & (16 >> u));
    for (let v=0;v<7;v++) for (let u=0;u<5;u++) {
      if (!set(u,v)) continue;
      const a = x0 + (i*6.35+u)*sx, b=y0+v*sy;
      let joined=false;
      for (const [dx,dy] of [[1,0],[0,1],[1,1],[-1,1]]) {
        if (!set(u+dx,v+dy)) continue;
        if (dx && dy && (set(u+dx,v) || set(u,v+dy))) continue;
        line(a,b,a+dx*sx,b+dy*sy,radius);
        joined=true;
      }
      if (!joined) line(a,b,a,b,radius);
    }
  }
}
