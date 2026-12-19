const {test}=require("node:test"), assert=require("node:assert/strict");
const q=require("../src/v2-game-quality.js");
const base={width:1280,height:720};
test("performance mode halves both dimensions without touching base or aspect",()=>{
 assert.deepEqual(q.resolution(base,q.create("performance")),{width:640,height:360});
 assert.deepEqual(base,{width:1280,height:720});
 assert.deepEqual(q.resolution({width:540,height:720},q.create("performance")),{width:270,height:360});
});
test("auto reduces a struggling preview, recovers only after sustained fast frames",()=>{
 const s=q.create();
 for(let i=0;i<68;i++)q.sample(s,1/32);
 assert.equal(s.tier,1);assert.equal(s.fps,32);
 for(let i=0;i<372;i++)q.sample(s,1/60);
 assert.equal(s.tier,2);assert.ok(s.fps>=57);
});
test("visible stalls count and explicitly excluded hidden intervals do not",()=>{
 const s=q.create();
 assert.equal(q.sample(s,0),false);assert.equal(s.frames,0);
 assert.equal(q.sample(s,1.1),true);assert.equal(s.lastLong,1);assert.equal(s.lastWorst,1.1);
 assert.equal(q.resolution({width:400,height:240},s).height,240);
});
test("slow render frames catch up with bounded physics slices, not one big step",()=>{
  const slices=q.physicsSlices(.125);
  assert.equal(slices.length,2);
  assert.ok(slices.every(x=>x>0&&x<=.075));
  assert.equal(slices.reduce((a,b)=>a+b,0),.125);
  assert.ok(Math.abs(q.physicsSlices(5).reduce((a,b)=>a+b,0)-.25)<1e-12);
  assert.deepEqual(q.physicsSlices(-1),[]);
});
