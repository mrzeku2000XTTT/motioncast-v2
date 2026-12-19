"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const draft=require("../src/v2-camera-draft.js"),map=require("../src/v2-camera-map.js");
const pose=Object.freeze({eye:Object.freeze([1,2.4,6]),target:Object.freeze([0,1.2,.4]),fov:49});
const shot={start:0,end:120};
const freeze=values=>Object.freeze(values);

test("camera draft changes only horizontal framing and leaves the reference camera intact",()=>{
  const original=structuredClone(pose);
  assert.deepEqual(draft.reframe(pose,{}),pose);
  const orb=draft.reframe(pose,{orbit:36}),pan=draft.reframe(pose,{pan:.75}),aim=draft.reframe(pose,{aim:-.55}),dolly=draft.reframe(pose,{dolly:-40});
  const radius=c=>Math.hypot(c.eye[0]-c.target[0],c.eye[2]-c.target[2]);
  for(const c of [orb,pan,aim,dolly]){
    assert.notDeepEqual(c,pose);assert.ok(c.eye.concat(c.target).every(Number.isFinite));
    assert.equal(c.eye[1],pose.eye[1]);assert.equal(c.target[1],pose.target[1]);assert.equal(c.fov,pose.fov);
  }
  assert.deepEqual(orb.target,pose.target);
  assert.deepEqual(aim.eye,pose.eye);
  assert.ok(Math.abs(radius(orb)-radius(pose))<1e-8);
  assert.ok(Math.abs(radius(pan)-radius(pose))<1e-8);
  assert.ok(Math.abs(radius(dolly)/radius(pose)-.6)<1e-8);
  assert.deepEqual(pose,original);
});

test("invalid cameras are rejected and user inputs are bounded",()=>{
  assert.equal(draft.reframe(null),null);
  assert.equal(draft.reframe({eye:[0,0,0],target:[0,0,0]},{dolly:-50}),null);
  assert.deepEqual(draft.reframe(pose,{orbit:1000,pan:-1e9,aim:Infinity,dolly:NaN}),
    draft.reframe(pose,{orbit:65,pan:-1.8,aim:0,dolly:0}));
});

test("frozen draft matching rejects wrong revision, time, shot, and clips with the same local frame",()=>{
  const clip={},plan={},context={clip,plan,shot,local:12}, session={context,frame:132,revision:7};
  assert.equal(draft.matches(session,{...context},132,7),true);
  assert.equal(draft.matches(session,{...context},12,7),false);
  assert.equal(draft.matches(session,{...context},132,8),false);
  for(const key of ["clip","plan","shot","local"])assert.equal(draft.matches(session,{...context,[key]:{}},132,7),false,key);
});

test("one proposed key at frozen local time preserves all existing edits, and a replacement never doubles it",()=>{
  const old=freeze({0:freeze([{frame:2,offset:freeze([.6,0,0,0])}]),120:freeze([{frame:141,offset:freeze([-.7,.9,0,0])}])});
  const previous=structuredClone(old);
  const context={plan:{cameraEdits:old},shot,local:67};
  const adjusted=draft.reframe(pose,{orbit:20,dolly:-20,pan:.25,aim:.35});
  const next=draft.commit(map,context,pose,adjusted);
  assert.ok(next);
  assert.notEqual(next,old);
  assert.deepEqual(next[0].map(k=>k.frame),[2,67]);
  assert.deepEqual(next[120],old[120]);
  assert.deepEqual(old,previous);
  const restored=map.restore(JSON.parse(JSON.stringify(next)),[shot,{start:120,end:200}]);
  const reapplied=map.apply(pose,map.sample(restored,shot,67));
  assert.ok(reapplied.eye.concat(reapplied.target).every((v,i)=>Math.abs(v-adjusted.eye.concat(adjusted.target)[i])<1e-7));
  const replacement=draft.commit(map,{...context,plan:{cameraEdits:next}},pose,draft.reframe(pose,{orbit:13}));
  assert.deepEqual(replacement[0].map(k=>k.frame),[2,67]);
  assert.notDeepEqual(replacement[0][1].offset,next[0][1].offset);
});

test("outside key limits reject edits without mutating an existing camera strip",()=>{
  const full=Object.freeze({0:Array.from({length:64},(_,frame)=>freeze({frame,offset:freeze([1,0,0,0])}))});
  const context={plan:{cameraEdits:full},shot,local:80};
  const adjusted=draft.reframe(pose,{pan:1});
  assert.equal(draft.commit(map,context,pose,adjusted),null);
  assert.equal(draft.commit(map,{...context,local:200},pose,adjusted),null);
  assert.equal(draft.commit(map,context,pose,{...pose,eye:[1000,2.4,6]}),null);
  assert.equal(full[0].length,64);
});
