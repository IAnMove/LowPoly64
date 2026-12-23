// Shared by the editor and an offline viewer. No scene singleton is needed.
// Uniform changes never have to rebuild a shader when switching the lighting.
export function finishIndex(light){
  const art=light?.world?.art;
  if(art==='cel')return 3;
  if(art==='ink')return 4;
  if(art==='wash')return 5;
  if(art==='noir')return 6;
  if(art==='psx')return 7;
  if(art==='n64')return 1;
  if(art==='dreamcast')return 9;
  if(art==='ps2'||art==='ps2plus')return 8;
  if(art==='ps3')return 0;
  return light?.finish==='cartridge'?1:light?.finish==='arcade'?2:0;
}

export function injectFinish(shader,finish){
  shader.uniforms.rvFinish=finish;
  shader.fragmentShader='uniform float rvFinish;\n'+shader.fragmentShader.replace(
    '#include <opaque_fragment>', FINISH_FRAGMENT+'\n#include <opaque_fragment>');
}

// In linear space, before fog and output encoding. Keep painted albedo, UVs,
// metallic highlights and Basic (unlit) colors intact.
const FINISH_FRAGMENT = `
  if (rvFinish > 0.5) {
    float edge = 1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0);
    vec3 paint = diffuseColor.rgb;
    float lightness = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
    if (rvFinish < 1.5) {
      outgoingLight += paint * vec3(0.105, 0.128, 0.19) * (1.0 - smoothstep(0.0, 0.5, lightness));
      outgoingLight += (paint + 0.045) * pow(edge, 3.0) * 0.17;
    } else if (rvFinish < 2.5) {
      float base = max(dot(paint, vec3(0.2126, 0.7152, 0.0722)), 0.018);
      float level = clamp(lightness / base, 0.0, 1.5);
      float band = floor(level * 4.0 + 0.5) * 0.25;
      outgoingLight = max(vec3(0.0), outgoingLight + paint * (band - level) * 0.78);
      outgoingLight += paint * vec3(0.08, 0.1, 0.16);
      outgoingLight += (paint + 0.08) * vec3(0.29, 0.38, 0.54) * smoothstep(0.65, 0.83, edge);
    } else if (rvFinish > 8.5) {
      float sheen = pow(edge, 4.3);
      float lift = 1.0 - smoothstep(0.0, 0.39, lightness);
      outgoingLight *= vec3(1.055,1.034,1.008);
      outgoingLight += sqrt(max(paint,vec3(0.0)))*vec3(0.035,0.06,0.115)*lift;
      outgoingLight += (0.13+paint)*sheen*vec3(0.24,0.33,0.47);
    } else if (rvFinish > 7.5) {
      // Sixth-generation painted RPGs: warm reflected light on forms and
      // a narrow cool rim at grazing angles. Roll off only the brightest
      // direct reflections so the pigment survives next to a lantern.
      float shadow = 1.0 - smoothstep(0.0, 0.34, lightness);
      float rim = pow(edge, 3.8) * (0.32 + 0.68 * shadow);
      vec3 fabric = sqrt(max(vec3(0.0), paint));
      outgoingLight += fabric * vec3(0.037, 0.021, 0.031) * shadow;
      outgoingLight += (fabric + 0.08) * vec3(0.076, 0.092, 0.145) * rim;
      vec3 high = max(outgoingLight - 0.74, vec3(0.0));
      outgoingLight -= high * high / (0.39 + high);
    } else if (rvFinish > 6.5) {
      // Quantize the lit result too, so smooth and untextured surfaces
      // belong to the same palette as the PSX maps. A single ordered
      // threshold per pixel avoids coloured noise along neutral seams.
      vec2 cell = mod(floor(gl_FragCoord.xy), 2.0);
      float threshold = cell.y > 0.5 ? (cell.x > 0.5 ? 0.375 : 0.875)
                                    : (cell.x > 0.5 ? 0.625 : 0.125);
      vec3 levels = floor(sqrt(max(outgoingLight,vec3(0.0))) * 31.0 + threshold) / 31.0;
      outgoingLight = levels * levels;
    } else if (rvFinish > 5.5) {
      // Etched pools of light. Facial features and small engravings retain
      // some of their midtones even in shadow. Emissive signs are unlit.
      float v = sqrt(max(0.0, lightness));
      float blue = smoothstep(0.13,0.2,v);
      float grey = smoothstep(0.32,0.38,v);
      float lit = smoothstep(0.56,0.62,v);
      vec3 print = mix(vec3(0.003,0.006,0.021),vec3(0.025,0.05,0.089),blue);
      print = mix(print,vec3(0.2,0.295,0.32),grey);
      print = mix(print,vec3(0.96,0.865,0.637),lit);
      float red = smoothstep(0.72,0.9,1.0-max(paint.g,paint.b)/max(0.018,paint.r));
      print = mix(print,vec3(0.9,0.037,0.019)*(0.18+v*1.25),red);
      outgoingLight = mix(outgoingLight,print,0.78);
      outgoingLight *= 1.0-0.86*smoothstep(0.68,0.88,edge);
    } else if (rvFinish > 4.5) {
      // Warm, opaque pigment in the light and a cooler, translucent shadow.
      vec3 undercoat = vec3(0.012,0.021,0.048);
      vec3 glaze = mix(undercoat,vec3(0.079,0.064,0.04),smoothstep(0.06,0.42,lightness));
      outgoingLight = outgoingLight*vec3(0.99,0.99,0.92)+glaze;
      outgoingLight += (0.25+paint)*0.051*smoothstep(0.5,0.79,edge);
      outgoingLight *= 1.0-0.55*smoothstep(0.76,0.93,edge);
    } else {
      // Preserve the key hue. Only quantize the diffuse response, leaving
      // specular and illuminated details above a white card unaffected.
      float base = max(dot(paint, vec3(0.2126,0.7152,0.0722)),0.008);
      float level = clamp(lightness / base,0.0,1.4);
      float low = smoothstep(0.39,0.44,level);
      float high = smoothstep(0.77,0.82,level);
      float sun = smoothstep(1.09,1.14,level);
      float steps = 0.41 + 0.29 * low + 0.32 * high + 0.25 * sun;
      vec3 highlight = max(outgoingLight - 1.4*paint,vec3(0.0));
      vec3 cool = vec3(0.71,0.79,1.04);
      vec3 tint = mix(cool,vec3(1.04,1.01,0.96),0.42*low+0.58*high);
      vec3 tones = paint*tint*steps+highlight;
      if(rvFinish < 3.5){
        outgoingLight = mix(outgoingLight,tones,0.67)+0.018*vec3(1.0,0.88,1.37);
        outgoingLight += (paint + 0.053) * vec3(0.38,0.41,0.53) * smoothstep(0.60,0.73,edge);
        outgoingLight = mix(outgoingLight,vec3(0.013,0.008,0.027),0.65*smoothstep(0.84,0.94,edge));
      }else{
        outgoingLight = mix(outgoingLight,tones,0.45);
        outgoingLight += vec3(0.014,0.01,0.021);
        outgoingLight = mix(outgoingLight,vec3(0.018,0.012,0.034),0.85*smoothstep(0.72,0.88,edge));
      }
    }
  }
`;
