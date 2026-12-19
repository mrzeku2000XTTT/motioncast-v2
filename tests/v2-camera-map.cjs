const test=require('node:test'),assert=require('node:assert/strict'),map=require('../src/v2-camera-map');
test('map axes invert and change XZ placement without altering camera heights or authored FOV',()=>{
  assert.deepEqual(map.world(...map.project([5,2,-4])),[5,-4]);
  const original={eye:[1,2,4],target:[0,1,0],fov:42};
  const edit=map.offset(original,[1.5,2,3],[-1,1,0]);
  assert.deepEqual(edit,[.5,-1,-1,0]);
  assert.deepEqual(map.apply(original,edit),{eye:[1.5,2,3],target:[-1,1,0],fov:42});
  const later={...original,eye:[1,2,3]};
  assert.deepEqual(map.apply(later,edit).eye,[1.5,2,2]);
  assert.equal(map.offset(original,[1,2,4],[1,2,4]),null);
});
test('restores offsets for real shots only and never stores viewer movement',()=>{
  assert.deepEqual(map.restore({0:[1,2,3,4],24:[1,99,3,4],1:[0,0,0,0]},[{start:0},{start:24}]),{0:[{frame:0,offset:[1,2,3,4]}]});
});

test('keys use absolute frames, interpolate and never bleed across a cut',()=>{
  const shot={start:10,end:40};
  const early=map.key({},shot,20,[2,0,0,0]);
  const both=map.key(early,shot,30,[6,0,0,0]);
  assert.equal(map.sample(both,shot,10)[0],0);
  assert.equal(map.sample(both,shot,15)[0],1);
  assert.equal(map.sample(both,shot,25)[0],4);
  assert.equal(map.sample(both,shot,39)[0],6);
  assert.equal(map.sample(both,{start:40,end:70},45)[0],0);
  assert.equal(map.sample(map.unkey(both,shot,30),shot,35)[0],2);
});
test("fitted map uses one scale and precisely round-trips world X/Z",()=>{
 const view=map.viewport([[-6,1,-5],[6,2,5],[0,1,6]]);
 const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8);
 const pp=view.project([2,5,-3]),back=view.world(...pp);
 near(back[0],2);near(back[1],-3);
 const x=view.project([3,0,-3]),z=view.project([2,0,-2]);
 near(x[0]-pp[0],z[1]-pp[1]);near(x[0]-pp[0],view.scale);
});
test("top-down framing uses the vertical lens, aspect ratio and camera pitch",()=>{
 const cam={eye:[0,4,6],target:[0,1,0],fov:45};
 const wide=map.framing(cam,16/9), portrait=map.framing(cam,9/16);
 assert.ok(wide.hfov>portrait.hfov);
 assert.ok(Math.abs(wide.width-(2*Math.hypot(3,6)*Math.tan(Math.PI/8)*16/9))<1e-8);
 assert.ok(Math.abs(wide.left[0]+wide.right[0])<1e-8);
 assert.equal(map.framing({...cam,target:[0,0,6]},16/9),null);
});
