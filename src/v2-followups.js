/* Bounded scene edits. Original camera, cast, and editorial timing stay intact. */
(function(root) {
  "use strict";
  const maxLength=1200;
  const modes=[
    ["dark","Night mode", /^(?:dark mode|dark room|night mode|nighttime|at night|dim mode|low[ -]key lighting|dim the (?:room|scene|lights)|darken (?:it|the room|the scene))$/i],
    ["daylight","Bright daylight", /^(?:light mode|bright mode|bright (?:daylight|lighting)|daylight mode|brighten (?:it|the room|the scene))$/i],
    ["moonlit","Moonlight", /^(?:moonlit(?: (?:mode|room|scene|lighting))?|moonlight(?: mode)?)$/i],
    ["candlelit","Candlelight", /^(?:candlelit(?: (?:mode|room|scene|lighting))?|candlelight(?: mode)?)$/i],
    ["warm","Warm lighting", /^(?:warm(?:er)? (?:mode|lighting)|amber lighting)$/i]
  ];
  const commands="add|place|put|build|create|make|set|switch|use|turn|dim|darken|brighten|remove|replace|move|rotate|delete|change|simulate|animate";
  const split=new RegExp("(?<!\\d)\\.(?!\\d)|[!?;\\n]+|(?:, ?|\\s+)(?:and|then)\\s+(?=(?:"+commands+")\\b|(?:dark|light|bright|night) mode\\b|(?:the )?sun\\b)","gi");
  const propHead=/^(?:add|place|put|build|create)\s+(.+)$/i;
  const count=/^(?:(?:a|an|one|two|three|four|five|six|[1-6])\s+)?(?:(?:small|medium|large|tiny|giant|matching|retro|new|custom|original)\s+){0,4}/i;
  const catalog=/^(?:oak (?:lounge )?chairs?|lounge chairs?|(?:modular )?sofas?|couches?|(?:side|coffee) tables?|planters?|potted (?:trees?|plants?)|floor lamps?|softbox lamps?|(?:studio )?control desks?|neon coffee signs?|(?:traffic|road) cones?|(?:street )?bollards?|(?:touring )?equipment cases?|(?:field |PA )?loudspeakers?|PA speakers?|(?:studio |double )?beds?)\b/i;
  const color=/^(?:white|black|red|orange|amber|yellow|gold|silver|gray|grey|charcoal|navy|blue|teal|cyan|mint|green|purple|violet|magenta|pink|brown|copper|brass|#[\da-f]{6})\s+/i;
  const procedural=/^(?:arch(?:es|way(?:s)?)?|portals?|gateways?|obelisks?|podiums?|podia|pedestals?|crates?|signs?|signposts?|billboards?|consoles?|beacons?|towers?|pillars?|columns?|box(?:es)?|cubes?|blocks?|cylinders?|rings?)\b/i;
  const foreign=/\b(?:github|gitlab|npm|cdn|external URL|download|install|execute|clone|script|plugin|photoreal(?:istic)?|textured|rigged|cloth|wind|simulate)\b|(?:https?|file|data|blob):/i;
  const normalize=text=>text.replace(/^\s*please[ ,]+/i,"").replace(/[,\s]+please\s*$/i,"").trim();
  function staticMode(text){
    const requested=text
      .replace(/^(?:switch(?: the scene| the room)? to|set (?:the scene|the room|(?:the )?lighting) to|use|turn on|go)\s+/i,"")
      .replace(/^make (?:it|the scene|the room)\s+(?:a\s+)?/i,"")
      .replace(/^the (?:scene|room) should be\s+/i,"").trim();
    const match=modes.find(([, , re])=>re.test(requested));
    if(match)return {id:match[0],label:match[1]};
    if(/^(?:dark|darker|dim|night)$/i.test(requested))return {id:"dark",label:"Night mode"};
    if(/^(?:bright|brighter|daylight)$/i.test(requested))return {id:"daylight",label:"Bright daylight"};
    if(/^(?:dim warm lighting|low-key warm lighting)$/i.test(requested))return {id:"dark-warm",label:"Dim warm lighting"};
    return null;
  }
  function apply(plan,request){
    const reject=reason=>({ok:false,reason,notes:[reason]});
    if(!plan||typeof plan!=="object"||!Number.isFinite(plan.frames)||!Number.isFinite(plan.fps)||plan.frames<=0||plan.fps<=0||!Array.isArray(plan.shots)||!Array.isArray(plan.actors))return reject("Generate a scene before applying a follow-up.");
    if(typeof request!=="string"||!request.trim())return reject("Enter a lighting change or a supported prop to add.");
    if(request.length>maxLength)return reject("Keep the follow-up under 1,200 characters.");
    if(foreign.test(request))return reject("This follow-up only uses built-in scene lighting and local props. It can’t fetch code, generate textured models, or apply physics from a new source.");
    const intents=[],notes=[],props=[];
    let next={...plan};
    for(const raw of request.split(split)){
      const text=normalize(raw.trim().replace(/^[,.]+|[,.]+$/g,""));
      if(!text)continue;
      const lighting=staticMode(text);
      if(lighting){
        next.lightingDirection=lighting;
        delete next.sunTrack;
        intents.push({kind:"lighting",id:lighting.id});
        notes.push("Set the whole scene to "+lighting.label.toLowerCase()+".");
        continue;
      }
      if(/^(?:the\s+)?sun(?:light|beams?)?\s+|^(?:sunrise|sunset)\s+time[ -]?lapse\b|^(?:moving|animated|dynamic)\s+sun(?:light)?\b/i.test(text)){
        const sun=root.motionCastV2SunTrack?.parse(text,plan.frames/plan.fps);
        if(sun){
          next.sunTrack=sun;
          intents.push({kind:"sun",mode:sun.mode});
          notes.push("Requested "+sun.label.toLowerCase()+" across the existing timeline.");
          continue;
        }
      }
      const prop=propHead.exec(text)?.[1]?.replace(count,"");
      const family=prop&&(catalog.test(prop)?"catalog":procedural.test(prop.replace(color,""))?"procedural":null);
      // Avoid interpreting a supported noun as permission to silently ignore
      // a second object or an unrelated effect packed into its clause.
      const bareProp=prop?.replace(/["“][^"”\n]{0,300}["”]/g," ");
      if(family&&!/\b(?:and|or|plus|while|but|with)\s+(?:an?\s+|the\s+)?(?:[\w-]+\s+){0,4}(?:animat\w*|camera|actors?|sounds?|audio|dialogue|fall(?:s|ing)?|drop(?:s|ping)?)\b|\b(?:and|or|plus)\b|\bdrop\b/i.test(bareProp)){
        const direction=family==="procedural"?text.replace(/^put\b/i,"Add"):text;
        props.push({text:direction,family});
        intents.push({kind:"prop",family,text:direction});
        notes.push("Requested a local "+(family==="catalog"?"catalog":"procedural")+" prop: "+text.replace(/^(?:add|place|put|build|create)\s+/i,"")+".");
        continue;
      }
      return reject("This edit is not supported: “"+text.slice(0,120)+"”. Try dark mode, bright daylight, candlelight, or adding a supported prop. The current scene was not changed.");
    }
    if(!intents.length)return reject("Enter a lighting change or a supported prop to add.");
    if(props.length){
      next.followupProps=[...(Array.isArray(plan.followupProps)?plan.followupProps:[]),...props];
      if(next.followupProps.length>12)return reject("This scene already has the maximum of 12 follow-up prop requests.");
    }
    return {ok:true,plan:next,intents,notes,...(props.length?{propDirection:props.map(prop=>prop.text).join(". ")+".",propAdditions:props}:{})};
  }
  root.motionCastV2Followups=Object.freeze({apply});
  if(typeof module==="object"&&module.exports)module.exports=root.motionCastV2Followups;
})(typeof window==="object"?window:globalThis);
