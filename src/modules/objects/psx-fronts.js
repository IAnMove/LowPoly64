// Local origin is the foot of the facade. A positive projection goes out
// towards the street. The camera approaches from +Z on both sides.
const ink = '#221d33';
const emblems = {
  arcade: 'M15 2H27L18 13H26L7 31L13 18H5Z',
  market: 'M2 16Q12 2 24 13L30 8V24L24 19Q12 30 2 16Z',
  hotel: 'M2 8L10 15L16 4L22 15L30 8L26 23H6ZM6 25H26V28H6Z',
  office: 'M3 27V14L10 10V27ZM12 27V8L20 3V27ZM22 27V13L29 17V27Z',
  garage: 'M1 6H9L17 16L9 26H1L9 16ZM15 6H23L31 16L23 26H15L23 16Z',
};

function lettering(text, fallback) {
  const clean = String(text ?? '').replace(/[<>\x00-\x1f]/g, ' ').trim();
  return 'neon:' + Array.from(clean || fallback).slice(0, 16).join('');
}

export function makeStreetFront({
  side, width: lotWidth, depth, height, color, accent, label, subtitle, seed = 0,
  style = 'market', lit = true, sign = 'none', overhang = 4,
}) {
  const parts = [];
  const width = lotWidth - .04; // A narrow seam between adjacent lots.
  const variant = Math.imul(seed ^ (seed >>> 16), 0x9e3779b1) >>> 0;
  const warm = ['#ff7848', '#f1457a', '#f9a539'];
  const cool = ['#2787d8', '#229eb4', '#8260dd'];
  const blue = accent.length === 4 ? accent[3] : accent[5];
  const contrast = (parseInt(accent[1], 16) > parseInt(blue, 16) ? cool : warm)[variant % 3];
  const title = lettering(label, style.toUpperCase());
  const caption = lettering(subtitle ?? (sign === 'none' ? label : null), style.toUpperCase());
  const logo = 'svg:' + emblems[style];
  const luminous = { material: lit ? 'Basic' : 'Lambert' };
  function box(out, y, z, size, paint, texture, options) {
    parts.push({ shape: 'box', at: [-side * out, y, z], size, color: paint,
      ...(texture ? { texture } : {}), ...options });
  }
  function front(out, y, z, size, paint, texture, options) {
    box(out, y, z, size, paint, texture, { rotation: [0, -side * 90, 0], ...options });
  }

  // The atlas paints the windows and air conditioners on all four elevations.
  const tower = style === 'office' || style === 'hotel';
  const cap = style === 'hotel' ? 1.64 : style === 'market' ? 1.06 : .72;
  const cornice = tower ? '#51445b' : '#44334d';
  box(-depth/2, 1.85, 0, [depth, 3.7, width], color, style === 'market' ? 'brick' : 'concrete');
  box(-depth/2, (height + 3.5)/2, 0, [depth, height - 3.9, width], color, tower ? 'tower' : 'facade', luminous);
  box(-(depth - .18)/2, height - .1, 0, [depth + .18, .2, width], ink);
  box(cap/2, 3.68, 0, [cap, .22, width - .04], cornice);
  front(.18, 3.08, -.45, [width - 1.24, .89, .36], accent, caption, luminous);
  front(.18, 3.08, width/2 - .6, [.86, .87, .36], contrast, logo, luminous);
  if (lit) box(1, .155, 0, [2, .017, width - .2], accent, 'glow', { opacity: .53 });

  const span = width - .48;
  const trim = (variant & 8) ? '#b49272' : '#8b8298';
  if (style === 'garage') {
    // Corrugated bay with a separate glazed service door and a lintel stripe.
    front(.06, 1.35, -.83, [span - 1.7, 2.45, .12], '#827786', 'metal');
    front(.07, 1.32, span/2 - .73, [1.32, 2.4, .14], '#414560', 'glass');
    front(.135, 2.15, -.83, [span - 1.83, .23, .046], accent, null, luminous);
    for (const z of [-span/2, span/2 - 1.65])
      box(.14, 1.3, z, [.28, 2.6, .18], ink);
    front(.19, 6.85, 0, [width, .27, .38], cornice);
  } else if (tower) {
    // Deep covered hotel portico or full-height steel fins on the office.
    front(.06, 1.36, 0, [span, 2.44, .12], '#3f4964', 'glass');
    front(.15, 1.31, 0, [2.26, 2.36, .12], style === 'hotel' ? '#b6815c' : '#687990', 'glass');
    front(.23, 1.31, 0, [.075, 2.36, .08], trim);
    for (const z of [-1, 1]) {
      if (style === 'hotel') box(1.34, 1.8, z * (width/2 - .45), [.29, 3.6, .29], trim, 'metal', {shape:'cylinder'});
      else box(.16, height/2, z * (width/2 - .19), [.32, height - .04, .23], trim, 'metal');
    }
    front(cap, 3.63, 0, [width - .1, .084, .046], style === 'hotel' ? '#ffca76' : accent, null, luminous);
  } else {
    front(.06, 1.35, 0, [span, 2.45, .12], color, 'shop', luminous);
    for (const z of [-1, 1]) box(.16, 1.8, z * (width/2 - .14), [.32, 3.6, .22], cornice, 'concrete');
    if (style === 'market') {
      // Short projecting awning, with a solid contrasting hem.
      box(.65, 2.48, 0, [1.14, .11, span], accent, null, {rotation:[0, 0, side * 13]});
      box(1.19, 2.24, 0, [.09, .25, span], trim);
    } else {
      front(.39, 2.55, 0, [span, .088, .78], contrast, null, luminous);
      front(.73, 3.68, 0, [span, .088, .09], contrast, null, luminous);
    }
    front(.24, 6.76 + (variant % 5) * .1, 0, [width - .03, .17, .48], cornice);
  }

  if (sign === 'blade') {
    const reach = Math.min(5, overhang);
    const neck = reach * .22;
    const w = reach - neck;
    const h = .53 + w * .2;
    const center = neck + w/2;
    const y = 4.75 + (variant >>> 24)/300;
    // Two wall rails and a diagonal brace stay behind the sign face.
    for (const dy of [-.35, .35]) box(reach/2, y + dy*h, -.07, [reach, .079, .095], ink);
    box(neck/2, y, -.01, [.078, Math.hypot(neck, .7*h), .08], ink, null,
      {rotation:[0, 0, side * Math.atan2(neck, .7*h) * 180/Math.PI]});
    box(center, y, .052, [w, h, .19], ink);
    box(center, y + .165*h, .177, [w - .1, .59*h, .06], accent, title, luminous);
    box(center, y - .305*h, .177, [w - .1, .298*h, .06], contrast, caption, luminous);
    if (lit) box(center, y, .242, [w, 1.8*h, .012], accent, 'glow', {opacity:.18});
  } else if (sign === 'vertical') {
    const h = 4.32 + (variant >>> 24)/180;
    const y = 4.49 + h/2;
    for (const dy of [-.36, .36]) box(.57, y + dy*h, -.08, [1.14, .1, .13], ink);
    box(.93, y, .04, [1.04, h, .21], ink);
    box(.93, y + .49, .177, [.94, h - 1.09, .064], accent, title, luminous);
    box(.93, 5, .177, [.94, .92, .064], contrast, logo, luminous);
    if (lit) box(.93, y, .24, [1.78, h + .85, .01], accent, 'glow', {opacity:.22});
  }
  return parts;
}
