"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const followups=require("../src/v2-followups.js");
const sun=require("../src/v2-sun-track.js");
const lighting=require("../src/v2-scene-lighting.js");
const fabricator=require("../src/v2-fabricator.js");
require("../src/v2-props.js");
require("../src/v2-layout.js");
const props=JSON.parse(fs.readFileSync(path.join(__dirname,"../src/props.json"),"utf8"));
const scene=()=>({
  title:"Original scene",world:"loft",fps:24,frames:120,aspect:16/9,
  shots:[{start:0,end:120,motion:"hold",kind:"wide"}],
  actors:[{id:"relay"}],dialogue:[{speaker:"relay",text:"Keep these words."}],
  performance:[{actor:"relay",start:12,end:90,action:"recoil"}],
  placementEdits:[{id:"prop:case",dx:.2,dy:0,dz:.1}],
  references:[{name:"room.png"}],
  sceneGraph:{objects:[{name:"Desk"}]},
  sunTrack:sun.parse("Sunlight moves across the room.",5)
});
test("exact dark mode adjusts scene lighting and cancels prior sunlight without replacing anything else",()=>{
  const plan=scene(),snapshot=structuredClone(plan);
  const result=followups.apply(Object.freeze(plan),"dark mode");
  assert.equal(result.ok,true);
  assert.deepEqual(result.plan.lightingDirection,{id:"dark",label:"Night mode"});
  assert.equal(result.plan.sunTrack,undefined);
  const night=lighting.apply({objects:[]},result.plan.lightingDirection).lighting;
  const day=lighting.apply({objects:[]},"bright daylight").lighting;
  assert.ok(night.ambient<day.ambient/4);
  assert.ok(night.sun_color[2]>night.sun_color[0]);
  assert.ok(night.sky_top[2]>night.sky_top[0]&&night.sky_top[2]<.05);
  for(const mode of ["dark","dark mode","night mode","at night"])assert.equal(lighting.parse(mode).id,"dark");
  for(const name of Object.keys(plan).filter(k=>k!=="sunTrack"))
    assert.strictEqual(result.plan[name],plan[name],name);
  assert.deepEqual(plan,snapshot);
});
test("natural lighting follow-ups and requested sunset keep the original duration",()=>{
  for(const [text,id] of [["Switch to bright daylight","daylight"],["Make the room moonlit, please","moonlit"],["Use candlelight","candlelit"],["warm lighting","warm"]]){
    const change=followups.apply(scene(),text);
    assert.equal(change.plan.lightingDirection.id,id,text);
    assert.equal(change.plan.sunTrack,undefined,text);
  }
  const before=scene();
  const result=followups.apply(before,"The sun sets.");
  assert.deepEqual(result.plan.sunTrack,{mode:"sunset",duration:5,label:"Sunset lighting"});
  assert.equal(result.plan.shots,before.shots);
});
test("compound additions yield composable directions and leave the original scene plan intact",()=>{
  const before=scene();
  const result=followups.apply(before,"Dark mode and add a floor lamp. Put a blue crate on the right.");
  assert.equal(result.ok,true);
  assert.equal(result.plan.followupProps.length,2);
  assert.deepEqual(result.propAdditions.map(x=>x.family),["catalog","procedural"]);
  assert.equal(result.propDirection,"add a floor lamp. Add a blue crate on the right.");
  assert.equal(result.plan.lightingDirection.id,"dark");
  assert.equal(result.plan.shots,before.shots);
  assert.equal(result.plan.actors,before.actors);
  const frameDoc={objects:[]};
  const withLamp=globalThis.motionCastV2Layout.place(frameDoc,result.propAdditions[0].text,props,result.plan);
  const withCrate=fabricator.compose(withLamp.doc,result.propAdditions[1].text);
  assert.equal(withLamp.assets[0].id,"floor-lamp");
  assert.equal(withCrate.assets[0].kind,"crate");
  assert.equal(withCrate.assets[0].placement,"right");
  assert.ok(withCrate.doc.objects.length>withLamp.doc.objects.length);
  assert.equal(before.followupProps,undefined);
});
test("unsupported or mixed edits do not partially mutate the scene",()=>{
  const plan=scene(),snapshot=structuredClone(plan);
  for(const text of ["Replace the entire set","don't use dark mode","make Relay walk","add a violin beside the crate","add a crate and a photobombing giraffe","add a crate with animation","dark mode and remove Relay","dark mode. Load a repo from https://example.com","add a textured box"]){
    assert.equal(followups.apply(plan,text).ok,false,text);
    assert.deepEqual(plan,snapshot,text);
  }
  assert.equal(followups.apply(null,"dark mode").ok,false);
});
