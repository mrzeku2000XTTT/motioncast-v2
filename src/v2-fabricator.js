/* Browser-local, bounded solid prop composition. No model or network needed. */
(function(root){
  "use strict";
  const CAP=195, MAX_ASSETS=12, MAX_REPEATS=6;
  const palette={
    white:[.93,.91,.88],black:[.074,.081,.093],red:[.77,.18,.21],orange:[.93,.36,.14],
    amber:[.96,.57,.18],yellow:[.95,.76,.21],gold:[.76,.57,.24],silver:[.65,.70,.75],
    gray:[.43,.46,.51],grey:[.43,.46,.51],charcoal:[.18,.20,.25],navy:[.15,.23,.43],
    blue:[.24,.48,.90],teal:[.16,.59,.60],cyan:[.20,.75,.87],mint:[.36,.81,.65],
    green:[.26,.63,.35],purple:[.66,.36,.85],violet:[.52,.35,.82],magenta:[.88,.29,.63],
    pink:[.95,.44,.62],brown:[.43,.28,.19],copper:[.68,.39,.24],brass:[.63,.54,.28]
  };
  const kinds={
    arch:{name:"Arch",pattern:"arch(?:es|way(?:s)?)?",size:[2.8,2.55,.36],color:"gray"},
    portal:{name:"Portal",pattern:"(?:portals?|gateways?)",size:[2.10,2.5,.27],color:"teal"},
    obelisk:{name:"Obelisk",pattern:"obelisks?",size:[.66,2.6,.63],color:"silver"},
    podium:{name:"Podium",pattern:"(?:podiums?|podia|pedestals?)",size:[1.04,.76,.86],color:"charcoal"},
    crate:{name:"Crate",pattern:"crates?",size:[.82,.74,.70],color:"brown"},
    sign:{name:"Sign",pattern:"(?:signs?|signposts?|billboards?)",size:[1.6,1.72,.25],color:"navy"},
    console:{name:"Console",pattern:"consoles?",size:[1.25,1.21,.65],color:"charcoal"},
    beacon:{name:"Beacon",pattern:"beacons?",size:[.75,1.36,.75],color:"amber"},
    tower:{name:"Tower",pattern:"towers?",size:[1.37,3.75,1.30],color:"gray"},
    pillar:{name:"Pillar",pattern:"(?:pillars?|columns?)",size:[.58,2.25,.58],color:"gray"},
    box:{name:"Box",pattern:"(?:box(?:es)?|cubes?|blocks?)",size:[.78,.78,.78],color:"gray"},
    cylinder:{name:"Cylinder",pattern:"cylinders?",size:[.77,.94,.77],color:"gray"},
    ring:{name:"Ring",pattern:"rings?",size:[1.20,1.20,.12],color:"silver"}
  };
  const cl=(n,a,b)=>Math.max(a,Math.min(b,n));
  const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
  const shade=(c,t)=>c.map(n=>cl(n*t,0,1));
  const words=["zero","one","two","three","four","five","six","seven","eight","nine","ten","eleven","twelve"];
  const numeric="(?:\\d+(?:\\.\\d+)?|\\.\\d+)";
  const action=/\b(?:build|create|add|place|make|fabricate|construct)\b/gi;
  const specPattern=new RegExp("\\b("+Object.values(kinds).map(k=>k.pattern).join("|")+")\\b","i");
  const palettePattern=new RegExp("#[\\da-f]{6}\\b|\\b(?:"+Object.keys(palette).join("|")+")\\b","gi");
  const incomplete=/^(?:\s*(?:a|an|the|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\d+)\b)?\s*(?:new|custom|original|bespoke|solid|geometry|[a-z]+\s+)?\s*$/i;
  const knownCatalog=/\b(?:chairs?|sofas?|couches?|tables?|planters?|floor lamps?|softbox lamps?|control desks?|coffee signs?|cones?|bollards?|equipment cases?|loudspeakers?|beds?)\b/i;
  const isScene=/^\s*(?:a|an|the)?\s*(?:\d+(?:\.\d+)?[- ]second\s+)?(?:(?:new|custom|complete|entire|cinematic|retro|stylized|realistic|beautiful|vast|large|small|short|wide|dramatic|vertical)\s+)*(?:scene|set|world|movie|story|cinematic|clip|shot|video|jungle|forest|coast|harbor|beach|city|lab(?:oratory)?|castle|spacecraft|spaceship|mars|transit|broadcast|stage|loft)\b/i;
  const explicitUnsupported=/\b(?:custom|original|bespoke|3d|asset|mesh|geometry|prop|model)\b/i;
  const sensibleLabel=(s)=>s.replace(/[\u0000-\u001f\u007f]/g,"").replace(/\s+/g," ").trim().slice(0,72);
  function readColor(value){
    const color=palette[value?.toLowerCase()];
    if(color)return color.slice();
    if(/^#[0-9a-f]{6}$/i.test(value??""))return [1,3,5].map(i=>parseInt(value.slice(i,i+2),16)/255);
    return null;
  }
  function colorName(value){
    return value.toLowerCase().replace(/^grey$/,"gray");
  }
  function extractSize(text,defaults,warning){
    let dims=defaults.slice();
    const triple=text.match(new RegExp("(?:\\b(?:size|dimensions?)\\s*[:=]?\\s*)?("+numeric+")\\s*(?:m|meters?|feet|ft)?\\s*[x×]\\s*("+numeric+")\\s*(?:m|meters?|feet|ft)?\\s*[x×]\\s*("+numeric+")(?:\\s*(m|meters?|feet|ft)\\b)?","i"));
    if(triple){const unit=/^f/i.test(triple[4]??"")?.3048:1;dims=triple.slice(1,4).map(x=>+x*unit);}
    else {
      const scale=text.match(new RegExp("\\b(?:scale|size)\\s*[:=]?\\s*("+numeric+")\\s*(%|x)?","i"));
      const byMood=/\b(?:giant|huge|oversized|large)\b/i.test(text)?1.36:/\b(?:tiny|miniature|small|compact)\b/i.test(text)?.70:1;
      const ratio=scale?+scale[1]/(scale[2]==="%"?100:1):byMood;
      dims=dims.map(v=>v*ratio);
    }
    const names=["(?:wide|width)","(?:tall|high|height)","(?:deep|depth|thick|thickness)"];
    const withUnit="(?:m|meters?|feet|ft)";
    for(let i=0;i<3;i++){
      const n=names[i], direct=new RegExp("\\b("+numeric+")\\s*(?:-?\\s*("+withUnit+"))?\\s+"+n+"\\b","i");
      const assigned=new RegExp("\\b"+n+"\\s*[:=]?\\s*("+numeric+")\\s*("+withUnit+")?","i");
      const match=text.match(direct)||text.match(assigned);
      if(match)dims[i]=+match[1]*(/^f/i.test(match[2]??"")?.3048:1);
    }
    if(!triple){
      const rounded=text.match(new RegExp("\\b(?:diameter|radius)\\s*[:=]?\\s*("+numeric+")\\s*("+withUnit+")?","i"));
      if(rounded)dims[0]=dims[2]=+rounded[1]*(/^f/i.test(rounded[2]??"")?.3048:1)*(/^radius/i.test(rounded[0])?2:1);
    }
    if(dims.some((n,i)=>n<.10||n>[6,8,5][i]))warning();
    return dims.map((n,i)=>Math.round(cl(n,.10,[6,8,5][i])*1000)/1000);
  }
  function mesh(key,spec,origin,index){
    const {size:[w,h,d],base,accent,label,yaw}=spec,{x,z}=origin;
    const q=yaw*Math.PI/180,cs=Math.cos(q),sn=Math.sin(q),output=[];
    const center=(a,b,c)=>[x+a*cs+c*sn,b,z-a*sn+c*cs];
    const push=(type,n,a,b,c,s,color)=>output.push({type,name:label+" "+index+" · "+n,center:center(a,b,c),color:color.slice(),yaw,...s});
    const box=(n,a,b,c,s,color=base)=>push("box",n,a,b,c,{size:s.map(x=>Math.max(.012,x))},color);
    const cyl=(n,a,b,c,r,y,color=base)=>push("cylinder",n,a,b,c,{radius:Math.max(.012,r),height:Math.max(.012,y),segments:18},color);
    const ring=(n,a,b,c,r,inside,color=base)=>{r=Math.max(.033,r);push("ring",n,a,b,c,{radius:r,inner:cl(inside,.012,r-.012),segments:36},color);};
    const trim=shade(base,1.26),shadow=shade(base,.62),contrast=mix(accent,[1,1,1],.15);
    switch(key){
      case "arch":{
        const post=Math.min(w*.27,d*.85),radius=w/2-post/2,baseH=h*.58,tall=h-baseH;
        for(const side of [-1,1]){
          box("foundation",side*radius,h*.045,0,[post*1.39,h*.09,d*1.27],shadow);
          box("upright",side*radius,baseH*.52,0,[post,baseH,d]);
          box("capital",side*radius,baseH*.92,0,[post*1.26,h*.08,d*1.19],trim);
        }
        for(let i=0;i<11;i++){
          const a=(i/10)*Math.PI, px=Math.cos(a)*radius,py=baseH+Math.sin(a)*tall*.79;
          box(i===5?"colored keystone":"stepped arch masonry",px,py,0,[Math.max(post,w*.145),h*.112,d*1.02],i===5?accent:i%2?trim:base);
        }
        break;
      }
      case "portal":{
        const radius=Math.min(w*.5,h*.425);
        const y=h*.45+radius*.08;
        box("threshold base",0,h*.05,0,[w,h*.10,Math.max(d,w*.39)],shadow);
        for(const side of [-1,1]){
          box("side housing",side*w*.36,h*.34,0,[w*.27,h*.68,d],base);
          box("vertical accent",side*w*.39,h*.37,d*.52,[w*.038,h*.46,.021],accent);
        }
        ring("outer frame",0,y,0,radius,radius*.76,base);
        ring("inner accent ring",0,y,.022,radius*.82,radius*.73,contrast);
        ring("front trim ring",0,y,.034,radius*.99,radius*.94,accent);
        break;
      }
      case "obelisk":{
        box("socket",0,h*.055,0,[w,h*.11,d],shadow);
        box("shaft",0,h*.49,0,[w*.62,h*.79,d*.62]);
        for(let i=0;i<4;i++){
          const f=1-(i+1)*.19;
          box("stepped crown",0,h*(.89+i*.026),0,[w*.62*f,h*.044,d*.62*f],i===3?accent:trim);
        }
        box("inlaid spine",0,h*.48,d*.32,[w*.10,h*.64,.024],accent);
        break;
      }
      case "podium":
        box("foot",0,h*.085,0,[w,h*.17,d],shadow);
        box("plinth",0,h*.49,0,[w*.84,h*.68,d*.84],base);
        box("top platform",0,h*.91,0,[w,h*.18,d],trim);
        box("front accent strip",0,h*.73,d*.424,[w*.63,h*.055,.022],accent);
        break;
      case "crate":
        box("storage body",0,h*.50,0,[w,h,d],base);
        for(const side of [-1,1]){
          box("side rail",side*w*.43,h*.48,d*.505,[w*.09,h*.90,.024],trim);
          box("side rail",side*w*.43,h*.48,-d*.505,[w*.09,h*.90,.024],trim);
        }
        for(const y of [.13,.82])box("front brace",0,h*y,d*.513,[w*.86,h*.083,.031],shadow);
        box("hardware label",0,h*.57,d*.524,[w*.26,h*.15,.026],accent);
        break;
      case "sign":
        box("weighted foot",0,h*.058,0,[w*.46,h*.116,Math.max(d,w*.32)],shadow);
        box("support",0,h*.54,0,[w*.071,h*.87,d*.67],base);
        box("panel frame",0,h*.77,0,[w,h*.37,d],shadow);
        box("blank colored panel",0,h*.77,d*.505,[w*.93,h*.29,.026],base);
        for(const y of [.655,.885])box("border trim",0,h*y,d*.52,[w*.85,h*.022,.019],accent);
        break;
      case "console":
        box("lower cabinet",0,h*.37,-d*.04,[w*.85,h*.73,d*.88],shadow);
        box("operator ledge",0,h*.68,d*.09,[w,h*.13,d],base);
        box("control screen casing",0,h*.865,-d*.29,[w*.85,h*.27,d*.33],base);
        box("blank colored screen glass",0,h*.865,-d*.108,[w*.70,h*.19,.022],accent);
        for(let i=0;i<5;i++)box("input key",(i-2)*w*.11,h*.759,d*.30,[w*.061,h*.024,d*.096],i===2?accent:trim);
        break;
      case "beacon":{
        const r=Math.min(w,d)*.5;
        cyl("weighted base",0,h*.085,0,r,h*.17,shadow);
        cyl("post",0,h*.53,0,r*.29,h*.73,base);
        cyl("signal globe",0,h*.86,0,r*.43,h*.20,accent);
        cyl("cap",0,h*.974,0,r*.51,h*.052,trim);
        break;
      }
      case "tower":
        box("foundation",0,h*.04,0,[w,h*.08,d],shadow);
        box("tower body",0,h*.46,0,[w*.76,h*.77,d*.76],base);
        box("observation deck",0,h*.864,0,[w,h*.14,d],trim);
        box("angled crown silhouette",0,h*.973,0,[w*.60,h*.045,d*.60],shadow);
        for(let i=0;i<5;i++)box("vertical observation slit",0,h*(.25+.103*i),d*.39,[w*.29,h*.030,.028],accent);
        break;
      case "pillar":{
        const r=Math.min(w,d)*.5;
        cyl("foundation",0,h*.068,0,r,h*.136,shadow);
        cyl("shaft",0,h*.50,0,r*.75,h*.74,base);
        cyl("capital",0,h*.895,0,r,h*.13,trim);
        cyl("recessed accent band",0,h*.809,0,r*.81,h*.055,accent);
        break;
      }
      case "box":
        box("solid block",0,h/2,0,[w,h,d],base);
        break;
      case "cylinder":
        cyl("solid cylinder",0,h/2,0,Math.min(w,d)/2,h,base);
        break;
      case "ring":{
        const r=Math.min(w,h)*.5;
        ring("vertical solid ring",0,r,0,r,r*.78,base);
        if(d>.16)ring("rear rim",0,r,-Math.min(.08,d*.22),r,r*.78,base);
        break;
      }
    }
    return output;
  }
  function placement(side,size,placed,slots){
    const order=slots[side]??0,span=Math.min(3.0,size[0]*.56);
    if(side==="back")return {x:(order===0?0:(order%2?-1:1)*Math.ceil(order/2)*Math.max(1.45,span+.35)),z:-4.85};
    if(side==="center")return {x:0,z:-2.12-Math.floor(order/2)*Math.max(1.3,size[2]+.4)};
    if(side==="left"||side==="right")return {x:(side==="left"?-1:1)*(2.55+span),z:-.90-order*Math.max(.86,size[2]+.30)};
    return {x:(placed%2?-1:1)*(2.65+span),z:-.78-Math.floor(placed/2)*Math.max(.90,size[2]+.30)};
  }
  function compose(doc,prompt){
    const original=Array.isArray(doc?.objects)?doc.objects:[];
    if(typeof prompt!=="string"||!prompt.trim())return {doc,assets:[],warnings:[]};
    const additions=[],assets=[],warnings=[],slots=Object.create(null),recent=[];
    // Prevent commands inside dialogue from staging props. Preserve explicit named/called label markers.
    const capped=prompt.slice(0,12000);
    const clean=capped.replace(/["“]([^"”\n]{0,1200})["”]/g,(whole,value,index)=>{
      const lead=capped.slice(Math.max(0,index-18),index);
      if(/\b(?:named|called|labeled|labelled)\s*[:=]?\s*$/i.test(lead)){
        const tag=recent.length;
        recent.push(sensibleLabel(value));
        return " <LABEL"+tag+"> ";
      }
      return " ".repeat(whole.length);
    });
    const hits=Array.from(clean.matchAll(action));
    const clauses=[];
    for(let i=0;i<hits.length;i++){
      const m=hits[i],before=clean.slice(Math.max(0,m.index-23),m.index);
      if(/\b(?:don't|do not|never|not to|without|avoid)\s*$/i.test(before))continue;
      const start=m.index+m[0].length,end=hits[i+1]?.index??clean.length;
      const tail=clean.slice(start,end).split(/(?:[!?;\n]|\.(?!\d)|\b(?:then|but)\b)/i)[0].trim();
      clauses.push(...tail.split(/(?:,\s*(?:and\s+)?|\s+and\s+)(?=(?:a|an|the|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b)/i));
    }
    let placedTotal=0;
    for(const raw of clauses){
      if(placedTotal>=MAX_ASSETS){warnings.push("Only "+MAX_ASSETS+" custom props fit the local generation limit.");break;}
      const tail=raw.trim();
      if(!tail||incomplete.test(tail)||isScene.test(tail)||knownCatalog.test(tail))continue;
      const hit=specPattern.exec(tail);
      if(!hit){
        if(explicitUnsupported.test(tail)||/^(a|an|the|one|two|three|four|five|six|\d+)\s+/i.test(tail))
          warnings.push("Could not fabricate “"+sensibleLabel(tail)+"” locally. Try an arch, portal, obelisk, podium, crate, sign, console, beacon, tower, pillar, box, cylinder, or ring.");
        continue;
      }
      const availablePart=tail.slice(0,hit.index);
      if(/\b(?:no|without|omit|remove)\b/i.test(availablePart))continue;
      // Avoid fabricating a supported noun solely used as a relation: e.g. “custom car beside the pillar”.
      if(/\b(?:beside|next to|behind|in front of|near|against|under|on top of)\s+(?:an?\s+|the\s+)?$/i.test(availablePart)){
        warnings.push("Could not fabricate “"+sensibleLabel(tail)+"”; only the listed local mesh types are supported.");
        continue;
      }
      const kind=Object.keys(kinds).find(k=>new RegExp("^"+kinds[k].pattern+"$","i").test(hit[1])),template=kinds[kind];
      const labelTag=tail.match(/<LABEL(\d+)>/i);
      const colorValues=Array.from(tail.matchAll(palettePattern));
      const primary=colorValues.find(c=>c.index<hit.index)??colorValues[0];
      const secondary=colorValues.find(c=>c!==primary);
      const picked=primary?colorName(primary[0]):template.color;
      const base=readColor(picked), accent=readColor(secondary?.[0])??mix(base,[.94,.91,.83],.52);
      const name=labelTag?recent[+labelTag[1]]:"";
      const label=name||"Custom "+picked+" "+template.name.toLowerCase();
      const size=extractSize(tail,template.size,()=>warnings.push(label+" dimensions were clamped to the local preview limits."));
      const position=tail.match(/\b(?:on\s+(?:the\s+)?|to\s+(?:the\s+)?|at\s+(?:the\s+)?|stage\s+|screen\s+)(left|right|center|centre|back|rear)\b/i)?.[1]||
        tail.match(/\b(left|right|center|centre|back|rear)[ -]+(?:of\s+(?:the\s+)?)?(?:stage|side|set|wall|frame)\b/i)?.[1]||tail.match(/\b(left|right|center|centre|back|rear)\s*$/i)?.[1]||"auto";
      const side=position.toLowerCase().replace("centre","center").replace("rear","back");
      const q=availablePart.match(/^\s*(\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/i);
      const requested=q?(Number(q[1])||words.indexOf(q[1].toLowerCase())||0):1;
      const repetitions=cl(requested,0,MAX_REPEATS);
      const angle=tail.match(/\b(?:yaw|rotate(?:d)?|angle)\s*[:=]?\s*(-?\d+(?:\.\d+)?)\s*(?:°|degrees?)?/i);
      const yaw=angle?((+angle[1]%360)+360)%360:0;
      const points=[];
      let made=0;
      for(let j=0;j<repetitions&&placedTotal<MAX_ASSETS;j++){
        const origin=placement(side,size,placedTotal,slots);
        const objects=mesh(kind,{label,base,accent,size,yaw},origin,placedTotal+1);
        if(original.length+additions.length+objects.length>CAP)break;
        additions.push(...objects);points.push([origin.x,0,origin.z]);
        made++;placedTotal++;slots[side]=(slots[side]??0)+1;
      }
      if(made)assets.push({id:"generated-"+kind+"-"+(placedTotal-made+1),kind,name:label,color:picked,
        size:size.slice(),placement:side,positions:points,count:made,description:made+" locally built "+template.name.toLowerCase()+(made===1?"":" props")+
          " · "+size.join(" × ")+" m · "+(side==="auto"?"side staged":side)});
      if(made<requested)warnings.push("Only "+made+" of "+requested+" "+label+" requested fit the local prop or stage object limit.");
      if(kind==="sign"&&name)warnings.push("Sign geometry is built; the name is a scene label, not visible lettering on the blank sign.");
    }
    return {doc:additions.length?{...doc,objects:original.concat(additions)}:doc,assets,warnings:Array.from(new Set(warnings))};
  }
  root.motionCastV2Fabricator=Object.freeze({compose});
  if(typeof module==="object"&&module.exports)module.exports=root.motionCastV2Fabricator;
})(typeof window==="object"?window:globalThis);
