const test=require("node:test"),assert=require("node:assert/strict"),t=require("../src/v2-take");
test("closed pause does not add time and resumes with a hard cut at next frame",()=>{
  let x=t.begin(7,30);
  x=t.pause(x,13); assert.equal(x.at,14);
  x=t.angle(x,"right"); assert.equal(t.at(x,14),"original");
  x=t.resume(x); assert.equal(t.at(x,13.999),"original");assert.equal(t.at(x,14),"right");
  x=t.finish(x,17); assert.equal(x.end-x.start,11);
  assert.deepEqual(x.cuts,[{frame:14,angle:"right"}]);
  for(const [fps,first] of [[30,9],[60,18]]){
    assert.equal(t.sourceFrame(0,24,fps,x.start,x.end),7);
    assert.equal(t.at(x,t.sourceFrame(first-1,24,fps,x.start,x.end)),"original");
    assert.equal(t.at(x,t.sourceFrame(first,24,fps,x.start,x.end)),"right");
    assert.ok(t.sourceFrame(999,24,fps,x.start,x.end)<18);
  }
});
test("changing the paused preview then finishing never inserts the uncommitted angle",()=>{
  const x=t.angle(t.pause(t.begin(0,48),11),"left");
  const save=t.finish(x,42);
  assert.equal(save.end,12);assert.deepEqual(save.cuts,[]);
  const cam={eye:[0,2,5],target:[0,1,0],fov:50};
  assert.equal(t.camera(cam,"original"),cam);
  assert.notDeepEqual(t.camera(cam,"left").eye,cam.eye);
  assert.deepEqual(t.camera(cam,"high").target,cam.target);
});
