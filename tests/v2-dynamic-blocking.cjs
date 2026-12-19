require("../src/v2-foot-gait");
const assert=require("node:assert/strict"),test=require("node:test");
require("../src/v2-blocking-sequence");
const b=require("../src/v2-dynamic-blocking");
const motionPrompt="At 1 second, Copper walks toward Relay and stops. At 3.5 seconds, Relay steps back. At 5.5 seconds, Copper crouches. At 8.5 seconds, Copper stands back up.";
const plan={world:"loft",fps:24,frames:288,actors:[{id:"relay"},{id:"copper"}]};
const actor=id=>({id,x:0,z:0,y:0,scale:1,pose:{5:[8,0,0]}});
test("positions and joints change at the demo's specified beats, then hold",()=>{
 const stage=b.parse(plan,motionPrompt);
 assert.deepEqual(stage.cues.map(a=>[a.kind,a.start]),[["approach",1],["back",3.5],["crouch",5.5],["stand",8.5]]);
 assert.deepEqual(stage.warnings,[]);
 const point=(id,s)=>b.sample(stage,actor(id),s*24);
 assert.ok(point("copper",2.3).x<point("copper",1).x-.25);
 assert.notDeepEqual(point("copper",2.3).pose[11],point("copper",2.7).pose[11]);
 assert.ok(point("relay",4.5).x<point("relay",3.5).x-.5);
 assert.ok(point("copper",7).y<-.28);
 assert.ok(point("copper",10).y>-.025);
 assert.equal(point("copper",7).x,point("copper",10).x);
 assert.ok(Math.abs(point("copper",8.5).y-point("copper",8.50001).y)<.001);
});
test("crouch stays planted and unrequested or overlapping cues do not silently run",()=>{
 const cues=b.parse(plan,'At 2 seconds, Relay crouches to inspect the floor. At 2.5 seconds, Relay steps back. At 11.5 seconds, Copper steps back. Copper says: “At 5 seconds, Copper crouches.”');
 assert.equal(cues.cues.length,1);
 assert.equal(cues.warnings.length,2);
 assert.equal(b.sample(cues,actor("relay"),260).y,b.sample(cues,actor("relay"),160).y);
 assert.equal(b.parse({...plan,world:"lab"},motionPrompt),null);
});
