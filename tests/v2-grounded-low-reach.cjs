"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const scene=vm.createContext({console});scene.window=scene;
for(const f of ["rig-timeline","extra-motions","v2-character-draw","v2-walk-upper-body","v2-foot-gait","v2-blocking-sequence","world-generator","v2-worlds-space","v2-worlds-land","v2-stage","v2-requested-cast","v2-director","v2-grounded-low-reach","v2-performance-presets","v2-performance-queue"]){
 vm.runInContext(fs.readFileSync("src/"+f+".js","utf8"),scene,{filename:f});
}
scene.motionCastV2Locations=require("../src/locations.json");scene.motionCastV2Base=require("../src/demo.json");
const stage=scene.motionCastV2Stage, cue=scene.motionCastV2PerformanceQueue, low=scene.motionCastV2GroundedLowReach, rig=require("../src/explorer.json");
const sub=(a,b)=>a.map((x,i)=>x-b[i]), plus=(a,b)=>a.map((x,i)=>x+b[i]), norm=a=>Math.hypot(...a);
function rotate(p,[x=0,y=0,z=0]){
 const [a,b,c]=[x,y,z].map(n=>n*Math.PI/180);
 let q=[p[0],p[1]*Math.cos(a)-p[2]*Math.sin(a),p[1]*Math.sin(a)+p[2]*Math.cos(a)];
 q=[q[0]*Math.cos(b)+q[2]*Math.sin(b),q[1],-q[0]*Math.sin(b)+q[2]*Math.cos(b)];
 return [q[0]*Math.cos(c)-q[1]*Math.sin(c),q[0]*Math.sin(c)+q[1]*Math.cos(c),q[2]];
}
// Evaluate actual baked vertex bindings with the same Euler rotation order as
// v2-character-draw, rather than confusing joint heads with visible geometry.
function skin(a,j,p){
 const G=rig.rig.joints;
 while(j>=0){
  p=plus(rotate(sub(p,G[j].head),a.pose[j]||a.pose[G[j].name]||[]),G[j].head);j=G[j].parent;
 }
 return plus([a.x,a.y,a.z],rotate(p.map(x=>x*a.scale),[0,a.yaw,0]));
}
const map=(a,id)=>rig.rig.rest.filter((_,i)=>rig.rig.vertexJoints[i]===id).map(p=>skin(a,id,p));
const footCenter=(a,id)=>map(a,id).reduce((p,v,_,all)=>p.map((x,i)=>x+v[i]/all.length),[0,0,0]);
test("Bend and reach holds actual boot meshes while one hand reaches down and forward, then returns",()=>{
 const {sample,apply}=low,solver=scene.motionCastV2BlockingSequence;
 const p={pose:{},x:0,y:0,z:0,yaw:0,scale:1,clip:"pose"};
 function moved(u){
  const s=sample(u),pose={...s.pose};
  apply(pose,p,s,solver);
  const a={...p,pose,x:s.dx,y:s.dy,z:s.dz};
  const min=scene.motionCastV2BootBottom(rig,a);if(min<0)a.y-=min;
  return a;
 }
 const rest=moved(0), end=moved(1);
 assert.deepEqual([end.x,end.y,end.z],[rest.x,rest.y,rest.z]);
 const feet=[13,16].map(j=>footCenter(rest,j));
 const r0=Math.min(...map(rest,10).map(v=>v[1]));
 let handMin=r0,rFront=-Infinity,otherAtLow=Infinity,maxFootShift=0;
 for(const fps of [24,30,60]){
  let last=null;
  for(let i=0;i<=Math.ceil(fps*low.duration);i++){
   const t=i/(fps*low.duration),a=moved(t);
   const right=map(a,10),left=map(a,7),handY=Math.min(...right.map(v=>v[1]));
   assert.ok(scene.motionCastV2BootBottom(rig,a)>=-1e-6,"boots above floor");
   assert.ok(handY>.22,"reaching hand should not clip floor");
   assert.ok(a.y>-.27,"hinge is not collapsed torso");
   for(const [i,id] of [13,16].entries()){
    const actual=footCenter(a,id);
    maxFootShift=Math.max(maxFootShift,norm(sub(actual,feet[i])));
    assert.ok(Math.abs(actual[0]-feet[i][0])<.0016&&Math.abs(actual[2]-feet[i][2])<.0022,"both soles remain planted at "+t+": "+sub(actual,feet[i]));
   }
   handMin=Math.min(handMin,handY);
   if(t>.57&&t<.64){
    rFront=Math.max(rFront,...right.map(v=>v[2]));
    otherAtLow=Math.min(otherAtLow,...left.map(v=>v[1]));
   }
   if(last)assert.ok(Math.abs(last-handY)<(fps>=60?.019:.045),"no hand snap between frames");
   last=handY;
  }
 }
 assert.ok(r0-handMin>.23,"reaching hand travels substantially down");
 assert.ok(moved(.57).pose[2][0]>38,"torso genuinely hinges");
 assert.ok(rFront>.34,"the hand reaches ahead of both planted feet: "+rFront+" y="+handMin+" other="+otherAtLow);
 assert.ok(otherAtLow-handMin>.07,"working hand lower: "+handMin+" other="+otherAtLow);
 const hold=moved(.58);
 assert.ok(Math.min(...map(hold,7).map(v=>v[1]))-Math.min(...map(hold,10).map(v=>v[1]))>.07,"the held profile clearly shows which hand reaches");
 assert.ok(maxFootShift<.009,"support transition not visibly drifting");
});
test("Bend and reach is an editable 2.65-second cue in a floor scene",()=>{
 const prompt="Create an 8-second underground memory restoration laboratory scene with one robot named Relay. At 1 second, Movement Relay: Bend and reach.";
 const plan=scene.motionCastV2RequestedCast.apply(scene.motionCastV2Director.plan(prompt),prompt);
 const doc=stage.worldFor(plan), actors=f=>stage.actorsAt(plan,f);
 const parsed=cue.parse(plan,prompt),staged=cue.compile(plan,parsed.cues,actors,()=>doc);
 assert.equal(staged.cues.length,1,JSON.stringify(staged.skipped));assert.deepEqual([...parsed.warnings],[]);
 const [move]=staged.cues, f=move.startFrame+(move.endFrame-move.startFrame)*.58;
 assert.equal(move.presetId,"bend-reach");assert.equal(move.endFrame-move.startFrame,Math.round(plan.fps*2.65));
 const a=actors(f).find(a=>a.id==="relay"),target=cue.sample(staged.cues,a,f,rig);
 assert.ok(target.y<a.y-.18 && target.pose[2][0]>36);
 assert.ok(scene.motionCastV2BootBottom(rig,target)>=-1e-6);
 assert.ok(Math.min(...map(target,10).map(v=>v[1]))<.55);
});
