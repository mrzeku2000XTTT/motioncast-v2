/* MotionCast V2 local cast intent compiler. Does not touch frames, speakers, cuts or V1. */
(function(root) {
  "use strict";
  const styles={
    whale:{label:"WhaleCharacter",skin:[.75,.81,.84],primary:[.18,.2,.24],height:1.08},
    human:{label:"Person",skin:[.64,.46,.35],primary:[.17,.29,.48],height:1},
    astronaut:{label:"Astronaut",skin:[.75,.79,.81],primary:[.80,.84,.87],height:1.03},
    robot:{label:"Robot",skin:[.61,.66,.70],primary:[.30,.68,.55],height:1},
    alien:{label:"Alien",skin:[.36,.62,.37],primary:[.31,.35,.46],height:1.07}
  };
  const colors={
    silver:[.73,.79,.83],white:[.88,.9,.92],ivory:[.84,.81,.73],black:[.10,.11,.13],
    charcoal:[.19,.20,.22],graphite:[.20,.22,.25],gray:[.45,.47,.49],grey:[.45,.47,.49],
    navy:[.12,.20,.39],blue:[.21,.40,.70],cobalt:[.18,.35,.67],cyan:[.12,.68,.79],
    teal:[.13,.56,.56],mint:[.41,.78,.60],green:[.32,.61,.35],olive:[.47,.51,.32],
    amber:[.86,.55,.22],gold:[.81,.65,.28],yellow:[.88,.72,.32],orange:[.83,.43,.19],
    burgundy:[.48,.18,.25],red:[.70,.24,.22],purple:[.47,.32,.62],violet:[.49,.35,.70],
    magenta:[.68,.26,.56],brown:[.47,.33,.26],tan:[.70,.53,.41],beige:[.73,.65,.52],
    pale:[.83,.70,.62],dark:[.33,.23,.19],medium:[.60,.42,.31]
  };
  const creatures={
    whale:/\b(?:whale[\s-]*character|(?:orca|killer|humpback|anthropomorphic|silver|blue|white)\s+whale|whale(?:\s+mascot)?)\b/i,
    astronaut:/\b(?:astronaut|cosmonaut|space\s+pilot|spacefarer)\b/i,
    alien:/\b(?:alien|extraterrestrial)\b/i,
    robot:/\b(?:robot|android|humanoid\s+machine|mechanical\s+person)\b/i,
    human:/\b(?:human|person|reporter|anchor|journalist|woman|man|adult|pilot|actor|girl|boy)\b/i
  };
  const originLabel={whale:"Whale",human:"Person",astronaut:"Astronaut",robot:"Robot",alien:"Alien"};
  const naturalSubjects=/\b(?:whale[\s-]*character|(?:silver-white|anthropomorphic|killer|humpback|blue|white)\s+whales?|whales?|astronauts?|cosmonauts?|space\s+pilots?|reporters?|humans?|persons?|robots?|androids?|aliens?|extraterrestrials?|women|woman|men|man|journalists?)\b/gi;
  const qwords={one:1,two:2,three:3,four:4,five:5,six:6};
  const scopeEnd=/^(?:scene(?:\s+direction)?|location(?:\s+\d+)?|environment|setting|shot(?:\s+\d+)?(?:\s+list)?|camera|dialogue|voice|lighting|wardrobe|props?|news\s+screen|music|audio|format|aspect|duration|render(?:ing)?|notes|output)\s*[:—]/i;
  const clean=v=>String(v||"").trim().replace(/^[\-\s*•]+|[\s,;.!]+$/g,"").replace(/^@/,"").slice(0,80);
  const normalized=v=>clean(v).toLowerCase().replace(/[\s_-]+/g,"");
  function species(text) {
    for(const [name,re] of Object.entries(creatures)) if(re.test(text))return name;
    return null;
  }
  function style(desc,kind) {
    const base=styles[kind];
    const colorNames=Object.keys(colors).join("|");
    const themedBig=new RegExp("\\b("+colorNames+")\\b(?:[ -](?:colored?|coloured?|tinted))?(?:\\s+\\w+){0,2}\\s+(?:space[ -]?suit|suit|armor|armour|jacket|coat|uniform|shirt|costume|outfit|coveralls|robe)\\b","i");
    const themedSkin=new RegExp("\\b("+colorNames+")\\b(?:[ -](?:colored?|coloured?|tinted))?\\s+(?:skin|complexion|hide|face|scales|ceramic|shell)\\b","i");
    const bodyColor=desc.match(themedSkin);
    const wardrobeColor=desc.match(themedBig);
    const general=desc.match(new RegExp("\\b("+colorNames+")\\s+(?:astronaut|cosmonaut|alien|android|robot|whale|reporter|person)\\b","i"));
    const meters=desc.match(/\b(\d(?:\.\d{1,3})?)\s*(?:m|meters?|metres?)(?:\s+tall)?\b/i);
    const numeric=desc.match(/\b(?:height|scale)\s*(?:[:=]\s*)?([012](?:\.\d{1,2})?)\s*(x)?\b/i);
    const scaleLike=numeric&&(numeric[2]||/\bscale\s*(?:[:=]\s*)?[012]/i.test(desc)||Number(numeric[1])<1.3);
    let height=meters?Number(meters[1]):numeric?(scaleLike?1.72*Number(numeric[1]):Number(numeric[1])):1.72*base.height;
    if(!meters&&!numeric && /\b(?:tall|towering)\b/i.test(desc))height+=.22;
    if(!meters&&!numeric && /\b(?:short|small|compact|petite)\b/i.test(desc)&&!/\bshort\s+(?:brown|black|blond|blonde|gray|grey|red)?\s*hair\b/i.test(desc))height-=.20;
    const kindSkin=general&&["whale","alien","robot"].includes(kind)?general[1].toLowerCase():null;
    const kindPrimary=general&&["human","astronaut"].includes(kind)?general[1].toLowerCase():null;
    return {species:kind,skin:(colors[bodyColor?.[1]?.toLowerCase()||kindSkin]||base.skin).slice(),
      primary:(colors[wardrobeColor?.[1]?.toLowerCase()||kindPrimary]||base.primary).slice(),
      height:Math.max(1.35,Math.min(2.25,Math.round(height*1000)/1000))};
  }
  function sectionCast(source) {
    const headers=Array.from(source.matchAll(/^\s*(?:#{1,5}\s*)?(?:character|cast member|actor)\s*(?:\d+\s*)?(?:[:—–-]\s*)(@?[A-Z][\w'’-]*(?:[ \t]+[A-Z][\w'’-]*){0,3})[ \t]*$/gim));
    if(!headers.length)return null;
    return headers.map((header,i)=>{
      const lines=source.slice(header.index+header[0].length,headers[i+1]?.index??source.length).split(/\r?\n/);
      const body=[];
      let id=null;
      for(const row of lines) {
        const value=row.trim();
        if(!value)continue;
        const foundId=value.match(/^ID\s*:\s*(@[A-Za-z][\w'-]*)\b/i);
        if(foundId){id=foundId[1];continue;}
        if(scopeEnd.test(value)||/^(?:#|wide shot|medium shot|cut to|camera|shots?\b)|\b(?:says|asks|whispers)\s*[:,]?\s*$/i.test(value))break;
        body.push(value);
        if(body.join(" ").length>320)break;
      }
      const title=header[1];
      const name= id ? clean(id) : /^[A-Z\s]+$/.test(title)?title.toLowerCase().replace(/\b[a-z]/g,c=>c.toUpperCase()):clean(title);
      return {name,requestedId:id||undefined,desc:body.join(" ").slice(0,340),exact:true};
    });
  }
  function castBlock(source) {
    const start=/\b(?:cast|characters?)\s*:\s*/i.exec(source);
    if(!start)return null;
    const rows=source.slice(start.index+start[0].length).split(/\r?\n/);
    const keep=[];
    for(const row of rows) {
      if(scopeEnd.test(row.trim())||/^\s*(?:wide shot|cut to|opening shot|start with a wide)\b/i.test(row))break;
      if(!row.trim()&&keep.length)break;
      if(row.trim())keep.push(row.trim());
    }
    const spec=keep.join("\n");
    return spec.split(/\s*;\s*|\r?\n+|,\s*(?=@?[A-Z][\w'-]{0,24}(?:\s+[A-Z][\w'-]{0,24}){0,2}\s*[:–—])|\s+and\s+(?=@?[A-Z][\w'-]{0,24}(?:\s+[A-Z][\w'-]{0,24}){0,2}\s*[:–—])/)
      .map(raw=>raw.replace(/^(?:[-*•]\s*|\d+[.)]\s*)/,"").trim()).filter(Boolean).map(raw=>{
        const match=raw.match(/^(@?[A-Za-z][\w'’-]*(?:\s+[A-Za-z][\w'’-]*){0,4})\s*(?:[:—–,]|\s-\s)\s*(.+)$/);
        return match?{name:clean(match[1]),requestedId:match[1].startsWith("@")?match[1]:undefined,desc:raw.slice(raw.indexOf(match[2])).trim(),exact:true}:{desc:raw,exact:true};
      });
  }
  function natural(source) {
    const found=[];
    const plural={whales:"whale",astronauts:"astronaut",cosmonauts:"astronaut","space pilots":"astronaut",reporters:"human",humans:"human",persons:"human",robots:"robot",androids:"robot",aliens:"alien",extraterrestrials:"alien",women:"human",men:"human",journalists:"human"};
    for(const match of source.matchAll(naturalSubjects)){
      const raw=match[0], index=match.index;
      const before=source.slice(Math.max(0,index-55),index);
      const after=source.slice(index+raw.length,index+raw.length+95);
      // Genre, signage, hardware and referenced photos aren't necessarily part of the cast.
      if(/^\s+(?:movie|film|landscape|world|planet|city|ship|wall|camera|footage|poster|helmet|suit|logo|poster|image|reference|scene|genre)\b/i.test(after))continue;
      if(/\b(?:image|photo|poster|footage|video|logo|screen|a statue|statue|news graphic)\s+(?:of|showing)\s+(?:(?:an?|the)\s+)?$/i.test(before))continue;
      if(/\b(?:no|without|remove)\s+(?:(?:an?|the|any)\s+)?$/i.test(before))continue;
      const kind=species(raw)||plural[raw.toLowerCase()]||null;
      if(!kind)continue;
      const explicitSubject=/\b(?:an?|the|one|two|three|four|five|six|both|two|[1-9])\s+(?:[\w-]+\s+){0,4}$/i.test(before) ||
        /\b(?:cast|characters?)\s*(?:[:=]\s*)?$/i.test(before) ||
        /\b(?:stars?|featuring|with|include|make|show|use|as|meet|sees|greets|faces|follow|pair|and|is)\s+(?:[\w-]+\s+){0,3}$/i.test(before) ||
        /^\s*(?:named|called|walks?|sits?|stands?|speaks?|confronts?|enters?|looks?|talks?|presents?|reports?)\b/i.test(after) || /^whale[\s-]*character$/i.test(raw);
      if(!explicitSubject && !/^\s*(?:a\s+)?(?:robot|alien|astronaut|reporter|whale[\s-]*character)\s*$/i.test(source))continue;
      const alias=after.match(/^\s+(?:named|called)\s+(@?[A-Z][\w'’-]*(?:\s+[A-Z][\w'’-]*){0,2})/)||
        before.match(/(?:^|[.;:\n]\s*|\b(?:with|show|make|cast)\s+)(@?[A-Z][\w'’-]*(?:\s+[A-Z][\w'’-]*){0,2})\s+(?:is|as)\s+(?:an?\s+)?(?:[\w-]+\s+){0,3}$/);
      const article=before.match(/\b(an?|one|two|three|four|five|six|[1-9])\s+(?:[\w-]+\s+){0,3}$/i);
      const quantity=article?Math.max(1,qwords[article[1].toLowerCase()]||Number(article[1])||1):1;
      const pre=(before.match(/(?:\b(?:a|an|the|one|two|three|four|five|six)\s+)((?:[a-z-]+\s+){0,4})$/i)?.[1]||"").trim();
      let tail=(after.split(/[,;.!?\n]|\s+(?:and|with)\s+(?:an?|the|one|two|another)\s+|\s+(?:walks?|enters?|stands?|speaks?|sits?|confronts?|greets?|moves?|poses?)\b/i)[0]||"").trim();
      if(tail.length>75)tail=tail.slice(0,75).trim();
      const desc=[pre,raw,tail].filter(Boolean).join(" ").slice(0,150);
      const isNamedWhale=kind==="whale"&&/^whale[\s-]*character$/i.test(raw);
      const name=alias?clean(alias[1]):isNamedWhale?"WhaleCharacter":undefined;
      const requestedId=alias?.[1]?.startsWith("@")?alias[1]:isNamedWhale?"@WhaleCharacter":undefined;
      const token=[name?normalized(name):"",kind,desc.toLowerCase()].join("|");
      if(found.some(item=>item.token===token || (name&&normalized(name)===normalized(item.name))))continue;
      for(let i=0;i<Math.min(3,quantity);i++)found.push({name:i?undefined:name,requestedId:i?undefined:requestedId,desc,kind,exact:false,token});
    }
    return found;
  }
  function apply(plan,prompt) {
    if(!plan || !Array.isArray(plan.actors))return plan;
    const source=String(prompt||"").replace(/["“][^"“”\r\n]{0,1200}["”]/g, m=>" ".repeat(m.length));
    const structured=sectionCast(source)||castBlock(source);
    const warnings=[...(plan.warnings||[])];
    const notes=[];
    const actors=plan.actors.map(a=>({...a}));
    let entries=structured||natural(source);
    if(!entries.length) {
      const unsupported=source.match(/\b(?:(?:feature|include|cast|make|show|with)\s+(?:an?|the)\s+|(?:an?|the)\s+)(?:(?:small|giant|young|adult)\s+)?(dragon|unicorn|dinosaur|horse|dog|cat|bird|mermaid|monster|zombie|giant insect|walking tree)\b(?=\s+(?:as\s+(?:a\s+)?(?:character|actor)|walks?|talks?|speaks?|faces?|enters?|and|beside)|[.;!,\r\n]|$)/i);
      if(!unsupported)return plan;
      return {...plan,warnings:[...new Set([...warnings,"Requested character “"+unsupported[1]+"” has no local rig. Existing preview actors were retained."])]};
    }
    const used=new Set();
    for(const entry of entries) {
      const kind=entry.kind||species(entry.desc+" "+(entry.name||""));
      if(!kind) {notes.push("Unsupported custom cast entry “"+(entry.name||entry.desc).slice(0,78)+"”; no matching local rig.");continue;}
      // Generic robot wording is already represented by the base Relay/Copper cast.
      // A named actor, palette or wardrobe still provides meaningful customization.
      if(!entry.exact&&!entry.name&&kind==="robot"&&!/\b(?:skin|shell|suit|armor|armour|uniform|tall|short|silver|blue|white|green|red|gold|navy|ivory|purple|charcoal)\b/i.test(entry.desc))continue;
      const roleName=kind==="human"&&/\b(?:reporter|journalist)\b/i.test(entry.desc)?"Reporter":undefined;
      const names=[entry.name,entry.requestedId,plan.channel10?roleName:undefined].filter(Boolean).map(normalized);
      let slot=actors.findIndex(a=>[a.id,a.name,a.requestedId].filter(Boolean).some(value=>names.includes(normalized(value))));
      if(slot>=0&&used.has(slot)){notes.push("Cast entry “"+(entry.name||entry.desc).slice(0,78)+"” repeats a cast ID and was not applied twice.");continue;}
      if(slot<0) {
        const fallback=entry.kind==="whale"&&plan.requestedIdentity?/whale/i:null;
        if(fallback)slot=actors.findIndex((a,i)=>!used.has(i)&&fallback.test(a.name));
        if(slot<0)slot=actors.findIndex((a,i)=>!used.has(i)&&!(plan.channel10&&a.requestedId));
      }
      if(slot<0){notes.push("No free local cast slot for “"+(entry.name||entry.desc).slice(0,78)+"”; current actor IDs and timing were preserved.");continue;}
      used.add(slot);
      const previous=actors[slot];
      const label=kind==="human"&&/\b(?:reporter|journalist)\b/i.test(entry.desc)?"Reporter":
        kind==="whale"&&!/\bwhale[\s-]*character\b/i.test(entry.desc)?"Whale":originLabel[kind];
      const taken=actors.some((a,i)=>i!==slot&&a.name===label);
      const name=(plan.channel10&&previous.requestedId)?previous.name:entry.name||
        (previous.requestedId?previous.name:(taken?label+" "+(slot+1):label));
      const appearance=entry.desc.slice(0,340);
      actors[slot]={...previous,name,
        ...(entry.requestedId&&!previous.requestedId?{requestedId:entry.requestedId}:{}),
        style:style(entry.desc,kind),
        appearance:previous.appearance||appearance,
        castIntent:appearance};
    }
    if(!used.size&&!notes.length)return plan;
    if(used.size)notes.push("Prompted cast uses stylized local stand-ins. Appearance and clothing intent are retained for export, not an exact identity or custom rig.");
    return {...plan,actors,warnings:[...new Set([...warnings,...notes])]};
  }
  function rewrite(prompt) {
    const text=String(prompt||"");
    if(/\bCHANNEL\s*10\s+WEATHER\b/i.test(text))return text; // The main planner already understands this cast.
    const stub={actors:[{id:"relay",name:"Relay"},{id:"copper",name:"Copper"}],warnings:[]};
    const actors=apply(stub,text).actors;
    const escape=s=>s.replace(/[.*+?^$\{\}()|[\]\\]/g,"\\$&");
    const aliases=actors.flatMap(a=>{
      if(!a.style)return [];
      const safe=[a.name,a.requestedId?.replace(/^@/,"")].filter(Boolean).filter(s=>!["relay","copper"].includes(s.toLowerCase()));
      return Array.from(new Set(safe)).map(alias=>({alias,canonical:a.id==="relay"?"Relay":"Copper"}));
    }).sort((a,b)=>b.alias.length-a.alias.length);
    if(!aliases.length)return text;
    return text.split(/(["“][^"“”\r\n]*["”])/g).map((part,index)=>{
      if(index%2)return part;
      for(const {alias,canonical} of aliases) {
        const n=escape(alias);
        const action=new RegExp("\\b"+n+"(?=\\s+(?:says|asks|whispers|shouts|replies|answers|mutters|yells|leans?|recoils?|reaches?|withdraws?|pulls? away|looks? (?:down|away)|turns? away|opens? (?:both )?palms|nods?|waves?)\\b)","gi");
        const framed=new RegExp("(\\b(?:on|framing|of|at|towards?|behind|track(?:ing)?|follow)\\s+)@?"+n+"\\b","gi");
        part=part.replace(action,canonical).replace(framed,(_,prefix)=>prefix+canonical);
      }
      return part;
    }).join("");
  }
  root.motionCastV2CastPlan=Object.freeze({apply,rewrite});
})(typeof window==="object"?window:globalThis);
