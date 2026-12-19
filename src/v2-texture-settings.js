/* Scene-local furniture overrides and browser-local reusable material recipes. */
(function(root){
  "use strict";
  const storageKey="motioncast.oss.texture-presets.v1",maxPresets=24,maxEdits=200;
  const labels=Object.freeze({auto:"Auto (original)",none:"No texture",wood:"Wood",fabric:"Fabric",leather:"Leather",plaster:"Plaster",concrete:"Concrete"});
  const kinds=new Set(["box","plane","cylinder","ring","crag"]);
  const bound=(v,min,max)=>Math.max(min,Math.min(max,v));
  const quantize=(v,min,max)=>Number.isFinite(v)?Math.round(bound(v,min,max)*100)/100:1;
  function settings(raw) {
    if(!raw||typeof raw!=="object"||typeof raw.material!=="string"||!Object.hasOwn(labels,raw.material))return null;
    return {material:raw.material,contrast:quantize(raw.contrast,0,2),scale:quantize(raw.scale,.33,3)};
  }
  const defaults=()=>({material:"auto",contrast:1,scale:1});
  const isDefault=s=>s.material==="auto"&&s.contrast===1&&s.scale===1;
  function supports(doc,g) {
    const o=doc?.objects,ids=g?.indices;
    return Array.isArray(o)&&Array.isArray(ids)&&ids.length>0&&ids.every(i=>Number.isInteger(i)&&kinds.has(o[i]?.type));
  }
  function edits(raw,doc,groups) {
    const output=Object.create(null);
    if(!raw||typeof raw!=="object"||Array.isArray(raw))return output;
    for(const g of (groups||[]).slice(0,maxEdits)){
      if(!supports(doc,g)||!Object.hasOwn(raw,g.key))continue;
      const clean=settings(raw[g.key]);if(clean&&!isDefault(clean))output[g.key]=clean;
    }
    return output;
  }
  function apply(doc,groups,overrides) {
    const usable=edits(overrides,doc,groups);
    if(!Object.keys(usable).length)return doc;
    const objects=doc.objects.slice();
    for(const g of groups){
      if(!supports(doc,g)||!Object.hasOwn(usable,g.key))continue;
      const value=usable[g.key];
      for(const index of g.indices){
        const original=objects[index];
        objects[index]={...original,...(value.material!=="auto"?{surfaceTexture:value.material}:{}),
          surfaceContrast:value.contrast,surfaceScale:value.scale};
      }
    }
    return {...doc,objects};
  }
  function cleanText(value,limit) {
    return typeof value==="string"?value.replace(/[\u0000-\u001f\u007f]/gu," ").trim().slice(0,limit).trim():"";
  }
  function presets(raw) {
    if(!Array.isArray(raw))return [];
    const entries=[],seen=new Set();
    for(const row of raw.slice(0,maxPresets)){
      const name=cleanText(row?.name,44),value=settings(row?.settings),targetRole=cleanText(row?.targetRole,100)||"Furniture";
      if(!name||!value||seen.has(name.toLowerCase()))continue;
      seen.add(name.toLowerCase());
      entries.push({name,targetRole,settings:value});
    }
    return entries;
  }
  function savePreset(existing,name,role,value) {
    const proposed=presets([{name,targetRole:role,settings:value}])[0];
    if(!proposed)return null;
    const next=presets(existing).filter(e=>e.name.toLowerCase()!==proposed.name.toLowerCase());
    if(next.length>=maxPresets)return null;
    return {preset:proposed,list:[proposed,...next]};
  }
  const api=Object.freeze({storageKey,maxPresets,labels,settings,defaults,isDefault,supports,edits,apply,presets,savePreset});
  root.motionCastV2TextureSettings=api;
  if(typeof module==="object"&&module.exports)module.exports=api;
})(typeof window==="object"?window:globalThis);
