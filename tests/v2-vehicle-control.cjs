"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const v=require("../src/v2-vehicle-control.js");

const room={x0:-18,x1:18,z0:-18,z1:18,floorY:0,ceilingY:12,radius:.5,vehicleHeight:1};
const spawn=(mode,b=room)=>v.create({mode,x:0,y:0,z:0,yaw:0},b);
const advance=(s,input,seconds=1,h=1/60)=>{
  const n=Math.round(seconds/h);
  for(let i=0;i<n;i++)s=v.step(s,input,h);
  return s;
};
function approx(a,b,epsilon=1e-7){assert.ok(Math.abs(a-b)<=epsilon,a+" not close to "+b);}

test("drive is independent of authored placement; +Z, steering, reverse and brake feel distinct",()=>{
  const source=Object.freeze({mode:"drive",x:0,y:0,z:0,yaw:0});
  const initial=Object.freeze(v.create(source,room));
  const still=advance(initial,{steer:1,lift:1});
  assert.equal(still.yaw,0);
  assert.equal(still.distance,0);
  const forward=advance(initial,{throttle:1,lift:1});
  assert.ok(forward.z>3&&forward.speed>4);
  assert.equal(forward.x,0);
  assert.equal(forward.y,0);
  assert.equal(initial.z,0);
  assert.deepEqual(source,{mode:"drive",x:0,y:0,z:0,yaw:0});
  const right=advance(initial,{throttle:1,steer:1});
  assert.ok(right.x>1&&right.yaw>40);
  const reverse=advance(initial,{throttle:-1,steer:1});
  assert.ok(reverse.z<0&&reverse.yaw<0&&reverse.speed>-2.36);
  const stopped=advance(forward,{},2);
  assert.equal(stopped.speed,0);
  assert.ok(stopped.z>forward.z&&stopped.z-forward.z<1);
});
test("flight rises and lowers independently of travel and can yaw when stopped",()=>{
  const ship=spawn("fly");
  const hover=advance(ship,{lift:1,steer:1});
  assert.ok(hover.y>2.5&&hover.y<3.4);
  assert.equal(hover.z,0);
  assert.ok(hover.yaw>85);
  const climb=advance(hover,{throttle:1,lift:1});
  assert.ok(climb.x>4&&climb.y>5);
  const low=advance(climb,{lift:-1},5);
  assert.equal(low.y,0);
  assert.equal(low.vy,0);
  const high=advance(low,{lift:1},6);
  assert.equal(high.y,room.ceilingY-room.vehicleHeight);
  assert.equal(high.vy,0);
});
test("heading offset handles arbitrary GLB orientation without changing mesh yaw",()=>{
  const s=v.create({mode:"drive",x:1,z:1,yaw:0,headingOffset:90},room);
  const moved=advance(s,{throttle:1});
  assert.ok(moved.x>4);
  assert.equal(moved.yaw,0);
  approx(moved.z,1);
  const view=v.camera(moved);
  assert.ok(view.eye[0]<moved.x&&view.target[0]>moved.x);
});
test("requires clearance from walls and ceilings and allows leaving a pre-existing intersection",()=>{
  const wall={x0:-3,x1:3,y0:0,y1:2,z0:2,z1:2.35};
  const shelf={x0:-2,x1:2,y0:2.8,y1:3.1,z0:-2,z1:2};
  const boxroom={...room,boxes:[wall,shelf]};
  const stopped=advance(spawn("drive",boxroom),{throttle:1},2);
  assert.ok(stopped.z<=wall.z0-room.radius+.002&&stopped.z>=1.4);
  const ship=advance(spawn("fly",boxroom),{lift:1},4);
  assert.ok(ship.y+room.vehicleHeight<=shelf.y0+.002&&ship.y>1.7);
  const embedded=v.create({mode:"drive",z:2.11,yaw:0},boxroom);
  const clear=advance(embedded,{throttle:-1},1.5);
  assert.ok(clear.z<1.5);
});
test("positions and dt stay bounded for malformed input",()=>{
  const tiny={...room,x0:-1,x1:1,z0:-1,z1:1};
  const s=advance(spawn("drive",tiny),{throttle:1},4);
  assert.equal(s.z,tiny.z1-tiny.radius);
  const illegal=v.step(s,{throttle:NaN,steer:Infinity,lift:-Infinity},10000);
  assert.ok([illegal.x,illegal.y,illegal.z,illegal.yaw,illegal.speed,illegal.vy].every(Number.isFinite));
  const bounded=v.step(spawn("fly"),{throttle:2000,lift:2000},1000);
  assert.ok(bounded.distance<.2);
  assert.throws(()=>v.create({mode:"boat"}),/Drive or Fly/);
});
test("chase camera is behind the selected vehicle and smoothly follows on a time basis",()=>{
  const s=spawn("drive");
  const initial=v.camera(s);
  assert.ok(initial.eye[2]<0&&initial.target[2]>0);
  const moved=advance(s,{throttle:1},1.3);
  const goal=v.camera(moved);
  const first=v.camera(moved,initial,1/60);
  assert.ok(first.eye[2]>initial.eye[2]&&first.eye[2]<goal.eye[2]);
  const settle=(span,h)=>{
    let c=initial;
    for(let i=0;i<Math.round(span/h);i++)c=v.camera(moved,c,h);
    return c;
  };
  const t30=settle(.5,1/30),t60=settle(.5,1/60);
  t30.eye.forEach((x,i)=>approx(x,t60.eye[i]));
  t30.target.forEach((x,i)=>approx(x,t60.target[i]));
  const ship=advance(spawn("fly"),{lift:1},2);
  const cam=v.camera(ship,null,.016,{distance:9,height:4,lookAhead:2,fov:48});
  assert.ok(cam.eye[1]>ship.y&&cam.target[1]>ship.y);
  assert.equal(cam.fov,48);
});
test("chase camera stays on the vehicle side of a rear obstruction",()=>{
  const rear={x0:-2,x1:2,y0:0,y1:5,z0:-3,z1:-1.8};
  const state=spawn("drive",{...room,boxes:[rear]});
  const c=v.camera(state);
  assert.ok(c.eye[2]>rear.z1&&c.eye[2]<0);
  assert.ok(c.eye[1]>.12&&c.target[2]>0);
});

test('long narrow imported rover can pass the real-width landing lights without a false circle collision',()=>{
  const boxes=[-.9,.37,2].map(z=>({x0:-3.79,x1:-3.49,y0:-.025,y1:.155,z0:z-.125,z1:z+.125}));
  const bounds={x0:-10,x1:10,z0:-20,z1:20,floorY:0,ceilingY:8,radius:2.21,vehicleHeight:1.4,boxes};
  const p={x:-2.4,y:0,z:.4,yaw:0,headingOffset:180,mode:"drive"};
  const circle=v.create(p,bounds), accurate=v.create(p,{...bounds,modelWidth:2.104,modelLength:3.8825});
  const advance=s=>{for(let i=0;i<57;i++)s=v.step(s,{throttle:1},1/60);return s;};
  const rejected=advance(circle), passed=advance(accurate);
  assert.ok(Math.abs(rejected.z-p.z)<.001);
  assert.ok(passed.z<p.z-2.4,"physical width fits the lane even when the enclosing circle doesn't");
});
