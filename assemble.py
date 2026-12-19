"""Build the V2-only static website with Python's standard library."""
import json
from pathlib import Path
from shutil import copytree, copyfile

root = Path(__file__).resolve().parent
src, out = root / "src", root / "dist"
v2 = out / "v2"
v2.mkdir(parents=True, exist_ok=True)
html = (src / "v2.html").read_text(encoding="utf-8")
for slot, name in (("V2BASE","demo.json"),("V2RIG","explorer.json"),("V2LOCATIONS","locations.json"),("V2PROPS","props.json")):
    data = json.loads((src / name).read_text(encoding="utf-8"))
    html = html.replace("%%" + slot + "%%", json.dumps(data, ensure_ascii=True).replace("<", "\\u003c"))
(out / "index.html").write_text(html, encoding="utf-8")
modules = ['v2-texture-atlas.js', 'v2-world-render.js', 'ghost-flight.js', 'v2-game-crouch.js', 'v2-game-crouch-presets.js', 'v2-game-mode.js', 'v2-game-quality.js', 'v2-relay-run.js', 'v2-vehicle-control.js', 'v2-game-jump-preset.js', 'v2-camera-map.js', 'v2-camera-draft.js', 'v2-actor-timing-draft.js', 'v2-take.js', 'v2-release-demos.js', 'v2-walk-upper-body.js', 'v2-foot-gait.js', 'v2-blocking-sequence.js', 'v2-movement-review.js', 'v2-dynamic-blocking.js', 'v2-kneel.js', 'v2-grounded-low-reach.js', 'v2-stunt-presets.js', 'v2-performance-presets.js', 'v2-performance-queue.js', 'rig-timeline.js', 'extra-motions.js', 'v2-character-draw.js', 'world-generator.js', 'v2-director.js', 'v2-broadcast-world.js', 'v2-worlds-space.js', 'v2-worlds-land.js', 'v2-props.js', 'v2-layout.js', 'v2-glb.js', 'v2-scene-builder.js', 'v2-reference-video.js', 'v2-blueprint.js', 'v2-fabricator.js', 'v2-cast-plan.js', 'v2-requested-cast.js', 'v2-furniture.js', 'v2-stage.js', 'v2-wardrobe.js', 'v2-cast-geometry.js', 'v2-viewport-edit.js', 'v2-edit-props.js', 'v2-texture-settings.js', 'v2-blocking-state.js', 'v2-scene-lighting.js', 'v2-sun-track.js', 'v2-followups.js', 'v2-material-catalog.js', 'rotary-dial.js', 'v2-mp4-mux.js', 'v2-mp4-encode.js', 'v2-mp4-render.js', 'v2-export.js']
(v2 / "runtime.js").write_text("\n;\n".join((src / name).read_text(encoding="utf-8") for name in modules), encoding="utf-8")
for name in ("v2-workspace.js","v2-pbr-adapter.mjs","v2-surface-finish.mjs","v2-spline-engine.mjs","v2-physics.mjs"):
    copyfile(src / name, v2 / ("workspace.js" if name == "v2-workspace.js" else name))
copytree(src / "pbr-vendor", v2 / "pbr-vendor", dirs_exist_ok=True)
copytree(src / "sample-assets", out / "assets", dirs_exist_ok=True)
print("Built dist/index.html")
