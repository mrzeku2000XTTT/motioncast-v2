const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const world=vm.createContext({console});world.window=world;world.self=world;
for(const file of ["rig-timeline","extra-motions","v2-character-draw","v2-foot-gait","v2-blocking-sequence","v2-game-crouch","v2-game-crouch-presets","v2-game-mode","v2-game-jump-preset","v2-performance-presets","v2-performance-queue"]){
 vm.runInContext(fs.readFileSync("src/"+file+".js","utf8"),world);
}
const rig=require("../src/explorer.json"),queue=world.motionCastV2PerformanceQueue,jump=world.motionCastV2GameJumpPreset,game=world.motionCastV2GameMode;
const actor={id:"relay",x:0,y:0,z:0,yaw:0,scale:1,pose:{},clip:"pose"};
const plan={fps:24,frames:240,actors:[actor]};
const floor={type:"plane",name:"Studio floor",center:[0,0,0],size:[8,8]}, always=()=>[actor];
test("Jump and land is an editable stationary movement and rejects low or missing clearance",()=>{
 assert.equal(queue.find("Jump and land").id,jump.id);
 const listed=queue.parse(plan,"At 1 second, Movement Relay: jump and land.").cues;
 assert.equal(listed.length,1);assert.equal(listed[0].startFrame,24);
 assert.equal(listed[0].endFrame-listed[0].startFrame,Math.round(1.40*24));
 const floorOnly={objects:[floor]};
 assert.equal(queue.compile(plan,listed,always,()=>floorOnly).cues.length,1);
 const roof={type:"box",name:"Low lintel",center:[0,2.18,0],size:[1.3,.20,1.3]};
 const low={objects:[floor,roof]};
 assert.match(queue.compile(plan,listed,always,()=>low).skipped[0]?.reason,/overhead clearance/);
 const beside={objects:[floor,{...roof,center:[2,2.18,0]}]};
 assert.equal(queue.compile(plan,listed,always,()=>beside).cues.length,1);
 const empty={objects:[]};
 assert.match(queue.compile(plan,listed,always,()=>empty).skipped[0]?.reason,/level floor/);
 const cut={objects:[floor]};
 assert.match(queue.compile(plan,listed,always,f=>f<30?floorOnly:cut).skipped[0]?.reason,/location cut/);
});
test("both render frames and the live Game Mode are consistent with the same jump arc",()=>{
 const req=queue.request(plan,actor.id,jump.id,24), doc={objects:[floor]};
 const c=queue.compile(plan,[req],always,()=>doc).cues;
 const at=(u)=>queue.sample(c,actor,24+(req.endFrame-24)*u,rig);
 for(const fps of [30,60]){
   let peakTop=0,peakRoot=0,minPrepY=0,minLandingY=0, airborne=0;
   for(let i=0;i<=Math.round(fps*jump.duration);i++){
     const u=i/fps/jump.duration,p=at(u), boot=world.motionCastV2BootBottom(rig,p);
     const mesh=world.motionCastActorMeshBounds(rig,p,0);
     assert.ok(Number.isFinite(boot)&&boot>=-1e-5,"actual boot over floor");
     assert.ok(mesh.min[1]>=-1e-5,"no rig geometry through floor");
     assert.equal(p.x,0);assert.equal(p.z,0);
     if(boot>.07)airborne++;
     peakTop=Math.max(peakTop,mesh.max[1]);peakRoot=Math.max(peakRoot,p.y);
     if(u<.17)minPrepY=Math.min(minPrepY,p.y);
     if(u>.67)minLandingY=Math.min(minLandingY,p.y);
   }
   assert.ok(airborne>fps*.55);
   assert.ok(minPrepY<-.07&&minLandingY<-.095,"preparation and landing flex are both visible");
   assert.ok(peakTop>2.25&&peakTop<2.40);
   const s=game.create(actor,{room:doc});let livePeak=0;
   for(let i=0;i<fps*1.4;i++){
    game.step(s,{jump:i===0},1/fps);
    livePeak=Math.max(livePeak,s.elevation);
   }
   assert.ok(Math.abs(livePeak-peakRoot)<.015,"timeline arc differs from live Game Mode");
 }
 const end=at(1);
 assert.equal(end.x,0);assert.equal(end.y,0);assert.equal(end.z,0);
 assert.equal(Object.keys(end.pose).length,0);
});

test("all three Game Mode moves parse and queue together with grounded clearance",()=>{
 const prose="At 1 second, Movement Relay: Jump and Land. At 3 seconds, Movement Relay: Game Crouch and Rise. At 6 seconds, Movement Relay: Game Crouch Walk.";
 const raw=queue.parse(plan,prose);
 assert.deepEqual([...raw.cues].map(c=>c.presetId),["jump-land","game-crouch-rise","game-crouch-walk"]);
 const demo={objects:[floor]}, compiled=queue.compile(plan,raw.cues,always,()=>demo);
 assert.deepEqual([...compiled.skipped],[]);
 const p=queue.sample(compiled.cues,actor,plan.frames-1,rig);
 assert.ok(Math.abs(p.z-1.48)<1e-9&&p.x===0&&p.y===0);
 assert.equal(Object.keys(p.pose).length,0);
 const obstruction={objects:[floor,{type:"box",name:"Crate",center:[0,.45,1.43],size:[.55,.9,.6]}]};
 const blocked=queue.compile(plan,[raw.cues[2]],always,()=>obstruction);
 assert.match(blocked.skipped[0]?.reason,/clear floor/);
});
