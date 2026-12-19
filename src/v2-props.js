/* Browser-local catalog: assemble and place supported mesh components, no network. */
(function(root){
  "use strict";
  const table=[
    ["oak-chair","oak (?:lounge )?chairs?|lounge chairs?"],
    ["modular-sofa","(?:modular )?sofas?|couches?"],
    ["side-table","(?:side|coffee) tables?"],
    ["planter","planters?|potted (?:trees?|plants?)"],
    ["floor-lamp","floor lamps?|softbox lamps?"],
    ["control-desk","(?:studio )?control desks?"],
    ["coffee-sign","neon coffee signs?"],
    ["road-marker","(?:traffic|road) cones?"],
    ["street-bollard","(?:street )?bollards?"],
    ["equipment-case","(?:touring )?equipment cases?"],
    ["field-speaker","(?:field |PA )?loudspeakers?|PA speakers?"],
    ["studio-bed","(?:studio |double )?beds?"]
  ];
  const quantities={one:1,two:2,three:3,four:4,five:5,six:6};
  function compose(doc,prompt,catalog){
    const additions=[],assets=[],warnings=[];
    const safePrompt=prompt.replace(/["“][^"”]{0,1200}["”]/g," ");
    let slot=0,used=doc.objects.length;
    for(const [id,alias] of table){
      const item=catalog[id];
      if(!item) continue;
      const match=safePrompt.match(new RegExp("\\b(?:(no|without|remove|omit)\\s+(?:(?:any|all|the)\\s+)?)?(?:(one|two|three|four|five|six|\\d{1,2})\\s+)?("+alias+")\\b","i"));
      if(!match||match[1])continue;
      const raw=match[2]?.toLowerCase(), count=raw?(quantities[raw]??Number(raw)):1;
      const before=safePrompt.slice(0,match.index).split(/[.!?;\n]/).at(-1)||"";
      const explicitAdd=/\b(?:add|build|create|duplicate|place|put|another|extra|second)\b/i.test(before);
      const bedExists=id==="studio-bed"&&doc.objects.some(o=>o.name==="Bed walnut headboard");
      const existingTable=id==="side-table"&&/^coffee tables?$/i.test(match[3])&&doc.objects.some(o=>o.name==="Round coffee table top");
      const isNamedAnchor=/(?:\b(?:on|under|by|beside|near|behind|onto)\s+(?:the\s+)?)$/i.test(before.trimEnd()+" ");
      const referenced=bedExists&&!explicitAdd||existingTable&&isNamedAnchor;
      const requested=Math.max(0,count-(referenced?1:0)),n=Math.min(6,requested);
      let placed=0;
      for(let i=0;i<n;i++){
        if(used+item.objects.length>195)break;
        const x=(slot%2?-1:1)*(2.55+Math.floor(slot/6)*.75),z=-.33-Math.floor((slot%6)/2)*.92;
        for(const obj of item.objects){
          const center=obj.center||[0,0,0];
          additions.push({...obj,name:item.label+" "+(i+1),center:[center[0]+x,center[1],center[2]+z]});
        }
        slot++;placed++;used+=item.objects.length;
      }
      if(placed)assets.push({id,name:item.label,description:placed+" instance"+(placed===1?"":"s")+" placed in the 3D set"});
      if(placed<requested) warnings.push("Only "+placed+" of "+requested+" "+item.label+" requested fit the preview asset budget.");
    }
    return {doc:{...doc,objects:[...doc.objects,...additions]},assets,warnings};
  }
  root.motionCastV2Props=Object.freeze({compose});
})(typeof window==="object"?window:globalThis);
