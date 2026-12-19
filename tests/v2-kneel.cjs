const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const r=vm.createContext({console});r.window=r;r.self=r;
const rig=require("../src/explorer.json");
for(const file of ["rig-timeline","extra-motions","v2-character-draw","v2-foot-gait","v2-blocking-sequence","v2-kneel","v2-grounded-low-reach","v2-performance-presets","v2-performance-queue"]){
 let s=fs.readFileSync("src/"+file+".js","utf8");
 if(file==="v2-character-draw")s=s.replace("  window.motionCastV2BootBottom=", `  window.kneelTestMesh=(asset,p)=>{
   let mesh=captureMeshes.get(asset);
   if(!mesh){mesh=compile(asset);captureMeshes.set(asset,mesh);}
   const points=poseVertices(mesh.rig,p.pose), yaw=p.yaw*Math.PI/180, c=Math.cos(yaw), s=Math.sin(yaw);
   return Array.from(mesh.rig.bindings,(j,i)=>{const v=i*3, x=points[v],y=points[v+1],z=points[v+2];
     return {j,x:p.x+(x*c+z*s)*p.scale,y:p.y+y*p.scale,z:p.z+(-x*s+z*c)*p.scale};});
  };\n  window.motionCastV2BootBottom=`);
 vm.runInContext(s,r);
}
const motion=r.motionCastV2Kneel, queue=r.motionCastV2PerformanceQueue;
const actor={id:"relay",clip:"pose",x:0,y:0,z:0,yaw:0,scale:1,pose:{4:[1,0,0]}};
const plan={fps:24,frames:240,actors:[actor]};
const floor={type:"box",name:"Studio floor",center:[0,-.08,0],size:[8,.16,8]};
const doc={objects:[floor]};
const raw=queue.request(plan,actor.id,motion.id,24);
test("Kneel and rise is a separate 4.25s preset and reserves room for the rear foot",()=>{
 assert.notEqual(queue.find("kneel")?.id,motion.id);
 assert.equal(queue.find("Kneel and rise")?.id,motion.id);
 assert.equal(raw.endFrame-raw.startFrame,102);
 assert.equal(queue.compile(plan,[raw],()=>[actor],()=>doc).cues.length,1);
 const obstacle={objects:[floor,{type:"box",name:"Rear obstruction",center:[0,.45,-.69],size:[.4,.9,.19]}]};
 assert.match(queue.compile(plan,[raw],()=>[actor],()=>obstacle).skipped[0]?.reason,/clear floor/);
});
test("actual mesh: plant first, rear knee contact holds, front boot remains fixed, recover to rest",()=>{
 const c=[{...raw,heading:0}], duration=motion.duration;
 const poseAt=t=>queue.sample(c,actor,raw.startFrame+t/duration*(raw.endFrame-raw.startFrame),rig);
 const footMin=(mesh,j)=>Math.min(...mesh.filter(v=>v.j===j).map(v=>v.y));
 for(const fps of [30,60]){
   let held=0,frontAnchor,previous, maxShift=0;
   const mins={boot:Infinity,knee:Infinity,all:Infinity,maxYDrift:0,maxKneeDelta:0};
   for(let i=0;i<=Math.floor(duration*fps);i++){
     const sec=i/fps,p=poseAt(sec),mesh=r.kneelTestMesh(rig,p);
     const front=mesh.filter(v=>v.j===13), rear=mesh.filter(v=>v.j===16);
     const axis=(arr,key)=>arr.reduce((sum,v)=>sum+v[key],0)/arr.length;
     const mz=arr=>axis(arr,"z"), frontPos=[axis(front,"x"),mz(front)];
     if(!i)frontAnchor=frontPos;
     const u=sec/duration,knee=footMin(mesh,15);
     maxShift=Math.max(maxShift,Math.hypot(frontPos[0]-frontAnchor[0],frontPos[1]-frontAnchor[1]));
     mins.boot=Math.min(mins.boot,footMin(mesh,13),footMin(mesh,16));
     mins.knee=Math.min(mins.knee,knee);
     mins.all=Math.min(mins.all,...mesh.map(v=>v.y));
     if(previous){
       mins.maxYDrift=Math.max(mins.maxYDrift,Math.abs(previous.y-p.y));
       mins.maxKneeDelta=Math.max(mins.maxKneeDelta,Math.abs((previous.pose[15]?.[0]??0)-(p.pose[15]?.[0]??0)));
     }
     if(u>.463&&u<.551){
       assert.ok(knee>=-1e-5&&knee<.010,"rear knee is actually within 10mm of floor: "+knee);
       assert.ok(footMin(mesh,13)>.002&&footMin(mesh,13)<.012,"front sole supports the pose");
       assert.ok(footMin(mesh,16)>.002&&footMin(mesh,16)<.012,"rear toes support the pose");
       assert.ok(mz(front)-mz(rear)>.46,"kneel is not a squat");
       held++;
     }
     if(u>.245&&u<.255)assert.ok(mz(front)-mz(rear)>.46&&knee>.15&&footMin(mesh,16)<.012,"rear foot is down before the knee lowers");
     previous=p;
   }
   assert.ok(held>=10);
   assert.ok(mins.all>=-1e-5,"mesh penetration "+JSON.stringify(mins));
   assert.ok(maxShift<.003,"front foot should not skate: "+maxShift);
   assert.ok(mins.maxYDrift<(fps===60?.012:.023)&&mins.maxKneeDelta<(fps===60?7.5:12),"no vertical jump or rear knee pop: "+JSON.stringify(mins));
 }
 const endpoint=poseAt(duration);
 assert.deepEqual([endpoint.x,endpoint.y,endpoint.z,endpoint.yaw],[actor.x,actor.y,actor.z,actor.yaw]);
 assert.deepEqual(endpoint.pose,actor.pose);
});
