"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
globalThis.window=globalThis;
require("../src/rig-timeline.js");
require("../src/v2-character-draw.js");
require("../src/v2-foot-gait.js");
require("../src/v2-blocking-sequence.js");
require("../src/v2-game-crouch.js");
const rig=require("../src/explorer.json"),play=require("../src/v2-game-mode.js");
const hero={id:"relay",x:0,y:0,z:0,yaw:0,scale:1,pose:{5:[7,0,0]}};
const floor={type:"plane",center:[0,0,0],size:[12,16]};
const wall={type:"box",center:[0,1,2],size:[2,2,.2]};
const sweep=(s,input,frames=120)=>{for(let i=0;i<frames;i++)play.step(s,input,1/60);};

test("fixed bounded movement follows camera; diagonal speed and sprint are sensible",()=>{
  const intro={camera:{eye:[-4,2,0],target:[0,1,0]},room:{objects:[floor]}};
  const a=play.create(hero,intro);sweep(a,{forward:1},60);
  assert.ok(a.x>1.00&&a.x<1.23&&Math.abs(a.z)<1e-6);
  const b=play.create(hero,intro);sweep(b,{forward:1,strafe:1},60);
  assert.ok(b.x>0&&b.z>0);
  assert.ok(Math.abs(Math.hypot(b.x,b.z)-a.x)<1e-7);
  const c=play.create(hero,intro);sweep(c,{forward:1,run:true},60);assert.ok(c.x>a.x*1.55);
  const d=play.create(hero,intro);play.step(d,{forward:1},10);assert.ok(d.x<.2);
  const e=play.create(hero);play.look(e,120,0);sweep(e,{forward:1},60);assert.ok(e.x<-.33&&e.z>1.02);
});

test("scene solids, moved prop bounds, characters and floor stop locomotion without trapping",()=>{
  const a=play.create(hero,{room:{objects:[floor,wall]}});sweep(a,{forward:1});
  assert.ok(a.z<1.64&&a.z>1.4);assert.equal(a.speed<.03,true);
  sweep(a,{strafe:-1,forward:1},160);assert.ok(a.x>1.35&&a.z>2.05);
  const occupied={key:"actor:copper",x:0,y:.85,z:2,w:.65,h:1.7,d:.65};
  const b=play.create(hero,{room:{objects:[floor]},entries:[occupied]});sweep(b,{forward:1});
  assert.ok(b.z<1.42&&b.z>1.25);
  const c=play.create(hero,{room:{objects:[floor,wall]},entries:[{key:"wall",indices:[1],x:3,y:1,z:2,w:2,h:2,d:.2}]});
  sweep(c,{forward:1});assert.ok(c.z>2.2);
  const d=play.create(hero,{bounds:{x0:-1,x1:1,z0:-1,z1:1,floorY:-.017}});
  sweep(d,{forward:1,strafe:1},400);
  assert.ok(d.z>.70&&d.z<.74&&d.x<-.70&&d.x>-.74);
  const e=play.create({ ...hero,z:1.88 },{room:{objects:[floor,wall]}});
  sweep(e,{forward:-1},53);assert.ok(e.z<1.30);
});

test("camera follows, looks vertically with a clamp, and retracts in front of an occluder",()=>{
  const occluder={type:"box",center:[0,1.3,-1.4],size:[2,2.4,.24]};
  const s=play.create(hero,{room:{objects:[floor,occluder]}});
  const camera=play.camera(s);
  assert.ok(camera.eye[2]>-1.2&&camera.eye[2]<-.7);
  play.look(s,0,1e6);assert.ok(play.camera(s).eye[1]>camera.eye[1]);
  for(let i=0;i<6;i++)play.look(s,0,-1e6);
  assert.ok(play.camera(s).eye[1]>0&&play.camera(s).eye[1]<1.14);
  sweep(s,{strafe:-1},80);
  assert.equal(play.camera(s).target[0],s.x);
  assert.ok(play.camera(s).eye.every(Number.isFinite));
});

