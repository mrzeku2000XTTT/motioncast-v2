const {test}=require("node:test");
const assert=require("node:assert/strict");
const motion=require("../src/v2-movement-review.js");
const blocking=require("../src/v2-blocking-sequence.js");
const seq=blocking.parse({world:"loft",fps:24,frames:288,actors:[{id:"relay"},{id:"copper"}]},
  "Relay and Copper rise, walk to the sofa, and sit on the couch.");
test("review cues follow the authored performer and are bounded",()=>{
  const relay=motion.cues(seq,"relay",288), copper=motion.cues(seq,"copper",288);
  assert.equal(relay.find(x=>x.id==="stop").frame,174);
  assert.ok(copper.find(x=>x.id==="stop").frame>174);
  assert.equal(relay.at(-1).id,"settle");
  assert.ok(relay.every((x,i)=>!i||relay[i-1].frame<=x.frame));
  assert.ok(motion.cues(seq,"relay",18).every(x=>x.frame<=17));
  assert.deepEqual(motion.cues(seq,"other",288),[]);
});
test("interrupted sit exposes its own beats without claiming contact",()=>{
  const plan={world:"loft",fps:24,frames:288,actors:[{id:"copper"}]};
  const interrupted=blocking.parse(plan,"Copper rises, walks to the sofa. Copper starts to sit on the sofa, stops halfway, and stands back up.");
  assert.deepEqual(motion.cues(interrupted,"copper",288).slice(-2).map(x=>x.id),["hesitate","stand"]);
});
test("locking copies camera vectors instead of mutating authored first frame",()=>{
  const frame={eye:[1,2,3],target:[4,5,6],up:[0,1,0],fov:52};
  const fixed=motion.cameraPose(frame);frame.eye[0]=999;fixed.target[0]=0;
  assert.equal(fixed.eye[0],1);assert.equal(frame.target[0],4);assert.equal(fixed.fov,52);
  assert.equal(motion.cameraPose(null),null);
});
