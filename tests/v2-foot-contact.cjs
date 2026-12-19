const test=require("node:test"),assert=require("node:assert/strict");
const gait=require("../src/v2-foot-gait"), body=require("../src/v2-blocking-sequence"), moves=require("../src/v2-dynamic-blocking");
const R=Math.PI/180;
const actor=id=>({id,scale:1,pose:{5:[6,0,0],8:[8,0,0]}});
function ankle(p,i){
 const n=i?14:11, h=p.pose[n][0]*R, r=p.pose[n][2]*R, k=p.pose[n+1][0]*R;
 const down=.328*Math.cos(h)+.344*Math.cos(h+k);
 const localX=(i?-.113:.113)+down*Math.sin(r),localZ=-.328*Math.sin(h)-.344*Math.sin(h+k);
 const yaw=p.yaw*R;
 return [p.x+localX*Math.cos(yaw)+localZ*Math.sin(yaw),p.y+.806-down*Math.cos(r),p.z+localZ*Math.cos(yaw)-localX*Math.sin(yaw)];
}
test("gait support targets stay fixed while the root moves",()=>{
 for(const d of [.32,1.06,3.4]){
  let prior=null;
  for(let i=0;i<=800;i++){
   const x=i*d/800, next=gait.sample(x,d,{stride:.59});
   assert.ok(next.left.planted||next.right.planted);
   for(const key of ["left","right"]){
    if(prior?.[key].planted&&next[key].planted)assert.ok(Math.abs(x+next[key].forward-prior.x-prior[key].forward)<1e-8);
   }
   prior={...next,x};
  }
 }
});
test("rendered straight approach plants ankles and crouch no longer translates feet",()=>{
 const plan={world:"loft",fps:24,frames:288,actors:[{id:"relay"},{id:"copper"}]};
 const c=moves.parse(plan,"At 1 second, Copper walks toward Relay. At 5 seconds, Copper crouches. At 8 seconds, Copper stands back up.");
 const cue=c.cues[0], length=Math.hypot(cue.to.x-cue.from.x,cue.to.z-cue.from.z);
 for(const fps of [30,60]){
  let old=null, counts=0;
  for(let i=Math.ceil(1.32*fps);i<Math.floor(2.64*fps);i++){
    const time=i/fps,t=(time-1)/1.65,u=Math.max(0,Math.min(1,(t-.19)/.81)),dist=length*u*u*(3-2*u);
    const lock=gait.sample(dist,length,{scale:1,stride:.59,first:"left"});
    const p=moves.sample(c,actor("copper"),time*24);
    const feet=[ankle(p,0),ankle(p,1)];
    if(time>1.68&&old)for(const [i,key] of ["left","right"].entries()){
      if(lock[key].planted&&old.lock[key].planted){
        counts++;assert.ok(Math.hypot(...feet[i].map((v,j)=>v-old.feet[i][j]))<.015);
      }
    }
    old={lock,feet};
  }
  assert.ok(counts>15);
 }
 const start=moves.sample(c,actor("copper"),4.99*24),low=moves.sample(c,actor("copper"),7*24);
 assert.ok(low.y<-.25);
 for(const i of [0,1])assert.ok(Math.hypot(...ankle(start,i).map((q,j)=>q-ankle(low,i)[j]))<.006);
});
test("couch route eases from rest and keeps its original seating mark",()=>{
 const base={world:"loft",fps:24,frames:288,actors:[{id:"relay"},{id:"copper"}]};
 const q=body.parse(base,"They rise, walk to the sofa, and sit on the couch.");
 const sample=t=>body.sample(q,actor("relay"),t*24);
 const a=sample(2.20),b=sample(2.201),e=sample(7.25),f=sample(7.249);
 assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.0001);
 assert.ok(Math.hypot(e.x-f.x,e.z-f.z)<.0001);
 assert.deepEqual([sample(11).x,sample(11).z],[-3.3,-1.18]);
 const pivot=sample(7.43);
 assert.ok(Math.abs(ankle(pivot,0)[1]-ankle(pivot,1)[1])>.015);
});
test("neither actor snaps through the final walking turn at 60 fps",()=>{
 const plan={world:"loft",fps:24,frames:288,actors:[{id:"relay"},{id:"copper"}]};
 const motion=body.parse(plan,"They rise, walk to the sofa, and sit on the couch.");
 for(const id of ["relay","copper"]){
  const a=actor(id); let prev=null;
  for(let i=0;i<720;i++){
    const p=body.sample(motion,a,i*24/60);
    if(prev!==null)assert.ok(Math.abs((p.yaw-prev+540)%360-180)<9,id+" yaw snap at "+i/60);
    prev=p.yaw;
  }
 }
});

test("Natural Walk relaxes cadence, reaches less and clears the floor without breaking stance lock",()=>{
 const total=1.8;
 const before={stride:.64,natural:true,first:"right"};
 const relaxed={stride:.94,natural:true,first:"right",relaxed:true};
 const sample=(options,d)=>gait.sample(d,total,options);
 let prev,steps=new Set(),twoFoot=0, oldTwoFoot=0,maxLift=0,oldMaxLift=0,kneeRange=[];
 // Compare at equal distances, preserving the cue's 1.8m endpoint and timing.
 for(let j=1;j<1800;j++){
  const d=j/1000, now=sample(relaxed,d), old=sample(before,d);
  for(const side of ["left","right"]){
   maxLift=Math.max(maxLift,now[side].lift);oldMaxLift=Math.max(oldMaxLift,old[side].lift);
   if(prev?.now[side].planted&&now[side].planted)
    assert.ok(Math.abs(prev.d+prev.now[side].forward-d-now[side].forward)<1e-8,"planted world position changed");
  }
  if(now.left.planted&&now.right.planted)twoFoot++;
  if(old.left.planted&&old.right.planted)oldTwoFoot++;
  assert.ok(now.left.planted||now.right.planted,"a walk never launches both feet simultaneously");
  steps.add(now.step);
  kneeRange.push(now.stepLength);
  prev={d,now};
 }
 assert.equal(steps.size,5);
 assert.ok(Math.max(...kneeRange)-Math.min(...kneeRange)>.06);
 assert.ok(maxLift>.035&&maxLift<=.045);
 assert.ok(maxLift<.6*oldMaxLift);
 assert.ok(twoFoot>=160, "distinct two-foot loading beats");
 assert.deepEqual(sample(relaxed,0).left,{forward:0,lift:0,planted:true});
 assert.deepEqual(sample(relaxed,total).right,{forward:0,lift:0,planted:true});
});
