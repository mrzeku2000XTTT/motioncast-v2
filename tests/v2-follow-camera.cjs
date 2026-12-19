const {test}=require("node:test"),assert=require("node:assert/strict");
const {follow}=require("../src/v2-game-mode.js");
const cam=d=>({eye:[0,0,d],target:[0,0,0],fov:59});
test("follow retracts instantly, eases outward on the safe ray, and resets cleanly",()=>{
 assert.equal(follow(cam(.69),3.11,.016).distance,.69);
 assert.equal(follow(cam(3.11),undefined,0).distance,3.11);
 for(const fps of [30,60,120]){
   let d=.69,result;
   for(let i=0;i<fps/5;i++){
     result=follow(cam(3.11),d,1/fps);
     assert.ok(result.distance>=d&&result.distance<=3.11);d=result.distance;
   }
   assert.ok(Math.abs(d-follow(cam(3.11),.69,.2).distance)<1e-10);
   assert.equal(result.camera.fov,59);
   assert.deepEqual(result.camera.eye,[0,0,d]);
 }
});
