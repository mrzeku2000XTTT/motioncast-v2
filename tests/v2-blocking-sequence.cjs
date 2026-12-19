require("../src/v2-foot-gait");
const assert=require("node:assert/strict"),test=require("node:test");
const motion=require("../src/v2-blocking-sequence");
const groupPrompt="They rise from chairs, walk across the set, then sit on the sofa.";
const soloPrompt="Copper rises, walks across the set. Copper starts to sit on the sofa, stops halfway, then stands back up.";
const followPrompt="Relay follows Copper. "+soloPrompt;
const plan={world:"loft",fps:24,frames:288,actors:[{id:"relay"},{id:"copper"}]};
const actor=id=>({id,scale:1,pose:{5:[8,0,0]}});
test("demo executes a staggered two-performer rise, walk, and sit with distinct chair and sofa marks",()=>{
 const a=motion.parse(plan,groupPrompt);
 assert.equal(a.actors.length,2);assert.equal(motion.furniture(a).length,12);
 const f=(id,s)=>motion.sample(a,actor(id),s*24);
 assert.ok(f("relay",0).y<-.20);
 assert.ok(f("relay",2).y>-.04);
 const left=f("relay",4), later=f("relay",6);
 assert.ok(later.x<left.x-.3);
 assert.notDeepEqual(left.pose[11],later.pose[11]);
 assert.ok(a.actors[0].sitStart<a.actors[1].sitStart);
 assert.equal(f("relay",11).x,-3.3);assert.equal(f("copper",11).x,-2.45);
 assert.ok(f("relay",11).y<-.08);
 assert.ok(f("relay",11).pose[11][0]<-40);
 assert.deepEqual(f("relay",11),f("relay",11));
});
test("does not invent blocking from dialogue, other sets, or negated actions",()=>{
 assert.equal(motion.parse(plan,'Relay says: “Rise, walk to the couch and sit on the sofa.”'),null);
 assert.equal(motion.parse({...plan,world:"lab"},groupPrompt),null);
 assert.equal(motion.parse(plan,"They rise but do not walk, then sit on the couch."),null);
 assert.equal(motion.parse(plan,"Relay rises and walks to the sofa, then sits on the couch.").actors.length,1);
});
test("interrupted sit is named, hesitates above the seat, and returns to standing",()=>{
 const routine=motion.parse(plan,soloPrompt);
 assert.deepEqual(routine.actors.map(a=>a.id),["copper"]);
 const f=t=>motion.sample(routine,actor("copper"),t*24);
 assert.ok(f(8.7).y<f(7.97).y-.035);
 assert.deepEqual(f(8.61),f(8.84));
 assert.deepEqual(f(9.77),f(11));
 assert.deepEqual([f(11).z,f(11).y],[routine.actors[0].seat[1]+.32,-.01]);
 assert.equal(motion.parse(plan,'Relay says: “Copper starts to sit on the couch, stops halfway, then stands back up.”'),null);
});
test("prompted Loft follow derives a separate clear route and stays continuous at the reaction cut",()=>{
 const queue=require("../src/v2-performance-queue");
 const parsed=motion.parse(plan,followPrompt);
 const source=require("../src/locations.json")["film-loft"].scene;
 const doc={...source,objects:[...source.objects,...motion.furniture(parsed)]};
 const staged=motion.stageFollower(parsed,doc);
 assert.ok(staged.observer,"an actual clear follow route exists");
 const {solid}=queue.space(doc);
 let first=null,last=null,prev=null;
 for(let i=0;i<720;i++){
  const frame=i*24/60, a=motion.sample(staged,actor("relay"),frame),b=motion.sample(staged,actor("copper"),frame);
  assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>.7);
  assert.ok(!solid.some(o=>{const x=a.x-o.x,z=a.z-o.z;return Math.abs(x*o.c-z*o.s)<o.a+.26&&Math.abs(x*o.s+z*o.c)<o.b+.26;}));
  if(prev)assert.ok(Math.hypot(a.x-prev.x,a.z-prev.z)<.045);
  first??=a;last=prev=a;
 }
 assert.ok(Math.hypot(first.x-last.x,first.z-last.z)>1.5);
 assert.equal(staged.reactionCut,258);
});
