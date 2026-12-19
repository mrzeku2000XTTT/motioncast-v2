/* Data-only local geometry extension. No remote assets, scripts or evaluator. */
(function(root){
  "use strict";
  const fence=/```motioncast-assets\s*\r?\n([\s\S]*?)\r?\n```/gi;
  const allowed=new Set(["box","cylinder","ring"]);
  const number=(x,min,max)=>typeof x==="number"&&Number.isFinite(x)&&x>=min&&x<=max;
  const vec=(x,n,min,max)=>Array.isArray(x)&&x.length===n&&x.every(v=>number(v,min,max));
  function fail(message){throw new Error("Asset blueprint: "+message);}
  function parse(direction) {
    const found=[...direction.matchAll(fence)];
    if(!found.length){
      if(/```motioncast-assets\b/i.test(direction))fail("finish the fenced block on a separate line.");
      return {direction,parts:[]};
    }
    if(found.length>1)fail("use one motioncast-assets block per scene.");
    const raw=found[0][1];
    if(raw.length>8500)fail("keep the block under 8,500 characters.");
    let value;try{value=JSON.parse(raw);}catch{fail("the block must contain valid JSON.");}
    if(!value||Array.isArray(value)||typeof value!=="object"||Object.keys(value).some(k=>k!=="parts")||!Array.isArray(value.parts)||!value.parts.length||value.parts.length>32)
      fail("use a parts array with 1 to 32 shapes.");
    const parts=value.parts.map((p,i)=>{
      const part=i+1;
      if(!p||Array.isArray(p)||typeof p!=="object"||!allowed.has(p.type)||
        typeof p.name!=="string"||!p.name.trim()||p.name.length>60||!vec(p.center,3,-15,15)||
        !vec(p.color,3,0,1)||(p.yaw!==undefined&&!number(p.yaw,-360,360)))
        fail("part "+part+" needs a name, supported type, center [x,y,z], and RGB color [0–1].");
      const o={type:p.type,name:p.name.trim(),center:p.center.slice(),color:p.color.slice(),yaw:p.yaw??0};
      if(p.type==="box"){
        if(!vec(p.size,3,.02,12))fail("box "+part+" needs size [width,height,depth], in meters.");
        o.size=p.size.slice();
      }else{
        if(!number(p.radius,.01,6))fail("part "+part+" needs a radius between 0.01 and 6 m.");
        o.radius=p.radius;o.segments=28;
        if(p.type==="cylinder"){
          if(!number(p.height,.02,12))fail("cylinder "+part+" needs height between 0.02 and 12 m.");
          o.height=p.height;
        }else{
          if(!number(p.inner_radius,.005,p.radius-.005))fail("ring "+part+" needs an inner_radius smaller than radius.");
          o.inner=p.inner_radius;
        }
      }
      return o;
    });
    return {direction:direction.replace(fence,"").trim()||"Wide shot in Film Loft.",parts};
  }
  function compose(doc,parts){
    if(!parts.length)return {doc,assets:[],warnings:[]};
    if(doc.objects.length+parts.length>196)
      return {doc,assets:[],warnings:["No blueprint parts were added: the complete blueprint exceeds this set’s 3D object budget. Remove some parts or choose a lighter set."]};
    const names=[...new Set(parts.map(p=>p.name))];
    return {doc:{...doc,objects:[...doc.objects,...parts]},assets:names.map(name=>({name,description:"Built locally from "+parts.filter(p=>p.name===name).length+" blueprint shape(s)."})),warnings:[]};
  }
  const sample="20-second Mars hangar. Cast: Atlas, an astronaut in a white suit. Wide shot with a slow dolly in.\n```motioncast-assets\n{\"parts\":[{\"name\":\"Signal pedestal\",\"type\":\"cylinder\",\"center\":[2.3,0.55,-0.4],\"radius\":0.30,\"height\":1.10,\"color\":[0.18,0.21,0.26]},{\"name\":\"Signal pedestal\",\"type\":\"box\",\"center\":[2.3,1.15,-0.4],\"size\":[0.52,0.1,0.52],\"color\":[0.16,0.79,0.81]}]}\n```";
  const guide="Write a MotionCast V2 scene direction with an optional \`\`\`motioncast-assets fenced JSON block after the prose. Return only the scene direction. The block must contain {\"parts\":[...]} with at most 32 primitive shapes. Give each part name, type (box, cylinder, ring), center [x,y,z] in meters, color [r,g,b] from 0 to 1; optional yaw in degrees. Box needs size [width,height,depth]; cylinder needs radius and height; ring needs radius and inner_radius. Y points up and floor is y=0. Keep the center clear for the cast, and avoid remote URLs, scripts, or geometry that needs unsupported features. Repeat a name to group shape parts. Preserve character identity and all exact dialogue from my directions. Never describe a texture as imported unless supplied. Here is a valid example:\n\n"+sample;
  root.motionCastV2Blueprint=Object.freeze({parse,compose,sample,guide});
})(typeof window==="object"?window:globalThis);
