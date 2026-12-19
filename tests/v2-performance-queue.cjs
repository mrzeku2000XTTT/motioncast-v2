const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const world=vm.createContext({console});
world.window=world;world.self=world;
for(const file of ["rig-timeline","extra-motions","v2-character-draw","v2-walk-upper-body","v2-foot-gait","v2-blocking-sequence","world-generator","v2-worlds-space","v2-worlds-land","v2-stage","v2-requested-cast","v2-director","v2-broadcast-world","v2-performance-presets","v2-performance-queue"]){
 vm.runInContext(fs.readFileSync("src/"+file+".js","utf8"),world);
}
world.motionCastV2Locations=require("../src/locations.json");world.motionCastV2Base=require("../src/demo.json");
const b=world.motionCastV2PerformanceQueue,library=world.motionCastV2PerformancePresets;
test("all 33 motion presets have distinct, finite curves and neutral endpoints",()=>{
 assert.equal(library.list.length,33);
 const seen=new Set();
 for(const p of library.list){
  const samples=Array.from({length:21},(_,i)=>library.sample(p.id,i/20));
  assert.ok(samples.every(x=>[x.dx,x.dy,x.dz,x.yaw,...Object.values(x.pose).flat()].every(Number.isFinite)));
  assert.ok(!seen.has(JSON.stringify(samples)));seen.add(JSON.stringify(samples));
  assert.equal(samples.at(-1).dy,0);
  assert.equal(Object.keys(samples.at(-1).pose).length,0);
 }
});
const build=(prompt)=>{
 const plan=world.motionCastV2Director.plan(prompt), doc=world.motionCastV2Stage.worldFor(plan),
   actorAt=f=>world.motionCastV2Stage.actorsAt(plan,f), parsed=b.parse(plan,prompt);
 return {plan,doc,actorAt,parsed,staged:b.compile(plan,parsed.cues,actorAt,()=>doc)};
};
const demo="Create a 12-second scene in a laboratory with Relay and Copper. At 1 second, Movement Relay: approach. At 1 second, Movement Copper: raise hands to stop. At 3 seconds, Movement Relay: look over shoulder. At 4 seconds, Movement Copper: crouch. At 7 seconds, Movement Relay: offer open palms.";
test("actual rendered boots stay above floor through queued crouch and gestures at 30 and 60fps",()=>{
 const rig=require("../src/explorer.json"), {plan,actorAt,staged}=build(demo);
 for(const fps of [30,60])for(const id of ["copper","relay"]){
  let minHip=0, minBoot=Infinity;
  for(let i=0;i<12*fps;i++){
   const t=i/fps, frame=t*plan.fps, actor=actorAt(frame).find(a=>a.id===id);
   const after=b.sample(staged.cues,actor,frame,rig);
   const boot=world.motionCastV2BootBottom(rig,after), mesh=world.motionCastActorMeshBounds(rig,after,t);
   minBoot=Math.min(minBoot,boot);
   assert.ok(mesh.min[1]>=-.002,`${id} surface at ${t}s/${fps}fps: ${mesh.min[1]}`);
   if(t>=4&&t<6.1)minHip=Math.min(minHip,after.y-actor.y);
  }
  assert.ok(minBoot<.012,"boot actually reaches the floor");
  if(id==="copper")assert.ok(minHip<-.23,"crouch still lowers naturally");
 }
});
test("boot guard does not cancel hops or override a manual actor height",()=>{
 const rig=require("../src/explorer.json"),{plan,actorAt}=build(demo);
 const actor=actorAt(36).find(a=>a.id==="relay");actor.y=.3;
 const records=[{...b.request(plan,"relay","hop-forward",24),heading:actor.yaw}];
 const old=b.sample(records,actor,38), next=b.sample(records,actor,38,rig);
 assert.equal(old.y,next.y);assert.ok(next.y>.5);
});
test("demo combines simultaneous actors and sequences moves in Lab, Loft, and Mars Hangar",()=>{
 for(const set of ["underground memory restoration laboratory","Film Loft","Martian hangar"]){
  const every=build(demo.replace("underground memory restoration laboratory",set));
  assert.equal(every.parsed.cues.length,5,set);
  assert.deepEqual(JSON.parse(JSON.stringify(every.staged.skipped)),[],set);
  const {actorAt,staged}=every;
  const relay=actorAt(36).find(a=>a.id==="relay"), moving=b.sample(staged.cues,relay,36);
  assert.ok(Math.abs(moving.x-relay.x)+Math.abs(moving.z-relay.z)>.02);
  const copper=actorAt(120).find(a=>a.id==="copper"), crouching=b.sample(staged.cues,copper,120);
  assert.ok(crouching.y<-.1);
 }
});
test("no-clearance and overlap reject, but a stationary move does not depend on a floor polygon",()=>{
 const {doc,plan,actorAt}=build(demo);
 const off={objects:[]}, close={objects:[...doc.objects,{type:"box",center:[-.42,.65,.21],size:[.5,1.2,.55]}]};
 const march=b.request(plan,"relay","approach",24),same=b.request(plan,"relay","shrug",25),
       reaction=b.request(plan,"copper","shrug",25);
 assert.match(b.compile(plan,[march,reaction],actorAt,()=>off).skipped[0].reason,/floor/);
 assert.match(b.compile(plan,[march,reaction],actorAt,()=>close).skipped[0].reason,/floor/);
 const staged=b.compile(plan,[march,same,reaction],actorAt,()=>doc);
 assert.equal(staged.cues.length,2);assert.match(staged.skipped[0].reason,/overlap/);
 assert.equal(b.parse(plan,'Relay says: “Movement Relay: step back.”').cues.length,0);
});

