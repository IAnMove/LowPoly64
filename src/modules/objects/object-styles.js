// Palettes are independent of geometry. Every family works with any basic
// shape, built-in component, local module or user-chosen combination.
const family = (es, en, body, shadow, trim, accent, light, components) => ({
  es, en, palette: { body, shadow, trim, accent, light }, components,
});
export const STYLES = {
  deco: family('Art déco', 'Art Deco', '#216064', '#112336', '#e4b768', '#d66939', '#fff0b9',
    ['fanlight','sunburst','fluting','crown']),
  works: family('Fábrica', 'Foundry', '#567381', '#212736', '#b5c3b9', '#ec862c', '#ffe49a',
    ['porthole','radiator','cageLight','hazard']),
  aether: family('Fantasía astral', 'Astral fantasy', '#624b91', '#271f4b', '#f4c778', '#36ceb9', '#fffedf',
    ['crystal','plume','aureole','lotus']),
  arcade: family('Salón recreativo', 'Arcade', '#4245a7', '#140f31', '#4ae1d2', '#f64980', '#ffe792',
    ['crt','equalizer','lightbar','keypad']),
};
export const styleIDs = Object.keys(STYLES);
export const styleComponents = Object.values(STYLES).flatMap((s) => s.components);
export const componentStyle = (item) => styleIDs.find((id) => STYLES[id].components.includes(item));
