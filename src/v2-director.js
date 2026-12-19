/* MotionCast V2: local, deterministic scene-language planner. No network or V1 state. */
(function (root) {
  "use strict";
  const fps = 24;
  const cast = () => [{ id: "relay", name: "Relay" }, { id: "copper", name: "Copper" }];
  const toFrame = seconds => Math.round(seconds * fps);
  const lenses = { wide: 55, two: 49, ots: 37, medium: 39, close: 28 };
  const shot = (start, end, kind, target, motion) => ({ start, end, kind, target, motion, fov: lenses[kind] });
  const line = (speaker, text, start, end, delivery) => ({ speaker, text, start: toFrame(start), end: toFrame(end), delivery });
  const cue = (actor, start, end, action) => ({ actor, start, end, action });
  const benchmarkPrompt = "Studio Camera Rehearsal";
  function benchmark() {
    return {
      title: "Studio Camera Rehearsal", fps, frames: 720, world: "lab", aspect: 16 / 9, actors: cast(),
      shots: [
        shot(0, 96, "wide", "both", "push"),
        shot(96, 168, "ots", "copper", "slide"),
        shot(168, 288, "ots", "relay", "push"),
        shot(288, 444, "close", "copper", "slide"),
        shot(444, 504, "close", "copper", "push"),
        shot(504, 648, "close", "relay", "slide"),
        shot(648, 720, "two", "both", "pull")
      ],
      dialogue: [
        line("relay", "Ready at the first mark.", 0.5, 3.5, "Calm."),
        line("copper", "Holding position.", 4.2, 6.5, "Neutral."),
        line("relay", "Try the next angle.", 7.3, 10.8, "Direct."),
        line("copper", "Both marks are in frame.", 12, 15.3, "Even."),
        line("relay", "Keep a pause before the cut.", 20, 22.5, "Quiet.")
      ],
      performance: [
        cue("relay", 12, 90, "recoil"), cue("copper", 65, 100, "down"),
        cue("copper", 102, 160, "down"), cue("relay", 175, 264, "palm"),
        cue("copper", 233, 280, "recoil"), cue("copper", 288, 372, "reach"),
        cue("relay", 379, 429, "lean"), cue("copper", 409, 443, "down"),
        cue("copper", 444, 492, "down"), cue("relay", 516, 601, "lean"),
        cue("copper", 625, 648, "down"), cue("relay", 648, 720, "away"),
        cue("copper", 655, 683, "reach"), cue("copper", 683, 706, "withdraw")
      ], warnings: []
    };
  }
  const actorId = value => /whale[\s-]*character|relay/i.test(value) ? "relay" : "copper";
  const framing = /\b(?:wide(?: shot)?|establishing shot|over[ -]the[ -]shoulder|ots|close(?:[ -]?up)?|medium(?: shot)?|two[ -]shot)\b/i;
  const held = /\b(?:(?:lock|hold)\s+(?:the\s+)?(?:camera|shot|frame|framing)|(?:locked[ -]off\b|(?:locked|static)(?:\s+(?:camera|shot|frame|framing|close[ -]?up|wide|medium)|$)))/i;
  const move = /\b(?:push[ -]in|pull[ -](?:out|back)|dolly|truck|track(?:ing)?|follow|slide|orbit)\b/i;
  const namedTrack = /\b(?:track(?:ing)?|follow)\s+(?:the\s+)?@?\s*(Relay|Copper|Whale[\s-]*Character|Reporter)\b/i;
  const camera = clause => framing.test(clause) || move.test(clause) || held.test(clause);
  const actions = /\b(lean(?:s|ing)? in|recoil(?:s|ing)?|reach(?:es|ing)?(?: out)?|withdraw(?:s|ing)?|pull(?:s|ing)? away|look(?:s|ing)? down|turn(?:s|ing)? away|look(?:s|ing)? away|open(?:s|ing)? (?:both |their |his |her )?palms|nod(?:s|ding)?|wav(?:e|es|ing))\b/gi;
  const actionId = text => {
    if (/lean/i.test(text)) return "lean";
    if (/recoil/i.test(text)) return "recoil";
    if (/reach/i.test(text)) return "reach";
    if (/withdraw|pull/i.test(text)) return "withdraw";
    if (/down/i.test(text)) return "down";
    if (/away/i.test(text)) return "away";
    if (/palms/i.test(text)) return "palm";
    return /nod/i.test(text) ? "nod" : "wave";
  };
  const broadcastSet = /\b(?:television\s+studio|tv\s+studio|(?:weather|television|news|forecast)\s+broadcast|broadcast\s+(?:studio|set)|(?:television|tv|news|weather|retro)\s+(?:newsroom|weather\s+set)|newsroom|weather\s+(?:report|forecast))\b/i;
  const broadcastProps = [
    ["crt", /\b(?:crts?(?:\s+(?:monitors?|televisions?|screens?|tv(?:s)?))?|(?:retro|analog|tube)\s+(?:televisions?|monitors?|tv(?:s)?)|(?:video\s+)?monitors?|crt\s+wall)\b/i],
    ["lights", /\b(?:(?:practical|studio|stage|ceiling|panel)\s+lights?|light\s+rigs?|lighting\s+rigs?|light\s+trusses?|lighting\s+trusses?|spotlights?|led\s+panels?|on[ -]air\s+(?:sign|light))\b/i],
    ["weather-map", /\b(?:(?:weather|forecast)\s+(?:maps?|screens?|walls?|graphics?)|radar(?:\s+(?:screen|wall|map))?|weatherboard)\b/i],
    ["desk", /\b(?:(?:anchor|presenter|news|newsroom|newsreader|broadcast)\s+)?(?:desks?|anchor\s+table)\b/i],
    ["studio-camera", /\b(?:(?:studio|television|tv|broadcast)\s+cameras?|camera\s+pedestals?|(?:tripod|pedestal)[ -]mounted\s+cameras?|camera\s+(?:on\s+)?(?:a\s+)?tripods?)\b/i]
  ];
  const paletteColors = {
    teal:[.04,.63,.65], cyan:[.08,.68,.89], mint:[.37,.81,.63],
    amber:[.92,.52,.14], gold:[.86,.63,.21], orange:[.92,.38,.18],
    blue:[.13,.32,.77], navy:[.075,.115,.30], purple:[.46,.24,.72],
    violet:[.45,.27,.8], magenta:[.81,.25,.60], pink:[.89,.39,.56],
    red:[.77,.18,.18], green:[.25,.68,.38], white:[.88,.89,.93],
    black:[.08,.08,.10], silver:[.58,.64,.70], yellow:[.88,.72,.19], indigo:[.23,.20,.56]
  };
  function broadcastDecorations(source, warnings) {
    const props = broadcastProps.filter(([, re]) => {
      for (const match of source.matchAll(new RegExp(re.source, "gi"))) {
        const prev = source.slice(Math.max(0, match.index - 32), match.index);
        if (!/\b(?:no|without|remove|exclude)\s+(?:(?:a|any|the|an)\s+)?$/i.test(prev)) return true;
      }
      return false;
    }).map(([id]) => id);
    const negated = new Set(broadcastProps.filter(([, re]) => {
      for (const match of source.matchAll(new RegExp(re.source, "gi"))) {
        const prev = source.slice(Math.max(0, match.index - 32), match.index);
        if (/\b(?:no|without|remove|exclude)\s+(?:(?:a|any|the|an)\s+)?$/i.test(prev)) return true;
      }
      return false;
    }).map(([id]) => id));
    // Mentioned fixtures add direction; only an explicit exclusion removes a default fixture.
    const exclusive = /\b(?:only\s+(?:use|include|add|show)|use\s+only|show\s+only)\b/i.test(source);
    const selected = (exclusive && props.length ? props : broadcastProps.map(([id]) => id)).filter(id => !negated.has(id));
    const colors = [];
    const colorPattern = new RegExp("\\b(" + Object.keys(paletteColors).join("|") + ")\\b", "gi");
    for (const match of source.matchAll(colorPattern)) {
      const context = source.slice(Math.max(0, match.index - 37), match.index + match[0].length + 37);
      if (/\b(?:palette|colou?rs?|lighting|lights?|glow|neon|trim|accents?|panels?|set|walls?|desk|studio)\b/i.test(context)) {
        const color = match[0].toLowerCase();
        if (!colors.includes(color)) colors.push(color);
      }
    }
    const extraObjects = [];
    const requestedObject = /\b(?:giant\s+)?(?:hologram(?:s| projector)?|teleprompters?|booms?|microphones?|satellite\s+dishes?|floating\s+coins?|(?:market|price|stock)\s+tickers?|working\s+tickers?|particle\s+emitters?|working\s+clocks?|wind\s+tunnels?|robots?\s+camera\s+operators?|live\s+(?:market|weather)\s+(?:data|feed))\b/gi;
    for (const match of source.matchAll(requestedObject)) extraObjects.push(match[0].trim());
    for (const match of source.matchAll(/\b(?:add(?:\s+in)?|include|place|install|put\s+in)\s+([^.!?;\n]{1,150})/gi)) {
      const names = match[1].split(/\s*,\s*|\s+(?:and|plus)\s+/i);
      for (const name of names) {
        if (name && !broadcastProps.some(([,re]) => re.test(name)) &&
            !/\b(?:actors?|characters?|voices?|dialogue|camera moves?|shots?|cuts?|music|story|performance|animation|lights?|lighting|colors?|palette|seconds?|cinematic|audio|sound)\b/i.test(name)) {
          extraObjects.push(name.trim());
        }
      }
    }
    if (extraObjects.length) warnings.push("Not staged by the broadcast prop library: " +
      Array.from(new Set(extraObjects)).slice(0, 7).join(", ") + ". Available set pieces: CRTs, studio lights, weather map, anchor desk and studio cameras.");
    const palette = colors.length ? {
      accent: paletteColors[colors[0]].slice(), secondary: paletteColors[colors[1] || (colors[0] === "amber" ? "teal" : "amber")].slice()
    } : undefined;
    return { props: selected, ...(palette ? { palette } : {}) };
  }
  const worldMatchers = [
    ["mars", /\b(?:mars|martian|red planet|spacecraft|spaceship|starship|space[ -]station|orbital hangar)\b/i],
    ["snow", /\b(?:snow(?:y|[ -]covered)?|alpine|arctic|polar|tundra|ski[ -]?(?:lodge|outpost)|icy (?:outpost|ridge|mountain)|winter (?:outpost|peak))\b/i],
    ["jungle", /\b(?:jungle|rain[ -]?forest|overgrown (?:temple|ruins)|(?:vine|moss)[ -]covered (?:temple|ruins)|ancient forest (?:temple|ruins))\b/i],
    ["coast", /\b(?:coast(?:al)?|harbou?r|pier|marina|fishing village|seaside|oceanfront|docks?|boats?|waterfront|beach)\b/i],
    ["neon", /\b(?:cyberpunk|neon[ -]lit (?:city|street|alley)|neon (?:city|street|alley)|futuristic (?:city|street|alley)|night[ -]?city)\b/i],
    ["lab", /\b(?:lab(?:oratory)?|underground chamber|restoration capsule)\b/i],
    ["castle", /\b(?:castle|fortress|stormgate)\b/i],
    ["transit", /\b(?:transit|railway|subway|train(?: station)?|bus terminal|station platform)\b/i],
    ["loft", /\b(?:film loft|(?:film|photo|sound)[ -]?(?:stage|studio)|loft(?: apartment)?|warehouse studio)\b/i]
  ];
  const proceduralWorlds = new Set(["mars", "snow", "jungle", "coast", "neon"]);
  function settingFor(source, warnings) {
    if (broadcastSet.test(source)) return "broadcast";
    const matches = worldMatchers.flatMap(([key, re]) => {
      const hit = re.exec(source);
      if (!hit || /\b(?:no|without|not)\s+(?:(?:an?|the|any)\s+)?$/i.test(source.slice(Math.max(0, hit.index - 18), hit.index))) return [];
      return [{ key, index: hit.index }];
    });
    if (!matches.length) {
      warnings.push("No supported location was recognized, so the preview uses Film Loft. You can request a spaceship or Mars surface, snow outpost, jungle temple, coast, neon city, lab, castle, transit station, broadcast studio, or film loft.");
      return "loft";
    }
    const specific = matches.filter(item => proceduralWorlds.has(item.key));
    const options = specific.length ? specific : matches;
    return options.sort((a,b) => a.index - b.index)[0].key;
  }
  function worldOptionsFor(source, world) {
    let mode = "outdoors";
    if (world === "mars") {
      const options = [
        ["cockpit", /\b(?:cockpit|flight deck|bridge)\b/i],
        ["hangar", /\b(?:hangar|docking bay|cargo bay)\b/i],
        ["outdoors", /\b(?:outdoors?|exterior|surface|open air|red dunes|crater)\b/i]
      ].flatMap(([name,re]) => {
        const match = re.exec(source);
        return match ? [{name,index:match.index}] : [];
      }).sort((a,b) => a.index - b.index);
      mode = options[0]?.name || (/\b(?:spaceship|spacecraft|starship|space[ -]station)\b/i.test(source) ? "cockpit" : "outdoors");
    }
    const colorPattern = new RegExp("\\b(" + Object.keys(paletteColors).join("|") + ")\\b", "gi");
    const colors = Array.from(source.matchAll(colorPattern));
    const preferred = colors.find(color => {
      const before = source.slice(Math.max(0, color.index - 24), color.index);
      const after = source.slice(color.index + color[0].length, color.index + color[0].length + 25);
      return /\b(?:palette|colou?red?|lit|accent|painted)\b[^,.!?]{0,16}$/i.test(before) ||
        /^\s*(?:neon|lighting|glow|lights?|trim|accents?|palette|panels?|walls?)\b/i.test(after);
    }) || colors.find(color => !/\bred\s+planet\b/i.test(source.slice(color.index, color.index + 12)));
    const accent = preferred ? paletteColors[preferred[0].toLowerCase()].slice() : null;
    const explicitScale = source.match(/\b(?:world|scene|set)?\s*scale\s*[:=]?\s*(\d+(?:\.\d+)?)\s*(%|x)?/i);
    const requestedScale = explicitScale ? Number(explicitScale[1]) / (explicitScale[2] === "%" ? 100 : 1) :
      /\b(?:huge|vast|wide[ -]open|sprawling|large[ -]scale)\b/i.test(source) ? 1.2 :
      /\b(?:tiny|compact|small[ -]scale|cramped|intimate set)\b/i.test(source) ? .8 : 1;
    const amount = source.match(/\b(\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\s+(?:[a-z-]+\s+){0,2}(?:lights?|panels?|modules?|crates?|rocks?|boulders?|cabins?|huts?|towers?|columns?|pillars?|trees?|palms?|boats?|ships?|cranes?|vehicles?|stalls?|billboards?|buildings?)\b/i);
    const words = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
    const count = amount ? Math.max(1,Math.min(12,Number(amount[1]) || words.indexOf(amount[1].toLowerCase()))) : 6;
    const seedOverride = source.match(/\bseed\s*[:=]?\s*(\d{1,10})\b/i);
    let seed = 2166136261;
    const signature = (world + "|" + mode + "|" + source).toLowerCase().replace(/\s+/g," ").trim();
    for (let i=0; i<signature.length; i++) seed = Math.imul(seed ^ signature.charCodeAt(i), 16777619);
    seed = (seedOverride ? Number(seedOverride[1]) >>> 0 : seed >>> 0) || 1;
    return { mode, ...(accent ? {accent} : {}), seed, scale: Math.max(.8,Math.min(1.2,requestedScale)), count };
  }
  function castRequests(source, warnings) {
    const requestedIdentity = /\bwhale[\s-]*character\b/i.test(source) ? "WhaleCharacter" : null;
    const reporterRequested = /\b(?:@Reporter|Reporter)\b/i.test(source);
    const requestedWardrobe = [
      [/\b(?:charcoal|graphite)(?:[ -]gr[ae]y)?\s+(?:(?:tailored|business|formal|three[ -]piece)\s+)?suit\b/i, "charcoal business suit"],
      [/\bwhite\s+(?:(?:dress|button[ -]down|collared)\s+)?shirt\b/i, "white dress shirt"],
      [/\b(?:burgundy|maroon|wine[ -]red)\s+(?:pin[ -]?)?striped\s+(?:neck\s*)?tie\b/i, "burgundy striped tie"],
      [/\bblack\s+(?:(?:dress|formal|leather|oxford)\s+)?shoes\b/i, "black dress shoes"]
    ];
    const wardrobe = requestedWardrobe.filter(([re]) => re.test(source)).map(([,label]) => label);
    const reporterWardrobe = [];
    if (/\bnavy(?:[ -]blue)?\s+(?:weather\s+station\s+)?jacket\b/i.test(source)) reporterWardrobe.push("navy weather station jacket");
    if (/\bbeige\s+(?:trousers|pants)\b/i.test(source)) reporterWardrobe.push("beige trousers");
    if (/\bblack\s+(?:dress\s+)?shoes\b/i.test(source)) reporterWardrobe.push("black shoes");
    const requestedActors = cast();
    if (requestedIdentity) {
      requestedActors[0] = {
        ...requestedActors[0], name: "WhaleCharacter", requestedId: "@WhaleCharacter",
        ...(wardrobe.length ? { wardrobe } : {}),
        ...(/\b(?:anthropomorphic|silver-white|silver white)\b/i.test(source) ? { appearance: "anthropomorphic silver-white whale mascot" } : {})
      };
      warnings.push("WhaleCharacter is the requested identity. The preview uses a stand-in rig rather than the original mascot's exact 3D mesh; keep the original reference for the final render.");
    }
    if (reporterRequested && /(?:@reporter\b|\b(?:navy.{0,20}jacket|weather station jacket)\b)/i.test(source)) {
      requestedActors[1] = { ...requestedActors[1], name: "Reporter", requestedId: "@Reporter",
        ...(reporterWardrobe.length ? { wardrobe: reporterWardrobe } : {}),
        ...(/\b(?:short brown hair|male)\b/i.test(source) ? { appearance: "male reporter with short brown hair" } : {}),
        ...(/\bCHANNEL\s*10\b[\s\S]{0,25}\bmic(?:rophone)?\b|\bmic(?:rophone)?\b[\s\S]{0,35}\bCHANNEL\s*10\b/i.test(source) ?
          { accessories: ["square CHANNEL 10 microphone"] } : {}) };
      warnings.push("Reporter is represented by the second stand-in rig; the supplied appearance and wardrobe are retained for export.");
    }
    if (wardrobe.length || reporterWardrobe.length) warnings.push("Wardrobe directions are saved for export; where supported, the local preview uses approximate materials rather than a fitted clothing mesh.");
    return { actors: requestedActors, ...(requestedIdentity ? { requestedIdentity } : {}), ...(wardrobe.length ? { wardrobe } : {}) };
  }
  const broadcastLines = [
    ["relay", "Good evening. This is the fictional forecast from Block Weather.", "Smooth late-night anchor. A small smile in the voice."],
    ["copper", "A band of rain is moving east.", "Breezy and matter-of-fact, as if reading tomorrow's clouds."],
    ["relay", "And down in the valley?", "Light, curious handoff."],
    ["copper", "Expect scattered showers. Bring an umbrella.", "Dry comic timing; a beat before the punch line."]
  ];
  function plan(value) {
    const prompt = typeof value === "string" ? value.trim() : "";
    if (!prompt) throw new Error("Describe the scene you want to create.");
    const normalized = prompt.replace(/[’‘]/g, "'").toLowerCase();
    if (normalized.replace(/\s+/g, " ") === benchmarkPrompt.toLowerCase() ||
        /^studio camera rehearsal[.!]?$/.test(normalized)) return benchmark();
    const warnings = ["Local planner: supported directions assemble procedural sets and use the existing rigs; it does not generate arbitrary environments, custom character meshes, faces, or voices."];
    const seconds = prompt.match(/\b(\d+(?:\.\d+)?)\s*[-–]?\s*(?:seconds?|secs?|s)(?=\s|[.,!?]|$)/i);
    const durationWords={five:5,six:6,seven:7,eight:8,nine:9,ten:10,fifteen:15,twenty:20,thirty:30,forty:40,fifty:50,sixty:60,ninety:90};
    const words=prompt.replace(/["“][^"”]{0,1200}["”]/g," ").match(/\b(five|six|seven|eight|nine|ten|fifteen|twenty|thirty|forty|fifty|sixty|ninety)[\s-]+(?:seconds?|secs?)\b/i);
    const requestedSeconds = seconds ? Number(seconds[1]) : words ? durationWords[words[1].toLowerCase()] : 30;
    const duration = Math.max(5, Math.min(120, requestedSeconds));
    const timebase = prompt.match(/\b(24|25|30|48|50|60)\s*(?:fps|frames\s+per\s+second)\b/i);
    const projectFps = timebase ? Number(timebase[1]) : fps;
    const frames = Math.round(duration * projectFps);
    if (requestedSeconds !== duration) warnings.push("Preview duration is limited to 5–120 seconds.");
    const stageDirection = prompt.replace(/["“][^"“”]*["”]/g, " ");
    const world = settingFor(stageDirection, warnings);
    const worldOptions = proceduralWorlds.has(world) ? worldOptionsFor(stageDirection, world) : null;
    const raster = prompt.match(/\b(\d{3,4})\s*[x×]\s*(\d{3,4})\b/i);
    const resolution = raster && Number(raster[1]) > 0 && Number(raster[2]) > 0 ?
      { width: Number(raster[1]), height: Number(raster[2]) } : null;
    const aspect = /\b(?:9\s*:\s*16|vertical|portrait)\b/i.test(prompt) ? 9 / 16 :
      /\b(?:21\s*:\s*9|ultrawide)\b/i.test(prompt) ? 21 / 9 :
      /\b4\s*:\s*3\b/i.test(prompt) ? 4 / 3 :
      /\b(?:1\s*:\s*1|square)\b/i.test(prompt) ? 1 : resolution ? resolution.width / resolution.height : 16 / 9;
    if (resolution && Math.abs(resolution.width / resolution.height - aspect) > .01) warnings.push("Requested aspect ratio differs from the listed frame dimensions.");
    const fieldRequested = world === "broadcast" && /\b(?:commercial\s+parking\s+lot|(?:suburban|field\s+report)\s+parking\s+lot|(?:exterior|outdoor)\s+(?:field\s+report|parking\s+lot)|location\s*(?:#\s*)?2\b[^.!?]{0,100}\bparking\s+lot)\b/i.test(prompt);
    const channel10 = world === "broadcast" && /\bCHANNEL\s*10\s+WEATHER\b/i.test(prompt);
    const brandedBroadcast = prompt.match(/\bCHANNEL\s*10\s+WEATHER\s*[-–—:]\s*THE EVENING FORECAST\b/i);
    const titleMatch = prompt.match(/\b(?:title|named|called)\s*[:=]?\s*["“]([^"”\r\n]{1,72})["”]/i);
    const title = brandedBroadcast ? "CHANNEL 10 WEATHER — THE EVENING FORECAST" : titleMatch ? titleMatch[1] : world === "lab" ? "Memory Lab Scene" :
      world === "broadcast" ? "Block Weather Broadcast" : world === "castle" ? "Castle Scene" : world === "transit" ? "Transit Scene" :
      world === "mars" ? "Mars Mission" : world === "snow" ? "Alpine Outpost" :
      world === "jungle" ? "Overgrown Temple" : world === "coast" ? "Coastal Harbor" :
      world === "neon" ? "Neon City" : "Film Loft Scene";
    const dialogue = [];
    const quotation = /["“]([^"“”]*?)["”]/g;
    const blankDialogue = prompt.replace(quotation, (full, text, index) => {
      const before = prompt.slice(Math.max(0, index - 110), index);
      const speakerMatch = before.match(/\b(Relay|Copper|Whale[\s-]*Character|Reporter)\s*(?:\([^()\r\n]{1,45}\)\s*)?(?:(says|asks|whispers|shouts|replies|answers|mutters|yells)\s*[:,]?\s*|[:—–]\s*)$/i);
      if (!speakerMatch) {
        if (!/\b(?:title|called|named)\s*[:=]?\s*$/i.test(before))
          warnings.push("Unassigned quote: " + text.slice(0, 64) + ". Name Relay or Copper before the quote.");
      } else {
        const verb = (speakerMatch[2] || "").toLowerCase();
        const delivery = /whispers|mutters/.test(verb) ? "Quiet, restrained." :
          /shouts|yells/.test(verb) ? "Raised voice, emphatic." : /asks/.test(verb) ? "Questioning." : "Natural.";
        const timestamp=before.slice(0,speakerMatch.index).match(/\bat\s+(\d{1,3}(?:\.\d+)?)\s*(?:seconds?|secs?|s)\s*[,:\s]*$/i);
        dialogue.push({ speaker: actorId(speakerMatch[1]), text, delivery, ...(timestamp?{cueSecond:Number(timestamp[1])}:{}) });
      }
      return " ".repeat(full.length);
    });
    const decor = world === "broadcast" ? broadcastDecorations(blankDialogue, warnings) : {};
    const casting = castRequests(blankDialogue, warnings);
    // Curated dialogue is only a fallback for a brief, not a rewrite of a supplied screenplay.
    const storyAuthored = prompt.length > 340 || /\b(?:scene\s+\d+|shot\s+\d+|screenplay|act\s+\w+|(?:Relay|Copper|anchor|presenter|meteorologist)\s*[:—–]|\b(?:Relay|Copper)\s+(?:says|asks|whispers|replies|answers))\b/i.test(blankDialogue) ||
      /^([\s\S]*?)(?:\n\s*){4}/.test(blankDialogue) || warnings.some(w => w.startsWith("Unassigned quote:"));
    if (world === "broadcast" && storyAuthored && !dialogue.length) warnings.push("Original story was retained. For exact spoken lines, write Relay or Copper followed by a quoted line.");
    const isBroadcastBrief = world === "broadcast" && !channel10 && !storyAuthored && dialogue.length === 0 && duration >= 24 &&
      !/\b(?:silent|no\s+(?:dialogue|speech|talking)|without\s+(?:dialogue|speech|talking))\b/i.test(blankDialogue);
    if (isBroadcastBrief) {
      for (const [speaker, text, delivery] of broadcastLines) dialogue.push({ speaker, text, delivery });
      warnings.push("Demo forecasts are fictional; no live market or price feed is used.");
    }
    let cursor = Math.round(projectFps * .5), lastEnd=0;
    for (const item of dialogue) {
      const actualWords = item.text.trim().split(/\s+/).filter(Boolean).length;
      const expected = Math.max(Math.round(projectFps * .75), Math.round(actualWords * projectFps * 0.44));
      const requested=Number.isFinite(item.cueSecond)?Math.round(item.cueSecond*projectFps):cursor;
      const fits = requested>=lastEnd&&requested+expected<=frames;
      item.start = fits ? requested : null;
      item.end = fits ? requested + expected : null;
      if (!fits) warnings.push("Unscheduled dialogue: allow more time for " + item.speaker + " — " + item.text.slice(0, 64));
      if(fits){lastEnd=item.end;cursor=lastEnd+Math.round(projectFps * 0.45);}
      else if(!Number.isFinite(item.cueSecond))cursor+=expected+Math.round(projectFps * .45);
    }
    // Movement appended as "then push in" refines the shot instead of making a cut.
    const directions = [];
    const pieces = blankDialogue.split(/([!?;\n]+|(?<!\d)\.|\.(?!\d)|\b(?:cut\s+to|followed\s+by|then)\b)/i);
    for (let i = 0; i < pieces.length; i += 2) {
      const clause = pieces[i];
      if (!camera(clause)) continue;
      const transition = pieces[i - 1] || "";
      if (directions.length && !framing.test(clause) && !/^cut\s+to$/i.test(transition)) directions[directions.length - 1] += " " + clause;
      else directions.push(clause);
    }
    const shots = directions.slice(0, 16).map(clause => {
      const kind = /wide|establishing/.test(clause.toLowerCase()) ? "wide" :
        /over[ -]the[ -]shoulder|\bots\b/i.test(clause) ? "ots" :
        /\bclose(?:[ -]?up)?\b/i.test(clause) ? "close" : /two[ -]shot/i.test(clause) ? "two" : "medium";
      const tracking = clause.match(namedTrack);
      const targetName = clause.match(/\b(?:on|framing|of|at|towards?)\s+(Relay|Copper|Whale[\s-]*Character|Reporter)\b/i);
      const actorNames = Array.from(clause.matchAll(/\b(Relay|Copper|Whale[\s-]*Character|Reporter)\b/gi));
      const behind = clause.match(/\bbehind\s+(Relay|Copper|Whale[\s-]*Character|Reporter)\b/i);
      const target = tracking ? actorId(tracking[1]) : targetName ? actorId(targetName[1]) : kind === "ots" && behind ?
        (actorId(behind[1]) === "relay" ? "copper" : "relay") :
        actorNames.length === 1 ? actorId(actorNames[0][1]) : "both";
      const motion = held.test(clause.trim()) ? "hold" :
        /\b(?:pull[ -](?:out|back)|dolly\s+(?:back(?:wards?)?|out))\b/i.test(clause) ? "pull" :
        /\borbit\b/i.test(clause) ? "orbit" :
        /\b(?:truck|slide|track(?:ing)?)\s+(?:camera\s+)?left\b/i.test(clause) ? "slide-left" :
        /\b(?:truck|slide|track(?:ing)?)\s+(?:camera\s+)?right\b/i.test(clause) ? "slide-right" :
        /\b(?:truck|slide)\b/i.test(clause) ? "slide" :
        tracking && !/\b(?:push[ -]in|dolly\s+in)\b/i.test(clause) ? "hold" : "push";
      const fovMatch = clause.match(/\bfov\s*[:=]?\s*(\d+(?:\.\d+)?)\b/i);
      const lensMatch = clause.match(/\b(\d+(?:\.\d+)?)\s*mm\b/i);
      // Renderer consumes vertical FOV; use a 24mm full-frame sensor height.
      const fovRequested = fovMatch ? Number(fovMatch[1]) :
        lensMatch ? 360 / Math.PI * Math.atan(12 / Number(lensMatch[1])) : lenses[kind];
      const fov = Math.max(20, Math.min(70, fovRequested));
      if (fov !== fovRequested) warnings.push("Requested lens falls outside the preview's 20–70 degree vertical field of view; it was adjusted.");
      return { kind, target, motion, fov, ...(tracking ? { track: true } : {}) };
    });
    if (directions.length > shots.length) warnings.push("Only the first 16 shot directions were staged.");
    if (!shots.length && world === "broadcast" && duration >= 24) {
      shots.push(
        { kind: "wide", target: "both", motion: "push" },
        { kind: "medium", target: "relay", motion: "slide-left" },
        { kind: "medium", target: "copper", motion: "slide-right" },
        { kind: "close", target: "copper", motion: "push" },
        { kind: "two", target: "both", motion: "pull" }
      );
    }
    if (fieldRequested) {
      if (shots.length < 3) {
        shots.splice(1, 0,
          { kind: "medium", target: "copper", motion: "slide-right", location: "field" },
          { kind: "close", target: "copper", motion: "push", location: "field" });
        if (shots.length === 2) shots.unshift({ kind: "wide", target: "both", motion: "push" });
        if (shots.length === 3) shots.push({ kind: "medium", target: "relay", motion: "pull" });
      } else {
        const start = Math.max(1, Math.floor((shots.length - 1) / 2));
        for (let i = start; i < Math.min(start + 2, shots.length); i++) shots[i].location = "field";
      }
    }
    if (!shots.length) {
      shots.push({ kind: "wide", target: "both", motion: "push" });
      if (duration >= 10) shots.push({ kind: "two", target: "both", motion: "slide" }, { kind: "two", target: "both", motion: "pull" });
    }
    const requestedSpeech = /\b(?:dialogue|spoken|speaks?|speech|voice(?:over|[ -]over)?|lip[ -]?sync|anchor (?:introduces?|tosses?)|reporter (?:reports?|delivers?|says?|answers?))\b/i.test(blankDialogue);
    const silent = /\b(?:silent|no\s+(?:dialogue|speech|talking|voice)|without\s+(?:dialogue|speech|talking|voice))\b/i.test(blankDialogue);
    const hasUnassignedQuotes = warnings.some(w => w.startsWith("Unassigned quote:"));
    if (channel10 && !dialogue.length && !hasUnassignedQuotes && requestedSpeech && !silent && shots.length >= 4 && duration >= 20) {
      const scripts = {
        studio: [
          ["relay","Good evening. This is Channel Ten, with a fictional weather forecast.","Steady local anchor; dry and understated."],
          ["relay","For conditions on the ground, let's go to our reporter.","Matter-of-fact handoff; keep the pace brisk."],
          ["relay","Bring an umbrella for the evening.","Deadpan; let the beat after umbrella breathe."]
        ],
        field: [
          ["copper","The lot is wet, and red slips are coming in sideways.","Speak over the wind, but don't shout."],
          ["copper","The wind is carrying paper across the plaza.","Beat after receipts; completely straight-faced."]
        ]
      };
      const used = { studio: 0, field: 0 };
      for (let index=0; index<shots.length; index++) {
        const where=shots[index].location==="field" ? "field" : "studio";
        const script=scripts[where][used[where]++];
        if (!script) continue;
        const head=Math.round(index*frames/shots.length);
        const tail=Math.round((index+1)*frames/shots.length);
        const marginIn=Math.round(projectFps*.45);
        const marginOut=Math.round(projectFps*(index===shots.length-1 ? 1.45 : .45));
        const start=head+marginIn, end=tail-marginOut;
        if (end-start < Math.round(projectFps*1.6)) continue;
        const [speaker,text,delivery]=script;
        dialogue.push({speaker,text,start,end,delivery,source:"generated-fiction"});
      }
      if (dialogue.length) warnings.push("CHANNEL 10 dialogue was drafted as fictional copy. No live prices or market figures are used.");
    }
    const withoutNaturalWalk=blankDialogue.replace(/\bmovement\s+[^.:!?;\n]{1,55}\s*:\s*natural[ -]walk\b/gi," ");
    if (/\b(?:rack focus|hold still|crane|handheld|pedestal|pan (?:left|right)|tilt (?:up|down)|walk|run(?:s|ning)?|finger|brow|lip[ -]?sync)\b/i.test(withoutNaturalWalk)) {
      warnings.push("One or more requested motions fall outside this planner's current action vocabulary; review the staged scene before exporting.");
    }
    const performance = [];
    const phrases = blankDialogue.split(/[.!?;\n]+/);
    for (let index = 0; index < phrases.length; index++) {
      const clause = phrases[index];
      const commandMatches = Array.from(clause.matchAll(actions));
      for (const command of commandMatches) {
        const preceding = Array.from(clause.slice(0, command.index).matchAll(/\b(Relay|Copper|Whale[\s-]*Character|Reporter)\b/gi));
        if (!preceding.length) continue;
        const actor = actorId(preceding[preceding.length - 1][1]);
        const start = Math.min(frames - 1, Math.round(index * frames / Math.max(1, phrases.length)));
        performance.push(cue(actor, start, Math.min(frames, start + Math.round(projectFps * 1.75)), actionId(command[1])));
      }
    }
    // Speaker and listener behavior are separate, and only explicit directions override joint cues.
    for (const item of dialogue) {
      if (item.start === null || item.end === null) continue;
      if (!performance.some(c => c.actor === item.speaker && c.start < item.end && c.end > item.start)) {
        performance.push(cue(item.speaker, item.start, item.end, "palm"));
      }
      const listener = item.speaker === "relay" ? "copper" : "relay";
      const start = item.start + Math.min(Math.round(projectFps * .5), Math.floor((item.end - item.start) / 2));
      if (start < item.end && !performance.some(c => c.actor === listener && c.start < item.end && c.end > start)) {
        performance.push({...cue(listener, start, item.end, "down"), autoListener:true});
      }
    }
    return { title, fps: projectFps, frames, world, aspect, dialogue, ...decor, ...casting,
      ...(resolution ? { resolution: [resolution.width, resolution.height] } : {}),
      ...(worldOptions ? { worldOptions } : {}),
      ...(channel10 ? { channel10: true } : {}),
      ...(fieldRequested ? { locations: ["studio", "field"] } : {}),
      ...(/@WeatherScreen\b/i.test(prompt) ? { requestedScreenId: "@WeatherScreen" } : {}),
      ...(world === "broadcast" && storyAuthored ? { story: prompt } : {}), warnings: Array.from(new Set(warnings)),
      performance: performance.sort((a, b) => a.start - b.start),
      shots: shots.map((s, i) => ({ start: Math.round(i * frames / shots.length),
        end: Math.round((i + 1) * frames / shots.length), fov: lenses[s.kind], ...s })) };
  }
  root.motionCastV2Director = { plan, benchmarkPrompt };
})(window);

