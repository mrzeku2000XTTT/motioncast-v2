/* Offline procedural sets for the existing MotionCast renderer. */
(function(root){
"use strict";
const presets={
 castle:{title:"Highland Castle",description:"A walkable stone causeway into a misty fortified courtyard",keywords:/\b(castle|fortress|keep|citadel|medieval|dragon)\b/i,ground:[.27,.33,.30],lane:[.47,.48,.44],sky:[.11,.16,.25],haze:[.51,.56,.62],route:[[0,4.6],[0,1.4],[0,-2.4]]},
 market:{title:"Saffron Market",description:"Limestone shops, saffron canopies, stone arcade",keywords:/\b(market|bazaar|souk|shops?|arcade)\b/i,ground:[.53,.41,.3],lane:[.76,.64,.48],sky:[.5,.66,.77],haze:[.91,.77,.61],route:[[0,4.6],[0,1.4],[0,-2.4]]},
 canyon:{title:"Copper Canyon",description:"Curving trail through layered sandstone shelves",keywords:/\b(canyon|desert|mesa|sandstone|ravine)\b/i,ground:[.6,.34,.22],lane:[.85,.59,.38],sky:[.29,.53,.67],haze:[.91,.65,.46],route:[[-2.8,4.6],[-1,2.4],[1.1,.6],[2,-2.4]]},
 grove:{title:"Lanternwood Grove",description:"A misty cedar walk leading to a lantern-lit woodland shrine",keywords:/\b(forest|woods|woodland|grove|cedar|redwood)\b/i,ground:[.12,.19,.135],lane:[.31,.35,.30],sky:[.13,.23,.27],haze:[.31,.47,.42],route:[[0,4.6],[0,1.4],[0,-2.4]]},
 terminal:{title:"Midnight Transit",description:"Cool blue concourse and cyan platform markers",keywords:/\b(terminal|station|transit|metro|subway|train)\b/i,ground:[.16,.22,.31],lane:[.28,.37,.46],sky:[.045,.075,.16],haze:[.22,.34,.47],route:[[0,4.5],[0,2],[0,0],[3.5,0],[3.5,-2.4]]}
};
function generate({prompt="",theme,seed,title,characters=[]}={}){
 if(typeof prompt!=="string"||prompt.length>1600)throw Error("Use a scene brief under 1,600 characters.");
 const hits=Object.keys(presets).filter(k=>presets[k].keywords.test(prompt));
 const mountains=/\b(mountain(?:s|top)?|alpine|cliff(?:s|side)?|highland(?:s)?|summit|precipice)\b/i.test(prompt);
 const key=theme||(hits.length===1?hits[0]:!hits.length&&mountains?"castle":null);
 if(!Object.hasOwn(presets,key))throw Error("Choose one supported layout: castle, market, canyon, forest or transit terminal.");
 if(!Array.isArray(characters)||characters.some(a=>!a||typeof a!=="object"||Array.isArray(a)))throw Error("Pass the saved MotionCast actor array.");
 const alpine=key==="castle"&&mountains, snow=alpine&&/\b(snow(?:y|capped)?|winter|ice|icy)\b/i.test(prompt);
 const p=presets[key],route=p.route.map(([x,z])=>({x,z})),objects=[];
 let state=2166136261;
 for(const c of key+":"+String(seed??prompt.trim().toLowerCase()).slice(0,1600)) state=Math.imul(state^c.codePointAt(0),16777619);
 const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
 const box=(name,center,size,color,yaw=0)=>objects.push({type:"box",name,center,size,color,yaw});
 const plane=(name,center,size,color,yaw=0)=>objects.push({type:"plane",name,center,size,color,yaw});
 const cyl=(name,center,radius,height,color)=>objects.push({type:"cylinder",name,center,radius,height,color,segments:8});
 plane("Continuous level walking surface",[0,-.025,alpine?-1:0],alpine?[12,19]:[32,35],alpine?[.29,.31,.34]:p.ground);
 if(alpine){
   const crag=(name,center,size,color)=>objects.push({type:"crag",name,center,size,color,seed:rand()*10,yaw:(rand()-.5)*55});
   box("Cliff-top bedrock",[0,-1.32,-1],[11.98,2.62,18.98],[.28,.29,.31]);
   for(const t of [-1,1]){
     for(let i=0;i<5;i++){
       crag("Broken cliff face",[t*(5.9+rand()*1.1),-12.8,6-i*4.5],[8+rand()*4,11.7+rand()*1.3,5.7],[.27,.30,.35]);
     }
     for(let i=0;i<4;i++){
       const x=t*(14+i*6.1),y=-15-rand()*3,z=-13-i*5;
       const h=(i===0?23:24+i*1.4)+rand()*4;
       crag("Distant mountain ridge",[x,y,z],[19,h,20],[.32,.40,.50]);
       if(snow)crag("Snow on the upper ridge",[x+1.8,y+h*.69,z-1.0],[7.8,h*.31,8.8],[.76,.83,.90]);
     }
     for(let i=0;i<6;i++){
       const z=5.5-i*2.38;box("Cliff-edge rampart",[t*5.27,.37,z],[.38,.76,2.42],[.41,.44,.49]);
       box("Rampart coping",[t*5.27,.78,z],[.47,.12,2.44],[.53,.55,.58]);
     }
   }
   plane("Shadowed valley far below",[0,-15,-18],[100,100],[.17,.25,.32]);
   crag("Far summit",[-1,-17,-30],[24,29,23],[.38,.45,.55]);
   if(snow)crag("Far summit snow",[.5,3,-32],[8.8,9.5,8.8],[.77,.84,.90]);
 }
 for(let i=1;i<route.length;i++){
   const a=route[i-1],b=route[i],dx=b.x-a.x,dz=b.z-a.z;
   plane("Walk lane "+i,[(a.x+b.x)/2,-.021+i*.002,(a.z+b.z)/2],[key==="market"?2.7:1.72,Math.hypot(dx,dz)+.95],p.lane,Math.atan2(dx,dz)*180/Math.PI);
 }
 for(const s of [-1,1]){
   if(key==="market"){
     for(const z of [-3.2,0,3.2]){
       box("Limestone shop",[s*4.99,1.5,z],[2.12,3,3.05],[.69,.55,.41]);
       box("Roof cap",[s*4.99,3.08,z],[2.24,.16,3.14],[.8,.66,.5]);
       box("Dark display window",[s*3.913,1.45,z],[.03,1.45,1.55],[.19,.26,.25]);
       box("Canvas awning",[s*3.53,2.23,z],[.8,.12,2.35],rand()<.45?[.61,.18,.11]:[.74,.39,.1]);
       box("Market counter",[s*3.49,.45,z],[.74,.9,1.46],[.37,.25,.15]);
       for(let j=0;j<5;j++) cyl("Produce",[s*3.49,.964,z+.25*(j-2)],.106,.12,rand()<.45?[.56,.66,.25]:[.91,.38,.09]);
     }
     box("Stone arch pier",[s*2.06,1.4,-5.35],[.45,2.8,.55],[.82,.71,.57]);
     for(let j=0;j<4;j++)box("Stepped arch stone",[s*(1.81-j*.51),2.83+j*.15,-5.35],[.57,.37,.56],[.86,.74,.60]);
   }else if(key==="canyon"){
     for(let j=0;j<6;j++){
       const z=4.9-j*2.35,x=s*(5.22+rand()*.38),h=1.4+rand()*2.65;
       for(let k=0;k<3;k++)box("Sandstone shelf",[x+s*k*.14,h*(k+.5)/3,z],[1.62-k*.34,h/3,2.70-k*.48],[.58+k*.069,.26+k*.047,.17+k*.04],(rand()-.5)*11);
       cyl("Desert scrub",[s*(4.32+rand()*.3),.135,z+.53],.1+rand()*.16,.26,[.34,.34,.18]);
     }
   }else{
     if(key==="castle"){
       for(const [z,h] of [[-3.55,3.85],[-8.05,4.8]]){
         const x=s*3.06;
         box("Keep tower",[x,h/2,z],[2.08,h,2.3],[.37,.39,.40]);
         box("Weathered coping",[x,h,z],[2.24,.17,2.43],[.48,.49,.49]);
         for(const a of [-.83,0,.83])for(const b of [-.95,.95])box("Battlement",[x+a,h+.22,z+b],[.35,.42,.41],[.49,.49,.47]);
         box("Arrow slit",[x,2.68,z+1.16],[.17,.62,.035],[.075,.08,.09]);
       }
       box("Curtain wall",[s*4.27,1.14,-4.13],[.4,2.28,7.45],[.39,.40,.39]);
       box("Crenelated approach",[s*1.48,.28,3.0],[.27,.56,4.15],[.42,.44,.43]);
       for(const z of [1.2,3.0,4.8])box("Parapet cap",[s*1.48,.60,z],[.41,.14,.53],[.48,.47,.45]);
       box("Lantern bracket",[s*1.91,1.43,-2.25],[.39,.07,.07],[.21,.18,.14]);
       box("Amber lantern",[s*1.74,1.36,-2.25],[.12,.21,.12],[.98,.61,.18]);
     }else if(key==="terminal"){
     box("Terminal side wall",[s*5.6,1.95,-.7],[.24,3.9,11.4],[.24,.30,.40]);
     for(const z of [-4.45,-2.15,2.26,4.45]){
       box("Steel pillar",[s*2.12,1.76,z],[.22,3.52,.32],[.37,.46,.54]);
       box("Cyan inlay",[s*1.991,1.89,z],[.02,1.42,.087],[.18,.88,.82]);
       box("Overhead light rail",[s*2.12,3.48,z],[1.4,.08,.12],[.52,.74,.85]);
     }
     for(const z of [-3.48,3.1]){
       box("Waiting bench",[s*4.56,.52,z],[.6,.13,1.44],[.35,.43,.53]);
       for(const dz of [-.51,.51])box("Bench leg",[s*4.56,.23,z+dz],[.13,.46,.14],[.24,.31,.39]);
     }
     }
   }
 }
 if(key==="castle"){
   for(const z of [-3.6,-8.05]){
     box("Gate lintel",[0,3.22,z],[4.44,.57,.82],[.42,.43,.42]);
     for(const x of [-1.73,-.87,0,.87,1.73])box("Gate merlon",[x,3.76,z],[.38,.46,.62],[.47,.47,.45]);
   }
   // Dress the edges while leaving the marked walk lane and existing cast positions intact.
   const banners=!/\b(?:no|without) banners?\b/i.test(prompt),hearths=!/\b(?:no|without) (?:braziers?|fire)\b/i.test(prompt);
   const bannerColor=/\b(?:crimson|red)\b/i.test(prompt)?[.68,.095,.12]:/\b(?:emerald|green)\b/i.test(prompt)?[.09,.45,.28]:[.13,.29,.54];
   for(const t of [-1,1]){
     if(banners){
       box("Banner crossbar",[t*2.75,2.82,-2.29],[.75,.08,.08],[.65,.53,.32]);
       box("Castle banner",[t*2.75,2.31,-2.23],[.53,.94,.038],bannerColor);
       box("Banner embroidered stripe",[t*2.75,2.16,-2.205],[.065,.59,.012],[.85,.64,.31]);
     }
     box("Stone bench",[t*4.13,.57,-.96],[.42,.15,1.31],[.42,.45,.48]);
     for(const dz of [-.45,.45])box("Bench support",[t*4.13,.25,-.96+dz],[.21,.51,.20],[.33,.36,.38]);
     cyl("Water barrel",[t*4.39,.41,2.5],.29,.82,[.40,.26,.17]);
     cyl("Barrel band",[t*4.39,.56,2.5],.302,.066,[.19,.22,.26]);
     box("Lidded supply crate",[t*4.33,.26,3.37],[.51,.52,.52],[.5,.37,.24],t*11);
     if(hearths){
       cyl("Stone brazier stand",[t*3.72,.44,1.32],.153,.88,[.27,.28,.29]);
       cyl("Brazier bowl",[t*3.72,.93,1.32],.31,.18,[.27,.21,.16]);
       cyl("Glowing ember bed",[t*3.72,1.025,1.32],.246,.019,[1,.39,.09]);
     }
   }
   cyl("Courtyard stone well base",[-3.88,.36,-5.23],.53,.72,[.37,.40,.43]);
   cyl("Courtyard well rim",[-3.88,.73,-5.23],.58,.13,[.49,.51,.53]);
   cyl("Water in the well",[-3.88,.802,-5.23],.42,.016,[.13,.24,.29]);
   for(const side of [-1,1]){
     box("Well canopy post",[-3.88+side*.46,1.32,-5.23],[.09,1.28,.09],[.23,.16,.105]);
     box("Carved gate jamb",[side*1.93,1.42,-3.08],[.24,2.84,.28],[.52,.51,.47]);
     box("Gate jamb footing",[side*1.93,.14,-3.07],[.38,.28,.39],[.42,.43,.4]);
     cyl("Lower iron barrel band",[side*4.39,.27,2.5],.304,.056,[.21,.21,.22]);
   }
   box("Well timber canopy",[-3.88,2.02,-5.23],[1.28,.16,1.06],[.27,.2,.14],5);
   box("Well bucket rope",[-3.88,1.55,-5.23],[.027,.79,.027],[.62,.48,.27]);
   cyl("Well bucket",[-3.88,1.15,-5.23],.13,.24,[.27,.21,.17]);
   box("Inner keep",[0,2.63,-11],[6.8,5.26,2.5],[.30,.35,.37]);
   for(let j=0;j<12;j++)plane("Stone paver",[0,-.009,5.25-.8*j],[2.5,.755],j%2?[.45,.45,.42]:[.49,.48,.44]);
 }
 if(key==="grove"){
   const crag=(name,center,size,color)=>objects.push({type:"crag",name,center,size,color,seed:rand()*10,yaw:rand()*180});
   for(const side of [-1,1]){
     for(let i=0;i<7;i++){
       const x=side*(2.55+rand()*4.3),z=6.9-i*3.38+(rand()-.5)*.8,h=4.7+rand()*3.4;
       cyl("Cedar trunk",[x,h/2,z],.24+rand()*.28,h,[.24,.157,.106]);
       crag("Layered cedar canopy",[x,h-2.0,z],[3.3+rand()*1.4,3.5+rand()*2.2,3.7],[.12,.265,.185]);
       if(i<4)crag("Mossy stone at cedar roots",[x-side*.57,0,z+.25],[.9,.35+rand()*.45,.8],[.23,.36,.26]);
     }
     for(const z of [3.8,.45,-2.05]){
       const x=side*(1.92+rand()*.17);
       box("Lantern cedar post",[x,.5,z],[.10,1,.10],[.30,.19,.12]);
       box("Amber lantern core",[x,1.06,z],[.23,.23,.23],[1,.65,.21]);
       box("Lantern cap",[x,1.21,z],[.31,.07,.31],[.18,.16,.12]);
     }
     box("Shrine gate timber pier",[side*1.91,1.44,-6.4],[.25,2.88,.25],[.46,.18,.12]);
   }
   for(let i=0;i<12;i++)plane("Slate stepping stone",[(rand()-.5)*.21,-.01,5.25-i*.75],[1.53+rand()*.14,.57],i%2?[.33,.39,.36]:[.39,.44,.40],(rand()-.5)*12);
   box("Shrine gate crossbeam",[0,2.91,-6.4],[4.8,.22,.33],[.47,.19,.13]);
   box("Shrine upper lintel",[0,3.18,-6.4],[5.0,.20,.42],[.22,.22,.17]);
   box("Cedar name tablet",[0,2.72,-6.22],[.52,.28,.07],[.74,.59,.34]);
 }
 if(key==="canyon") for(let i=0;i<8;i++){
   const h=1.2+rand()*2.7; box("Distant mesa",[-6+i*1.7,h/2,-8.7],[1.77,h,2.2],[.53,.29,.23],(rand()-.5)*15);
 }
 if(key==="terminal"){
   box("Far service wall",[0,1.9,-5.9],[11.2,3.8,.22],[.24,.31,.42]);
   box("Departure board",[0,2.51,-5.65],[2.42,1.25,.12],[.085,.13,.23]);
   for(let j=0;j<4;j++){
     box("Blue display rule",[-.25,2.9-j*.25,-5.58],[1.34,.053,.015],[.34,.72,.91]);
     box("Amber platform signal",[.76,2.9-j*.25,-5.57],[.23,.061,.02],[.93,.59,.21]);
   }
 }
 const a=route[0],b=route[1],c=route[2],camera=[
   {time:0,eye:[a.x-1.15,1.57,a.z+2.65],target:[a.x,.95,a.z-1.76],fov:62},
   {time:2,eye:[a.x-.72,1.60,a.z+1.85],target:[b.x,.99,b.z-.55],fov:59},
   {time:4,eye:[b.x-.32,1.64,b.z+1.62],target:[c.x,1.05,c.z-.45],fov:57},
   {time:6,eye:[b.x+.72,1.70,b.z+.74],target:[c.x,1.15,c.z-.55],fov:55}
 ];
 const night=/\b(night|midnight|moonlit|blue hour)\b/i.test(prompt),warm=/\b(dawn|sunset|golden hour|sunrise|dusk)\b/i.test(prompt),mist=/\b(fog(?:gy)?|mist(?:y)?|haze)\b/i.test(prompt);
 const sky=night?[.038,.071,.14]:warm?[.25,.30,.48]:p.sky.slice();
 const haze=night?[.21,.29,.43]:warm?[.88,.57,.36]:p.haze.slice();
 const name=typeof title==="string"&&title.trim()?title.trim().slice(0,80):alpine?"Highland Mountain Castle":p.title;
 return {theme:key,description:alpine?"Cliff-top citadel above a deep valley with a furnished courtyard":p.description,route,scene:{
   title:name,location:name,description:p.description,duration:6,objects,camera,
   lighting:{sun_direction:key==="terminal"?[.43,.79,.49]:[-.63,.65,.38],ambient:night?.48:key==="terminal"?.76:.67,key:night?.38:key==="terminal"?.42:.64,
     ambient_color:key==="terminal"?[.75,.88,1]:[.97,.91,.84],sun_color:key==="terminal"?[.63,.85,1]:[1,.91,.74],
     fog_near:mist?3:8,fog_far:alpine?(mist?52:76):mist?17:28,fog_strength:mist?.88:.63,fog_color:haze,sky_top:sky,sky_bottom:haze},
   characters:JSON.parse(JSON.stringify(characters)),props:[],
   environment:{look:p.description,cameraIntent:"One continuous moving camera, staged for foreground parallax and a clear walk lane."}
 }};
}
const api=Object.freeze({generate,list:()=>Object.entries(presets).map(([id,p])=>({id,title:p.title,description:p.description}))});
root.motionCastWorldGenerator=api;
if(typeof module==="object"&&module.exports)module.exports=api;
})(typeof window==="object"?window:globalThis);
