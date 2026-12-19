const {test}=require("node:test"), assert=require("node:assert/strict");
const game=require("../src/v2-game-mode.js"), run=require("../src/v2-relay-run.js");
const room=require("../src/locations.json")["film-loft"].scene;
const at=([x,z])=>({x,z,elevation:0});
test("clock starts explicitly; locked exit, three distinct pickups and one win",()=>{
 const s=run.create(30);assert.equal(s.remaining,30);
 run.advance(s,at(run.course.cells[0]),.1);assert.equal(s.remaining,30);
 s.status="active";run.advance(s,at(run.course.exit),.1);assert.equal(s.status,"active");
 for(const point of run.course.cells){assert.equal(run.advance(s,at(point),.1),true);assert.equal(run.advance(s,at(point),.1),false);}
 assert.equal(run.advance(s,at(run.course.exit),.1),true);assert.equal(s.status,"won");
 const held=s.remaining;run.advance(s,at(run.course.exit),.25);assert.equal(s.remaining,held);
 assert.deepEqual(run.create(60).collected,[false,false,false]);
});
test("timeout prevents pickup or win and visual beacons are session only",()=>{
 const s=run.create();s.remaining=.04;s.status="active";
 assert.equal(run.advance(s,at(run.course.cells[0]),.05),true);assert.equal(s.status,"lost");
 assert.deepEqual(s.collected,[false,false,false]);assert.equal(run.objects(s).length,9);
});
test("actual MotionCast actor can navigate the authored route with collisions enabled",()=>{
 const start=run.course.spawn, actor=game.create({id:"relay",...start,scale:1},{room}), session=run.create(45);
 session.status="active";
 for(const point of [...run.course.cells,run.course.exit]){
   let steps=0;
   for(;steps<600;steps++){
     const dx=point[0]-actor.x,dz=point[1]-actor.z;
     if(Math.hypot(dx,dz)<.18)break;
     actor.viewYaw=Math.atan2(dx,dz);
     game.step(actor,{forward:1},1/60);run.advance(session,actor,1/60);
   }
   assert.ok(steps<600,"route could not reach "+point);
 }
 assert.equal(session.status,"won");
 assert.ok(session.remaining>30);
});
