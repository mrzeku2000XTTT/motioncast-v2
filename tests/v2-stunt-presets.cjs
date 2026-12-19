"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const context=(withStunts)=>{
 const w=vm.createContext({console});w.window=w;
 const scripts=["rig-timeline","extra-motions","v2-character-draw","v2-foot-gait","v2-blocking-sequence","world-generator","v2-worlds-space","v2-worlds-land","v2-stage","v2-requested-cast","v2-director","v2-game-crouch","v2-game-crouch-presets","v2-game-jump-preset","v2-kneel","v2-grounded-low-reach",...(withStunts?["v2-stunt-presets"]:[]),"v2-performance-presets","v2-performance-queue"];
 for(const f of scripts)vm.runInContext(fs.readFileSync("src/"+f+".js","utf8"),w,{filename:f});
 w.motionCastV2Base=require("../src/demo.json");w.motionCastV2Locations=require("../src/locations.json");
 return w;
};
const w=context(true),rig=require("../src/explorer.json"), lib=w.motionCastV2PerformancePresets,queue=w.motionCastV2PerformanceQueue;
const ids=["stunt-guard","stunt-feint","stunt-recoil"], category="Fight Choreography",native=a=>JSON.parse(JSON.stringify(a));
test("Fight Choreography adds only three explicit standalone presets and leaves all old presets unchanged",()=>{
 const old=context(false).motionCastV2PerformancePresets;
 const got=lib.list.filter(x=>x.category===category);
 assert.deepEqual(Array.from(got,x=>x.id),ids);
 assert.deepEqual(Array.from(got,x=>x.duration),[1.28,.92,1.12]);
 assert.deepEqual(native(lib.list.filter(x=>x.category!==category)),native(old.list));
 for(const p of old.list)for(const u of [0,.18,.53,.82,1])assert.deepEqual(native(lib.sample(p.id,u)),native(old.sample(p.id,u)));
 for(const id of ids){
  const a=lib.sample(id,0),b=lib.sample(id,1);
  assert.deepEqual(native(a),native(b));assert.deepEqual(native(a.pose),{});
  assert.equal(lib.groundedMove(id),null,"do not invoke foot/interaction systems");
 }
 assert.equal(new Set(ids.map(id=>JSON.stringify(lib.sample(id,.44).pose))).size,3);
});
test("stunt cues compile independently, drive both hands and never move another actor or the feet",()=>{
 const prompt="Create a 7-second scene in the Film Loft with Relay and Copper. At 0.5 second, Movement Relay: Stunt guard. At 2.2 seconds, Movement Relay: Stunt feint. At 4 seconds, Movement Copper: Stunt recoil.";
 const stage=w.motionCastV2Stage,plan=w.motionCastV2RequestedCast.apply(w.motionCastV2Director.plan(prompt),prompt);
 const room=stage.worldFor(plan), actors=f=>stage.actorsAt(plan,f);
 const parsed=queue.parse(plan,prompt),program=queue.compile(plan,parsed.cues,actors,()=>room);
 assert.deepEqual(native(parsed.warnings),[]);assert.deepEqual(Array.from(program.cues,p=>p.presetId),ids);assert.deepEqual(native(program.skipped),[]);
 const unrequested="Relay moves his hands and Copper raises her arms. Relay says: “Movement Relay: Stunt guard.”";
 assert.equal(queue.parse(plan,unrequested).cues.length,0);
 for(const cue of program.cues)for(const fps of [24,30,60]){
  const n=Math.ceil((cue.endFrame-cue.startFrame)*fps/plan.fps);
  let observed=0,prev=null;
  for(let i=1;i<n;i++){
   const f=cue.startFrame+i*plan.fps/fps;if(f>=cue.endFrame)break;
   const base=actors(f);
   for(const actor of base){
    const out=queue.sample(program.cues,actor,f,rig);
    if(actor.id!==cue.actorId){assert.equal(out,actor);continue;}
    assert.equal(out.x,actor.x);assert.equal(out.z,actor.z);assert.equal(out.y,actor.y);assert.equal(out.yaw,actor.yaw);
    for(const j of [0,1,11,12,13,14,15,16])assert.deepEqual(native(out.pose[j]??[]),native(actor.pose[j]??[]));
    assert.ok(w.motionCastV2BootBottom(rig,out)>=-1e-6);
    assert.equal(w.motionCastV2BootBottom(rig,out),w.motionCastV2BootBottom(rig,actor));
    observed=Math.max(observed,Math.abs((out.pose[5]?.[0]||0)-(actor.pose[5]?.[0]||0)),Math.abs((out.pose[8]?.[0]||0)-(actor.pose[8]?.[0]||0)));
    if(prev)assert.ok(Math.abs((out.pose[5]?.[0]||0)-(prev.pose[5]?.[0]||0))<23,"no one-frame arm snap");
    prev=out;
   }
  }
  assert.ok(observed>32,"hands communicate a reasoned stage pose, not an invisible change");
 }
});
