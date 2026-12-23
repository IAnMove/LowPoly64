import phrases from './phrases-es.js';

const STORAGE_KEY = 'lowpoly64-lang';

const translations = {
  actionUndo: { en: 'Undo', es: 'Deshacer' },
  actionRedo: { en: 'Redo', es: 'Rehacer' },
  actionFrame: { en: 'Frame', es: 'Encuadrar' },
  actionFocus: { en: 'Focus', es: 'Ampliar' },
  workshops: { en: 'Studios', es: 'Talleres' },
  assetFiles: { en: 'Files · SVG · PNG', es: 'Archivos · SVG · PNG' },
  templateSearch: { en: 'Search models…', es: 'Buscar modelos…' },
  noModels: { en: 'No matches', es: 'Sin resultados' },
  wire: { en: 'WIRE', es: 'MALLA' },
  flat: { en: 'FLAT', es: 'CARAS' },
  bones: { en: 'BONES', es: 'HUESOS' },
  psxMode: { en: 'PSX', es: 'PSX' },
  reset: { en: 'RESET', es: 'VACIAR' },
  exportGlb: { en: 'EXPORT GLB', es: 'EXPORTAR GLB' },
  exportTemplatesZip: { en: 'EXPORT TEMPLATES ZIP', es: 'EXPORTAR PLANTILLAS ZIP' },
  save: { en: 'SAVE', es: 'GUARDAR' },
  load: { en: 'OPEN', es: 'ABRIR' },
  help: { en: 'HELP', es: 'AYUDA' },
  noObject: { en: 'NO OBJECT', es: 'NINGÚN OBJETO' },

  primitives: { en: 'PRIMITIVES', es: 'PRIMITIVAS' },
  cube: { en: 'CUBE', es: 'CUBO' },
  psxSurfaces: { en: 'PSX TEXTURES', es: 'TEXTURAS PSX' },
  sphere: { en: 'SPHERE', es: 'ESFERA' },
  cylinder: { en: 'CYLINDER', es: 'CILINDRO' },
  cone: { en: 'CONE', es: 'CONO' },
  plane: { en: 'PLANE', es: 'PLANO' },
  capsule: { en: 'CAPSULE', es: 'CÁPSULA' },
  torus: { en: 'TORUS', es: 'ROSCA' },
  wedge: { en: 'WEDGE', es: 'CUÑA' },
  pyramid: { en: 'PYRAMID', es: 'PIRÁMIDE' },
  taperedBox: { en: 'TAPERED BOX', es: 'CAJA AHUSADA' },
  limbLoft: { en: 'LIMB LOFT', es: 'TUBO AHUSADO' },
  lathe: { en: 'LATHE', es: 'TORNO' },
  opacity: { en: 'OPACITY', es: 'OPACIDAD' },
  importObjectJson: { en: 'IMPORT JSON / GLB', es: 'IMPORTAR JSON / GLB' },
  svgWorkbench: { en: 'SVG WORKBENCH', es: 'TALLER SVG' },
  pngFlatModel: { en: 'PNG TO FLAT MODEL', es: 'PNG A MODELO PLANO' },
  editPngFlatModel: { en: 'EDIT PNG MODEL', es: 'EDITAR MODELO PNG' },
  pngModelTitle: { en: 'PNG TO VOLUMETRIC MODEL', es: 'PNG A MODELO CON VOLUMEN' },
  pngModelTryFish: { en: 'TRY REEF FISH', es: 'PROBAR PEZ DE ARRECIFE' },
  pngModelResetMap: { en: 'RESET MAP', es: 'REINICIAR MAPA' },
  pngModelViewFront: { en: 'FRONT', es: 'FRONTAL' },
  pngModelViewSide: { en: 'SIDE', es: 'LATERAL' },
  pngModelRegenerate: { en: 'REGENERATE', es: 'REGENERAR' },
  pngModelClose: { en: 'CLOSE', es: 'CERRAR' },
  pngModelDiscardConfirm: {
    en: 'Discard the unsaved PNG model changes?',
    es: '¿Descartar los cambios sin guardar del modelo PNG?',
  },
  pngModelCreate: { en: 'CREATE MODEL', es: 'CREAR MODELO' },
  pngModelUpdate: { en: 'UPDATE MODEL', es: 'ACTUALIZAR MODELO' },
  pngModelCreateSubtitle: {
    en: 'Transparent image to editable 2.5D volume',
    es: 'Imagen transparente a volumen 2.5D editable',
  },
  pngModelEditSubtitle: {
    en: 'Regenerate selected PNG model',
    es: 'Regenerar el modelo PNG seleccionado',
  },
  animateWithGlb: { en: 'ANIMATE WITH GLB', es: 'ANIMAR CON GLB' },
  characterStudio: { en: 'CHARACTER STUDIO', es: 'CREAR PERSONAJES' },
  workspaceScene: { en: '3D Scene', es: 'Escena 3D' },
  workspaceSpeech: { en: 'Speech & voice', es: 'Bocas y voz' },
  speechLab: { en: 'SPEECH LAB · BETA', es: 'BOCAS Y VOZ · BETA' },
  editRetroCharacter: { en: 'EDIT CHARACTER / HEAD', es: 'EDITAR PERSONAJE / CABEZA' },
  loadModelFile: { en: 'LOAD .JSON / .GLB', es: 'CARGAR .JSON / .GLB' },
  avatarForge: { en: 'AVATAR FORGE', es: 'CREAR AVATAR' },
  editAvatar: { en: 'EDIT AVATAR', es: 'EDITAR AVATAR' },
  exportJson: { en: 'EXPORT JSON', es: 'EXPORTAR JSON' },
  templates: { en: 'TEMPLATES', es: 'PLANTILLAS' },
  helpClickSelect: { en: 'Click = select | Ctrl+Click = multi', es: 'Clic = seleccionar | Ctrl+Clic = varios' },
  helpDblClick: { en: 'Double-click = select group', es: 'Doble clic = seleccionar grupo' },
  helpDragGizmo: { en: 'Drag gizmo = transform', es: 'Arrastra gizmo = transformar' },

  orbitInfo: { en: 'Orbit: click+drag | Zoom: wheel', es: 'Girar: clic y arrastrar | Zoom: rueda' },
  snapOn: { en: 'SNAP: ON', es: 'IMÁN: SÍ' },
  snapOff: { en: 'SNAP: OFF', es: 'IMÁN: NO' },

  keyboardShortcuts: { en: 'KEYBOARD SHORTCUTS', es: 'ATAJOS DE TECLADO' },
  scMove: { en: 'Move', es: 'Mover' },
  scRotate: { en: 'Rotate', es: 'Rotar' },
  scScale: { en: 'Scale', es: 'Escalar' },
  scDelete: { en: 'Delete', es: 'Borrar' },
  scUndo: { en: 'Undo', es: 'Deshacer' },
  scRedo: { en: 'Redo', es: 'Rehacer' },
  scDuplicate: { en: 'Duplicate', es: 'Duplicar' },
  scGroup: { en: 'Group', es: 'Agrupar' },
  scUngroup: { en: 'Ungroup', es: 'Desagrupar' },
  scPlayPause: { en: 'Play/Pause animation', es: 'Reproducir o pausar animación' },
  scExitAnim: { en: 'Exit animation mode', es: 'Salir modo animación' },
  scMultiSelect: { en: 'Multi-selection', es: 'Multi-selección' },
  scSelectGroup: { en: 'Select group', es: 'Seleccionar grupo' },

  properties: { en: 'PROPERTIES', es: 'PROPIEDADES' },
  name: { en: 'NAME', es: 'NOMBRE' },
  baseColor: { en: 'BASE COLOR', es: 'COLOR BASE' },
  randomRetro: { en: 'RANDOM RETRO', es: 'RETRO AL AZAR' },
  material: { en: 'MATERIAL', es: 'MATERIAL' },
  matBasic: { en: 'Unlit (Basic)', es: 'Sin luz (Basic)' },
  matLambert: { en: 'Lambert (N64)', es: 'Lambert (N64)' },
  matPhong: { en: 'Phong', es: 'Phong' },
  matStandard: { en: 'Standard (PBR)', es: 'Estándar (PBR)' },
  texture: { en: 'TEXTURE', es: 'TEXTURA' },
  textureDrop: { en: 'Drop image or click to load', es: 'Arrastra imagen o clic para cargar' },
  onOff: { en: 'ON/OFF', es: 'SÍ/NO' },
  pixel: { en: 'PIXEL', es: 'PÍXEL' },
  uvMapping: { en: 'UV MAPPING', es: 'MAPA UV' },
  rotation: { en: 'ROTATION', es: 'ROTACIÓN' },
  duplicate: { en: 'DUPLICATE', es: 'DUPLICAR' },
  deleteBtn: { en: 'DELETE', es: 'BORRAR' },
  centerCamera: { en: 'CENTER CAMERA', es: 'CENTRAR CÁMARA' },
  ungroupBtn: { en: 'UNGROUP (Ctrl+Shift+G)', es: 'DESAGRUPAR (Ctrl+Shift+G)' },
  detachBone: { en: 'DETACH BONE', es: 'DESANCLAR BONE' },
  shiftClickBone: { en: 'SHIFT+CLICK on another bone to attach', es: 'SHIFT+CLICK en otro bone para anclar' },
  animationMode: { en: 'ANIMATION MODE', es: 'MODO ANIMACIÓN' },
  openHeadLab: { en: 'HEAD LAB', es: 'TALLER DE CABEZAS' },
  editHeadSvg: { en: 'EDIT HEAD SVG', es: 'EDITAR CABEZA SVG' },
  editSvgSource: { en: 'EDIT SVG SOURCE', es: 'EDITAR SVG SOURCE' },
  avatarLabel: { en: 'LABEL', es: 'NOMBRE' },
  avatarBody: { en: 'BODY', es: 'CUERPO' },
  avatarHeadMode: { en: 'HEAD MODE', es: 'MODO DE CABEZA' },
  avatarHeadBase: { en: 'HEAD BASE', es: 'BASE DE CABEZA' },
  avatarHeadScale: { en: 'HEAD SCALE', es: 'ESCALA CABEZA' },
  avatarFeatureDepthFine: { en: 'DEPTH FINE', es: 'PROFUNDIDAD FINA' },
  avatarFeatureSlabDepth: { en: 'SLAB DEPTH', es: 'PROFUNDIDAD BASE' },
  avatarFullFaceCustomNote: { en: 'Loose eyes, brows and mouth remain independently editable.', es: 'Ojos, cejas y boca siguen siendo editables por separado.' },
  avatarFullFaceTransparentNote: { en: 'Recommended: transparent facial features inherit the selected skin color.', es: 'Recomendado: los rasgos transparentes heredan el color de piel elegido.' },
  avatarFullFaceSkinPlateNote: { en: 'Skin plate: includes a baked skin color and may not match every palette.', es: 'Placa de piel: incluye un color horneado y puede no coincidir con todas las paletas.' },
  avatarViewFront: { en: 'FRONT', es: 'FRENTE' },
  avatarViewThreeQuarter: { en: '3/4', es: '3/4' },
  avatarViewSide: { en: 'SIDE', es: 'LADO' },
  avatarHeadShape: { en: 'HEAD SHAPE', es: 'FORMA DE CABEZA' },
  avatarHair: { en: 'HAIR', es: 'PELO' },
  avatarEyes: { en: 'EYES', es: 'OJOS' },
  avatarBrows: { en: 'BROWS', es: 'CEJAS' },
  avatarFullFace: { en: 'FULL FACE', es: 'CARA COMPLETA' },
  avatarNose: { en: 'NOSE', es: 'NARIZ' },
  avatarMouth: { en: 'MOUTH', es: 'BOCA' },
  avatarEars: { en: 'EARS', es: 'OREJAS' },
  avatarAccessory: { en: 'ACCESSORY', es: 'ACCESORIO' },
  avatarPalette: { en: 'PALETTE', es: 'PALETA' },
  avatarColors: { en: 'COLORS', es: 'COLORES' },
  avatarFeaturePlacement: { en: 'FEATURE PLACEMENT', es: 'COLOCACIÓN DE RASGOS' },
  avatarPlacementSize: { en: 'SIZE', es: 'TAMAÑO' },
  avatarPlacementX: { en: 'LEFT / RIGHT', es: 'IZQ / DER' },
  avatarPlacementY: { en: 'UP / DOWN', es: 'ARRIBA / ABAJO' },
  avatarPlacementSpacing: { en: 'SPACING', es: 'SEPARACIÓN' },
  avatarPlacementLength: { en: 'LENGTH', es: 'LARGO' },
  avatarBlockHeadBody: { en: 'HEAD AND BODY', es: 'CABEZA Y CUERPO' },
  avatarBlockFace: { en: 'FACE', es: 'CARA' },
  avatarBlockHairExtras: { en: 'HAIR AND EXTRAS', es: 'PELO Y EXTRAS' },
  avatarMoldMode: { en: 'CANONICAL MOLD', es: 'MOLDE CANÓNICO' },
  avatarLegacyMode: { en: 'LEGACY COMPAT', es: 'COMPAT LEGACY' },
  avatarMoldModeNote: { en: 'New sessions use generated skulls as the canonical head system.', es: 'Las sesiones nuevas usan cráneos generados como sistema canónico de cabeza.' },
  avatarLegacyModeNote: { en: 'Legacy recipes stay editable, but detached mold controls remain disabled here.', es: 'Las recetas antiguas siguen siendo editables, pero aquí no se usan los controles del molde nuevo.' },
  avatarPlacementEnabled: { en: 'Detached feature controls are live for this mold recipe.', es: 'Los controles desacoplados están activos para esta receta molde.' },
  avatarResetFaceFit: { en: 'Reset face fit', es: 'Restablecer ajuste facial' },
  avatarFaceGallerySearch: { en: 'Search presets', es: 'Buscar modelos' },
  avatarFaceGalleryAll: { en: 'ALL', es: 'TODOS' },
  avatarFaceGalleryClassic: { en: 'CLASSIC', es: 'CLASICOS' },
  avatarFaceGalleryTransparent: { en: 'TRANSPARENT', es: 'TRANSPARENTES' },
  avatarFaceGallerySkinPlate: { en: 'SKIN PLATE', es: 'PLACA DE PIEL' },
  avatarFaceGalleryEmpty: { en: 'No matching presets', es: 'No hay modelos que coincidan' },
  avatarPlacementDisabled: { en: 'Placement controls are only available on the canonical mold flow.', es: 'Los controles de colocación solo están disponibles en el flujo del molde canónico.' },
  avatarColorSkin: { en: 'SKIN', es: 'PIEL' },
  avatarColorHair: { en: 'HAIR', es: 'PELO' },
  avatarColorIris: { en: 'IRIS', es: 'IRIS' },
  avatarColorBodyPrimary: { en: 'BODY A', es: 'CUERPO A' },
  avatarColorBodySecondary: { en: 'BODY B', es: 'CUERPO B' },
  avatarColorAccent: { en: 'ACCENT', es: 'ACENTO' },
  avatarPreview: { en: 'LIVE PREVIEW', es: 'PREVIEW VIVO' },
  avatarSheet: { en: 'CHARACTER SHEET', es: 'FICHA' },
  avatarBuildStatus: { en: 'STATUS', es: 'ESTADO' },
  avatarRandom: { en: 'RANDOM', es: 'AL AZAR' },
  avatarStarterHeroes: { en: 'STARTER HEROES', es: 'HÉROES INICIALES' },
  avatarTurntable: { en: 'TURNTABLE', es: 'GIRATORIO' },
  avatarDiceBody: { en: 'Randomize body and head', es: 'Aleatorio: cuerpo y cabeza' },
  avatarDiceFace: { en: 'Randomize face', es: 'Aleatorio: cara' },
  avatarDiceExtras: { en: 'Randomize hair and extras', es: 'Aleatorio: pelo y extras' },
  avatarDiceColors: { en: 'Randomize colors', es: 'Aleatorio: colores' },
  avatarCopyRecipe: { en: 'COPY RECIPE', es: 'COPIAR RECETA' },
  avatarRecipeCopied: { en: 'Recipe JSON copied to clipboard', es: 'Receta JSON copiada al portapapeles' },
  avatarRecipeCopyFailed: { en: 'Clipboard unavailable', es: 'Portapapeles no disponible' },
  avatarCreate: { en: 'CREATE AVATAR', es: 'CREAR AVATAR' },
  avatarUpdate: { en: 'UPDATE AVATAR', es: 'ACTUALIZAR AVATAR' },
  avatarNewSession: { en: 'Build a new humanoid avatar from curated presets', es: 'Construye un avatar humanoide a partir de modelos preparados' },
  avatarEditingExisting: { en: 'Editing the selected avatar recipe', es: 'Editando la receta del avatar seleccionado' },
  avatarBuildIdle: { en: 'Idle.', es: 'En espera.' },
  avatarBuildWorking: { en: 'Building preview...', es: 'Construyendo preview...' },
  avatarBuildReady: { en: 'Preview ready.', es: 'Preview listo.' },
  avatarBuildError: { en: 'Avatar build failed: ', es: 'Fallo al construir el avatar: ' },
  avatarCreated: { en: 'Avatar created', es: 'Avatar creado' },
  avatarUpdated: { en: 'Avatar updated', es: 'Avatar actualizado' },
  avatarHeadMigratedToast: { en: 'Head migrated to the new system', es: 'cabeza migrada al nuevo sistema' },
  copyJson: { en: 'COPY JSON', es: 'COPIAR JSON' },
  copyBtn: { en: '\u{1F4CB}', es: '\u{1F4CB}' },
  download: { en: 'DOWNLOAD', es: 'DESCARGAR' },
  sceneJson: { en: 'SCENE JSON', es: 'ESCENA JSON' },
  exportBtn: { en: 'EXPORT', es: 'EXPORTAR' },
  importBtn: { en: 'IMPORT', es: 'IMPORTAR' },
  exportSelection: { en: 'EXPORT SELECTION', es: 'EXPORTAR SELECCIÓN' },

  multipleSelected: { en: 'Multiple objects selected', es: 'Multiples objetos seleccionados' },
  multiTransformHint: { en: 'Use W/E/R gizmo to move/rotate/scale all at once', es: 'Usa el gizmo W/E/R para mover/rotar/escalar todos a la vez' },
  deleteAll: { en: 'DELETE ALL SELECTED', es: 'ELIMINAR TODOS' },
  groupBtn: { en: 'GROUP (Ctrl+G)', es: 'AGRUPAR (Ctrl+G)' },
  applyColorAll: { en: 'APPLY COLOR TO ALL', es: 'APLICAR COLOR A TODOS' },
  apply: { en: 'APPLY', es: 'APLICAR' },
  nObjects: { en: '{n} OBJECTS', es: '{n} OBJETOS' },

  animations: { en: 'ANIMATIONS', es: 'ANIMACIONES' },
  back: { en: 'BACK', es: 'VOLVER' },
  noAnimations: { en: 'No animations. Import one.', es: 'No hay animaciones. Importa una.' },
  importAnimation: { en: 'IMPORT ANIMATION', es: 'IMPORTAR ANIMACIÓN' },
  standardClipLibrary: { en: 'LIBRARY CLIP', es: 'ANIMACIÓN DE LA BIBLIOTECA' },
  standardClipLibraryReady: { en: '{count} library clips ready for this standard rig.', es: '{count} animaciones de la biblioteca listas para este esqueleto.' },
  standardClipApplied: { en: 'Library clip "{name}" applied.', es: 'Animación «{name}» aplicada.' },
  standardClipMissing: { en: 'Selected library clip was not found.', es: 'No se encontró la animación seleccionada.' },
  standardClipNoTracks: { en: 'The selected library clip has no tracks for this rig.', es: 'La animación seleccionada no sirve para este esqueleto.' },
  animModeBanner: { en: 'ANIMATION MODE - ', es: 'MODO ANIMACIÓN - ' },
  escBack: { en: 'ESC: BACK', es: 'ESC: VOLVER' },
  motionRipperOnlyHumanoid: { en: 'Video capture currently supports humanoid rigs only.', es: 'Por ahora la captura desde vídeo solo sirve para humanoides.' },
  motionRipperImportFrozen: { en: 'Import is limited to capture-generated characters or models with the HUMANOID_STANDARD rig. Use CREATE CAPTURE CHARACTER and export the clip instead.', es: 'La importación está limitada a personajes generados por captura o modelos con rig HUMANOID_STANDARD. Usa CREAR PERSONAJE DE CAPTURA y exporta el clip.' },
  motionRipperImportMissingBones: { en: 'The model declares HUMANOID_STANDARD but is missing bones: {bones}.', es: 'El modelo declara HUMANOID_STANDARD pero le faltan huesos: {bones}.' },
  motionRipperLoading: { en: 'Loading MediaPipe pose tracking...', es: 'Cargando el seguimiento de pose con MediaPipe...' },
  motionRipperReady: { en: 'MediaPipe ready. Share the browser tab or window that contains the video.', es: 'MediaPipe listo. Comparte la pestaña o ventana donde está el vídeo.' },
  motionRipperShareReady: { en: 'Screen share active. Wait for tracking lock, then capture a neutral pose and record.', es: 'La compartición está activa. Espera a que el tracking se estabilice, captura el neutral y graba.' },
  motionRipperShareError: { en: 'Could not start screen sharing.', es: 'No se pudo iniciar la compartición de pantalla.' },
  motionRipperNeedTrack: { en: 'Wait until a body is tracked before recording or capturing neutral.', es: 'Espera a que el cuerpo esté trackeado antes de grabar o capturar el neutral.' },
  motionRipperNeutralReady: { en: 'Neutral pose captured. Root motion and rest orientation will be measured from this reference.', es: 'Neutral capturado. El root motion y la orientación de reposo se medirán desde esta referencia.' },
  motionRipperRecording: { en: 'Recording started. Play the reference clip and stop when the motion ends.', es: 'Grabación iniciada. Reproduce el clip de referencia y detén cuando termine el movimiento.' },
  motionRipperCleared: { en: 'Capture cleared.', es: 'Captura limpiada.' },
  motionRipperNeedFrames: { en: 'Record at least two keyframes before importing.', es: 'Graba al menos dos fotogramas antes de importar.' },
  motionRipperImportError: { en: 'Could not translate the captured motion to the current model.', es: 'No se pudo traducir la captura al modelo actual.' },
  motionRipperImported: { en: 'Captured animation "{name}" imported into the current model.', es: 'La animación capturada "{name}" se ha importado al modelo actual.' },
  motionRipperImportedToast: { en: 'Captured video animation imported', es: 'Animación desde vídeo importada' },
  motionRipperTracked: { en: 'LOCKED', es: 'BLOQUEADO' },
  motionRipperSearching: { en: 'SEARCHING', es: 'BUSCANDO' },
  motionRipperStopped: { en: 'Recording stopped with {n} keyframes.', es: 'Grabación detenida con {n} fotogramas.' },
  motionRipperStartRecord: { en: 'START RECORD', es: 'EMPEZAR GRABACIÓN' },
  motionRipperStopRecord: { en: 'STOP RECORD', es: 'DETENER GRABACIÓN' },
  motionRipperRecordingBadge: { en: 'RECORDING', es: 'GRABANDO' },
  motionRipperIdleBadge: { en: 'IDLE', es: 'EN ESPERA' },
  motionRipperShareStopped: { en: 'Screen share stopped.', es: 'La compartición de pantalla se ha detenido.' },

  motionRipperHalfBodyBadge: { en: 'HALF BODY DETECTED', es: 'MEDIO CUERPO DETECTADO' },
  motionRipperFreezeLowerBodyHintDetected: { en: 'Lower-body coverage looks incomplete. Keeping the legs in idle is recommended for this take.', es: 'La parte inferior se ve incompleta. Se recomienda mantener las piernas en idle para esta toma.' },
  motionRipperFreezeLowerBodyHintIdle: { en: 'If the clip is torso-up or the legs jitter, enable this to keep the lower body in idle.', es: 'Si el vídeo muestra solo el torso o las piernas tiemblan, activa esto para dejarlas quietas.' },

  importObjectTitle: { en: 'IMPORT JSON / GLB', es: 'IMPORTAR JSON / GLB' },
  playableScene: { en: 'PLAYABLE SCENE · HTML', es: 'ESCENA JUGABLE · HTML' },
  styleStudio: { en: 'VISUAL STYLES', es: 'ESTILOS VISUALES' },
  askAnything: { en: '✦ ASK FOR ANYTHING', es: '✦ PIDE LO QUE QUIERAS' },
  puppetStudio: { en: 'PUPPETS', es: 'MARIONETAS' },
  castStudio: { en: 'RETRO CAST · AI', es: 'REPARTO RETRO · IA' },
  characterPieces: { en: 'CHARACTERS FROM PARTS', es: 'PERSONAJES POR PIEZAS' },
  objectStudio: { en: 'AI OBJECTS', es: 'OBJETOS CON IA' },
  importHint: { en: 'Paste a JSON model or recipe. Use AI OBJECTS to generate a prompt and preview a recipe.', es: 'Pega un modelo o receta JSON. En OBJETOS CON IA puedes generar el prompt y previsualizar la receta.' },
  importObject: { en: 'IMPORT OBJECT', es: 'IMPORTAR OBJETO' },
  loadJsonFile: { en: 'LOAD .JSON', es: 'CARGAR .JSON' },
  cancel: { en: 'CANCEL', es: 'CANCELAR' },
  importAnimToGroup: { en: 'IMPORT ANIMATION (to selected group)', es: 'IMPORTAR ANIMACIÓN (al grupo seleccionado)' },
  importArchetypeTitle: { en: 'IMPORT SKELETON / ANIMATION PROFILE', es: 'IMPORTAR ESQUELETO / PERFIL DE ANIMACIÓN' },
  importArchetypeHint: { en: 'Paste a skeleton JSON (with "bones") or an animation profile JSON (with "skeletonId"). Use PROMPT LLM to generate them.', es: 'Pega un JSON de esqueleto (con "bones") o un perfil de animación (con "skeletonId"). Usa PETICIÓN PARA IA para generarlos.' },
  importArchetype: { en: 'IMPORT', es: 'IMPORTAR' },
  pasteArchetypeJson: { en: 'Paste a skeleton or profile JSON first.', es: 'Pega un JSON de esqueleto o perfil primero.' },

  textureEditor: { en: 'TEXTURE EDITOR', es: 'EDITOR DE TEXTURAS' },
  tool: { en: 'TOOL', es: 'HERRAMIENTA' },
  brush: { en: 'BRUSH', es: 'PINCEL' },
  eraser: { en: 'ERASER', es: 'GOMA' },
  size: { en: 'SIZE', es: 'TAMAÑO' },
  color: { en: 'COLOR', es: 'COLOR' },
  undo: { en: 'UNDO', es: 'DESHACER' },
  redo: { en: 'REDO', es: 'REHACER' },
  loadImage: { en: 'LOAD IMAGE', es: 'CARGAR IMAGEN' },
  downloadPng: { en: 'DOWNLOAD PNG', es: 'DESCARGAR PNG' },
  newClear: { en: 'NEW (CLEAR)', es: 'NUEVA (BORRAR)' },
  preview3d: { en: '3D PREVIEW', es: 'PREVISUALIZACIÓN 3D' },
  face: { en: 'FACE', es: 'CARA' },
  allFaces: { en: 'ALL FACES', es: 'TODAS LAS CARAS' },
  faceRight: { en: 'RIGHT', es: 'DERECHA' },
  faceLeft: { en: 'LEFT', es: 'IZQUIERDA' },
  faceTop: { en: 'TOP', es: 'ARRIBA' },
  faceBottom: { en: 'BOTTOM', es: 'ABAJO' },
  faceFront: { en: 'FRONT', es: 'FRENTE' },
  faceBack: { en: 'BACK', es: 'ATRAS' },
  uvOffset: { en: 'UV OFFSET', es: 'DESPLAZAR UV' },
  uvRepeat: { en: 'UV REPEAT', es: 'REPETIR UV' },

  play: { en: 'PLAY', es: 'REPRODUCIR' },
  pause: { en: 'PAUSE', es: 'PAUSAR' },
  stop: { en: 'STOP', es: 'PARAR' },

  selectObjectFirst: { en: 'Select an object first', es: 'Selecciona un objeto primero' },
  selectPieceNotGroup: { en: 'Select a piece (not a group)', es: 'Selecciona una pieza (no un grupo)' },
  selectGroupForAnimMode: { en: 'Select a group to enter animation mode', es: 'Selecciona un grupo para entrar al modo animación' },
  animModeLabel: { en: 'ANIMATION MODE: ', es: 'MODO ANIMACIÓN: ' },
  backToScene: { en: 'Back to scene', es: 'Volviendo a la escena' },
  animDeleted: { en: 'Animation deleted', es: 'Animación eliminada' },
  pasteAnimJson: { en: 'Paste an animation JSON first.', es: 'Pega un JSON de animación primero.' },
  selectGroupFirst: { en: 'Select a group first.', es: 'Selecciona un grupo primero.' },
  noActiveObject: { en: 'No active object.', es: 'No hay objeto activo.' },
  couldNotSerialize: { en: 'Could not serialize object', es: 'No se pudo serializar el objeto' },
  jsonCopied: { en: 'JSON copied to clipboard', es: 'JSON copiado al portapapeles' },
  copyThisJson: { en: 'Copy this JSON:', es: 'Copia este JSON:' },
  objectExported: { en: 'Object exported as JSON', es: 'Objeto exportado como JSON' },
  sceneExported: { en: 'Scene exported as JSON', es: 'Escena exportada como JSON' },
  textureApplied: { en: 'Texture applied', es: 'Textura aplicada' },
  sceneSaved: { en: 'Scene saved', es: 'Escena guardada' },
  sceneSaveError: { en: 'Could not save scene: ', es: 'No se pudo guardar la escena: ' },
  sceneLoaded: { en: 'Scene loaded', es: 'Escena cargada' },
  sceneImportError: { en: 'Could not import scene: ', es: 'No se pudo importar la escena: ' },
  sceneInvalidData: { en: 'Invalid or incompatible scene data.', es: 'Los datos de escena son inválidos o incompatibles.' },
  noObjectsToExport: { en: 'No objects to export.', es: 'No hay objetos para exportar.' },
  exportError: { en: 'Export error: ', es: 'Error al exportar: ' },
  objectImported: { en: 'Object imported: ', es: 'Objeto importado: ' },
  nAnimsImported: { en: '{n} animation(s) imported', es: '{n} animación(es) importada(s)' },
  selectFaceFirst: { en: 'Select a face first', es: 'Selecciona una cara primero' },
  jsonFileReadError: { en: 'Could not read the selected file.', es: 'No se pudo leer el archivo seleccionado.' },

  jsonMustBeObject: { en: 'JSON must be an object.', es: 'El JSON debe ser un objeto.' },
  jsonNeedsPieces: { en: 'JSON must have a "pieces" array with at least one element.', es: 'El JSON debe tener un array "pieces" con al menos un elemento.' },
  jsonNeedsPiecesOrSvgSource: { en: 'JSON must contain either "pieces" or a valid "svgSource".', es: 'El JSON debe contener "pieces" o un "svgSource" valido.' },
  jsonTooManyPieces: { en: 'Object JSON exceeds the supported piece limit ({max}).', es: 'El JSON del objeto supera el límite soportado de piezas ({max}).' },
  jsonPieceInvalid: { en: 'Piece {n}: must be an object.', es: 'La pieza {n} debe ser un objeto.' },
  pieceMissingGeometry: { en: 'Piece {n}: missing "geometry.type".', es: 'Pieza {n}: falta "geometry.type".' },
  pieceUnsupportedType: { en: 'Piece {n}: type "{type}" not supported. Use: {types}', es: 'Pieza {n}: tipo "{type}" no soportado. Usa: {types}' },
  piecePivotInvalid: { en: 'Piece {n}: "pivot" must be an array of 3 numbers [x, y, z].', es: 'Pieza {n}: "pivot" debe ser un array de 3 números [x, y, z].' },
  pieceParentInvalid: { en: 'Piece {n}: "parent" must be a non-empty string.', es: 'Pieza {n}: "parent" debe ser un string no vacío.' },
  pieceDuplicateName: { en: 'Piece names must be unique. Duplicate: "{name}".', es: 'Los nombres de pieza deben ser unicos. Duplicado: "{name}".' },
  pieceVectorInvalid: { en: 'Piece {n}: invalid {field}. Expected [x, y, z] with finite numbers.', es: 'Pieza {n}: {field} inválido. Se esperaba [x, y, z] con números finitos.' },
  pieceGeometryParamsInvalid: { en: 'Piece {n}: invalid geometry params for "{type}".', es: 'Pieza {n}: parámetros de geometría inválidos para "{type}".' },
  pieceGeometryParamOutOfRange: { en: 'Piece {n}: "{param}" is out of range ({min} to {max}).', es: 'Pieza {n}: "{param}" está fuera de rango ({min} a {max}).' },
  pieceParentMissing: { en: 'Piece "{name}": parent "{parent}" was not found.', es: 'La pieza "{name}" referencia un padre "{parent}" que no existe.' },
  pieceParentSelf: { en: 'Piece "{name}" cannot be its own parent.', es: 'La pieza "{name}" no puede ser su propio padre.' },
  pieceParentCycle: { en: 'Piece "{name}" has an invalid parent chain or exceeds {max} nesting levels.', es: 'La pieza "{name}" tiene una cadena de padres inválida o supera {max} niveles de anidamiento.' },
  jsonInvalid: { en: 'Invalid JSON: ', es: 'JSON inválido: ' },
  pasteJsonFirst: { en: 'Paste a JSON first.', es: 'Pega un JSON primero.' },
  jsonNotRecognized: { en: 'Unrecognized JSON. Must have "pieces", "svgSource", or animation data.', es: 'JSON no reconocido. Debe tener "pieces", "svgSource" o datos de animación.' },
  selectGroupForAnim: { en: 'To import animations, select a group first.', es: 'Para importar animaciones, selecciona un grupo primero.' },
  svgSourceInvalid: { en: 'Invalid SVG source payload.', es: 'Payload SVG inválido.' },
  svgInvalidSource: { en: 'SVG source is empty or invalid.', es: 'La fuente SVG está vacía o es inválida.' },
  svgImportFailed: { en: 'SVG import failed.', es: 'La importación SVG ha fallado.' },
  svgImportCancelled: { en: 'SVG import cancelled.', es: 'La importación SVG fue cancelada.' },
  svgImported: { en: 'SVG imported', es: 'SVG importado' },
  svgUpdated: { en: 'SVG updated', es: 'SVG actualizado' },
  svgHeadApplied: { en: 'SVG head applied', es: 'Cabeza SVG aplicada' },
  svgHeadApplyFailed: { en: 'SVG head apply failed.', es: 'No se pudo aplicar la cabeza SVG.' },
  selectSvgObjectFirst: { en: 'Select an SVG-derived object first.', es: 'Selecciona primero un objeto derivado de SVG.' },
  selectHumanoidHeadTarget: { en: 'Select a humanoid group with a HEAD slot first.', es: 'Selecciona primero un humanoide con cabeza.' },
  svgComplexConfirm: { en: 'This SVG looks expensive to extrude. Continue anyway?', es: 'Este SVG parece costoso de extruir. Continuar de todos modos?' },

  animMissingName: { en: 'Missing "name" field (string).', es: 'Falta el campo "name" (string).' },
  animDurationInvalid: { en: '"duration" must be a positive number.', es: 'El campo "duration" debe ser un número positivo.' },
  animTracksInvalid: { en: '"tracks" must be a non-empty array.', es: 'El campo "tracks" debe ser un array no vacío.' },
  animTooManyTracks: { en: 'Animation exceeds the supported track limit ({max}).', es: 'La animación supera el límite soportado de tracks ({max}).' },
  trackMissingTarget: { en: 'Track {n}: missing "target" (string).', es: 'Track {n}: falta "target" (string).' },
  trackUnsupportedProp: { en: 'Track {n}: property "{prop}" not supported. Use: {props}', es: 'Track {n}: propiedad "{prop}" no soportada. Usa: {props}' },
  trackKeyframesInvalid: { en: 'Track {n}: "keyframes" must be a non-empty array.', es: 'Track {n}: "keyframes" debe ser un array no vacío.' },
  trackTooManyKeyframes: { en: 'Track {n}: exceeds the supported keyframe limit ({max}).', es: 'Track {n}: supera el límite soportado de keyframes ({max}).' },
  trackKeyframeTimeOutOfRange: { en: 'Track {n}, keyframe {k}: "time" must be between 0 and {duration}.', es: 'Track {n}, keyframe {k}: "time" debe estar entre 0 y {duration}.' },
  trackKeyframeTimeOrderInvalid: { en: 'Track {n}, keyframe {k}: "time" values must be in strictly ascending order.', es: 'Track {n}, keyframe {k}: los valores de "time" deben ir en orden ascendente estricto.' },
  keyframeTimeMissing: { en: 'Track {n}, keyframe {k}: "time" must be a number.', es: 'Track {n}, keyframe {k}: "time" debe ser un número.' },
  keyframeValueInvalid: { en: 'Track {n}, keyframe {k}: "value" must be an array of {len} number(s).', es: 'Track {n}, keyframe {k}: "value" debe ser un array de {len} número(s).' },
  keyframeValueNumbersInvalid: { en: 'Track {n}, keyframe {k}: "value" must contain only finite supported numbers.', es: 'Track {n}, keyframe {k}: "value" debe contener solo números finitos soportados.' },
  keyframeVisibleValueInvalid: { en: 'Track {n}, keyframe {k}: visible values must be [0] or [1].', es: 'Track {n}, keyframe {k}: los valores de visible deben ser [0] o [1].' },
  noTracksCreated: { en: 'Could not create animation tracks. Verify targets exist in the group.', es: 'No se pudieron crear tracks de animación. Verifica que los targets existan en el grupo.' },
  animArrayEmpty: { en: '"animations" array is empty.', es: 'El array "animations" está vacío.' },
  noAnimImported: { en: 'No animations imported.', es: 'Ninguna animación importada.' },

  actionDuplicate: { en: 'Duplicate', es: 'Duplicar' },
  actionDelete: { en: 'Delete', es: 'Eliminar' },
  actionGroup: { en: 'Group', es: 'Agrupar' },
  actionUngroup: { en: 'Ungroup', es: 'Desagrupar' },
  boneNoParent: { en: 'This bone has no parent - already detached', es: 'Este bone no tiene padre - ya esta suelto' },
  boneDetached: { en: 'Bone detached', es: 'Bone desanclado' },
  actionDetachBone: { en: 'Detach bone', es: 'Desanclar bone' },
  cannotAttachDescendant: { en: 'Cannot attach to a descendant', es: 'No se puede anclar a un descendiente' },
  maxNesting: { en: 'Maximum nesting (8 levels)', es: 'Anidamiento máximo (8 niveles)' },
  boneAttachedTo: { en: 'Bone attached to ', es: 'Bone anclado a ' },
  actionAttachBone: { en: 'Attach bone', es: 'Anclar bone' },
  actionChangeColor: { en: 'Change color', es: 'Cambiar color' },
  actionChangeOpacity: { en: 'Change opacity', es: 'Cambiar opacidad' },
  actionChangeMaterial: { en: 'Change material', es: 'Cambiar material' },
  actionApplyTexture: { en: 'Apply texture', es: 'Aplicar textura' },
  actionCreateTemplate: { en: 'Create template', es: 'Crear plantilla' },
  actionImportObject: { en: 'Import object', es: 'Importar objeto' },
  actionImportSvg: { en: 'Import SVG', es: 'Importar SVG' },
  actionUpdateSvg: { en: 'Update SVG', es: 'Actualizar SVG' },
  actionApplySvgHead: { en: 'Apply SVG head', es: 'Aplicar cabeza SVG' },
  actionCreateAvatar: { en: 'Create avatar', es: 'Crear avatar' },
  actionUpdateAvatar: { en: 'Update avatar', es: 'Actualizar avatar' },
  actionCreatePrimitive: { en: 'Create primitive', es: 'Crear primitiva' },

  catMobiliario: { en: 'Furniture', es: 'Mobiliario' },
  catNaturaleza: { en: 'Nature', es: 'Naturaleza' },
  catArquitectura: { en: 'Architecture', es: 'Arquitectura' },
  catProps: { en: 'Props', es: 'Props' },
  catPersonajes: { en: 'Characters', es: 'Personajes' },
  tplSilla: { en: 'Chair', es: 'Silla' },
  tplMesa: { en: 'Table', es: 'Mesa' },
  tplEstanteria: { en: 'Shelf', es: 'Estanteria' },
  tplCama: { en: 'Bed', es: 'Cama' },
  tplEscritorio: { en: 'Desk', es: 'Escritorio' },
  tplTaburete: { en: 'Stool', es: 'Taburete' },
  tplArbol: { en: 'Tree', es: 'Árbol' },
  tplRoca: { en: 'Rock', es: 'Roca' },
  tplArbusto: { en: 'Bush', es: 'Arbusto' },
  tplSeta: { en: 'Mushroom', es: 'Seta' },
  tplFlor: { en: 'Flower', es: 'Flor' },
  tplCasa: { en: 'House', es: 'Casa' },
  tplPuerta: { en: 'Door', es: 'Puerta' },
  tplVentana: { en: 'Window', es: 'Ventana' },
  tplEscalera: { en: 'Stairs', es: 'Escalera' },
  tplValla: { en: 'Fence', es: 'Valla' },
  tplPuente: { en: 'Bridge', es: 'Puente' },
  tplCaja: { en: 'Box', es: 'Caja' },
  tplBarril: { en: 'Barrel', es: 'Barril' },
  tplCofre: { en: 'Chest', es: 'Cofre' },
  tplPocion: { en: 'Potion', es: 'Poción' },
  tplEspada: { en: 'Sword', es: 'Espada' },
  tplEscudo: { en: 'Shield', es: 'Escudo' },
  tplAntorcha: { en: 'Torch', es: 'Antorcha' },
  tplFarola: { en: 'Lamp Post', es: 'Farola' },
  tplMoneda: { en: 'Coin', es: 'Moneda' },
  tplLlave: { en: 'Key', es: 'Llave' },
  tplPalanca: { en: 'Lever', es: 'Palanca' },
  tplBoton: { en: 'Button', es: 'Botón' },
  tplCajaRompible: { en: 'Breakable Crate', es: 'Caja Rompible' },
  tplPlacaPresion: { en: 'Pressure Plate', es: 'Placa de Presión' },
  tplAldeano: { en: 'Villager', es: 'Aldeano' },
  tplMercader: { en: 'Merchant', es: 'Mercader' },
  tplGuardia: { en: 'Guard', es: 'Guardia' },
  tplHeroe: { en: 'Hero', es: 'Heroe' },
  tplCaballero: { en: 'Knight', es: 'Caballero' },
  tplCaballeroMontado: { en: 'Mounted Knight', es: 'Caballero Montado' },
  tplArquero: { en: 'Archer', es: 'Arquero' },
  tplMago: { en: 'Mage', es: 'Mago' },
  tplBombardero: { en: 'Bomber', es: 'Bombardero' },
  tplViejoSabio: { en: 'Old Sage', es: 'Viejo Sabio' },
  tplPsxWarrior: { en: 'PSX Warrior', es: 'Guerrero PSX' },
  tplEspadachinCM: { en: 'Swordsman (CM)', es: 'Espadachín (CM)' },
  tplArqueroCM: { en: 'Archer (CM)', es: 'Arquero (CM)' },
  tplGallinaCM: { en: 'Chicken (CM)', es: 'Gallina (CM)' },
  tplCocheCM: { en: 'Car (CM)', es: 'Coche (CM)' },
  archetypes: { en: 'ARCHETYPES', es: 'ARQUETIPOS' },
  archetypesHint: { en: 'Add a rigged character and open the animation panel', es: 'Añade un personaje con esqueleto y abre el panel de animaciones' },
  archetypeHumanoid: { en: 'HUMANOID', es: 'HUMANOIDE' },
  archetypeBird: { en: 'BIRD', es: 'AVE' },
  archetypeQuadruped: { en: 'QUADRUPED', es: 'CUADRUPEDO' },
  archetypeCar: { en: 'VEHICLE', es: 'VEHÍCULO' },
  archetypeProp: { en: 'OBJECT', es: 'OBJETO' },
  promptGenTitle: { en: 'LLM PROMPT GENERATOR', es: 'PETICIÓN PARA TU IA' },
  promptSkeleton: { en: 'SKELETON / ARCHETYPE', es: 'ESQUELETO / ARQUETIPO' },
  promptProfile: { en: 'ANIMATION PROFILE', es: 'PERFIL DE ANIMACIÓN' },
  promptDescription: { en: 'CHARACTER DESCRIPTION', es: 'DESCRIPCIÓN DEL PERSONAJE' },
  promptGenerate: { en: 'GENERATE PROMPT', es: 'GENERAR PETICIÓN' },
  promptResult: { en: 'GENERATED PROMPT — paste this into your LLM', es: 'PETICIÓN LISTA: pégala en tu IA' },
  promptCopy: { en: 'COPY', es: 'COPIAR' },
  promptHowTo: { en: 'Paste the JSON returned by the LLM into ', es: 'Pega el JSON que devuelva la IA en ' },
  promptHowTo2: { en: ' to add it to the scene with rig and animations already bound.', es: ' para añadirlo a la escena con su esqueleto y sus animaciones.' },
  promptTabModel: { en: 'MODEL (CM)', es: 'MODELO (CM)' },
  promptTabSkeleton: { en: 'SKELETON / RIG', es: 'ESQUELETO' },
  promptArchetype: { en: 'BASE ARCHETYPE', es: 'ARQUETIPO BASE' },
  promptNewArchetype: { en: 'NEW ARCHETYPE', es: 'ARQUETIPO NUEVO' },
  promptSkeletonDesc: { en: 'DESCRIBE THE CREATURE / OBJECT', es: 'DESCRIPCIÓN DE LA CRIATURA / OBJETO' },
  promptSkeletonHint: { en: 'The LLM will generate the full skeleton JSON: bones, hierarchy, bindings and animations. Save it to ', es: 'La IA generará el JSON completo del esqueleto: huesos, jerarquía, enlaces y animaciones. Guárdalo en ' },
  promptSkeletonHint2: { en: ' and rebuild.', es: ' y haz rebuild.' },
  promptSkeletonSaveHint: { en: 'Save the JSON to ', es: 'Guarda el JSON en ' },
  promptSkeletonSaveHint2: { en: '. If new archetype, also update ', es: '. Si es arquetipo nuevo, actualiza también ' },
  promptSkeletonSaveHint3: { en: ' and create the animation profile.', es: ' y crea el perfil de animación.' },
  tplSlime: { en: 'Slime', es: 'Slime' },
  tplEsqueleto: { en: 'Skeleton', es: 'Esqueleto' },
  tplMurcielago: { en: 'Bat', es: 'Murciélago' },
  catMonstruos: { en: 'Monsters', es: 'Monstruos' },
  sceneObjects: { en: 'OBJECTS', es: 'OBJETOS' },
  emptyScene: { en: 'Empty scene', es: 'Escena vacía' },
  // Rig panel
  rigAnimations: { en: 'RIG / ANIMATIONS', es: 'ESQUELETO / ANIMACIONES' },
  rigSkeleton: { en: 'Skeleton', es: 'Esqueleto' },
  rigSlots: { en: 'Slots', es: 'Zonas' },
  rigBones: { en: 'Bones', es: 'Huesos' },
  rigBindings: { en: 'Bindings', es: 'Enlaces' },
  rigAutoBind: { en: 'AUTO BIND', es: 'ENLAZAR SOLO' },
  rigAnimList: { en: 'Animations', es: 'Animaciones' },
  rigPlay: { en: 'Play', es: 'Reproducir' },
  rigStop: { en: 'Stop', es: 'Parar' },
  rigClose: { en: 'Close', es: 'Cerrar' },
  rigNoSkeleton: { en: 'No skeleton available', es: 'No hay esqueleto disponible' },
  assignRig: { en: 'ASSIGN RIG', es: 'ASIGNAR ESQUELETO' },
  assignRigTitle: { en: 'ASSIGN RIG TO MODEL', es: 'ASIGNAR ESQUELETO AL MODELO' },
  assignRigHint: { en: 'Choose the archetype and skeleton that will animate this model. You can then link each piece to its slot and bones.', es: 'Elige el tipo y el esqueleto que animarán este modelo. Después podrás enlazar cada pieza con su zona y su hueso.' },
  assignRigArchetype: { en: 'ARCHETYPE', es: 'ARQUETIPO' },
  assignRigSkeleton: { en: 'SKELETON', es: 'ESQUELETO' },
  assignRigConfirm: { en: 'ASSIGN & OPEN RIG', es: 'ASIGNAR Y ABRIR' },
  rigModel: { en: 'Model', es: 'Modelo' },
  skeletonImported: { en: 'Skeleton imported', es: 'Esqueleto importado' },
  skeletonInvalid: { en: 'Invalid skeleton format', es: 'Formato de esqueleto inválido' },
};

