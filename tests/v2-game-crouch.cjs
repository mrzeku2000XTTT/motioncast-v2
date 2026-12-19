const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const world=vm.createContext({console});world.window=world;world.self=world;
for(const file of ["rig-timeline","extra-motions","v2-character-draw","v2-foot-gait","v2-blocking-sequence","v2-game-crouch","v2-game-mode"]){
 vm.runInContext(fs.readFileSync("src/"+file+".js","utf8"),world);
}
const pose=world.motionCastV2GameCrouch, gait=world.motionCastV2FootGait, solver=world.motionCastV2BlockingSequence;
const rig=require("../src/explorer.json");
test("crouch responds smoothly across dt, retains safe knee depth under ceiling, and lowers camera and pace",()=>{
 const at=(fps,target,room,initial=0)=>{
   let d=initial;
   for(let i=0;i<fps;i++)d=pose.nextDepth(d,target,1/fps,room,1);
   return d;
 };
 assert.ok(pose.nextDepth(0,true,1/120,Infinity,1)<.14);
 assert.equal(at(30,true,Infinity),1);assert.equal(at(60,true,Infinity),1);
 assert.equal(at(30,false,Infinity,1),0);
 assert.ok(pose.height(at(60,false,1.43,1),1)<=1.43);
 assert.ok(at(60,false,1.43,1)>.72&&at(60,false,1.43,1)<.93);
 assert.ok(pose.height(at(60,false,1.9,1),1)>1.72);
 assert.ok(Math.abs(pose.pace(1)-.55)<1e-9);
 assert.ok(pose.cameraHeight(1,1)<pose.cameraHeight(0,1)-.35);
});
test("preview rig stays grounded and within the crouch collider at 30/60fps",()=>{
 for(const fps of [30,60])for(const scale of [.66,1,1.32]){
   let crouch=0,distance=0,maxBend=0,maxSole=0,minSole=1;
   for(let i=0;i<fps*2.4;i++){
     const held=i/fps<1.8;
     crouch=pose.nextDepth(crouch,held,1/fps,Infinity,scale);
     distance+=pose.pace(crouch)*1.22/fps;
     const cycle=gait.sample(scale*7+distance,scale*115,{scale,stride:.91*scale,natural:true});
     const gaitTargets=[cycle.left,cycle.right];
     const actor={x:0,z:distance,y:0,yaw:0,scale,clip:"pose",pose:{}};
     const q=pose.lower({depth:crouch,scale,targets:gaitTargets,baseY:(-.012*scale+cycle.pelvis.vertical),pose:actor.pose});
     actor.y=solver.supportRoot(q.y,q.targets,scale);
     q.targets.forEach((f,j)=>solver.leg(actor.pose,j?14:11,f.forward,f.lift,actor.y,scale));
     const sole=world.motionCastV2BootBottom(rig,actor);
     const box=world.motionCastActorMeshBounds(rig,actor,0);
     minSole=Math.min(minSole,sole);maxSole=Math.max(maxSole,sole);
     assert.ok(Number.isFinite(sole)&&sole>=-.001,"boot through floor: "+sole);
     assert.ok(box.min[1]>=-.002,"crouching actor mesh intersects floor: "+box.min[1]);
     assert.ok(box.max[1]<=pose.height(crouch,scale),"bent geometry's head exceeds collider: "+JSON.stringify({box,crouch,scale}));
     if(crouch>.98){
       assert.ok(box.max[1]<1.34*scale);
       maxBend=Math.max(maxBend,actor.pose[12][0],actor.pose[15][0]);
     }
   }
   assert.ok(minSole<.011&&maxSole<.014);
   assert.ok(maxBend>65&&maxBend<155);
 }
});

test("game preview ducks through an overhang, cannot pop upright inside, and stands after clearing it",()=>{
 const game=world.motionCastV2GameMode;
 const actor={id:"relay",x:0,z:0,y:0,yaw:0,scale:1,pose:{}};
 const s=game.create(actor,{asset:rig,bounds:{x0:-6,x1:6,z0:-6,z1:6,floorY:0},
   room:{objects:[{type:"box",name:"Raised lintel",center:[0,1.61,1.3],size:[3,.30,.5]}]}});
 const run=(n,input)=>{for(let i=0;i<n;i++)game.step(s,input,1/60);};
 const cam=game.camera(s);
 run(100,{forward:1});
 assert.ok(s.z<.82,"standing actor must not enter low overhang: "+s.z);
 run(60,{crouch:true,forward:1,run:true});
 assert.ok(s.z>.98&&s.z<1.60,"crouching actor advances through opening: "+s.z);
 assert.ok(game.camera(s).target[1]<cam.target[1]-.35);
 run(50,{});
 const held=game.actor(s), box=world.motionCastActorMeshBounds(rig,held,0);
 assert.ok(s.crouch>.69,"standing must stay constrained under the ceiling");
 assert.ok(box.max[1]<1.46&&box.min[1]>=0);
 run(100,{forward:1});
 assert.ok(s.z>1.9&&s.crouch<.08,"release restores full stance after clearing obstruction");
 assert.deepEqual(actor,{id:"relay",x:0,z:0,y:0,yaw:0,scale:1,pose:{}});
});
