// The selection only changes the download, never the editable recipe.
export function gameLODPicker(spanish = true) {
  const title = spanish ? 'Exportación para juego' : 'Game export';
  const levels = spanish
    ? ['Cerca · 2K', 'Media · 1K', 'Lejos · 512']
    : ['Near · 2K', 'Medium · 1K', 'Far · 512'];
  const hint = spanish ? 'Un GLB por distancia o tres niveles para Godot 4' : 'One GLB by distance or three levels for Godot 4';
  return '<select data-game-lod hidden aria-label="'+title+'" title="'+hint+'">'+
    levels.map((label,i)=>'<option value="'+i+'">'+label+'</option>').join('')+
    '<option value="godot">Godot 4 · ZIP</option></select>';
}

export function gameFormat(select, button, spanish = true) {
  const label = button.textContent, title = button.title;
  const archive = () => select.value === 'godot';
  select.addEventListener('change', () => {
    button.textContent = archive() ? (spanish ? 'ZIP para Godot' : 'Godot ZIP') : label;
    button.title = archive()
      ? (spanish ? 'Tres GLB, escena de Godot 4, controlador de distancia y receta'
        : 'Three GLBs, a Godot 4 scene, distance controller and recipe')
      : title;
  });
  return () => archive() ? { archive:'godot' } : { game:true, lod:Number(select.value) };
}
