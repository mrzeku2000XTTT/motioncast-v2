# MotionCast V2: 20-repo studio field guide

The [December 13 list](https://x.com/m4lkxx/status/2132148668354441530) is a menu, not an install checklist. [Readable copy of the post](https://teapawt.org/m4lkxx/status/2132148668354441530). Its linked article is Gatsby’s [How to Use GPT-6.3 Astra Without Burning Your Tokens](https://teapawt.org/0xg4tsby/article/2131856636486504915). This guide prioritizes practical workflow over third-party cost and performance claims.

**MotionCast first:** Keep the [existing browser editor](../../../../README.md). Three.js is already vendored for rendering and Cannon powers the bounded prop physics preview. Start with native camera and movement controls, then add browser tests before changing engines. The drills below are proposed exercises, not claims that each tool was installed or tested.

| # | Repository | What to learn | Small practice task |
|---|---|---|---|
| 1 | [Codex CLI](https://github.com/openai/codex) | Turn an outcome into a small verified code change. | Trace V101’s reference-video toggle to its handler; specify a pass/fail test before editing. |
| 2 | [Codex Plugins](https://github.com/openai/plugins) | How skills and integrations are packaged. | Sketch a skill-only bundle; remove every connector the editor does not need. |
| 3 | [OpenAI Skills](https://github.com/openai/skills) | Read reusable workflows as examples; this catalog is deprecated. | Write an activation rule for “critique this walk,” and test it against an unrelated request. |
| 4 | [Three.js](https://github.com/mrdoob/three.js) | Scene graph, lighting and camera transforms. Already in V2. | Frame a prop, make a two-second dolly, scrub to 0/1/2 seconds, and verify framing repeats. |
| 5 | [React Three Fiber](https://github.com/pmndrs/react-three-fiber) | Express Three.js scenes as React components. Separate study. | Toggle one mesh between two locations from a component property. |
| 6 | [Drei](https://github.com/pmndrs/drei) | Reusable controls and helpers for React Three Fiber. | Add orbit controls to #5 and verify the mesh stays framed after resize. |
| 7 | [PlayCanvas](https://github.com/playcanvas/engine) | Alternate browser engine and object picking. | In a separate demo, click a crate to highlight it and click empty space to clear it. |
| 8 | [Babylon.js](https://github.com/BabylonJS/Babylon.js) | Alternate 3D engine with scene, materials and tooling. | Match #4’s camera and light in one independent scene; compare the result, not the feature count. |
| 9 | [Godot](https://github.com/godotengine/godot) | Standalone 2D/3D authoring and animation. | Keyframe a walk, stop and camera cue, then recreate the timing in MotionCast. |
| 10 | [Phaser](https://github.com/phaserjs/phaser) | Browser 2D game logic and timed states. | Move a marker from A to B, pause one beat, and verify the stop precedes the camera cue. |
| 11 | [PixiJS](https://github.com/pixijs/pixijs) | GPU-rendered 2D overlays and sprites. | Draw a floor plan with two actors and a camera cone; scrub and resize without losing alignment. |
| 12 | [Rapier.js](https://github.com/dimforge/rapier.js) | Physics in WASM; the original JS repo is archived, with [current JS sources here](https://github.com/dimforge/rapier/tree/master/typescript). | Compare a two-meter prop drop with Cannon at fixed timestamps in a separate experiment. |
| 13 | [postprocessing](https://github.com/pmndrs/postprocessing) | Three.js effect passes and compositing. | Compare one emissive lamp with bloom on/off; lock exposure and camera, and measure frame time. |
| 14 | [uikit](https://github.com/pmndrs/uikit) | UI drawn in 3D, including a vanilla Three.js path. | Try a nameplate that remains readable through an orbit and disappears with export guides. |
| 15 | [MCP for Blender](https://github.com/ahujasid/mcp-for-blender) | Optional authoring bridge, not browser runtime. | Author a bench, export a static GLB, and check scale, orientation and silhouette in Scene Builder. |
| 16 | [Colyseus](https://github.com/colyseus/colyseus) | Server-authoritative multiplayer rooms. | With a separate opt-in demo, sync one actor transform across two tabs and test reconnect. Never send private reference clips. |
| 17 | [Tone.js](https://github.com/Tonejs/Tone.js) | Schedule and synthesize audio using Web Audio. | Add a rehearsal count-in; pause and seek to check that stale cues cancel. |
| 18 | [ZzFX](https://github.com/KilledByAPixel/ZzFX) | Lightweight synthesized cues, not realistic Foley. | Make distinct mark and confirm sounds and verify mute. |
| 19 | [Playwright](https://github.com/microsoft/playwright) | Browser regression tests; not a shipped dependency. | Open a demo, edit one pose, save/reload, and verify export excludes a local reference clip. |
| 20 | [Zustand](https://github.com/pmndrs/zustand) | Subscribable state with a vanilla option. | Synchronize selection across two panels and verify transient selection stays out of project export. |

## Apply Gatsby’s workflow to MotionCast

Give each agent a different question and a stopping point. Specify the scene, controls, target output, and checks instead of prescribing every implementation step. Feed workers the few files they need, and bring back concise findings with links and real test evidence; have one lead reconcile overlap. Do not treat a tutorial’s model, usage, or benchmark claims as a guarantee for this environment.

**First practice project: walk, stop, sit.** One actor, three planted steps, a stop with weight transfer, then a controlled sit. Keep both feet and a floor mark in a locked full-body frame for QA. Scrub first contact, midpoint, stop and seated pose. Only then add a Ghost Mode camera move and export the actual page’s MP4 if supported. Use existing motion tools first; changing engines does not fix foot placement.

**What to defer:** engine migrations, multiplayer, expanded state infrastructure and unneeded runtime dependencies. An optional tool earns its place by improving a named acceptance test. Uploaded GLB previews do not currently reproduce imported textures or animations; local reference clips stay out of exports.