test("Natural walk is an editable 2.6-second forward cue with foot contact and opposite arm swing",()=>{
 const rig=require("../src/explorer.json");
 const prompt="Create a 10-second scene in the underground memory restoration laboratory with one robot named Relay. At 1 second, Movement Relay: natural walk.";
 const plan=world.motionCastV2RequestedCast.apply(world.motionCastV2Director.plan(prompt),prompt);
 const doc=world.motionCastV2Stage.worldFor(plan);
 const staged=b.compile(plan,b.parse(plan,prompt).cues,f=>world.motionCastV2Stage.actorsAt(plan,f),()=>doc);
 assert.equal(staged.cues.length,1);
 assert.deepEqual([...staged.skipped],[]);
 const [cue]=staged.cues, actor={id:"relay",clip:"pose",x:0,y:0,z:0,yaw:cue.heading,scale:1,pose:{}};
 assert.equal(cue.startFrame,plan.fps);
 assert.equal(cue.endFrame-cue.startFrame,Math.round(2.6*plan.fps));
 const gait=world.motionCastV2FootGait, R=Math.PI/180;
 const poseAt=(f,a=actor)=>b.sample(staged.cues,a,f,rig);
 const ankle=(p,i)=>{
  const n=i?14:11, h=p.pose[n][0]*R, r=p.pose[n][2]*R, k=p.pose[n+1][0]*R;
  const down=.328*Math.cos(h)+.344*Math.cos(h+k);
  const x=(i?-.113:.113)+down*Math.sin(r), z=-.328*Math.sin(h)-.344*Math.sin(h+k), yaw=p.yaw*R;
  return [p.x+x*Math.cos(yaw)+z*Math.sin(yaw),p.y+.806-down*Math.cos(r),p.z+z*Math.cos(yaw)-x*Math.sin(yaw)];
 };
 let checked=0, maxDrift=0, ground=Infinity, covered=0, opposing=0, heel=0, toe=0;
 for(const fps of [30,60]){
  let prev=null,low=0,maxVerticalStep=0,maxKneeStep=0;
  for(let i=0;i<=Math.floor(2.6*fps);i++){
   const u=i/2.6/fps, p=poseAt(cue.startFrame+u*(cue.endFrame-cue.startFrame)), d=1.8*gait.travel(u);
   const t=gait.sample(d,1.8,{stride:.94,first:"right",natural:true,relaxed:true});
   const footDx=t.left.forward-t.right.forward;
   const sole=world.motionCastV2BootBottom(rig,p);
   assert.ok(Number.isFinite(sole)&&sole>=-.000001,"actual rendered sole floor penetration: "+sole);ground=Math.min(ground,sole);
   for(const [j,k] of ["left","right"].entries()){
    const roll=t[k].roll||0;
    if(!t[k].planted||d<=.06||d>=1.74)continue;
    // Check actual skeleton Euler solution by recovering world sagittal
    // pitch from hip, knee and ankle rotation matrices.
    const n=j?14:11, h=(p.pose[n][0]+p.pose[n+1][0])*R, r=p.pose[n][2]*R;
    const [fx,fy,fz]=p.pose[n+2].map(a=>a*R);
    const ex=Math.cos(fz)*Math.sin(fy)*Math.sin(fx)-Math.sin(fz)*Math.cos(fx),
      ey=Math.sin(fz)*Math.sin(fy)*Math.sin(fx)+Math.cos(fz)*Math.cos(fx),
      ez=Math.cos(fy)*Math.sin(fx);
    const y=Math.sin(r)*ex+Math.cos(r)*(Math.cos(h)*ey-Math.sin(h)*ez),
      z=Math.sin(h)*ey+Math.cos(h)*ez;
    const pitch=Math.atan2(z,y);
    assert.ok(Math.abs(pitch/R-roll)<.001,"foot solves the intended world pitch");
    const pivotZ=roll>0?.1567:roll<0?-.0367:0;
    const pivotDepth=-.126*Math.sin(pitch)+pivotZ*Math.cos(pitch);
    const [x,,worldZ]=ankle(p,j), axis=cue.heading*R;
    const anchor=x*Math.sin(axis)+worldZ*Math.cos(axis)+pivotDepth;
    assert.ok(Math.abs(anchor-(d+t[k].forward+pivotZ))<.001,"the heel/toe anchor should not skate");
    if(roll>2)toe++;if(roll< -2)heel++;
   }
   if(d>.15&&d<1.65&&Math.abs(footDx)>.04){
    covered++;
    if(Math.sign(p.pose[5][0])===Math.sign(footDx)&&Math.sign(p.pose[8][0])===-Math.sign(footDx))opposing++;
    assert.ok(Math.abs(p.pose[5][0])<9&&Math.abs(p.pose[8][0])<9,"relaxed shoulders stay close to body");
   }
   if(d>.06&&d<1.74&&prev?.d>.06&&prev.d<1.74)for(const [j,k] of ["left","right"].entries()){
     if(t[k].planted&&prev.t[k].planted&&!t[k].roll&&!prev.t[k].roll){
      checked++;
      const a=ankle(p,j), c=ankle(prev.p,j);
      maxDrift=Math.max(maxDrift,Math.hypot(a[0]-c[0],a[1]-c[1],a[2]-c[2]));
     }
   }
   low=Math.min(low,p.y);
   if(prev){
    maxVerticalStep=Math.max(maxVerticalStep,Math.abs(p.y-prev.p.y));
    for(const knee of [12,15])maxKneeStep=Math.max(maxKneeStep,Math.abs((p.pose[knee]?.[0]||0)-(prev.p.pose[knee]?.[0]||0)));
   }
   prev={p,t,d};
  }
  assert.ok(low>-.062,"root doesn't squat to reach an oversize step: "+low);
  assert.ok(maxVerticalStep<(fps===30?.022:.013),"root cannot pop vertically: "+maxVerticalStep);
  assert.ok(maxKneeStep<(fps===30?21:12),"knee changes stay bounded across contact: "+maxKneeStep);
 }
 assert.ok(checked>85);
 assert.ok(heel>4&&toe>4,"real heel strike and trailing toe support are both sampled");
 assert.ok(opposing/covered>.75,"most of the walk opposes the feet, with a short natural lag");
 assert.ok(maxDrift<.009,"planted ankle drift "+maxDrift);
 assert.ok(ground<.012,"boots should reach the floor");
 const end=poseAt(cue.endFrame);
 assert.ok(Math.abs(Math.hypot(end.x,end.z)-1.8)<1e-8);assert.equal(end.yaw,cue.heading);
 const nearStart=poseAt(cue.startFrame+.01), nearEnd=poseAt(cue.endFrame-.01);
 assert.ok(Math.hypot(nearStart.x,nearStart.z)<.00001);
 assert.ok(Math.hypot(end.x-nearEnd.x,end.z-nearEnd.z)<.00001);
 const mid=cue.startFrame+(cue.endFrame-cue.startFrame)*.53;
 const gesturing=poseAt(mid,{...actor,pose:{5:[-65,15,12],6:[-48,0,0],4:[20,0,0]}});
 assert.deepEqual([...gesturing.pose[5]],[-65,15,12],"authored reach is preserved");
 assert.ok(gesturing.pose[4][0]>18,"explicit head direction should remain");
 const automatic=poseAt(mid,{...actor,autoLookDown:1,pose:{3:[16,0,0],4:[12,0,0]}});
 assert.ok(automatic.pose[3][0]<4,"automatic listener bow no longer competes with walking");
});

