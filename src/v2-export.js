/* MotionCast V2: export planned direction, not claims about rendered footage. */
(function (root) {
  "use strict";
  const locations = {
    mars: "Mars surface. Keep the same rust-red terrain, rocky silhouettes, horizon and directional sunlight across shots.",
    snow: "Snow landscape. Preserve the terrain contours, ice and snow coverage, cold light and fixed landscape landmarks across shots.",
    jungle: "Jungle. Preserve the same tree and foliage placement, ground plane, canopy and lighting direction across shots.",
    coast: "Coastal landscape. Preserve the shoreline, rock positions, sea horizon and lighting direction across shots.",
    neon: "Neon city. Preserve the streets, buildings, signage placement and color palette across shots.",
    field: "Outdoor field-report location. Keep the same environment, ground plane, weather and directional lighting on return cuts.",
    broadcast: "Broadcast studio. Match the same set layout, desk and practicals across cuts. Preserve screen placement, scale, lighting direction and eyelines. Use the supplied studio reference when separately available.",
    lab: "Underground memory restoration lab. Preserve the circular graphite chamber, empty restoration capsule, the fixed memory modules, industrial terminals, fixed teal/amber accents and faint haze across cuts.",
    loft: "Film Loft. Preserve the same architecture, prop placement, lighting and floor plane across cuts.",
    castle: "Highland Mountain Castle. Preserve the same architecture, elevations, terrain and lighting across cuts.",
    transit: "Midnight Transit. Preserve the same platform geometry, track placement and practical lights across cuts."
  };
  const identity = {
    relay: "Rounded ivory ceramic helmet, opaque graphite visor, mint-green segmented armor, dark mechanical joints. Masculine voice.",
    copper: "Rounded ivory ceramic helmet, opaque graphite visor, amber-orange segmented armor, dark mechanical joints. Feminine voice."
  };
  const framing = { wide: "wide", two: "two-shot", ots: "over the shoulder", close: "close-up", medium: "medium" };
  const motion = { push: "physical dolly in", pull: "physical dolly back", slide: "lateral camera slide", orbit: "controlled camera orbit" };
  const acting = { lean: "leans in", recoil: "recoils", reach: "reaches out", withdraw: "withdraws the reach", down: "looks down", away: "turns away", palm: "opens a palm", nod: "nods", wave: "waves" };
  const time = (frame, fps) => (frame / fps).toFixed(3) + "s";
  const span = (start, end, fps) => `frames [${start}, ${end}) · ${time(start, fps)} to ${time(end, fps)}`;
  const name = (plan, id) => plan.actors.find(actor => actor.id === id)?.name || (id === "both" ? (plan.actors.length === 1 ? plan.actors[0].name : "Both actors") : String(id));
  const line = (event, plan) => {
    const timing = event.start != null && event.end != null ? span(event.start, event.end, plan.fps) : "UNSCHEDULED · timing conflict";
    return `${timing} | ${name(plan, event.speaker)} [${event.speaker}]: ${JSON.stringify(event.text)}${event.delivery ? ` | Delivery only (not spoken): ${event.delivery}` : ""}`;
  };
  const list = value => Array.isArray(value) ? value : [];
  const safeText = value => typeof value === "string" && !/^\s*(?:data:|blob:|file:|https?:)/i.test(value) ? value.trim().replace(/[\r\n]+/g, " ").slice(0, 800) : "";
  const describe = value => typeof value === "string" ? safeText(value) : value && typeof value === "object" ?
    [safeText(value.name || value.label || value.type || value.id), safeText(value.description || value.notes || value.instructions)].filter(Boolean).join(" — ") : "";
  function references(plan) {
    const rows = [
      ...list(plan.references),
      ...plan.actors.flatMap(actor => [...list(actor.references), actor.reference].filter(Boolean).map(ref =>
        typeof ref === "string" ? {name: ref, target: actor.id} : {...ref, target: ref.target || actor.id}))
    ].map(ref => [safeText(ref?.name), safeText(ref?.role), safeText(ref?.target)].filter(Boolean).join(" | ")).filter(Boolean);
    return rows.length ? "REFERENCES · METADATA ONLY\n" + [...new Set(rows)].join("\n") +
      "\nThis text does not attach images. Add the original reference files separately in the external generator; do not infer a visual match from metadata alone." : "";
  }
  const isDefaultRobot = actor => {
    const id = safeText(actor.id).toLowerCase();
    const species = safeText(actor.style?.species).toLowerCase();
    const intent = safeText(actor.castIntent);
    const requested = safeText(actor.requestedId).replace(/^@/, "").toLowerCase();
    return Object.hasOwn(identity, id) && safeText(actor.name).toLowerCase() === id &&
      (!requested || requested === id) && (!species || /^(?:robot|android|mechanical)$/i.test(species)) &&
      !/\b(?:human|whale|mascot|alien|animal)\b/i.test(intent);
  };
  const fieldValue = value => safeText(value) || (Array.isArray(value) && value.length === 3 && value.every(Number.isFinite) ? "[" + value.join(", ") + "]" : "");
  function castLock(actor) {
    const id = String(actor.id || "");
    const robot = isDefaultRobot(actor);
    const mascot = /silver[ -]?whale/i.test(id + " " + actor.name + " " + (actor.requestedId || ""));
    const appearance = robot ? identity[id.toLowerCase()] +
      " Keep the opaque visor intact. Do not add human skin, eyes, hair or lips or expose anatomy through the visor." :
      mascot ? "Original WhaleCharacter mascot. Match the separately supplied mascot reference; the native preview uses shared-rig stylization, not an exact reconstruction of that mascot." :
      "Keep the requested character identity unchanged. The native preview uses shared-rig stylization, not an exact reconstruction of a reference or a replacement identity for an external render.";
    const wardrobe = list(actor.wardrobe).map(safeText).filter(Boolean).join(", ");
    const accessories = list(actor.accessories).map(safeText).filter(Boolean).join(", ");
    const intent = safeText(actor.castIntent);
    const requested = safeText(actor.requestedId);
    const look = safeText(actor.appearance);
    const style = actor.style || {};
    const height = Number.isFinite(style.height) && style.height > 0 ? String(style.height) + " m" : safeText(style.height);
    const styleFields = [
      ["species", safeText(style.species)],
      ["skin/surface", fieldValue(style.skin)],
      ["primary palette", fieldValue(style.primary)],
      ["height", height]
    ].filter(([, value]) => value).map(([label, value]) => label + ": " + value);
    const details = [
      requested ? "Requested identity: " + requested + "." : "",
      intent ? "Cast direction: " + intent + "." : "",
      look ? "Requested appearance: " + look + "." : "",
      styleFields.length ? "Requested style (" + styleFields.join("; ") + ")." : "",
      wardrobe ? "External wardrobe direction: " + wardrobe + ". Wardrobe does not replace identity. Native preview may not model these clothes." : "",
      accessories ? "Accessories: " + accessories + "." : ""
    ].filter(Boolean).join(" ");
    return `${actor.name} [${id}] — ${appearance}${details ? " " + details : ""}`;
  }
  const locationName = id => /^(?:broadcast|studio)$/i.test(id) ? "Broadcast studio" : /^(?:field|outdoor|field-report)$/i.test(id) ? "Outdoor field report" : id;
  function shotLocation(shot, plan) {
    const place = safeText(shot.location);
    if (!place) return "";
    const label = "Location: " + locationName(place) + ".";
    if (!plan.channel10) return label;
    if (/^(?:broadcast|studio)$/i.test(place))
      return label + " Keep the Channel 10 weather screen in this studio; its weather graphic animates on the display, not as a new editorial cut.";
    if (/^(?:field|outdoor|field-report)$/i.test(place))
      return label + " Keep the field paper with the field report; do not move this prop into the studio.";
    return label;
  }
  function requestedResolution(resolution) {
    return Array.isArray(resolution) && resolution.length === 2 && resolution.every(value => Number.isInteger(value) && value > 0)
      ? "REQUESTED OUTPUT DIMENSIONS\n" + resolution[0] + " × " + resolution[1] + " px. This is the requested target, not a claim about preview or rendered file dimensions."
      : "";
  }
  function worldOptions(plan) {
    const options = plan.worldOptions || {};
    const mode = safeText(options.mode);
    const accent = safeText(options.accent) || (Array.isArray(options.accent) && options.accent.length === 3 && options.accent.every(Number.isFinite) ? options.accent.join(", ") : "");
    const count = Number.isInteger(options.count) && options.count >= 0 ? options.count : null;
    const items = [mode ? "Mode: " + mode : "", accent ? "Accent: " + accent : "", count !== null ? "Count: " + count : ""].filter(Boolean);
    return items.length ? "PROCEDURAL SET OPTIONS\n" + items.join(" | ") + ". These describe local preview settings, not newly generated photoreal geometry." : "";
  }
  function prompt(plan) {
    const fps = plan.fps;
    const assets = list(plan.generatedAssets).map(describe).filter(Boolean);
    const fabricated = list(plan.fabricatedAssets).map(describe).filter(Boolean);
    const props = list(plan.props).map(describe).filter(Boolean);
    const cues = plan.performance.map(event =>
      `${span(event.start, event.end, fps)} | ${name(plan, event.actor)} [${event.actor}] ${acting[event.action] || event.action}`);
    const shots = plan.shots.map((shot, i) => {
      const shoulder = shot.kind === "ots" && shot.target !== "both" ? plan.actors.find(a => a.id !== shot.target) : null;
      const move = motion[shot.motion] || shot.motion || "hold";
      const mapKeys=list(plan.cameraEdits?.[shot.start]).filter(k=>Number.isInteger(k?.frame)&&Array.isArray(k.offset)&&k.offset.length===4&&k.offset.every(Number.isFinite));
      const mapNote=mapKeys.length?" Camera map keys, at absolute scene time, in meters (camera X/Z, aim X/Z offsets from the original motion): "+mapKeys.map(k=>time(k.frame,fps)+" = "+k.offset.map(v=>v.toFixed(2)).join(", ")).join("; ")+". Ease between keys within this shot; do not move across cuts.":"";
      return `SHOT ${i + 1} | ${span(shot.start, shot.end, fps)} | ${i ? "hard cut at start" : "opening frame"}\n${framing[shot.kind] || shot.kind} on ${plan.actors.length?name(plan,shot.target):"the unoccupied set"}${shoulder ? `, from behind ${shoulder.name}’s shoulder` : ""}. ${move}. Vertical FOV ${shot.fov}°. Interpolate within the shot only.${mapNote}${shotLocation(shot, plan) ? " " + shotLocation(shot, plan) : ""}`;
    });
    return [
      `MOTIONCAST V2 | ${plan.title} | ${plan.frames} frames at ${fps} fps (${time(plan.frames, fps)}) | Aspect ${Number(plan.aspect).toFixed(4)}:1`,
      "PLANNED SCENE DIRECTION. Frame intervals are start-inclusive/end-exclusive. These directions describe an editable plan, not captured or rendered footage.",
      requestedResolution(plan.resolution),
      "WORLD CONTINUITY\n" + (locations[plan.world] || plan.world),
      worldOptions(plan),
      plan.sunTrack ? "TIME-VARYING LIGHT\n"+safeText(plan.sunTrack.label)+" is keyed to scene time. Preserve the light direction changing continuously over the scene." : "",
      plan.propPhysics ? "PHYSICS DIRECTION\n"+safeText(plan.propPhysics.asset)+" drops under gravity from "+Number(plan.propPhysics.height)+" meters to the floor. Keep the actor and camera paths independent." : "",
      plan.lightingDirection ? "LIGHTING DIRECTION\nPreserve "+safeText(plan.lightingDirection.label)+(plan.lightingDirection.id==="dark"?": dark blue night sky, subdued cool directional light, no warm sunset or daylight":"")+". This is the authored lighting of the set, not a change of object materials." : "",
      props.length ? "PROPS · PRESERVE WORLD PLACEMENT ACROSS CUTS\n" + props.join("\n") : "",
      assets.length ? "REQUESTED ASSETS · PROCEDURAL PREVIEW WHERE SUPPORTED\n" + assets.join("\n") + "\nA named prop may use a local procedural stand-in. This prompt does not include a new photoreal mesh or verify that one was generated." : "",
      fabricated.length ? "NAMED FABRICATED ASSETS · PROCEDURAL PREVIEW\n" + fabricated.join("\n") + "\nPreserve their names and world placement across shots. These are local procedural assets, not photoreal meshes reconstructed from references." : "",
      plan.actors.length ? "CAST LOCKS\n" + plan.actors.map(castLock).join("\n") + "\nKeep the named cast consistent. No morphing or material/color swaps." : "CAST\nNo on-set actors. Do not insert people or stand-ins.",
      references(plan),
      list(plan.placementEdits).length ? "SCENE-WIDE POSITION EDITS\n"+plan.placementEdits.map(e=>safeText(e.label)+": "+Number(e.dx).toFixed(2)+" m X, "+Number(e.dy||0).toFixed(2)+" m Y, "+Number(e.dz).toFixed(2)+" m Z, yaw "+Number(e.yaw||0).toFixed(1)+"° relative to the initial placement. Preserve the offset throughout; this is not an animation.").join("\n") : "",
      "EDIT & CAMERA\n" + shots.join("\n\n"),
      plan.blockingSequence ? "BODY BLOCKING · SCENE TIME\n"+plan.blockingSequence.actors.map(m=>name(plan,m.id)+": rise "+m.riseStart.toFixed(2)+"–"+m.riseEnd.toFixed(2)+" s; walk to the sofa "+m.walkStart.toFixed(2)+"–"+m.walkEnd.toFixed(2)+" s; "+(m.interrupt?"turn to the couch, lower partway "+m.sitStart.toFixed(2)+"–"+m.interrupt.lowerEnd.toFixed(2)+" s; hesitate without touching the seat until "+m.interrupt.holdEnd.toFixed(2)+" s; stand back up by "+m.interrupt.riseEnd.toFixed(2)+" s.":"turn and sit "+m.walkEnd.toFixed(2)+"–"+m.sitEnd.toFixed(2)+" s. Remain seated afterward.")).join("\n") : "",
      plan.blockingSequence?.observer ? "FOLLOWING BLOCKING · SCENE TIME\n"+name(plan,plan.blockingSequence.observer.id)+" follows on a separate clear path "+plan.blockingSequence.observer.begin.toFixed(2)+"–"+plan.blockingSequence.observer.finish.toFixed(2)+" s, then watches Copper without moving at the camera cut." : "",
      plan.dynamicPerformance?.cues?.length ? "FULL-BODY BLOCKING · SCENE TIME\n"+plan.dynamicPerformance.cues.map(c=>name(plan,c.id)+": "+c.label+" at "+c.start.toFixed(2)+"–"+c.end.toFixed(2)+" s.").join("\n") : "",
      plan.compiledMoves?.length ? "MOVEMENT PRESETS · SCENE TIME\n"+plan.compiledMoves.map(c=>name(plan,c.actorId)+": "+(root.motionCastV2PerformanceQueue?.find(c.presetId)?.label??c.presetId)+" "+time(c.startFrame,fps)+"–"+time(c.endFrame,fps)+".").join("\n") : "",
      "DIALOGUE · ABSOLUTE TIMELINE\n" + (plan.dialogue.map(event => line(event, plan)).join("\n") || "None specified.") + "\nDo not infer speaker from framing. The visible character may be listening. Speak quoted dialogue only. Preserve pauses and silence.",
      plan.actors.length ? "ACTOR PERFORMANCE · ABSOLUTE TIMELINE\n" + (cues.join("\n") || "No explicit action cues.") + "\nStage each actor independently. Preserve each character’s anatomy and design." : "",
      plan.warnings?.length ? "PLAN LIMITATIONS · NOT PRODUCTION DIRECTIONS\n" + plan.warnings.join("\n") : ""
    ].filter(Boolean).join("\n\n");
  }
  function handoff(plan) {
    return [
      "You are my cinematic prompt editor. Turn the MotionCast V2 scene plan below into a concise, production-ready prompt for my video generator. Return the prompt first. If useful, put optional staging, expression or sound ideas in a clearly separate section. Do not present suggestions as planned, recorded or already rendered.",
      "Preserve the actual frame ranges, cut boundaries, camera framing/motion/FOV, aspect ratio, requested output dimensions, shot locations, environment, props, named fabricated assets, asset intent, cast IDs/designs, requested appearance and style, wardrobe, reference roles, and exact dialogue wording, speaker attribution, timing and silence. Never assign a line to the actor in frame unless the speaker ID agrees. Do not add new shots, movement, dialogue or expressions to the source plan. Preserve any warning or unscheduled line as a review issue; do not invent a timestamp or cut dialogue to fit.",
      "Default to a complete renderer-agnostic prompt. Split at whole shot boundaries.",
      "SOURCE SCENE PLAN\n" + prompt(plan)
    ].join("\n\n");
  }
  root.motionCastV2Export = {prompt, handoff};
})(window);
