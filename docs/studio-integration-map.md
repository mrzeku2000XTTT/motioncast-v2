# MotionCast V2 upstream integration decisions

Six Astra 6.2 Ultra lanes inspected upstream implementation sources and MotionCast call sites. This is a compatibility map, not a claim the external examples were executed. The branch implements the first two app-facing changes: an authored-phase Movement Review and deterministic orbit scrubbing using the already bundled Three.js material renderer.

| # | Upstream code/API | MotionCast integration boundary | Decision |
|---|---|---|---|
| 1 | [Codex skill selection](https://github.com/openai/codex/blob/main/codex-rs/skills/src/selection.rs) | Invoke the canonical repository skill from Codex; target named files and observable QA. | Repo workflow; do not bundle in browser. |
| 2 | [Codex plugin manifest example](https://github.com/openai/plugins/blob/main/plugins/remotion/.codex-plugin/plugin.json) | Optional skill-only distribution, generated from the canonical folder. | Separate packaging; no connector needed. |
| 3 | [Old skill validator](https://github.com/openai/skills/blob/main/skills/.system/skill-creator/scripts/quick_validate.py) | Validate skill metadata and reference paths without pulling a deprecated catalog into the app. | Reference only. |
| 4 | [Three.js r185 GLTF example](https://github.com/mrdoob/three.js/blob/r185/examples/webgl_loader_gltf.html) | Reuse the bundled renderer’s absolute-time material review API. | Implemented: orbit slider, stable time on resize, dispose on close. |
| 5 | [R3F render lifecycle](https://github.com/pmndrs/react-three-fiber/blob/master/docs/API/hooks.mdx) | Standalone React inspector can follow a serialized scene clock. | Experiment only; do not add React to the current editor. |
| 6 | [Drei OrbitControls](https://github.com/pmndrs/drei/blob/master/src/core/OrbitControls.tsx) | Compare component orbit/resize/disposal in that inspector only. | Use together with #5 or not at all. |
| 7 | [PlayCanvas picker](https://github.com/playcanvas/engine/blob/main/examples/src/examples/misc/editor/selector.mjs) | Alternate canvas; compare picking and vertical camera FOV via serialized fixtures. | Engine comparison, not a plug-in. |
| 8 | [Babylon ES module example](https://github.com/BabylonJS/Documentation/blob/master/content/setup/frameworkPackages/es6Support.md) | Alternate canvas; convert degrees to radians and align handedness before comparing framing. | Engine comparison, not a plug-in. |
| 9 | [Godot GLTFDocument](https://docs.godotengine.org/en/stable/classes/class_gltfdocument.html) | Export a bounded static GLB and check orientation/scale in Scene Builder. | Existing importer is the bridge; Godot exporter not run. |
| 10 | [Phaser source](https://github.com/phaserjs/phaser) | Drive a separate 2D rehearsal marker from exact MotionCast frame data, not another clock. | Optional rehearsal prototype. |
| 11 | [Pixi Application](https://github.com/pixijs/pixijs/blob/dev/src/app/Application.ts) | Draw a decorative Shot Map route from the existing projection; retain interactive SVG fallback. | Optional 2D overlay; no new GPU context without evidence. |
| 12 | [Rapier TypeScript](https://github.com/dimforge/rapier/tree/master/typescript) | Parallel fixed-step, Y-only drop baker; compare contact and settle with Cannon. | Keep Cannon default; benchmark separately. |
| 13 | [postprocessing composer](https://github.com/pmndrs/postprocessing) | Optional PBR EffectComposer using the same Three instance, single tone mapping, resize/dispose and export QA. | Next renderer experiment, not enabled. |
| 14 | [uikit vanilla Three guide](https://pmndrs.github.io/uikit/docs/getting-started/vanilla) | A noninteractive prop nameplate can be isolated; leave accessible editor controls in the DOM. | Optional pilot; account for fonts and renderer disposal. |
| 15 | [Blender MCP](https://github.com/ahujasid/mcp-for-blender) | Manual Blender-to-static-GLB authoring first. | External authoring only; no arbitrary-code bridge inside MotionCast. |
| 16 | [Colyseus room lifecycle](https://docs.colyseus.io/room/lifecycle) | Separate opt-in room handling bounded transforms and revisions only. | Deferred; no private clip, history, or asset sync. |
| 17 | [Tone.js context API](https://tonejs.github.io/docs/15.1.22/context/) | Lazy audio after a click, authoritative scene clock, cancel owned sources on pause/seek. | Optional rehearsal audio; not part of export. |
| 18 | [ZzFX source](https://github.com/KilledByAPixel/ZzFX/blob/master/ZzFX.js) | Short opt-in Mark/Confirm tones; respect mute and user activation. | Optional; not a Foley solution. |
| 19 | [Playwright web server](https://playwright.dev/docs/test-webserver) | Test-only dependency if authorized. Assert demo, edit, save/reload, private reference lifecycle and export. | Browser smoke test used for the new movement controls; no new runner installed. |
| 20 | [Zustand vanilla source](https://github.com/pmndrs/zustand/blob/v5.1.0/src/vanilla.ts) | Small disposable UI store only if tools duplicate selection state. | Deferred; don't duplicate the canonical timeline/state. |

Movement Review uses authored stage data and a preview-only camera copy. Its cues identify planned phases, not measured mesh contact. The authored camera, scene file and export remain separate from the review camera.