// /es/ y /en/ fijan el idioma por URL (indexable); si no, preferencia guardada o inglés.
const urlLang = (typeof location !== 'undefined' && location.pathname.match(/^\/(es|en)(\/|$)/)) || null;
function storedLanguage() {
  // The headless scene compiler has no browser storage. A private window can
  // also disable storage while keeping the rest of the editor usable.
  try { return globalThis.localStorage?.getItem(STORAGE_KEY) === 'es' ? 'es' : 'en'; }
  catch { return 'en'; }
}
let currentLang = (urlLang && urlLang[1]) || storedLanguage();

export function t(key, params) {
  const entry = translations[key];
  if (!entry) return key;

  let str = entry[currentLang] || entry.en || key;
  if (params) {
    for (const [paramKey, value] of Object.entries(params)) {
      str = str.replace(`{${paramKey}}`, value);
    }
  }
  return str;
}

// Texts written in English in the panels, found by the text itself.
const patterns = Object.entries(phrases).filter(([text]) => text.includes('{}')).map(([text, spanish]) => [
  new RegExp(`^${text.split('{}').map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.+?)')}$`, 's'), spanish,
]);

/** The text in the language of the editor. Unknown texts come back as they are. */
export function say(text) {
  if (currentLang !== 'es' || typeof text !== 'string') return text;
  if (Object.hasOwn(phrases, text)) return phrases[text];
  for (const [pattern, spanish] of patterns) {
    const values = pattern.exec(text)?.slice(1);
    if (values) return spanish.replaceAll('{}', () => values.shift());
  }
  return text;
}

