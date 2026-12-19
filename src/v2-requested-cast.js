/* Keep only performers requested in the V2 scene. Does not modify V1 or the source plan. */
(function (root) {
  "use strict";
  const role = "silver[ -]*whales?|(?:anthropomorphic\\s+)?whales?|astronauts?|cosmonauts?|space\\s+pilots?|reporters?|anchors?|journalists?|humans?|persons?|people|robots?|androids?|aliens?|extraterrestrials?|women|woman|men|man|adults?|girls?|boys?|actors?|characters?";
  const nounAsset = "(?:art|photos?|pictures?|posters?|portraits?|statues?|models?|toys?|images?|logos?|signs?|footage|movies?|films?|references?|paintings?|costumes?|helmets?|suits?|outfits?|ships?|worlds?|planet|landscapes?|city|props?|figures?|drawings?|motif|ornaments?)";
  const excludedAfter = new RegExp("^\\s*[- ]?\\s*"+nounAsset+"\\b","i");
  const nonActorNamed = /^\s*[- ]?\s*(?:metal|trim|panels?|accents?|pipes?|wires?|wiring|statues?|sheets?|lighting|lights?|finish|color|colou?r|device|switch(?:es)?|system|server|module|station|sign|logo|paint|wall|roofs?|fixtures?|equipment|machinery|tone|pot|door)s?\b/i;
  const amount = new RegExp("\\b(?:(one|1|single|lone|solo)|(two|2|both|a pair of))\\s+(?:[\\w-]+\\s+){0,3}(?:"+role+")\\b","gi");
  const standaloneAmount = /\b(?:cast(?: size)?|characters?|actors?)\s*[:=]\s*(one|two|zero|none|empty|[012])\b/i;
  const noActors = /\b(?:no|without|exclude|omit|remove|zero|0)\s+(?:(?:any|visible|on-screen|background|live|3d|humanoid)\s+){0,3}(?:people|persons?|humans?|actors?|characters?|cast|performers?|robots?)\b|\b(?:cast(?: size)?|characters?|actors?)\s*[:=]\s*(?:none|empty|zero|0)\b|\b(?:unoccupied|unpopulated|no cast|nothing but (?:the )?(?:room|set|scenery))\b/i;
  const media = "(?:photos?|photographs?|pictures?|posters?|portraits?|drawings?|paintings?|images?|footage|clips?|videos?|screens?|monitors?|televisions?|tv|graphics?|logos?|signs?|statues?|figurines?|billboards?|projections?)";
  // Make a quote's contents inert; a line's actual speaker outside the quote is still eligible.
  function stageProse(value) {
    const cleaned=String(value||"")
      .replace(/["“][^"”\r\n]*["”]/g,m=>" ".repeat(m.length))
      .replace(/^\s*(?:#{1,6}\s*)?(?:media|references?|screen content|artwork|poster|photo|footage)\s*[:—][^\r\n]*/gim," ");
    return cleaned.split(/([;\r\n!?]+|(?<!\d)\.|\.(?!\d))/).map((clause,i)=>{
      if(i%2)return clause;
      const depiction=new RegExp("\\b(?:"+media+"(?:\\s+(?:on|in)\\s+(?:the\\s+)?[\\w-]+){0,2}\\s+(?:(?:is|are)\\s+)?(?:of|about|with|labels?|labeled|labelled|shows?|showing|displays?|displaying|plays?|playing|depict(?:s|ing)?|features?|featuring|containing|reads?)|(?:on|in)\\s+(?:the\\s+)?(?:"+media+"|background\\s+video)\\s*[,;:]?)\\s+[^,;.!?\\r\\n]*","gi");
      return clause.replace(depiction," ")
        .replace(new RegExp("\\b(?:"+role+"|Relay|Copper)\\b\\s*[- ]?\\s*"+nounAsset+"\\b","gi")," ")
        .replace(new RegExp("\\b(?:(?:an?|the|one|two|both)\\s+)?(?:[\\w-]+\\s+){0,2}(?:"+role+"|Relay|Copper)\\b\\s+(?:on|in)\\s+(?:an?\\s+|the\\s+)?(?:"+media+")\\b","gi")," ");
    }).join("");
  }
  function nominalActors(source) {
    const matches=[];
    for(const m of source.matchAll(new RegExp("\\b(?:"+role+")\\b","gi"))){
      const word=m[0], head=source.slice(Math.max(0,m.index-72),m.index), tail=source.slice(m.index+word.length,m.index+word.length+80);
      if(excludedAfter.test(tail)||/\b(?:no|without|exclude|omit|remove)\s+(?:(?:an?|the|any|another)\s+)?(?:[\w-]+\s+){0,2}$/i.test(head))continue;
      if(/^\s*(?:as|of)\s+(?:an?|the)?\s*(?:action figure|statue|logo|prop|doll|poster)\b/i.test(tail))continue;
      const prefix=/\b(?:an?|the|one|two|[12]|both|single|lone|solo|another|add|with|cast|include|feature|show|use|stars?|and|meets?|faces?|follows?)\s+(?:[\w-]+\s+){0,4}$/i.test(head);
      const action=/^\s*(?:says?|speaks?|asks?|whispers?|explains?|repl(?:y|ies)|enters?|walks?|stands?|stares?|sits?|nods?|waves?|looks?|turns?|holds?|faces?|wears?|moves?|talks?|reports?|presents?|greets?|stops?|confronts?|named|called|in\s+an?\s+[\w-]+\s+(?:suit|uniform))\b/i.test(tail);
      const bare=/^[\s@]*$/.test(head)&&/^\s*[.,!?\n]?\s*$/.test(tail);
      const handle=source[m.index-1]==="@";
      const noun=word.toLowerCase();
      if(!prefix&&!action&&!handle&&!bare&&!/^silver[ -]*whale$/.test(noun))continue;
      if(/^(?:actor|character)s?$/.test(noun)&&!action&&!handle&&
        !/\b(?:an?|one|two|[12]|single|lone|solo|both|cast|add|include|feature|show)\s*$/i.test(head))continue;
      const quantity=/\b(?:two|2|both|a pair of)\s+(?:[\w-]+\s+){0,3}$/i.test(head)?2:
        /\b(?:one|1|single|lone|solo|a|an|another)\s+(?:[\w-]+\s+){0,3}$/i.test(head)?1:
        /(?:s|people|women|men)$/.test(noun)&&!/(?:man|person)$/.test(noun)?2:1;
      matches.push({noun,quantity});
    }
    return matches;
  }
  function namesIn(source) {
    const result=new Set();
    for(const name of source.matchAll(/\b(relay|copper)\b/gi)){
      const before=source.slice(Math.max(0,name.index-33),name.index), after=source.slice(name.index+name[0].length);
      if(nonActorNamed.test(after)||excludedAfter.test(after)||/\b(?:no|without|exclude|omit|remove)\s+(?:(?:an?|the|any)\s+)?$/i.test(before))continue;
      result.add(name[0].toLowerCase());
    }
    return result;
  }
  function apply(plan, originalProse) {
    if(!plan||!Array.isArray(plan.actors))return plan;
    const source=stageProse(originalProse);
    const castNone=noActors.test(source);
    if(!castNone&&(plan.channel10||plan.title==="Studio Camera Rehearsal"))return plan;
    const oldIds=new Set(plan.actors.map(a=>a.id));
    const named=castNone?new Set():namesIn(source);
    const selected=new Set(named);
    const warnedDemo=(plan.warnings||[]).some(s=>s.startsWith("Demo forecasts are fictional"));
    const originalLines=plan.dialogue||[];
    const spoken=warnedDemo?[]:originalLines.filter(event=>event.source!=="generated-fiction");
    const targetCount=standaloneAmount.exec(source)?.[1]?.toLowerCase();
    const numerals=Array.from(source.matchAll(amount)).filter(m=>!excludedAfter.test(source.slice(m.index+m[0].length)));
    const count=castNone?0:/^(?:two|2)$/.test(targetCount||"")||numerals.some(m=>m[2])||
      /\bboth\s+(?:turn|face|talk|speak|sit|stand|look|wave|nod|listen|react)\b/i.test(source)?2:
      /^(?:one|1)$/.test(targetCount||"")||numerals.some(m=>m[1])?1:null;
    const nominal=castNone?[]:nominalActors(source);
    const stub={actors:plan.actors.map(a=>({id:a.id,name:a.id==="relay"?"Relay":a.id==="copper"?"Copper":a.name})),warnings:[]};
    const bareRequest=castNone?stub:root.motionCastV2CastPlan?.apply(stub,source)||stub;
    const styled=bareRequest.actors.filter(a=>a.style);
    if(!castNone){
      // A named custom alias may have been staged by the upstream parser; do not add the untouched partner.
      for(const actor of styled)if(count===null||selected.size<count)selected.add(actor.id);
      for(const actor of plan.actors)if(actor.requestedId&&selected.size<(count??Infinity)){
        const id=String(actor.requestedId).replace(/^@/,"").replace(/[.*+?^\${}()|[\]\\]/g,"\\$&");
        if(new RegExp("\\b"+id+"\\b","i").test(source))selected.add(actor.id);
      }
      // Authored dialogue counts as an explicit cast request, unlike the default demo narration.
      for(const event of spoken)if(oldIds.has(event.speaker)&&(count===null||selected.size<count))selected.add(event.speaker);
      const roles=nominal.map(item=>item.noun.replace(/s$/,""));
      const withNamedRole=/\b(?:relay|copper)\s+(?:(?:is|as)\s+(?:a|an)\s+|,\s*(?:a|an)\s+)|\b(?:actor|character)\s+(?:(?:named|called)\s+)?(?:relay|copper)\b/i.test(source);
      const explicitActorRole=/\b(?:cast member|character|actor)\s*(?:\d+\s*)?[:—–-]\s*[@a-z]/i.test(source);
      const ambiguousRole=roles.every(role=>/^(?:character|actor)$/.test(role));
      const roleMinimum=withNamedRole||explicitActorRole||ambiguousRole&&selected.size ? Math.max(0,...nominal.map(role=>role.quantity)) : Math.max(new Set(roles).size,...nominal.map(role=>role.quantity));
      const wanted=count??Math.max(selected.size,roleMinimum);
      for(const actor of plan.actors)if(selected.size<wanted&&!selected.has(actor.id))selected.add(actor.id);
    }
    let actors=plan.actors.filter(a=>selected.has(a.id)).map(actor=>{
      // A media-only role can be parsed by the upstream styler before this filter.
      // Restore a named original actor if the cleaned directions do not request that role.
      const baseline=stub.actors.find(a=>a.id===actor.id);
      if(named.has(actor.id)&&baseline?.name!==actor.name&&!styled.some(a=>a.id===actor.id&&a.name===actor.name))return {...baseline};
      return actor;
    });
    if(count===1&&actors.length>1)actors=actors.sort((a,b)=>{
      const at=source.toLowerCase();
      const rank=actor=>{const i=at.indexOf(actor.name.toLowerCase());return i<0?Infinity:i;};
      return rank(a)-rank(b);
    }).slice(0,1);
    const kept=new Set(actors.map(a=>a.id)), removed=new Set([...oldIds].filter(id=>!kept.has(id)));
    if(!removed.size&&actors.every((actor,index)=>actor===plan.actors[index]))return plan;
    const dialogue=warnedDemo&&kept.size<2?[]:originalLines.filter(event=>kept.has(event.speaker));
    const performance=(plan.performance||[]).filter(event=>kept.has(event.actor)&&(!warnedDemo||kept.size>1||
      !originalLines.some(line=>line.start<=event.start&&event.end<=line.end)));
    const warnings=(plan.warnings||[]).filter(note=>
      !(warnedDemo&&kept.size<2&&note.startsWith("Demo forecasts are fictional"))&&
      !(!actors.length&&/^(?:Prompted cast uses|WhaleCharacter is the requested identity|Reporter is represented)/.test(note)))
      .map(note=>note.replace("Existing preview actors were retained.","No replacement actor was added automatically."));
    for(const event of spoken)if(!kept.has(event.speaker)){
      const actor=plan.actors.find(a=>a.id===event.speaker)?.name||event.speaker;
      warnings.push("Dialogue was not staged because "+actor+" is not in the requested cast: "+String(event.text||"").slice(0,100));
    }
    const shots=(plan.shots||[]).map(shot=>{
      const badTarget=removed.has(shot.target);
      const trackId=typeof shot.track==="string"?shot.track:shot.trackActor||shot.target;
      if(!badTarget&&!removed.has(trackId))return shot;
      const adjusted={...shot,...(badTarget?{target:"both"}:{})};
      if(removed.has(trackId)){delete adjusted.track;delete adjusted.trackActor;}
      return adjusted;
    });
    return {...plan,actors,dialogue,performance,shots,warnings:[...new Set(warnings)]};
  }
  root.motionCastV2RequestedCast=Object.freeze({apply});
  if(typeof module==="object"&&module.exports)module.exports=root.motionCastV2RequestedCast;
})(typeof window==="object"?window:globalThis);
