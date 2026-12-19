/* Deterministic browser-local semantic placement alongside the V2 prop catalog. */
(function(root) {
  "use strict";
  const items = [
    ["oak-chair", "oak (?:lounge )?chairs?|lounge chairs?"],
    ["modular-sofa", "(?:harbor |modular )?sofas?|couches?"],
    ["side-table", "(?:orbit |coffee |side )tables?"],
    ["planter", "planters?|potted (?:studio )?(?:trees?|plants?)"],
    ["floor-lamp", "(?:softbox )?floor lamps?|softbox lamps?"],
    ["control-desk", "(?:studio )?control desks?"],
    ["coffee-sign", "neon coffee signs?"],
    ["road-marker", "(?:street |traffic |road )cones?"],
    ["street-bollard", "(?:reflective |street )?bollards?"],
    ["equipment-case", "(?:touring )?equipment cases?"],
    ["field-speaker", "(?:field |PA )?loudspeakers?|(?:field )?PA speakers?"],
    ["studio-bed", "(?:studio |double )?beds?"]
  ];
  const words={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12};
  const staticActors=[
    {name:"Relay",id:"relay",x:-1.06,z:.20,yaw:92}, {name:"Copper",id:"copper",x:1.06,z:.12,yaw:-88}
  ];
  const objectLimit = 195;
  const clausePattern=/\b(?:(?:do\s+not|don't|never)\s+)?(?:place|put|position|set|put\s+down|add|install|stage|arrange)\s+([^.!?;\r\n]{1,170}?)(?:\s+(?:and|then|also)\s+(?=(?:place|put|position|set|add|install|stage|arrange|walk|move|have|let)\b)|[.!?;\r\n]|$)/gi;
  const relative=/\s+(?:directly\s+)?(to\s+the\s+left\s+of|to\s+the\s+right\s+of|left\s+of|right\s+of|in\s+front\s+of|behind|beside|next\s+to|near|by)\s+(.+?)\s*$/i;
  const point = (x,z) => [x,z];
  const finite=Number.isFinite;
  const rad = deg => (Number(deg)||0)*Math.PI/180;
  const clean = name => String(name||"").toLowerCase().trim().replace(/^(?:(?:the|a|an|our|this)\s+|@)+/i,"").replace(/[“”"'’]+/g,"").trim();
  const normRelation = s => /left/i.test(s)?"left":/right/i.test(s)?"right":/front/i.test(s)?"front":/behind/i.test(s)?"behind":"beside";
  function footprint(o) {
    const c=o?.center, k=[0,0,0];
    if(!Array.isArray(c)||c.length<3||!c.slice(0,3).every(finite))return null;
    if(o.type==="cylinder"||o.type==="sphere"||o.type==="ring"||o.type==="cone") {
      const r=Number(o.radius??o.outerRadius??o.outer_radius);
      k[0]=r; k[1]=Math.abs(Number(o.height??r*2))*.5; k[2]=r;
    } else if(Array.isArray(o.size)&&o.size.length>=2) {
      k[0]=Math.abs(Number(o.size[0]))*.5;
      k[1]=o.type==="plane"?0:Math.abs(Number(o.size[1]))*.5;
      k[2]=Math.abs(Number(o.type==="plane"?o.size[1]:o.size[2]))*.5;
    } else return null;
    if(!k.every(finite))return null;
    const angle=rad(o.yaw), hx=k[0]*Math.abs(Math.cos(angle))+k[2]*Math.abs(Math.sin(angle)), hz=k[0]*Math.abs(Math.sin(angle))+k[2]*Math.abs(Math.cos(angle));
    return { x:c[0],y:c[1],z:c[2],hx,hy:k[1],hz };
  }
  function measure(item) {
    const b=item.objects.map(footprint).filter(Boolean);
    if(!b.length)return null;
    return {
      hx:Math.max(.12,...b.map(f=>Math.abs(f.x)+f.hx)),
      hz:Math.max(.12,...b.map(f=>Math.abs(f.z)+f.hz)),
      base:Math.min(...b.map(f=>f.y-f.hy))
    };
  }
  function relativeDirection(anchor, rel) {
    const angle=rad(anchor.yaw), forward=point(Math.sin(angle),Math.cos(angle)), right=point(Math.cos(angle),-Math.sin(angle));
    if(rel==="front") return forward;
    if(rel==="behind") return forward.map(n=>-n);
    if(rel==="left") return right.map(n=>-n);
    return right;
  }
  function resolveAnchor(name, doc, actors) {
    const key=clean(name).replace(/\s+(?:please|for the shot|in the shot|so it can be seen)$/i,"");
    if(!key)return null;
    const actor=actors.find(a=>[a.id,a.name,a.requestedId].filter(Boolean).some(k=>clean(k)===key));
    if(actor) return {x:actor.x,z:actor.z,hx:.42,hz:.42,yaw:actor.yaw,name:actor.name,actor:true};
    if(/^(?:floor|stage floor|room|set|floor center|floor centre|stage center|stage centre|center|centre|stage)$/.test(key)) {
      const floor=doc.objects.find(o=>o.type==="plane" && /floor|stage|deck|ground/i.test(o.name||""));
      const f=footprint(floor);
      return {x:f?.x??0,z:0,hx:1.42,hz:.65,yaw:0,name:/floor/.test(key)?"floor":"stage"};
    }
    const patterns={
      screen:/weather board|primary weather display|weather screen|screen face|central (?:crt|screen)|forecast wall|projection screen|main display/i,
      "news screen":/weather board|forecast wall|weather screen|screen face|main display/i,
      "weather map":/weather board|forecast wall|weather screen|map face/i,
      desk:/anchor.*desktop|anchor.*desk|control desk|news desk|console.*surface|console.*body/i,
      "anchor desk":/anchor.*desktop|anchor.*desk/i,
      "control desk":/control desk|console.*surface|console.*body/i,
      door:/door|entryway|doorway/i,
      window:/window|observation glass/i,
      entrance:/entrance|doorway|entryway|open gate/i
    };
    const candidates=doc.objects.map((o,index)=>({o,f:footprint(o),i:index})).filter(({f})=>f);
    const exact=candidates.find(({o})=>clean(o.name)===key);
    const pattern=patterns[key];
    const matched=exact||candidates.find(({o})=>pattern?.test(o.name||""))||
      (key.length>=4?candidates.find(({o})=>clean(o.name).includes(key)):null);
    return matched?{...matched.f,yaw:0,name:String(matched.o.name||name)}:null;
  }
  const intersects = (a,b,pad=0) => Math.abs(a.x-b.x)<a.hx+b.hx+pad && Math.abs(a.z-b.z)<a.hz+b.hz+pad;
  const substantial = (o,b) => b && o.type!=="plane" && o.type!=="ring" &&
    b.y+b.hy>.12 && b.y-b.hy<1.6 && b.hy*2>.065 && b.hx>.035 && b.hz>.035 &&
    !/deck guide|floor lane|plinth floor|terrain|subfloor|foundation|floor platform|backlight/i.test(o.name||"");
  function findSpot(anchor,rel,size,bounds,blocks) {
    const [dx,dz]=relativeDirection(anchor,rel), ux=-dz, uz=dx;
    const anchorExtent=Math.abs(dx)*anchor.hx + Math.abs(dz)*anchor.hz;
    const propExtent=Math.abs(dx)*size.hx + Math.abs(dz)*size.hz;
    const stride=Math.max(.38,(Math.abs(ux)*size.hx + Math.abs(uz)*size.hz)*1.15);
    const side = [0,1,-1,2,-2,3,-3,4,-4,5,-5];
    for(let ring=0;ring<8;ring++)for(const j of side) {
      const d=anchorExtent+propExtent+.30+ring*.37;
      const x=anchor.x+dx*d+ux*j*stride, z=anchor.z+dz*d+uz*j*stride;
      const b={x,z,hx:size.hx,hz:size.hz};
      if(x-size.hx<bounds.minX||x+size.hx>bounds.maxX||z-size.hz<bounds.minZ||z+size.hz>bounds.maxZ) continue;
      if(blocks.some(other=>intersects(b,other,.12)))continue;
      return b;
    }
    return null;
  }
  function place(stageDoc,prompt,catalog,plan) {
    const doc=stageDoc && Array.isArray(stageDoc.objects) ? stageDoc : {objects:[]};
    const text=typeof prompt==="string"?prompt:"";
    const originalCatalog=catalog&&typeof catalog==="object"?catalog:{};
    const nonDialogue=text.replace(/["“][^"“”\r\n]{0,1200}["”]/g, str=>" ".repeat(str.length));
    const matches=[], warnings=[], assets=[];
    for(const clause of nonDialogue.matchAll(clausePattern)) {
      const rel=clause[1].match(relative);
      if(!rel)continue;
      const found=items.map(([id,alias])=>[id,rel.input.slice(0,rel.index).trim().match(new RegExp("^(?:(a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\\d{1,3})\\s+)?(?:small\\s+|large\\s+|matching\\s+|retro\\s+)?(?:"+alias+")$","i"))]).find(([,m])=>m);
      if(!found){
        warnings.push("Relative placement is not supported for “"+rel.input.slice(0,rel.index).trim().slice(0,72)+"”.");
        matches.push({start:clause.index,end:clause.index+clause[0].length}); continue;
      }
      const [id,m]=found, raw=(m[1]||"one").toLowerCase(), count=raw==="a"||raw==="an"?1:words[raw]??Number(raw);
      matches.push({start:clause.index,end:clause.index+clause[0].length,id,count:Math.max(0,count),
        relation:normRelation(rel[1]),anchor:rel[2].trim(),negated:/^(?:do\s+not|don't|never)\b/i.test(clause[0])});
    }
    let remainder=text;
    for(const m of matches.slice().reverse()) remainder=remainder.slice(0,m.start)+" ".repeat(m.end-m.start)+remainder.slice(m.end);
    const compose=root.motionCastV2Props?.compose;
    const fallback=typeof compose==="function"?compose(doc,remainder,originalCatalog):{doc,assets:[],warnings:[]};
    const route=nonDialogue.match(/\bwalk(?:s)?\s+(?:(?:@?[\w-]+)\s+)?from\s+([^.!?;\r\n]{1,55}?)\s+to\s+([^.!?;\r\n]{1,72})/i);
    if(route)warnings.push("Walking route requested from “"+route[1].trim()+"” to “"+route[2].trim()+"”; automatic route playback is not supported in this preview.");
    if(!matches.some(m=>m.id&&!m.negated))return {...fallback,warnings:[...fallback.warnings,...warnings]};
    let actors=staticActors;
    if(plan&&root.motionCastV2Stage?.actorsAt) {
      try {
        const current=root.motionCastV2Stage.actorsAt(plan,Math.min(15,Math.max(0,plan.frames-1)));
        if(current.length&&current.every(a=>finite(a.x)&&finite(a.z)))actors=current.map(a=>({...a,requestedId:plan.actors?.find(v=>v.id===a.id)?.requestedId}));
      } catch (_) { /* Optional plan must not make local props fail. */ }
    }
    const worldFloor=fallback.doc.objects.find(o=>o.type==="plane"&&/floor|stage|deck|ground|sand|asphalt|earth/i.test(o.name||""));
    const floor=footprint(worldFloor);
    const bounds=floor?{
      minX:Math.max(-7,floor.x-floor.hx+.22),maxX:Math.min(7,floor.x+floor.hx-.22),
      minZ:Math.max(-7,floor.z-floor.hz+.22),maxZ:Math.min(3.2,floor.z+floor.hz-.22)
    }:{minX:-5,maxX:5,minZ:-4.5,maxZ:2.6};
    const scene={...fallback.doc,objects:fallback.doc.objects.slice()};
    const blocks=scene.objects.map(o=>[o,footprint(o)]).filter(([o,b])=>substantial(o,b)).map(([,b])=>b);
    for(const a of actors)blocks.push({x:a.x,z:a.z,hx:.52,hz:.50});
    for(const m of matches) {
      if(!m.id||m.negated||m.count===0)continue;
      const model=originalCatalog[m.id];
      if(!model||!Array.isArray(model.objects)){warnings.push("Catalog asset "+m.id+" is unavailable.");continue;}
      const dimensions=measure(model);
      const anchor=resolveAnchor(m.anchor,scene,actors);
      if(!anchor){warnings.push("Could not locate “"+m.anchor.slice(0,70)+"”; "+model.label+" was not placed.");continue;}
      if(!dimensions)continue;
      let placed=0;
      for(let i=0;i<Math.min(6,m.count);i++) {
        if(scene.objects.length+model.objects.length>objectLimit)break;
        const spot=findSpot(anchor,m.relation,dimensions,bounds,blocks);
        if(!spot)break;
        const serial=scene.objects.length;
        const y=-dimensions.base;
        for(const part of model.objects) {
          const c=part.center||[0,0,0];
          scene.objects.push({...part,center:[spot.x+c[0],y+c[1],spot.z+c[2]],name:model.label+" "+(placed+1)+" [relative "+serial+"]"});
        }
        blocks.push(spot); placed++;
      }
      if(placed)assets.push({id:m.id,name:model.label,description:placed+" instance"+(placed===1?"":"s")+" placed "+(m.relation==="beside"?"beside ":m.relation==="front"?"in front of ":m.relation==="behind"?"behind ":m.relation+" of ")+m.anchor,
        relation:m.relation,anchor:m.anchor,count:placed});
      if(placed<m.count)warnings.push("Placed "+placed+" of "+m.count+" "+model.label+" requested "+m.relation+" of "+m.anchor+"; remaining instances exceeded available clearance or preview limits.");
    }
    return {doc:scene,assets:[...fallback.assets,...assets],warnings:[...fallback.warnings,...warnings]};
  }
  root.motionCastV2Layout=Object.freeze({place});
})(typeof window==="object"?window:globalThis);