// The page is written once in English. Remember that text, to go back to it.
const written = new WeakMap();
function translateText(node, name, set) {
  const known = written.get(node) ?? {};
  const now = name ? node.getAttribute(name) : node.data;
  // Something else changed this text after we did: it is the new original.
  if (known[name]?.shown !== now) known[name] = { original: now.replace(/\s+/g, ' ').trim() };
  const { original, shown } = known[name];
  const text = say(original);
  if (text === original && shown === undefined) return;
  // An option without a value uses its text as the value.
  const option = node.parentElement?.closest('option:not([value])');
  if (option) option.setAttribute('value', original);
  set(known[name].shown = text);
  written.set(node, known);
}

function applyPhrases() {
  const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) {
    const node = texts.currentNode;
    if (/[A-Za-z]/.test(node.data) && !node.parentElement.closest('[data-i18n],script,style,textarea,#template-list,#scene-object-list,#object-list-panel')) {
      translateText(node, '', (text) => { node.data = text; });
    }
  }
  for (const name of ['title', 'placeholder', 'aria-label']) {
    for (const element of document.querySelectorAll(`[${name}]:not([data-i18n])`)) {
      translateText(element, name, (text) => element.setAttribute(name, text));
    }
  }
}

export function getLang() {
  return currentLang;
}