test("actual boot geometry stays above floor and controls never alter source actor or scene objects",()=>{
  const src=JSON.stringify(hero),room={objects:[floor]},doc=JSON.stringify(room);
  const s=play.create(hero,{room,asset:rig});
  let seenDifferentLegs=false;
  for(let f=0;f<160;f++){
    play.step(s,{forward:f<68?1:0,strafe:f>=68&&f<110?.5:0},1/60);
    const a=play.actor(s);
    assert.ok(a.pose[11].every(Number.isFinite),f);
    if(Math.abs(a.pose[11][0]-a.pose[14][0])>5)seenDifferentLegs=true;
    const bottom=globalThis.motionCastV2BootBottom(rig,a);
    assert.ok(bottom>=-.001,`frame ${f}: boot at ${bottom}`);
  }
  assert.ok(seenDifferentLegs);
  assert.ok(s.speed<.02);
  assert.equal(JSON.stringify(hero),src);assert.equal(JSON.stringify(room),doc);
});

test("Space makes one physical jump, cannot retrigger in the air, and lands on the scene floor",()=>{
  const s=play.create(hero,{room:{objects:[floor]},asset:rig});
  play.step(s,{jump:true,forward:1},1/120);
  assert.equal(s.grounded,false);
  assert.ok(s.elevation>0&&s.vy>3);
  let highest=s.elevation,t=0,descending=false,landed=false,landFlex=false;
  for(let i=0;i<120;i++){
    // A midair release/repress still must not generate a second takeoff;
    // holding the button down through landing must not bunny-hop.
    const jump=i!==14;
    play.step(s,{jump,forward:i<60?1:0},1/120);t+=1/120;
    const p=play.actor(s), boot=globalThis.motionCastV2BootBottom(rig,p);
    highest=Math.max(highest,s.elevation);
    if(!s.grounded&&s.vy<0)descending=true;
    assert.ok(boot>=-.001,i+" below floor");
    if(s.grounded&&!landed){assert.ok(t>.62&&t<.78);landed=true;}
    if(landed){
      assert.ok(s.grounded,i+" jump launched without new keydown");
      if(s.landTime>.07&&s.landTime<.15)landFlex=(p.pose[12]?.[0]||0)>20;
    }
  }
  assert.ok(descending&&landed&&landFlex);
  assert.ok(highest>.55&&highest<.62);
  assert.ok(s.z>.45);
  play.step(s,{},1/120);
  play.step(s,{jump:true},1/120);
  assert.equal(s.grounded,false);
});

test("jump clips smoothly at a low midair ceiling and cannot take off with no headroom",()=>{
  const suspended=(low)=>({type:"box",center:[0,low+.09,0],size:[3,.18,3]});
  const t=play.create(hero,{room:{objects:[floor,suspended(1.81)]}});
  play.step(t,{jump:true},1/60);
  assert.ok(t.grounded&&t.elevation===0);
  const s=play.create(hero,{room:{objects:[floor,suspended(2.04)]}});
  let peak=0,head=0,landed=false;
  for(let f=0;f<70;f++){
    play.step(s,{jump:f===0},1/120);
    head=Math.max(head,1.78+s.elevation);
    peak=Math.max(peak,s.elevation);
    if(f>5&&s.grounded)landed=true;
  }
  assert.ok(peak>.20&&peak<.26);
  assert.ok(head<=2.04-.017);
  assert.ok(landed);
});

test("scene collision remains active in a jump",()=>{
  const s=play.create(hero,{room:{objects:[floor,{...wall,center:[0,1,.87]}]}});
  sweep(s,{forward:1},30);
  for(let i=0;i<85;i++)play.step(s,{jump:i===0,forward:1,run:true},1/120);
  assert.ok(s.z<.55);
  assert.ok(s.grounded);
});

