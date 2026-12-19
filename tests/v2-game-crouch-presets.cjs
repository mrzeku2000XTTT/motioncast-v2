"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
globalThis.window=globalThis;
require("../src/rig-timeline.js");require("../src/v2-character-draw.js");
require("../src/v2-foot-gait.js");require("../src/v2-game-crouch.js");
const solver=require("../src/v2-blocking-sequence.js"),rig=require("../src/explorer.json");
const {list:[rise,walk]}=require("../src/v2-game-crouch-presets.js");
const rest={id:"relay",pose:{},x:0,y:0,z:0,yaw:0,scale:1,clip:"pose"};
function sampled(cue,u,actor=rest){
 const raw=cue.sample(u),pose={}, y=cue.apply(pose,actor,raw,solver,rig);
 return {...actor,pose,y,z:raw.dz};
}

test("stationary Game Crouch holds the low position, then rises without drifting",()=>{
 assert.equal(rise.duration,2.10);
 assert.equal(rise.requireFloor,true);
 const first=sampled(rise,0), low=sampled(rise,.30), hold=sampled(rise,.68), last=sampled(rise,1);
 assert.deepEqual(low,hold);
 assert.ok(low.y<-.41&&low.pose[12][0]>105);
 assert.equal(low.z,0);assert.equal(first.y,0);assert.equal(last.y,0);
 assert.ok(rise.clearanceHeight(rise.sample(.5))<1.35);
});

test("Game Crouch Walk lowers before movement, holds low through all travel and settles both feet",()=>{
 assert.equal(walk.duration,3.20);
 assert.equal(walk.requireFloor,true);
 assert.equal(walk.sample(.21).dz,0);
 assert.equal(walk.sample(.84).dz,1.48);
 assert.equal(walk.sample(1).dz,1.48);
 let prior=0,largestStep=0,distinct=false;
 for(let i=0;i<=192;i++){
   const u=i/192,q=walk.sample(u);
   assert.ok(q.dz>=prior);
   largestStep=Math.max(largestStep,q.dz-prior);
   if(q.dz>0&&q.dz<1.48){
      assert.equal(q.crouchDepth,1);
      const offsets=walk.supportOffsets(q,rest);
      assert.ok(offsets.every(o=>Math.abs(o.dz)<.38));
      distinct ||= Math.abs(offsets[0].dz-offsets[1].dz)>.12;
   }
   prior=q.dz;
 }
 assert.ok(largestStep<.016&&distinct);
 assert.equal(walk.sample(1).crouchDepth,0);
 assert.ok(walk.supportOffsets(walk.sample(.84),rest).every(o=>o.dz===0));
});

test("both Game Mode presets keep the rig boot soles near the floor at 30 and 60 fps",()=>{
 for(const frameRate of [30,60])for(const cue of [rise,walk])for(const scale of [.66,1,1.32]){
   const body={...rest,scale};
   for(let f=0;f<=Math.round(cue.duration*frameRate);f++){
      const u=f/(cue.duration*frameRate),pose=sampled(cue,u,body);
      const below=globalThis.motionCastV2BootBottom(rig,pose);
      assert.ok(below>-.013*scale&&below<.040*scale,
        `${cue.id} ${frameRate}fps scale ${scale} frame ${f}: sole ${below}`);
   }
 }
});
