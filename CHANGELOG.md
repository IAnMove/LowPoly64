# Changelog

All notable changes to Retrovisor 3D are documented here.

## [Unreleased]

### Added

- Ask for anything: the model names the points of each thing and writes what joins what, in any language, and the editor builds the bodies on those points. Objects and places come out different each time.
- **Sculpted finish** for asked objects and scenes, now the default under **Graphics**: the solids that the model draws melt into smooth bodies with baked colour, relief, shine and soft shadow, on sculpted floors, walls, caves and sea. Lamps give light, edges are smooth and things cast real shadows. Glass with something inside is see-through. **By pieces** keeps the former finish. Nothing comes from a template.
- **Quality**: **Careful** lets the model think before it answers, and **Quick** gives less detail in seconds.
- **Things in their place**: on, under, over or inside another, harnessed to a cart, running after something, or behind the drums, the counter or the oven that they use. The first view takes in who acts and what they are on.
- **Characters**: lying asleep, galloping, long bodies, level bodies on two legs, short or long fur, a different hand or foot on each side and wooden legs. The same sentence gives a different individual each time.
- **Puppets that look like what was asked**: a sentence now becomes a sewing pattern with real clothes, capes, emblems, hats, hair styles, poses, things in the hands, legs, tails, wings, several heads and free pieces, instead of a ball with accessories. The model thinks before it answers. Ready-made and saved puppets do not change.
- **The same sentence, another puppet**: the model first imagines eight different versions of the request and one of them is built, so asking again gives a new design that is still what was asked.
- **Cute and dark puppets follow the request better**: cute ones wear dresses, capes, hair and masks that wrap round the body, and families and several heads stand side by side. Dark ones have human faces, hair and hoods.
- **Puppets with clearer faces**: women and girls have lashes, fine brows and sewn lips that follow the speech, glasses let the eyes be seen, and what is held stays beside the face. Candles held in the hand burn.
- Puppets: families, couples and trios with a whole body for each one; an answer that comes empty is asked for again; elephants have a trunk and long snouts are seen; the tail of a peacock opens behind the head.
- Puppets: hoods and petals go round the face, vehicles are as big as their riders, and "una bruja" is never "un brujo".
- Puppets: a building language shared with the model. It says where a body touches a thing (seat, hands, feet), what floats, what goes along the skin and who stands beside, and the puppet sits, rides, plays or holds it there. The model, and not lists of words, says how many are asked for, their sex and age and what they ride, in any language. New: tall wigs, braided beards, big feet, one thing in each of many arms.
- **Characters use things**: they ride a broom, a motorbike or a horse, sit on a chair or on the floor, hold with one or two hands, and sweep, play, read or strike. That action is one more clip, `Use`. Two characters can carry one thing between them. Big things such as drums, a piano, a cauldron or an anvil stand in front, within reach.
- **Fine detail in asked objects**: grids of keys, buttons or windows in one stroke, and small parts that the model buried in the body come out to its surface. Roofs that open upwards, copies left in the air and masses that float over a gap go to their place.
- Rings of free parts (wheels, handles, rims) have the size that the plan gives.
- **One AI setup for the whole editor**: the address, the model and the key are set once in **Set up API key**, and puppets, characters, objects, the cast, scenes, the AI panel and textures all use them. The key is kept unencrypted in the browser so that it is not asked for again. A box turns that off and a button deletes it. This replaces the key that each window asked for, and the separate Ollama section in the texture settings: a local server is now one more choice of the same dialog.
- **Guide** at `/help`, in Spanish and English: a step-by-step tutorial, every studio with pictures, exports, Blender, shortcuts and fixes for common problems. The ask box and **Voice and export** link to it. The formats and model prompts that used to be there are now at `/reference`.
- **Ask for anything**: one sentence and a key of your own (DeepSeek, nan.builders or any OpenAI-compatible address) create a character, an object, a scene or a mix of them inside the editor, also on the published site. `/?studio=ask` opens it. Guide in `docs/pedir-lo-que-quieras.md`.
- **Puppets**: a small theatre with 31 hand puppets of foam, felt, fur and feathers that look at the pointer, talk with an invented voice and save a picture or a video with sound. One sentence makes a new one with your own model, or **Copy instructions** and a box for the reply do it without a key. Own puppets stay in the browser.
- **Characters from parts**: full-body people, animals, creatures and objects with a face, in cartoon, foam, crypt or cute style. A plan names parts and proportions and the editor joins them, with any number of heads, eyes, arms and legs. They enter the scene as one animated object with sixteen clips, and selecting one lets you change it. `docs/personajes-por-piezas.md` has the details.
- **Puppets as characters**: foam, crypt, dusk and cute puppets are styles to ask for in one sentence, with 71 ready-made ones to use or cross, and they enter the scene as animated objects.
- **Voice and export**: any character takes your own audio files, each one a clip with the mouth in sync (Retrovisor does not create voices), and downloads as a GLB for video or a lighter one.
- **Visual styles**: any model of the scene, the catalogue or a GLB file drawn as clay, felt, wind-up tin, paper, crochet, porcelain, wood, coloured shadows, ink engraving or clay on a PSX. Each style has five layers to switch (material, shape, motion, light and set, filter) and saves a picture or an eight-second video.
- **Heavy models in Visual styles**: a model with more than 90,000 triangles gets a lighter copy made in the browser with [Molde](https://github.com/IAnMove/molde-3d), so every style works. The studio says how many triangles it had and keeps, and the model of the scene does not change.
- **My scenes**: several named scenes per browser, autosave every few seconds, up to five recovery copies and a question before unsaved work is replaced by another scene, a new one or an imported file.
- Pairing between the browser and the local companion with a one-time code from the terminal. Without it, no local program can spend the provider keys of the companion.
- The editor asks before an external agent deletes objects.
- Nightly run of the whole browser suite in GitHub Actions, and `npm run templates:index`.
- `LICENSE` with the ISC text that `package.json` already declared.
- **Fuse and animate** in the object studio and `skinGLB` in the Node API: fuses an assembly of loose solids into one low-poly skin with a painted atlas, a generated skeleton and eleven clips (idle, walk, run, jump, wave, attack, hit, fall, talk, cheer and dance), in PSX, PS2 or PS3 budgets. PS3 adds normal, occlusion, roughness and metal maps. Mechanical objects should keep the current assembly.
- Fused characters have sculpted hands, fists, shoes and paws, drawn eyes and mouths that blink and talk, and a painter that treats cloth, fur, leather, metal, wood, stone and skin differently.
- Skeleton-first characters: one line per mass, limb or feature (`figure` and `figureGuide` in the Node API), with joints that free strokes can hang from. Hair, manes, beard, eight kinds of hat, seven kinds of eyewear, collar, belt, skirt, cape and shoulder pads fit the body from one line each, and `say` gives the character its lines. Horns, antennae, antlers, round and coiled shells, and `marks` for stripes, spots, patches, plates or checks on fur and clothes take one line each too.
- **Create a character** from one sentence in the object studio. One button asks your own model and builds its reply. Without a key, **Copy prompt** carries the sentence.
- Wings of feathers, stretched skin or insect leaves, and pincers in place of hands.
- Character plans from small models are read with tolerance: lists, chatter, colour names, units and synonyms in English and Spanish are understood, missing masses are completed, ornaments left floating are brought to the body and up to eight impossible strokes are dropped. The studio lists every repair (`figure(input, { repair: true })` in the Node API).
- Motion with weight for fused characters: planted feet, knees that bend forward, wind-ups before a blow or a jump, and capes, hair, tails and tentacles that trail. Travelling clips store their ground speed in `extras.speed`.
- **Retro** edition of the template catalogue, now the default: 55 blocky people, animals and monsters rebuilt as animated figures with one painted skin, in a PSX, PS2 or PS3 look.
- The two console scenes have a neighbour who talks, birds that take off, dust, a camera that follows and steps that match the ground.
- Several animated figures move at once in the editor, and people in composed scenes breathe and look around. This lives in the view only: captures, exports and saved scenes keep the rest pose.
- Paint a fused character from two pictures, front and back, and reduce any GLB to PSX, PS2 or PS3 triangles and texture (`retroMesh`).
- Moving or resizing a piece in the plan panel carries what stands on it, its chairs and its seated diners, also for tables and bookcases that the model assembled from boxes.
- The three sketches are measured locally and the most solid one is marked when it leads clearly.
- Playable scene: exports the current scene to one offline HTML file with fixed cameras, painted backgrounds with depth, a character that walks, runs and jumps, neighbours to talk to with a portrait and a dialogue box, wavering lamps, cast shadows and generated sound.

### Changed

- The first load is about 2.4 MB of scripts and styles instead of 5.2 MB. Templates, the avatar forge and the assistant load when they are opened.
- The viewport draws when something changes and rests the remaining time.
- Pieces inside rotated groups move, turn and scale together along the axes on screen.
- The OpenAI key for textures stays in memory, inside an isolated frame. A key left by an earlier version is taken out of the browser storage.
- OpenCode receives only the environment variables that it needs.
- The Spanish interface covers messages, hints and dialogs. On a phone the top bar takes one row.
- Wrangler has a fixed version. The release check recognises Google, Hugging Face and Groq keys.
- The six largest modules are split by responsibility. Finished planning notes moved to `docs/historia`, and the Mario and Cloud study from `public` to `docs/examples`, so the site no longer serves it.
- The portable clip library was rebuilt with the new motion: 16 clips for the standard humanoid (attack, talk and dance are new) and better walk, run and jump for the other rigs. `scripts/forge-standard-clips.mjs` writes them.
- In the two quadruped skeletons the hind quarters hang from the front ones, so the body no longer splits in a jump.

### Fixed

- Ask for anything, with a puppet style: puppets are on the thing that they ride or sit on, and no longer beside it. Foam puppets bend, hold the handles and put their feet where the model says.
- Ask for anything: seats and handles of a thing drawn off the centre of its grid are where they were drawn, and whoever climbs a wall looks at it.
- Ask for anything: two assemblies in one request, such as two seesaws with their children, make room for each other whole.
- A script or style missing on the published site, for example during a deployment, now answers with a not-found page instead of the home page. Browsers kept that wrong copy for hours, and a panel would not open.
- **Ask for anything**: the style of a character follows the words of the sentence unless one is chosen, a character that arrives almost empty is asked for again, names come in the language of the request, and a protagonist leaves the walls that would hide it.
- **Ask for anything**: a button over the scene opens it on phones, the key field and the errors follow the language of the editor, and a link leads to the page where the provider gives its keys.
- **Ask for anything**: scenes are drawn like objects, each different thing once and with its copies placed on the ground, so small models build a recognisable place in one reply. Characters of a mixed request stand where the scene expects them and the camera approaches them. The guides for objects and scenes ask for the measures first.
- **Ask for anything**: a reply with a few strokes that cannot be drawn is mended or built without them, instead of paying for a second request. The names of the character styles follow the language of the editor.
- Four or six arms no longer rest on top of each other, and one object is held by one hand.
- A puppet from a foam card keeps its name in the scene, and none of its parts turns blue while it is selected.
- **Cute puppets**: tentacles all around the body, pieces that no longer float, and broken replies mended more often.
- Selecting a character with a painted skin no longer tints it blue, and deselecting an object that glows gives its glow back.
- The wrist of a hand that grips something no longer shows through the forearm when the arm is raised.
- Imported GLB clips keep `extras.loop: false`, so a clip that ends no longer repeats after import.

## [0.10.0] — 2026-12-20

### Added

- Free drawing for props, characters in a fixed pose and dioramas. The model supplies the geometry, curves, contacts, holes and surface paint. An inspector shows visibility and allows isolating pieces.
- A single-request drawing mode and a two-step process with three sketches, four views and a separate approval to refine the selected design. The editor tracks reported usage and offers local recovery of complete strokes from a truncated response.
- [RV-02](docs/benchmark/rv-02.md) with twelve shared drawing prompts, three paired instruction changes, per-profile reviews and a CSV score sheet. The CLI and editor share output budgets from 1,024 to 32,768 tokens.
- A public `version.json` in the static build to identify deployed releases.

- A replayable 3D benchmark with four paired briefs, two different creative briefs and a separate repair challenge. Compare saved Muse Glimmer 1.5 and DeepSeek V4.1 Flash replies, inspect changes and export votes, GLBs and source plans offline.
- The direct AI panel can connect to a private IPv4 Chat Completions server from the local editor after confirming one destination. An explicit click lists models at that destination. Muse Glimmer 1.5, Mistral 5 Nano and DeepSeek have separate effort and output controls. The panel warns about missing IDs and potential model aliases.
- An optional development-only profile in `.retrovisor/.env` restores the connection on reload. With `npm run local` the local process attaches the key to calls to one configured device. The release archives exclude this service and its settings.
- The local join tool can measure and close a selected gap between surfaces, including mirrored pairs, while preserving the original assembly and its animation.
- PS2+ and stylized PS3 game finishes, an atlas export for moving objects, selectable detail levels and offline game asset demonstrations.
- High-effort Muse and targeted Flash repair recordings outside the score. The CLI accepts matching output budgets on both sides. Mount warnings lead directly to the affected workshop part.
- More precise local recovery for mounted pairs, inline connector ends, open vessels, detached surface details, grouped scenery and portrait parameters. An optional second request can replace only rejected workshop lines. Scene camera suggestions still need explicit selection.
- Editable PS2-style portraits, ten facial controls, tailored coats, tunics, hair and jewellery, and a PS2 material finish for workshop objects. The AI panel can switch art, lighting and framing without a model request. Five portrait responses and a flower market by DeepSeek Flash can be replayed locally.
- Short set rows support flowers and bouquets, positions relative to a counter, and explicit choices for ambiguous measurements. Scene cameras can frame the cast or the full set.

- Four PSX fantasy environments, procedural masonry, leaded glass, banners, lights, book and potion shelves, a reading pose and a local backdrop picker. Five replayable Flash responses open without a key.
- Compact scene lines with relative mounts and lathe profiles, validated before editing. Local suggestions can resolve conflicting placements or bring a stack back to the floor.

- Switch local finishes for object and character assemblies, compare scene artwork without new requests and replay six recorded Flash trials. The selected look survives editing and object export.
- The workshop and Node API now share shaped portraits, shoes, cloth and hair shells, tapered connectors, surface-mounted discs, printed plates and indexed material textures. Optional studio renders reuse the same geometry.
- Correct small gaps across connected fittings without displacing their supports. Reopen locally adjusted positions and the original base center in an editable workshop program.
- Assisted scenes account for attached silhouettes, nearby characters, shop signs and waterline supports when framing a shot.
- Direct AI can build original characters from parts. Surface strokes, paired features, equal-height profiles, curves and end mounts work in the workshop and the Node compiler.
- Visual review previews the rendered viewport, plan and provider before a separate user-approved request. Selecting a point identifies the visible part in the captured view. Named edits, geometry checks, recorded Flash trials and a before/after slider are included.
- The local connection editor can select individual copies on a frozen view, connect parts, retarget rods and beams or move a radial array to another hub. The workshop and Node API resolve named ends on tilted parts. Two new recordings show Flash building a desk lamp and revising a mouse character.
- The workshop infers free branches from named bars and fixed pivots. A reviewer can send a short `fold` edit without rewriting the model. The same operation works offline and in the recorded Flash lamp animation.
- A single `carry(...)` after a hinge, swing or spin rotates up to seven named parts with their leader about a fixed pivot. The Node kit includes a separate local motion patch for the recorded lamp and an animated GLB.
- A NaN Flash preset, reasoning controls and optional tab-only credential memory work across direct AI profiles.

### Fixed

- Local validation can recover common JSON and workshop spelling errors before insertion. Ambiguous supports can be resolved locally. Incomplete revisions can keep the previous version of a part. Fitted bands wrap bevels and copies, repeated details can fit their support and end caps can follow tilted shafts.
- The workshop closes the ends of `profile` solids and supports intentional openings. Existing `lathe` recipes retain their original end geometry. Local fitting checks small surface misses and symmetric gaps. A comparison expands to show both assemblies when the revised one outgrows the original frame.
- On small screens, playing an animation opens the workshop with the model and playback controls before the editing form.
- Multiple motions can share a bounded clip with up to eight cycles per drive, preserving compatible periods and the existing per-track key limit.

## [0.9.0] — 2026-12-15

### Added

- The AI workspace turns a short description into a scene, character or object. The direct browser flow supports DeepSeek and compatible Chat Completions endpoints, editable model IDs and dedicated single-use key entry. A copy/paste path and saved plans work without a key.
- Editable Flash replays show the original prompt, recorded usage and local changes. Camera checks, contact repairs, reusable scenery, character poses and procedural PSX surfaces also work locally.
- The object workshop supports anchors, mirrored parts, profiles, mechanisms and named edits. The Node API offers compact JSONL sessions, previews, inspection, repairs and articulated GLB export with standalone examples for Python and Blender.
- Spanish and English static pages, console templates, alternative model editions and WebP previews rendered from catalog geometry.
- Downloadable builds for static hosting, local preview and the standalone object API with SHA-256 checksums.

- Reusable PSX/N64 bodies and heads in Character Studio, directed swordsman/plumber studies and saved character recipes.
- Compatible animated copies with the supported 24-bone GLB donor profile, native skins and clip roundtrips.
- Nora, Ivo, Mara and Bruno in Avatar Forge, with twelve editable facial drawings.
- Character agent capabilities, catalogs, drafts, three-view renders, bounded corrections, undoable commits and complete downloadable artifacts.
- Optional API/local provider adapters with per-model capability checks.
- **Speech Lab · beta**: Mario, Cloud and Exploradora; SVG, cutout and 3D jaw mouths; voice intensity, prepared/local Rhubarb gestures, JSON tracks and animated GLB export.
- Docked Speech & voice workspace beside 3D Scene with persistent settings, camera and tracks, safe capture suspension and scene character reuse, editable mouth placement, webcam/body/whole-scene framing and color/image backgrounds.
- Video and separate voice recording with synchronized mouth tracks, persistent latest take during the page session, portable ZIP bundles and undoable scene insertion.
- Direct sidebar access, engine availability/setup feedback and a three-character video demonstration.

### Fixed

- Changing the provider or model clears the API key. Failed or cancelled requests keep the open scene intact and never trigger a paid retry.
- GLB exports from the editor and Node share the same assembly and pivot handling. Motion edits preserve unrelated tracks.
- Avatar facial placement, accessory anchors, hairline clipping and excessive ear geometry.
- Native GLB skin/animation persistence and independent animation targets in multi-character exports.
- Truncated agent artifacts and character draft conflicts with manual edits.
- Stale speech results after cancellation, late microphone activation and character changes resetting playback.
- Clear feedback when a static or unconfigured lab cannot analyze new recordings.
- Saved automatic gesture tracks retain validated Rhubarb provenance and reopen in the correct analysis mode.
- Agent startup and default allowed origins now use the editor's port 5176.

### Scope

- Speech is approximate and supports prepared characters and compatible scene heads. GLB contains movement; audio is separate. Microphone intensity can be recorded with video. No OS virtual camera or verified Hocuspocus importer is included.
- New phonetic analysis needs an optional local engine. Universal GLB facial rigging and arbitrary donor skeletons are not supported.
- Provider protocol tests do not certify real LLM quality. See RELEASE.md and the recorded trials for the scope of the checks.

## [0.8.0] — 2026-07-29

### Added

- Local-first in-app agent and MCP bridge backed by the validated scene-command
  registry, undo/redo and a local Node companion.
- PNG/WebP to closed 2.5D model workbench with paintable inflate/deflate maps.
- Generated Avatar Forge heads, six Starter Hero recipes, section dice,
  turntable preview, recipe copy and legacy-head migration.
- Seven character templates: Black Mage, Skull Knight, Chibi Ninja, Mecha
  Unit, Fenix Chick, Drake Pup and Cloud FF7 by Kimi.
- Six `HUMANOID_STANDARD` activity clips: `smoke`, `pickaxe`, `shovel`, `sit`,
  `sleep` and `cheer`; rebuilt `die` clip.
- Local-video Motion Ripper controls, frame stepping, playback speeds and
  humanoid retargeting.
- SVG workbench/head lab, style-budget diagnostics, fake retro ambient
  occlusion and a headless render/report CLI.
- Deterministic release captures for the agent, PNG model, Avatar Forge,
  animation library and Motion Ripper.

### Changed

- Replaced runtime Tailwind CDN and Google Font requests with generated CSS and
  a repository-local Press Start 2P font.
- Vite updated to `^8.0.16`.
- Security updates: PostCSS 8.5.24, Nano ID 3.3.16, MCP SDK 1.30.0 and
  `@hono/node-server` 2.0.12.
- Playwright and render scripts now control Vite programmatically on Windows.
- Playwright traces and release videos are opt-in to control disk usage.
- Avatar visual audits reuse previews and release Three.js resources between
  cases.
- Feature slabs use explicit per-face UVs and near-flush face placement.

### Fixed

- Motion Ripper could throw `ReferenceError: setPreviewStatus is not defined`
  while opening the modal.
- Rig smoke coverage incorrectly treated bone position as proof of animation;
  orientation is now observed.
- Avatar Forge placement, contour and mold tests used stale edge and surface
  assumptions.
- Character face-decal checks did not recognize decal-backed slabs.
- Several long-running avatar and animation flows used timeouts too short for
  slower Windows/browser runs.
- Playwright could leave Vite alive and hang after otherwise successful tests.

## [0.7.0] — 2026-04-04

- Sprite-sheet texture mode, tile navigation, tile generation/editing, UV grid
  snapping, texture auto-save and downloadable snapshots.

## [0.6.0] — 2026-04-04

- AI texture prompt templates, expanded prompt editor and optional Ollama
  enhancement workflow.

## [0.5.0] — 2026-04-03

- OpenAI and local Stable Diffusion texture generation.

## [0.4.0] — 2026-04-03

- Archetype/slot rig system, CharacterModel format, reusable skeletons,
  animation profiles and rig UI.

## [0.3.0] — 2026-03-29

- Configurable pivots, piece hierarchy and JSON keyframe animations.

## [0.2.0] — 2026-03-28

- Groups, improved textures, template library and object JSON import.

## [0.1.0] — 2026-03-28

- Initial low-poly N64/PS1 editor with primitives, transforms, materials,
  painting, retro effects, GLB export and local persistence.