test("crouch walks under low scenery, holds safe height until clear, and cannot jump",()=>{
  const crouch=globalThis.motionCastV2GameCrouch;
  const arch={type:"box",center:[0,1.62,1.98],size:[2,.17,1.8]};
  const s=play.create(hero,{room:{objects:[floor,arch]},asset:rig});
  sweep(s,{forward:1},125);
  assert.ok(s.z<.84&&s.z>.6,"standing must not enter arch");
  const high=play.camera(s).target[1];
  sweep(s,{forward:1,crouch:true},100);
  assert.ok(s.z>1.25&&s.z<2.48,"crouch fits under arch");
  assert.ok(s.crouch>.82);
  assert.ok(play.camera(s).target[1]<high-.24);
  // Release while still beneath the arch: the collider cannot grow through it.
  sweep(s,{},30);
  assert.ok(crouch.height(s.crouch,s.scale)<arch.center[1]-arch.size[1]/2);
  play.step(s,{jump:true},1/60);
  assert.ok(s.grounded);
  sweep(s,{forward:1,crouch:true},175);
  assert.ok(s.z>3.18);
  sweep(s,{},42);
  assert.ok(s.crouch<.06);
  assert.ok(play.camera(s).target[1]>high-.03);
});

test("walk and fast walk keep pelvis steady and stop within a few centimeters at 30/60 fps",()=>{
  for(const fps of [30,60])for(const run of [false,true]){
    const s=play.create(hero,{room:{objects:[floor]},asset:rig});
    let min=Infinity,max=-Infinity,prev=0,jump=0,legs=0;
    for(let f=0;f<2*fps;f++){
      play.step(s,{forward:1,run},1/fps);
      const p=play.actor(s);
      if(f>fps*.45){
        min=Math.min(min,p.y);max=Math.max(max,p.y);
        jump=Math.max(jump,Math.abs(p.y-prev));
        legs=Math.max(legs,Math.abs(p.pose[11][0]-p.pose[14][0]));
      }
      prev=p.y;
    }
    assert.ok(max-min<.016,`${fps}fps ${run}: excess pelvis bounce`);
    assert.ok(jump<.008,`${fps}fps ${run}: abrupt pelvis drop`);
    assert.ok(legs>10,"active footwork, not a frozen standing pose");
    const at=s.z;
    for(let n=0;n<fps;n++)play.step(s,{},1/fps);
    assert.ok(s.z-at>0&&s.z-at<(run?.031:.020),`${fps}fps ${run}: coast ${s.z-at}`);
  }
});

test("standing-to-walk eases only the early weight shift at 30 and 60 fps",()=>{
  for(const fps of [30,60])for(const run of [false,true]){
    const fresh=play.create(hero,{room:{objects:[floor]},asset:rig});
    const previous=play.create(hero,{room:{objects:[floor]},asset:rig});
    previous.walkAge=.60; // already warmed up: original pelvis curve
    let lastNew=play.actor(fresh).y,lastOld=play.actor(previous).y;
    let peakNew=0,peakOld=0;
    for(let n=1;n<=fps*1.2;n++){
      play.step(fresh,{forward:1,run},1/fps);play.step(previous,{forward:1,run},1/fps);
      const a=play.actor(fresh),b=play.actor(previous);
      assert.equal(a.x,b.x);assert.equal(a.z,b.z);assert.equal(a.yaw,b.yaw);
      assert.deepEqual(play.camera(fresh),play.camera(previous));
      if(n/fps<.33){
        peakNew=Math.max(peakNew,Math.abs(a.y-lastNew));peakOld=Math.max(peakOld,Math.abs(b.y-lastOld));
        const sole=globalThis.motionCastV2BootBottom(rig,a);
        assert.ok(sole>=-.001&&sole<.014,`no grounded boot, ${fps}fps ${run} frame ${n}`);
      }
      if(n/fps>.56)assert.deepEqual(a,b,"restored exact steady gait");
      lastNew=a.y;lastOld=b.y;
    }
    assert.ok(peakNew<.76*peakOld,`${fps}fps ${run}: ${peakNew} vs ${peakOld}`);
    assert.ok(peakNew<(fps===30?.0085:.0043));
    for(let n=0;n<fps/2;n++)play.step(fresh,{},1/fps);
    assert.equal(fresh.walkAge,0,"re-arm only after settling to idle");
  }
});
