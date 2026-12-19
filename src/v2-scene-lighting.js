/* Scene-level lighting moods for MotionCast V2's local renderer. */
(function (root) {
  "use strict";
  const looks = Object.freeze({
    dark: {label:"Night mode",ambient:.12,key:.28,fill:[.49,.64,1],sun:[.55,.72,1],direction:[-.66,.49,.57],sky:[[.008,.014,.037],[.025,.043,.087]],fog:[.028,.045,.092],haze:.19},
    "dark-warm": {label:"Dim warm lighting",ambient:.23,key:.49,fill:[.91,.70,.61],sun:[1,.74,.47],direction:[-.73,.36,.57],sky:[[.037,.024,.029],[.083,.044,.039]],fog:[.106,.069,.063],haze:.22},
    moonlit: {label:"Moonlight",ambient:.24,key:.51,fill:[.58,.74,1],sun:[.67,.81,1],direction:[-.61,.63,.48],sky:[[.019,.038,.083],[.073,.114,.199]],fog:[.099,.148,.222],haze:.28},
    candlelit: {label:"Candlelight",ambient:.22,key:.57,fill:[.90,.64,.52],sun:[1,.68,.37],direction:[-.62,.27,.73],sky:[[.031,.020,.028],[.084,.047,.038]],fog:[.116,.065,.053],haze:.24},
    warm: {label:"Warm lighting",ambient:.56,key:.54,fill:[1,.83,.68],sun:[1,.78,.53],direction:[-.60,.49,.63],sky:[[.35,.25,.25],[.61,.46,.36]],fog:[.54,.37,.30],haze:.20},
    daylight: {label:"Bright daylight",ambient:.79,key:.49,fill:[.91,.96,1],sun:[1,.98,.91],direction:[-.44,.75,.50],sky:[[.45,.65,.84],[.80,.88,.93]],fog:[.74,.81,.87],haze:.19}
  });
  const environment = "room|scene|set|interior|studio|loft|hall(?:way)?|corridor|chamber|space|basement|office|apartment|(?:bed|living|dining|storage)\\s*room|cabin|garage|kitchen|warehouse|hangar|labo?ratory|lab";
  const place = "(?:"+environment+")s?";
  const dark = "(?:dark(?:er)?|dim(?:mer)?|dimly[ -]lit|poorly[ -]lit|low[ -]lit|unlit)";
  const darkPattern = new RegExp("\\b"+dark+"\\s+(?:(?:empty|quiet|small|large|dusty|windowless|abandoned|movie|film|bare|moody)\\s+){0,3}"+place+"\\b|\\b"+place+"\\s+(?:(?:is|are|be|should be|looks?|feels?|stays?|becomes?|that (?:is|should be))\\s+)?(?:(?:very|quite|really|almost|pitch|pretty)\\s+)?"+dark+"\\b|\\b(?:dark|dim|low|subdued|moody)\\s+(?:ambient\\s+)?light(?:ing|s)?\\b|\\b(?:low[ -]key\\s+(?:"+place+"|light(?:ing)?|mood)|low[ -]light)\\b|\\b(?:dim|turn down|lower|switch off|turn off)\\s+(?:(?:all|the|ambient|studio)\\s+){0,3}lights?\\b|\\b(?:make|keep)\\s+(?:it|the lighting|the lights)\\s+(?:(?:very|a little|much|slightly)\\s+)?"+dark+"\\b","gi");
  const patterns = [
    ["dark",darkPattern],
    ["dark",/\b(?:dark mode|night mode|nighttime|night[ -]time lighting|at night|after dark)\b/gi],
    ["moonlit",/\b(?:moon[ -]?lit|moonlight|lit\s+(?:only\s+)?by\s+(?:the\s+)?moon|(?:lit|bathed)\s+(?:only\s+)?by\s+(?:the\s+)?moonlight)\b/gi],
    ["candlelit",/\b(?:candle[ -]?lit|candle[ -]?light|(?:lit|illuminated)\s+(?:only\s+)?(?:by|with|from)\s+(?:(?:a|some|the)\s+)?candles?|by\s+candle[ -]?light)\b/gi],
    ["warm",/\b(?:warm(?:er)?\s+(?:(?:soft|golden|amber|studio|ambient|natural|indoor)\s+){0,2}(?:lights?|lighting|light\s+wash|glow|illumination)|(?:lights?|lighting)\s+(?:is\s+|are\s+|should be\s+)?(?:warm|amber)|(?:warmly|amber)[ -]lit)\b/gi],
    ["daylight",/\b(?:(?:bright|broad|clear|natural|strong|direct)\s+(?:summer\s+)?(?:daylight|sunshine|sunlight)|(?:daylight|sunlight)\s+(?:streams?|pours?|floods?)|sun[ -]?drenched|sun[ -]?lit|(?:in|during)\s+(?:the\s+)?daylight|bright(?:ly)?[ -]lit)\b/gi]
  ];
  function parse(prose) {
    if (typeof prose !== "string") return null;
    // Strip quoted speech and unquoted lines explicitly assigned to a speaker.
    // Apostrophes inside contractions aren't treated as quote boundaries.
    const source = prose.slice(0,48000).replace(/"[^"\n]*"|“[^”]*”|‘[^’]*’|(?<![\p{L}\p{N}_])'(?:[^'\n]|(?<=\p{L})'(?=\p{L}))*'(?![\p{L}\p{N}_])/gu,(part)=>part.replace(/[^\n]/g," "))
      .replace(/^\s*(?:[@\w-]+(?:\s+[@\w-]+){0,3}\s+)?(?:says?|replies|asks?|dialogue)\s*:\s*[^.!?\n]*/gim,(part)=>part.replace(/[^\n]/g," "))
      .replace(/[‐‑‒–—−]/g,"-");
    const found = [];
    for (const [id,re] of patterns) {
      for (const match of source.matchAll(re)) {
        const before = source.slice(Math.max(0,match.index-42),match.index);
        if (/\b(?:no|not|without|avoid|never|no longer|don['’]?t|do not)\s+(?:(?:an?|the|any|very|too|being|make|use|need|really|quite)\s+){0,4}$/i.test(before)) continue;
        found.push({id,index:match.index});
      }
    }
    const exact = source.trim().toLowerCase().replace(/[.!?]+$/,"");
    if(!found.length) {
      if (/^(?:dark|dim|night|dimly[ -]lit|low[ -]key)$/.test(exact)) found.push({id:"dark",index:0});
      if (exact === "warm" || exact === "warmer") found.push({id:"warm",index:0});
      if (exact === "daylight" || exact === "bright") found.push({id:"daylight",index:0});
    }
    if (!found.length) return null;
    found.sort((a,b)=>a.index-b.index);
    const ids = new Set(found.map(match=>match.id));
    const explicit = found.find(match=>match.id === "candlelit" || match.id === "moonlit" || match.id === "daylight");
    const id = explicit?.id ?? (ids.has("dark") ? (ids.has("warm") ? "dark-warm" : "dark") : "warm");
    return {id,label:looks[id].label};
  }
  function apply(doc,direction) {
    const id = typeof direction === "string" ? parse(direction)?.id : direction?.id;
    if (!doc || typeof doc!=="object" || !Object.hasOwn(looks,id)) return doc;
    const look = looks[id];
    // The renderer uses these same directional and fill values for both meshes
    // and cast. Every geometry, transform, and material base color stays intact.
    return {...doc,lighting:{...doc.lighting,ambient:look.ambient,key:look.key,
      ambient_color:look.fill.slice(),sun_color:look.sun.slice(),sun_direction:look.direction.slice(),
      sky_top:look.sky[0].slice(),sky_bottom:look.sky[1].slice(),fog_color:look.fog.slice(),fog_strength:look.haze}};
  }
  root.motionCastV2SceneLighting = Object.freeze({parse,apply});
  if (typeof module === "object" && module.exports) module.exports=root.motionCastV2SceneLighting;
})(typeof window === "object" ? window : globalThis);