test("Careful and Brisk walks read as distinct editable trajectories and stay grounded",()=>{
 const rig=require("../src/explorer.json"), gait=world.motionCastV2FootGait, styles=[
  {id:"careful-walk",style:"careful",label:"Careful walk",duration:3.55},
  {id:"brisk-walk",style:"brisk",label:"Brisk walk",duration:1.85}
 ];
 const records=[];
 for(const v of styles){
  const prompt="Create an 8-second underground memory restoration laboratory scene with one robot named Relay. At 1 second, Movement Relay: "+v.label+".";
  const plan=world.motionCastV2RequestedCast.apply(world.motionCastV2Director.plan(prompt),prompt);
  const doc=world.motionCastV2Stage.worldFor(plan), parsed=b.parse(plan,prompt);
  const staged=b.compile(plan,parsed.cues,f=>world.motionCastV2Stage.actorsAt(plan,f),()=>doc);
  assert.equal(staged.cues.length,1);assert.deepEqual([...staged.skipped],[]);
  const [cue]=staged.cues, actor={id:"relay",x:0,y:0,z:0,yaw:cue.heading,scale:1,pose:{}};
  assert.equal(cue.presetId,v.id);
  assert.equal(cue.startFrame,plan.fps);
  assert.equal(cue.endFrame-cue.startFrame,Math.round(v.duration*plan.fps));
  assert.equal(b.request(plan,"relay",v.id,cue.startFrame).endFrame,cue.endFrame);
  const poseAt=f=>b.sample(staged.cues,actor,f,rig), config=library.walkStyle(v.id);
  const end=poseAt(cue.endFrame), begin=poseAt(cue.startFrame);
  assert.ok(Math.abs(Math.hypot(end.x,end.z)-1.8)<1e-8,"both styles cover the same 1.8m");
  assert.ok(Math.abs(begin.x)+Math.abs(begin.z)<1e-8);
  const steps=new Set();let arm=0, mostLift=0, highestSupport=-Infinity, floorMin=Infinity;
  for(const fps of [24,30,60])for(let i=0;i<=Math.floor(v.duration*fps);i++){
   const u=i/v.duration/fps, f=cue.startFrame+u*(cue.endFrame-cue.startFrame), p=poseAt(f);
   const d=library.sample(v.id,u).dz;
   const motion=gait.sample(d,1.8,{stride:config.stride,first:"right",natural:true,relaxed:true,walkStyle:v.style});
   assert.ok(motion.left.planted||motion.right.planted,"a walking step never has an airborne phase");
   if(!motion.left.planted||!motion.right.planted)steps.add(motion.step);
   mostLift=Math.max(mostLift,motion.left.lift,motion.right.lift);
   const sole=world.motionCastV2BootBottom(rig,p);
   assert.ok(sole>=-1e-6,v.style+" floor penetration at "+i/fps);
   floorMin=Math.min(floorMin,sole);
   if(d>.09&&d<1.71)highestSupport=Math.max(highestSupport,sole);
   arm=Math.max(arm,Math.abs(p.pose[5]?.[0]||0));
  }
  assert.ok(floorMin<.010,"both boots may not float away at start");
  assert.ok(highestSupport<.034,v.style+" support separation "+highestSupport+"m");
  const block={objects:[...doc.objects,{type:"box",center:[0,0.6,.6],size:[2,1.2,2]}]};
  // The obstruction covers the actor starting position regardless of cue orientation.
  assert.match(b.compile(plan,[cue],()=>[actor],()=>block).skipped[0].reason,/clear floor/);
  records.push({arm,steps:steps.size,mostLift});
 }
 const [careful,brisk]=records;
 assert.ok(careful.steps>brisk.steps,"Careful's steps are shorter and more numerous over the same distance");
 assert.ok(careful.arm<brisk.arm*.80,"Careful's arm arc is tighter");
 assert.ok(careful.mostLift<brisk.mostLift,"Careful sets down rather than lifting as high");
});