export function setLang(lang) {
  currentLang = lang;
  try { globalThis.localStorage?.setItem(STORAGE_KEY, lang); } catch { /* Session only. */ }
  if (urlLang && (lang === 'es' || lang === 'en')) {
    const url = new URL(location.href);
    url.pathname = url.pathname.replace(/^\/(es|en)(?=\/|$)/, '/' + lang);
    history.replaceState(history.state, '', url);
  }
  applyTranslations();
}

export function toggleLang() {
  setLang(currentLang === 'en' ? 'es' : 'en');
}

function applyTranslations() {
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    const target = el.getAttribute('data-i18n-attr');
    const text = t(key);

    if (target === 'placeholder') {
      el.placeholder = text;
    } else if (target === 'title') {
      el.title = text;
    } else {
      el.textContent = text;
    }
  });

  document.documentElement.lang = currentLang;
  // The standalone help page lives at the root, even on /es/ and /en/ routes.
  if (urlLang) {
    const help = document.querySelector('a[data-i18n="help"]');
    if (help) help.href = '/help.html?lang=' + currentLang;
  }
  const flag = document.getElementById('lang-toggle');
  if (flag) flag.textContent = currentLang === 'en' ? 'EN 🇺🇸' : 'ES 🇪🇸';

  langChangeCallbacks.forEach((cb) => cb(currentLang));
  applyPhrases();
}

const langChangeCallbacks = [];

export function onLangChange(cb) {
  langChangeCallbacks.push(cb);
}

export function initI18n() {
  applyTranslations();
}
