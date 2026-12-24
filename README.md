# Retrovisor 3D / LowPoly64

Build retro 3D scenes, characters and articulated objects in the browser. Edit the pieces, record a voice track or export an animated GLB. The editor runs locally and can turn a short prompt into a scene through a provider you choose.

<a href="https://github.com/IAnMove/LowPoly64/raw/refs/heads/main/docs/retrovisor-demo/retrovisor.mp4">
  <picture>
    <source media="(prefers-reduced-motion: no-preference)" srcset="docs/retrovisor-demo/portada.webp">
    <img alt="Download the 36-second Retrovisor trailer with the exiled queen, the lantern keeper and a rainy ramen stall" src="docs/retrovisor-demo/portada.jpg">
  </picture>
</a>

**[Descargar el visor 3D · ZIP de 4,4 MB](https://github.com/IAnMove/LowPoly64/raw/refs/heads/main/docs/retrovisor-demo/retrovisor-reina.zip)** · [Tráiler · 36 s](https://github.com/IAnMove/LowPoly64/raw/refs/heads/main/docs/retrovisor-demo/retrovisor.mp4) · [Guía de las demos](docs/retrovisor-demo/README.md) · [Assembly clip · 8 s](https://github.com/IAnMove/LowPoly64/raw/refs/heads/main/docs/retrovisor-demo/piezas.mp4)

**Prueba la reina sin instalar nada.** Descomprime el ZIP del visor y abre `Retrovisor.html` en Chrome o Edge en tu ordenador. Pulsa **Comparar** y arrastra el deslizador para ver PSX y PS2 desde el mismo ángulo. Puedes guardar los dos modelos GLB y el plano original de DeepSeek Flash. Funciona sin conexión y sin clave.

**Offline viewer.** Unzip the [3D viewer](https://github.com/IAnMove/LowPoly64/raw/refs/heads/main/docs/retrovisor-demo/retrovisor-reina.zip), open `Retrovisor.html` in a desktop browser, then choose **Comparar** to compare both models. The viewer is in Spanish. The full editor runs separately.

## Retrovisor 3D v0.10.0

**[Descargar el editor local](https://github.com/IAnMove/LowPoly64/releases/download/v0.10.0/retrovisor-local.zip)** · [Todas las descargas](https://github.com/IAnMove/LowPoly64/releases/tag/v0.10.0) · [Doce prompts para comparar modelos](docs/benchmark/rv-02.md) · [Hoja de resultados](docs/benchmark/rv-02.csv)

Descomprime el ZIP local y ejecuta `node scripts/preview-deepseek.mjs` con Node 22 o superior. Abre [el puesto de ramen sin clave](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=stall&finish=psx) o prepara [la primera prueba de dibujo libre](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&reto=ballena). El ZIP web sirve para alojar el editor en la raíz de un dominio HTTPS. El archivo `/version.json` identifica la versión compilada.

## Escenas para vídeo en la versión de desarrollo

Prueba [Parque Norte y las otras cinco tomas de Flash](docs/rodaje-retro.md) sin clave. En **AI → Escena → Escena dirigida**, un encargo como «Dos bomberos hablando en un parque de bomberos estilo PSX» genera un plano editable. Compara los acabados PSX, N64 y Dreamcast, edita las dos frases y graba el vídeo en horizontal, vertical o 4:3. La guía incluye el coste de cada respuesta, el doblaje local opcional y las diferencias entre el plano, el proyecto, el GLB y el vídeo.

## Ejecutar desde el código fuente

**Para crear y editar en Retrovisor**, [descarga la rama `main`](https://github.com/IAnMove/LowPoly64/archive/refs/heads/main.zip), descomprime el ZIP y abre una terminal en la carpeta que contiene `package.json`. Usa Node.js 24 o 22.12+ y ejecuta estos dos comandos.

```sh
npm ci
npm run demo
```

The demo opens [the exiled queen](http://127.0.0.1:5176/es/?studio=ai&provider=deepseek&trial=queen&shot=portrait&finish=ps2) in Spanish. Compare **PSX** and **PS2**, try [the night stall](http://127.0.0.1:5176/es/?studio=ai&provider=deepseek&trial=stall&finish=psx) or [the fox courier](http://127.0.0.1:5176/es/?studio=ai&provider=deepseek&trial=fox), then export a GLB. The included demos replay saved DeepSeek Flash responses locally without a key. New requests use your chosen provider and may cost money. Stop the local server with Ctrl+C.

### Dibujar desde cero con un LLM

En **AI → Mi clave → Desde cero**, el modelo escribe secciones, curvas, contornos, colores y repeticiones en centímetros. En **Tinta y volumen** también dibuja directamente sobre sus formas. Puedes quitar y recuperar esas marcas sin hacer otra petición. El editor convierte los trazos en mallas editables, informa de los ajustes y permite comparar el montaje con las posiciones originales. Esta vía rechaza plantillas y personajes de catálogo. Los personajes se dibujan en una pose estática y las escenas se construyen como dioramas.

En **Creación**, **Simple** pide el dibujo en una llamada. **Máxima calidad** pide tres bocetos en una llamada, muestra las variantes válidas en cuatro vistas y permite abrir cualquiera sin coste adicional. El acabado del boceto elegido requiere una segunda confirmación. El límite de salida se elige por envío desde 1.024 tokens.

[Probar con `npm run local`](http://127.0.0.1:41782/es/?studio=ai&provider=deepseek&libre=1&trazo=paint&style=object) · [Ejemplo sin clave, sintaxis y pruebas comparables](docs/dibujo-libre.md)

### Comparar modelos desde cero · RV-02

En **AI → Mi clave → Retos** empieza con la tetera, la patinadora y la parada del tranvía. Los doce encargos de [RV-02](docs/benchmark/rv-02.md) preparan el modo Simple y la misma técnica de dibujo para todos los modelos. Elige el presupuesto y pulsa enviar cuando quieras hacer la petición. Tres parejas sirven para verificar si cambia un lado, una pose o la profundidad al cambiar una sola instrucción.

### Grabaciones del taller · Muse y DeepSeek · RV-01

En **AI → Mi clave → Retos** puedes abrir [un autómata que vende amaneceres](http://127.0.0.1:5176/es/?studio=ai&provider=deepseek&reto=sol), una mascota, una escena o un retrato. **Abrir Muse 1.5** y **Abrir Flash 4.1** reproducen sus respuestas originales sin clave. **Usar este reto** prepara una petición nueva para el modelo que elijas.

Con un servidor compatible en tu red abre la copia local y en **AI → Mi clave** pulsa **Configurar API key → En mi equipo o red**. Pega la dirección base y la clave, confirma que confías en ese servidor y pulsa **Ver modelos**. Los perfiles de Muse y Mistral permiten escoger el razonamiento y el presupuesto por separado. [Conectar un servidor local](docs/agent-providers.md#muse-y-otros-modelos-en-una-red-privada).

En desarrollo, [guarda tu perfil en `.retrovisor/.env`](docs/agent-providers.md#recordar-el-servidor-de-casa-al-recargar) y ejecuta `npm run local`. [Abrir el editor en este equipo](http://127.0.0.1:41782/es/?studio=ai&provider=deepseek). El perfil se restaura al recargar. Node en tu ordenador añade la clave al enviar. La web y los ZIP siguen usando la entrada manual.

[Resultados, costes y guía de la comparación a ciegas](docs/benchmark.md) · [Cuatro encargos comunes](docs/benchmark/rv-01.jpg) · [Encargos libres y segunda vuelta](docs/benchmark/rv-01-extras.jpg)

From a source checkout with dependencies and Chromium installed, run `npm run benchmark:demo` to rebuild the offline 3D gallery. To compare a new model with a saved baseline, run the new trials with `--guide rv-01`. See the [benchmark protocol](docs/benchmark.md). The CLI simulates requests unless you explicitly add `--send`.

### Game assets · PS2+ and PS3

En **AI → Mi clave → Objeto** puedes probar el [dron K7](http://127.0.0.1:5176/es/?studio=ai&provider=deepseek&asset=kestrel), la [brújula alada](http://127.0.0.1:5176/es/?studio=ai&provider=deepseek&asset=mareas) y el [farol de cristal](http://127.0.0.1:5176/es/?studio=ai&provider=deepseek&asset=lucerna). Son programas de taller escritos a mano. Puedes cambiar el acabado de los tres en local y descargar un GLB agrupado para juego. [Guía de acabados, ejemplos y exportación](docs/assets-de-juego.md).

Try **PS2+** for painted shading and rounded silhouettes, or **PS3** for stylized physically based materials. These are art directions for a modern glTF workflow. Switch looks locally on the same recipe, including [a saved Flash portrait](http://127.0.0.1:5176/es/?studio=ai&provider=deepseek&trial=queen&shot=portrait&finish=ps3). For workshop objects, **GLB para juego** shares one atlas across the static body and independently moving parts. Keep the recipe for editing. Run `npm run demo:assets` to build an offline viewer, the GLBs and their workshop programs, three distance levels, and a [Godot 4 sample](docs/assets-de-juego.md#probar-en-godot-4) with automatic mesh switching.

## Local editor and web download

Extract [retrovisor-local.zip](https://github.com/IAnMove/LowPoly64/releases/download/v0.10.0/retrovisor-local.zip) and run `node scripts/preview-deepseek.mjs` with Node 22 or newer. Open [the English editor](http://127.0.0.1:5194/en/?studio=ai&provider=deepseek) or try [Atocha](http://127.0.0.1:5194/en/?studio=ai&provider=deepseek&demo=flash-atocha) without a key. Press Ctrl+C to stop the server.

![Atocha in the Retrovisor editor](docs/releases/v0.9.0/atocha.jpg)

The [GitHub release](https://github.com/IAnMove/LowPoly64/releases/tag/v0.10.0) includes the static website, a standalone [Node object API](docs/object-api.md), the benchmark CSV and SHA-256 checksums. For a fresh request, open **AI**, confirm the provider and model, and enter a dedicated API key. See the [provider and privacy guide](docs/agent-providers.md).

## Try a scene from source

Run `npm run agent:dev` and open [Lighthouse](http://127.0.0.1:5176/?demo=faro), [Camp](http://127.0.0.1:5176/?demo=campamento) or [Forest](http://127.0.0.1:5176/?demo=bosque). Each link loads an editable scene. Use **Focus** to hide both sidebars and **Frame** to fit the selection. Press Escape to restore the panels. The left sidebar includes a model search field and a collapsible file menu.

With the selection cleared, pick a lighting preset or open **Materials & shadows** to change the fill, contact shadows and retro shading. **Review scene** checks exposure, framing and ground contact. Click a warning to frame its subject. **Fix ground & light** applies the suggested adjustments as one undoable edit. These tools run locally without an AI account. See the [MCP guide](docs/flash-mcp.md) for the corresponding model tools.

To run a second isolated local editor, set `RETROVISOR_APP_PORT` and `RETROVISOR_AGENT_PORT` to two unused ports before starting `npm run agent:dev`. Each browser origin has separate local storage.

### Build a scene with DeepSeek Flash

**Compare PS1 and PS2.** The following portrait links use the static build on port 5194. From a current checkout, run `npm ci`, `npm run build` and `npm run preview:deepseek` first. For the development server on port 5176, use the [beta demo guide](docs/retrovisor-demo/README.md). Open [the exiled queen](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=queen&shot=portrait&finish=ps2) or [a flower market](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=market&shot=cast) with no key. Switch between **PSX** and **PS2** in **Acabado**. Try **AI → Mi clave → Personaje → Humano editable** to sculpt a face, tune the silhouette and light it in four fantasy settings. **Por piezas** keeps free-form character assembly. See [the workflow and sample plans](docs/ps2-portraits.md).

**PSX fantasy environments.** In **AI → Mi clave → Escena libre**, replay an abbey, apothecary, lakeside shrine, scribe or ferryman without a key. Pick **Gótico**, **Ánimas**, **Ascua** or **Fábula** before a new request or change the light, surface treatment and horizon locally afterwards. The model arranges independent volumes, characters and props. See the [walkthrough and short scene syntax](docs/psx-realms.md).

**With your own DeepSeek API key.** Run `npm run build` and `npm run preview:deepseek`, then open the [local web preview](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek). Choose a scene, character or object and type a brief. **Configurar API key** opens the only AI setup of the editor, shared by every window. It starts with `https://api.deepseek.com/chat/completions` and `deepseek-flash`, and you can enter another compatible HTTPS Chat Completions address and model. Each submission makes one request directly from an isolated browser frame to the selected provider. **nan.builders** selects `https://api.nan.builders/v1/chat/completions`, `deepseek-v4-flash` and no reasoning. The key is kept unencrypted in your browser and serves only the address it was entered for. Uncheck **Recordar la clave en este navegador** to keep it in memory until the page closes, and use **Borrar mis claves** to delete it. Retrovisor validates the reply locally before changing your scene. Only enter a dedicated key in a trusted copy. **Usar otro chat sin clave** lets you copy the brief and paste a JSON reply instead. See the [privacy, hosting and testing guide](docs/agent-providers.md#deepseek-flash-con-tu-propia-clave).

**Compare local finishes.** Open [the explorer](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=explorer&finish=psx), [the fox courier](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=fox&finish=story) or [a ramen stand](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=stall&finish=wash). These saved Flash replies work without a key. In **Acabado**, switch materials or scene art and compare the results from the same camera. The [trial notes](docs/agent-providers.md#comparar-acabados-sin-gastar-tokens) identify the original output tokens, automatic changes and decisions that require confirmation. [Node examples](docs/object-api.md#acabados-del-taller) show how to generate the same indexed textures for GLB.

**Review a result.** Try the [radio](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=radio) or the [owl](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=owl) locally with no key. The character profile now asks for an original assembly with projected features, curves and paired parts. On the owl, [frog](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=frog) and [mouse](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=mouse), **Ver revisión guardada de Flash** replays a recorded revision at no cost. **Mejorar** previews the viewport image and plan. Optionally select a part on the image to identify it by name in your request. Only **Enviar imagen y mejorar** sends these to a vision-capable model in an additional request. You can compare the new result and undo it.

**Join parts locally.** On an editable assembly such as the [lamp](http://127.0.0.1:5194/es/?studio=ai&provider=deepseek&trial=lamp), open **Unir piezas** and click two parts on the preview or choose them by name. Add a bar, retarget a connector or change the center of a radial array. Preview the statement, apply it and compare both versions. This works offline with no key. See the [Spanish walkthrough](docs/agent-providers.md#unir-piezas-sin-llamar-al-modelo).

**Animate a connected assembly.** On the lamp, click **Ver animación de Flash** and **Probar movimiento** to replay the recorded edit. Flash chose `arm2 | fold(4,z,joint2,-30)`. The workshop follows the named connections so seven parts rotate together. For your own static assembly, try **Mejorar → Solo animar una articulación** or set the angle yourself under **Unir piezas**. The [trial notes](docs/agent-providers.md#animar-una-articulación-con-flash) include the failed attempt and both token counts.

**With a local companion.** Use `npm run agent:dev` for the following OpenCode Go workflows.

Try [PSX street mode](http://127.0.0.1:5176/?studio=ai&style=psx) with a single sentence, or open [Flash's Hong Kong street](http://127.0.0.1:5176/?studio=ai&demo=flash-street) and vary it locally without spending tokens. Retrovisor builds editable geometry, paints pixel textures and embeds them in GLB exports. The [PSX guide](docs/psx.md) includes the original plans, limitations and token counts from three real Flash runs.

For individual characters and custom layouts, choose **AI → Personaje** or **AI → Escena libre**. The [retro character and scene guide](docs/retro-director.md) includes three editable DeepSeek Flash examples, their original prompts, token counts and the local placement options.

Open [AI](http://127.0.0.1:5176/?studio=ai) next to **Speech & Voice**, choose **OpenCode Go**, and describe a scene. Choose **Nueva escena** to start fresh or **Modificar la escena actual** to keep working on the open scene. You can watch the objects appear, stop to restore the previous scene, or undo the entire generation in one step. This uses the local OpenCode installation, your OpenCode Go login and its quota. Flash can inspect the scene and request viewport captures. See the [Spanish setup guide](docs/flash-mcp.md).

For a custom object, choose **AI → Objeto**. Open a previous Flash run to compare its original geometry with the local repairs, inspect its program or export the editable recipe. The [Node and Blender guide](docs/object-api.md) covers the standalone ESM entry point, JSON Lines bridge, CPU views, motion sampling and portable package. Run `npm run object:package` to build and check the ZIP.

## Create a retro cast

Open **RETRO CAST · AI** and start from one of twelve original characters. Change the face, clothing and accessories, compare full and lightweight geometry and try the 16 animations. Export a GLB, a short recipe, or an eight-direction PNG sprite sheet. **AI & recipes** includes examples, a guide to copy into a model and offline edits. For local models run `npm run agent:dev`, select Ollama in the agent panel and choose **Crear personaje**. See the [Spanish guide and example recipes](docs/reparto-retro.md).

## Play a console template

Open **N64 / PS1** at the top of the left sidebar or use **Play** inside Retro Cast to try your own character. With `npm run agent:dev` you can jump straight into [Acorn Island](http://127.0.0.1:5176/?studio=n64) or [Platform 07](http://127.0.0.1:5176/?studio=ps1). Use WASD, arrows, clicks or touch to collect five items. Space jumps.

**AI & JSON** accepts a brief or a short scene recipe. Try `{"format":"retrovisor-console","console":"ps1","variant":"snow","cast":{"base":"vega","jacket":"teal"}}`. **Add scene** inserts the set and its animated character as two editable groups with one undo step. The distant scenery, weather and game loop are preview features. Run `npm run render:consoles` to build a portable HTML player and a ZIP of the models, recipes and renders. See the [console guide](docs/reparto-retro.md#plantillas-por-consola) and [local model examples](docs/examples/console-llms.json).

## Design an object with ChatGPT

Open **AI OBJECTS** in the sidebar. Try the windmill, steam locomotive, gear factory, hinged chest or walker. Drag to orbit, zoom with the wheel and click any part to see its dimensions and triangle count. Open **Components** to try 40 reusable designs or your own modules. Attach to a specific copy, fit a piece to a slope, connect two named anchors or create a shaped body with a real cutout.

Under **Workshop**, enter `build(windmill,shaft=right,glazing=front,blades=6)` and select **Build in 3D**. Add a line like `tejado | paint(#b43825)` to edit the roof. The workshop accepts a bounded construction language and converts it to editable JSON. Play synchronized motion, undo changes and export an animated GLB or a dimensioned SVG.

For guided generation run `npm run agent:dev`, open [Retrovisor](http://127.0.0.1:5176/), choose **AI → Chat local → Ollama**, enter the server address, list models and select one. The guided request sends a brief and a constrained choice list. Retrovisor computes the geometry and motion locally. Try “Windmill with a left axle, six rotating blades and a front window” or prefix a request with “Free build” for a modular invention.

Describe your object, optionally check **Start from the current recipe**, copy the prompt into ChatGPT and paste its JSON reply over the example. When starting from a recipe, the prompt also names the selected part. Save JSON to keep module definitions or download a GLB straight from the preview. **Add to scene** inserts one undoable group with independently editable parts. This workflow runs locally without a provider key. The regular JSON importer accepts the same recipes.

The **Chat local** panel uses GPT-6.2 Astra by default for OpenAI. It requires the Node companion and an API key in its environment. MCP clients use their own model. See the [object recipe and tool guide](docs/objects.md).

See the [0.10.0 release notes](RELEASE.md) and the [earlier candidate review](docs/release-0.9.0-review.md).

## Features

- **Editor primitives/shapes**: cube, sphere, cylinder, cone, plane, capsule, torus, wedge, pyramid
- **Importable custom meshes**: freeform triangle geometry via `custom` / `mesh` with `vertices` + `faces`
- **305 editable 3D templates in 11 categories** with rendered previews, family-specific detailing and GLB export checks. The editor loads each category when you open it. See the [catalog authoring guide](src/data/templates/README.md).
- **Multiple selection** with Ctrl+Click and object grouping/ungrouping
- **4 material types**: Basic, Lambert, Phong, Standard
- **Textures**: drag-and-drop import, UV controls (offset, repeat, rotation)
- **Texture editor**: integrated paint canvas with brushes, eraser, undo, PNG download
- **Per-face UVs**: independent UV editing for each cube face with interactive UV MAP mode
- **Texture persistence**: painted and imported textures are saved with the scene
- **PNG to Flat Model v2**: turn a transparent PNG/WebP silhouette into an editable 2.5D shell with coverage-aware contours, controlled edge taper, connected-part cleanup, sampled or solid side walls, and local depth painting
- **GLB export** with embedded textures and animations
- **Selective export**: export only selected objects or the full scene
- **JSON import** for compact object recipes, legacy pieces and other supported formats, including a single Markdown JSON block
- **Animation system**: JSON keyframes (position, rotation, scale, visible), playback timeline, GLB export with `AnimationClip`
- **Animation mode**: dedicated panel to manage, play, and delete animation clips
- **Video motion capture**: capture humanoid motion from a shared YouTube/browser video with MediaPipe and import it directly into the selected rigged model
- **Local video Motion Ripper**: load a video file, step frames, change capture speed, and keep source timing when importing
- **Character Studio**: reusable PSX/N64 bodies and heads, editable proportions, hair, outfit and equipment, with saved PSX swordsman and N64 plumber recipes
- **Compatible GLB animation**: animated copies using the supported 24-bone donor profile; native skins and clips survive JSON/GLB and scene saves
- **Speech studio · beta**: docked Speech & voice workspace beside 3D Scene, persistent settings and camera, scene characters, SVG/cutout/3D mouths, avatar webcam framing, color/image backgrounds, whole-scene preview, video/audio recording and portable GLB/JSON/ZIP exports
- **Avatar Forge**: generated head molds, facial controls, starter heroes, section dice, turntable, and reusable recipe JSON
- **Local-first agent and MCP bridge**: validated scene tools for the in-app assistant, Codex, Grok, and other MCP clients
- **Bone system**: skeleton visualization, attach/detach bones between `PivotGroup`s
- **Object list**: collapsible panel with a hierarchical scene tree and selection from the list
- **Name overlay**: shows the selected object's name over the viewport
- **Undo/Redo**: Ctrl+Z / Ctrl+Shift+Z with a 50-action history
- **Color picker**: swatch palette plus native HTML color picker
- **Scenes**: several named scenes in the browser, autosave with recovery copies and a warning before unsaved work is replaced, plus full-scene JSON export/import
- **Retro palette** of saturated N64-style colors
- **Configurable snap** for position, rotation, and scale
- **Render toggles**: flat shading, wireframe, pixelated texture mode
- **Bilingual**: English and Spanish interface, with messages, dialogs and hints in both
- **Keyboard shortcuts** for all common operations

## Setup

```bash
npm ci
npm run demo     # open the saved queen example in your browser
npm run dev      # http://127.0.0.1:5176/
npm run build    # production build in dist/
npm run release:package  # web, local preview, Node kit and SHA-256 hashes in artifacts/release/v<version>/
npm run verify   # unit, data, visual and production-build checks
npm run test:e2e # Playwright smoke suite
npm run templates:index  # after adding or renaming a template
```

Browser checks require Chromium: install it once with `npx playwright install chromium`, or set `PLAYWRIGHT_EXECUTABLE_PATH` to an installed compatible browser. For Edge on Windows:

```powershell
$env:PLAYWRIGHT_EXECUTABLE_PATH = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
```

## Speech Lab · beta

Open **SPEECH LAB · BETA / BOCAS Y VOZ · BETA** in the editor sidebar. Listen to the demo phrase, alternate **Intensidad** and **Gestos automáticos**, and compare Mario N64, Cloud PSX and Exploradora N64. Each card exports the selected character with a `speech` animation in GLB; **Guardar movimientos** saves its JSON track. Audio is separate.

After `npm ci`, install the optional engine once with `npm run rhubarb:install` and start `npm run dev` (or `npm run preview` after a build). Check the engine indicator before calculating gestures for new audio, limited to 90 seconds and 16 MB. **Comprobar de nuevo** refreshes availability without losing the current track.

A static deployment can play prepared/imported tracks, follow voice intensity and export characters. New gesture analysis needs the local Node service and engine. Live microphone follows intensity and can be recorded with video. The native studio supports prepared characters and compatible scene heads, with manual mouth placement. It does not provide universal facial rigging or an OS virtual camera. Gestures are approximate. See the [integrated studio guide](docs/speech-studio.md) for recording and reuse.

See [the local guide](docs/local-lip-sync.md) and [the three-character demonstration](docs/speech-characters-video.md).

## Local MCP and in-app assistant

The first time you use **AI → Chat local**, open the link that `npm run agent:dev` prints in the terminal, or type its code in the panel. Each browser does this once. Other programs on your computer cannot use your provider keys through Retrovisor without that code. When an agent asks to delete something, the editor asks you first.

[Probar DeepSeek Flash y el perfil MCP de escenas](docs/flash-mcp.md)

[Evaluar experimentos de Flash, comprobar planos y medir giros en GLB](docs/flash-experimentos.md)

Retrovisor includes a local-first agent bridge for Codex, Grok, and other MCP
clients, plus an `AI` panel inside the editor. It uses the same validated
scene-command registry and undo/redo path for both surfaces. The companion keeps its own provider keys
in the local Node process. The separate **Mi clave** mode bypasses the companion
and calls DeepSeek directly from the browser.

Quick start in PowerShell:

```powershell
$env:RETROVISOR_AGENT_TOKEN = ([guid]::NewGuid().ToString("N") + [guid]::NewGuid().ToString("N"))
npm run agent:dev
```

See [README-MCP.md](README-MCP.md) for the Spanish quick-start with Codex,
Grok, and Kimi, token/cost accounting, current limitations, and evaluation
prompts. See [docs/retrovisor-agent.md](docs/retrovisor-agent.md) for the
architecture and trust model.

## Architecture

The project uses Vite + Three.js with ES modules:

```text
src/main.js, src/bindings.js  # Entry point and UI bindings
src/modules/
  viewport/                 # Scene, geometry, import/export and persistence
  shared/                   # State, undo/redo and translations
  character-studio/         # Recipes, bodies/heads and speech laboratory
  avatar/                   # Avatar Forge, heads and preview runtime
  animation/                # Clips, rigs, compatible GLB and motion capture
  agent/                    # Scene commands, drafts and assistant panel
  png-model/, svg/, texture/ # Authoring workbenches
src/data/                   # Templates, skeletons, clips and face catalogs
server/agent/               # Local companion, providers and MCP
server/speech/              # Local Rhubarb service for Vite dev/preview
public/                     # Downloadable characters and prepared speech
```

## Usage

### Add objects
- Left panel: click a primitive or template
- **IMPORT OBJECT**: paste JSON generated by an LLM (see `ask.md`)

### Selection and transformation
- **Click**: select object
- **Ctrl+Click**: add/remove from multi-selection
- **Double-click**: select the full group
- **W/E/R**: move/rotate/scale mode
- **Delete**: remove selected object
- **Ctrl+Z**: undo
- **Ctrl+Shift+Z**: redo
- **Ctrl+D**: duplicate
- **Ctrl+G**: group selection
- **Ctrl+Shift+G**: ungroup
- **Space**: play/pause animation
- **Esc**: exit animation mode

### Object list
- **OBJECTS** button in the viewport to view the scene tree
- Click an item to select it
- Double-click to select the full root group
- Groups and `PivotGroup`s with children can be expanded/collapsed

### Textures
1. Select an object
2. Drag an image to the "LOAD TEXTURE" area in the right panel, or use the **Texture Editor** button (`T`)
3. In the editor, paint directly on the canvas, adjust brushes, and use the eraser
4. For cubes, use **UV MAP mode** to assign canvas regions to each face independently
5. Adjust UVs: offset, repeat, rotation (global or per face)
6. Textures persist when saving the scene and are embedded when exporting GLB

### PNG to Flat Model

1. In the left panel, click **PNG TO FLAT MODEL**.
2. Load a transparent PNG/WebP, or start from **TRY REEF FISH**.
3. Adjust density and the true **Max depth** ceiling, then shape the rim with
   **Edge depth** and **Edge falloff**.
4. Use **Cell coverage** to balance thin details against alpha noise, and choose
   **Main shape** or **All parts** for disconnected silhouette components.
5. Choose a **Sampled rim** or **Solid color** side finish; **Side tint**
   multiplies the sampled source color or supplies the solid color.
6. Paint local **Inflate**, **Deflate**, **Smooth**, or **Erase** corrections.
   Depth strokes have their own Undo/Redo history inside the workbench.
7. Inspect the result from **Front**, **3/4**, or **Side**, orbit freely, and
   optionally overlay polygons or vertices before clicking **CREATE MODEL**.
8. Select the derived root group and use **EDIT PNG MODEL** to reopen its source,
   settings, and paint map.

The result has textured front/back surfaces and boundary walls, but remains a
2.5D reconstruction from one view rather than inferred hidden anatomy. V2 uses
alpha-weighted cell coverage and projects boundary vertices within their cells;
it does not use Marching Squares. GLB export welds the aligned editor meshes
into one indexed manifold shell with separate surface/rim material groups.

Create/Update waits for the latest valid generation, and closing a dirty
workbench asks before discarding changes. Scene saves store one compact editable
recipe instead of duplicating generated geometry, then regenerate the mesh and
texture on load. Compact object JSON also supports the recipe, transform,
animations, and non-generated child objects. GLB export embeds the texture,
emits the cutout surface as alpha `MASK`, and removes editor-only recipes/data
URLs from node extras.

Uploads are limited to 5 MB. PNG/WebP headers are checked before decoding
(maximum 8192 px per dimension and 32 Mi pixels), then accepted images are
normalized locally to PNG with a longest side of at most 1024 px. See
[docs/png-to-flat-model.md](docs/png-to-flat-model.md) for the complete controls,
persistence behavior, migrations, limits, and troubleshooting.

### Bones
1. Enable **BONES** in the top bar to visualize the skeleton
2. Click a bone sphere to select the `PivotGroup`
3. **Shift+Click** another bone to reparent it (attach)
4. Use **Detach** in the properties panel to separate it

### Animations
1. Generate an animation with the prompt in `ask-animation.md`, or include it in the object's JSON
2. Select a group and use **Space** or the timeline controls to play it
3. Enter **Animation Mode** to manage clips: play, delete, import new ones, or capture a new take from video
4. When exporting GLB, animations are included as `AnimationClip`s

### Capture Animation From YouTube / Video
1. Select a humanoid group already prepared for animation.
2. Open **Animation Mode**.
3. Click **CAPTURE FROM YOUTUBE / VIDEO**.
4. Share the browser tab or window where the reference video is playing.
5. Wait until tracking locks, click **SET NEUTRAL**, then **START RECORD**.
6. Play the reference move, stop the recording, and click **IMPORT INTO CURRENT MODEL**.

This capture flow now targets the internal humanoid rig (`HUMANOID_DEFAULT`) across torso, head, clavicles, arms, hands, legs, and feet, then translates the result into the selected model through its current rig bindings. The current pass also applies extra stabilization to shoulders and feet so noisy frames do not snap the imported take.

### Motion Ripper Credit
The browser-side motion capture flow was adapted from the Motion Ripper idea in [Animateur](https://github.com/ilatroce/Animateur), created by [ilatroce](https://github.com/ilatroce). In LowPoly64, that approach is integrated into the existing animation mode and retargeted to the project's own models and skeleton bindings.

### Export
- **Export GLB**: if objects are selected, export only those; otherwise export the full scene
- **Export JSON**: save the scene as reusable JSON, including animations and textures
- **Copy/Download object JSON**: export the selected object in importable format

## Creating New Templates

Templates use a declarative format in `src/data/templates/`:

```json
{
  "id": "my-object",
  "name": "My Object",
  "category": "Props",
  "pieces": [
    {
      "name": "BODY",
      "geometry": { "type": "cube", "params": { "width": 2, "height": 3, "depth": 2 } },
      "color": "#ffcc00",
      "position": [0, 1.5, 0]
    },
    {
      "name": "HEAD",
      "geometry": { "type": "sphere", "params": { "radius": 1, "widthSegments": 8, "heightSegments": 6 } },
      "color": "#ff6600",
      "position": [0, 4, 0],
      "parent": "BODY",
      "pivot": [0, 1.5, 0]
    }
  ],
  "animations": [
    {
      "name": "idle",
      "duration": 2,
      "loop": true,
      "tracks": [
        {
          "target": "BODY",
          "property": "position",
          "interpolation": "smooth",
          "keyframes": [
            { "time": 0, "value": [0, 1.5, 0] },
            { "time": 1, "value": [0, 1.8, 0] },
            { "time": 2, "value": [0, 1.5, 0] }
          ]
        }
      ]
    }
  ]
}
```

### Supported geometry types

| Type | Parameters |
|------|------------|
| `cube` | `width`, `height`, `depth` |
| `sphere` | `radius`, `widthSegments`, `heightSegments` |
| `cylinder` | `radiusTop`, `radiusBottom`, `height`, `radialSegments` |
| `cone` | `radius`, `height`, `radialSegments` |
| `plane` | `width`, `height` |
| `capsule` | `radius`, `length`, `capSegments`, `radialSegments` |
| `torus` | `radius`, `tube`, `radialSegments`, `tubularSegments` |
| `wedge` | `width`, `height`, `depth` |
| `pyramid` | `width`, `height` |
| `custom` | `vertices`, `faces` (triangles only) |

### Per-piece fields

| Field | Description | Default |
|-------|-------------|---------|
| `name` | Piece name (used as the target in animations) | `PIECE_N` |
| `geometry` | `{ type, params }` | required |
| `color` | Hex color | `#ffcc00` |
| `position` | `[x, y, z]` | `[0, 0, 0]` |
| `rotation` | `[rx, ry, rz]` in radians | `[0, 0, 0]` |
| `scale` | `[sx, sy, sz]` | `[1, 1, 1]` |
| `pivot` | `[x, y, z]` pivot point for rotation | same as `position` |
| `parent` | Parent piece name (hierarchy) | none |

### Animation fields

| Field | Description |
|-------|-------------|
| `name` | Clip name |
| `duration` | Duration in seconds |
| `loop` | `true`/`false` |
| `tracks[].target` | Name of the piece to animate |
| `tracks[].property` | `position`, `rotation`, `scale`, or `visible` |
| `tracks[].interpolation` | `linear`, `smooth`, or `step` |
| `tracks[].keyframes[]` | `{ time, value: [x, y, z] }` |

## Importing Objects with LLMs

You can generate 3D objects using any external LLM:

1. Copy the prompt from `ask.md`
2. Append your object description at the end
3. Paste the JSON response into the **IMPORT OBJECT** modal

For animations, use the prompt in `ask-animation.md`, or include them directly in the object's JSON under the `animations` field.

### Self-correction render loop

`npm run render -- <file.json>` (or `--template <id>`) headlessly imports a
model exactly like the UI would, renders front/profile/three-quarter PNGs
with the editor chrome hidden, and writes a `report.json` with bounds and a
retro style-budget evaluation (triangles, texture size, flat-color count).
Feed the screenshots back to an LLM to close the "generate JSON -> look ->
fix" loop without opening the app:

```bash
npm run render -- my-character.json
npm run render -- --template n64_elf_hero_cm --views front,profile --json
```

## Tech Stack

- [Three.js](https://threejs.org/) - 3D engine
- [Vite](https://vitejs.dev/) - bundler
- Generated utility CSS and local styles/fonts — no runtime Tailwind CDN
- Vanilla JS - no frameworks

## License

[ISC](LICENSE)
