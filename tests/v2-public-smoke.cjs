"use strict";
const assert=require("node:assert/strict"),test=require("node:test"),vm=require("node:vm"),fs=require("node:fs");
test("standalone build contains only the V2 app with relative deployment paths",()=>{
  const html=fs.readFileSync("dist/index.html","utf8");
  assert.match(html,/MotionCast V2/);
  assert.match(html,/"three":"\.\/v2\/pbr-vendor/);
  assert.match(html,/src="\.\/v2\/workspace\.js"/);
  assert.doesNotMatch(html,/%%V2|reference-detector|return-v1|Load example reference|chatgpt\.site|x\.com\//);
  assert.equal(fs.existsSync(".openai"),false);
});
test("built browser runtime can direct and stage a neutral original scene without online services",()=>{
  const sandbox=vm.createContext({TextDecoder,TextEncoder});sandbox.window=sandbox;
  vm.runInContext(fs.readFileSync("dist/v2/runtime.js","utf8"),sandbox);
  sandbox.motionCastV2Base=require("../src/demo.json");sandbox.motionCastV2Locations=require("../src/locations.json");
  const director=sandbox.motionCastV2Director, stage=sandbox.motionCastV2Stage;
  const plan=director.plan(director.benchmarkPrompt);
  assert.equal(plan.title,"Studio Camera Rehearsal");
  assert.equal(plan.frames,720);
  assert.equal(stage.actorsAt(plan,48).length,2);
  assert.ok(stage.worldFor(plan).objects.length>20);
  const flags=sandbox.motionCastV2Director.plan("Create a seven-second scene on the Martian landing zone with Relay.");
  assert.equal(flags.world,"mars");
});
