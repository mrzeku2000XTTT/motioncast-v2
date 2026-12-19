/* Explicit, provenance-tracked assets. No prompt can supply a fetch URL. */
(function(root){
  "use strict";
  const vase=Object.freeze({id:"glass-vase-flowers",label:"Glass Vase Flowers",url:"./v2/pbr-vendor/assets/GlassVaseFlowers.glb",
    authors:"Eric Chadwick (vase), Rico Cilliers (flowers)",license:"CC0 1.0",
    source:"https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/GlassVaseFlowers"});
  const extract=s=>String(s||"").replace(/["“][^"”\r\n]{0,1200}["”]/g," ");
  function match(prose) {
    const text=extract(prose);
    const hit=/\b(?:glass (?:flower )?vase|vase (?:of|with) flowers)\b/i.exec(text);
    if(!hit)return null;
    const before=text.slice(Math.max(0,hit.index-30),hit.index);
    if(/\b(?:no|without|remove|omit)\s+(?:(?:a|the|any)\s+)?$/i.test(before))return null;
    return vase;
  }
  function useRaw(prose) {
    return /\b(?:textured|photoreal(?:istic)?|real\s+(?:glass|metal)|physically based|PBR|licensed|GitHub asset)\b/i.test(extract(prose));
  }
  function tabletop(doc,prose){
    const desk=/\bdesk\b/i.test(prose), pattern=desk?/^(?:Walnut writing desk top|.*desk tabletop|.*desk counter)/i:/^(?:Round coffee table top|.*table top|.*countertop)/i;
    const table=doc.objects.find(o=>pattern.test(o.name||""));
    if(table)return [table.center[0],table.center[1]+(table.size?.[1]||.06)/2,table.center[2]];
    return [-1.82,0,-.38];
  }
  root.motionCastV2MaterialCatalog=Object.freeze({match,useRaw,tabletop});
  if(typeof module==="object"&&module.exports)module.exports=root.motionCastV2MaterialCatalog;
})(typeof window==="object"?window:globalThis);
