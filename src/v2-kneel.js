/* A rig-locked half-kneel: staged rear step, knee contact, weight transfer, rise. */
(function(root){
  "use strict";
  const id="kneel-rise",label="Kneel and rise",category="Posture",duration=4.25;
  const unit=t=>Math.max(0,Math.min(1,t));
  const ease=t=>{const u=unit(t);return u*u*(3-2*u);};
  const part=(t,a,b)=>ease((t-a)/(b-a)), radians=Math.PI/180;
  const samples=new WeakMap();
  const defaultKnee=[[-.030,-.003,.066],[.030,-.003,.066],[-.055,-.135,.078],[.055,-.135,.078],
    [-.036,-.328,.036],[.036,-.328,.036],[-.050,-.11,-.065],[.050,-.11,-.065]];
  function shinVertices(asset){
    if(!asset||typeof asset!=="object")return defaultKnee;
    if(samples.has(asset))return samples.get(asset);
    const rig=asset.rig, head=rig?.joints?.[15]?.head;
    const points=[];
    if(head&&rig.rest&&rig.vertexJoints)rig.vertexJoints.forEach((j,i)=>{
      const v=rig.rest[i];
      if(j===15&&v?.length===3&&v.every(Number.isFinite))points.push(v.map((x,k)=>x-head[k]));
    });
    const valid=points.length?points:defaultKnee;samples.set(asset,valid);return valid;
  }
  function sample(u){
    const set=part(u,.04,.245), lower=part(u,.24,.45), transfer=part(u,.565,.655);
    const rise=part(u,.635,.84), collect=part(u,.84,1);
    const split=set*(1-collect), down=lower*(1-rise);
    const shift=-.156*split-.065*down+.061*transfer*down;
    const x=.033*split+.024*down-.016*transfer*down;
    const trail= -.608*split;
    const pitch=(33*split)*part(u,.16,.245)*(1-.95*collect);
    const lift=.075*Math.sin(Math.PI*set)**2+.063*Math.sin(Math.PI*collect)**2;
    const low=-.064*split-.361*down+.022*transfer*down;
    const spine=3.4*split+8*down+10*transfer*down;
    const pose={};
    const put=(joint,a,b,c)=>{if(Math.abs(a)+Math.abs(b)+Math.abs(c)>1e-9)pose[joint]=[a,b,c];};
    put(2,spine,-2*down,-3.0*split);put(3,-spine*.48,1.3*down,.95*split);
    put(4,3.5*down-1.6*transfer*split,0,.65*split);
    put(5,-11*split-14*down,0,-3.4*split);put(6,-5*split-24*down,0,0);
    put(8,-6*split+6*down,0,5.9*split);put(9,-3*split-9*down,0,0);
    put(7,-4*down,0,0);
    // All keys return to rest exactly; no permanent displacement.
    if(u>=1)return {dx:0,dy:0,dz:0,yaw:0,pose:{},rear:{z:0,lift:0,pitch:0},split:0};
    return {dx:x,dy:low,dz:shift,yaw:0,pose,rear:{z:trail,lift,pitch},split};
  }
  // Rear shin is a rigid mesh. Evaluate its lowest point using the same
  // parent Euler order as the world renderer (Z roll after sagittal pitch).
  function kneeBottom(pose,height,scale,verts){
    const [h,,rr]=pose[14], [bend]=pose[15];
    const hip=h*radians, a=(h+bend)*radians, r=rr*radians;
    const ry=.806+height/scale-.328*Math.cos(hip)*Math.cos(r);
    const c=Math.cos(a)*Math.cos(r), s=Math.sin(a)*Math.cos(r), side=Math.sin(r);
    return scale*verts.reduce((low,[x,y,z])=>Math.min(low,ry+side*x+c*y-s*z),Infinity);
  }
  function apply(pose,actor,raw,solver,asset){
    const scale=actor.scale||1, gait=root.motionCastV2FootGait;
    if(!solver||!gait||!raw.rear||raw.split<=0)return (raw.dy||0)*scale;
    // Ground projection must not inherit hips rotators from an acting cue.
    // Preserve shoulders, hands and eyeline; move incidental hips into spine.
    const hips=pose[1]||[0,0,0], spine=pose[2]||[0,0,0];
    pose[1]=[0,0,0];pose[2]=spine.map((v,i)=>v+hips[i]);
    const [a,b]=gait.rollingTargets({left:{forward:-raw.dz,lift:0},
      right:{forward:raw.rear.z*scale-raw.dz,lift:raw.rear.lift*scale,roll:raw.rear.pitch}},scale,asset);
    const side=-raw.dx;
    const feet=[a,b].map(f=>({...f,side}));
    const verts=shinVertices(asset);
    const solve=h=>feet.forEach((f,i)=>solver.leg(pose,i?14:11,f.forward,f.lift,h,scale,side,f.pitch));
    let y=solver.supportRoot(raw.dy*scale,feet,scale);
    solve(y);
    // If the descent would sink the knee pad into the floor, find the
    // nearest nonpenetrating root position without translating either foot.
    if(kneeBottom(pose,y,scale,verts)<.003*scale){
      let lower=y,upper=Math.min(.01*scale,y+.16*scale);
      for(let i=0;i<21;i++){
        const h=(lower+upper)*.5;solve(h);
        if(kneeBottom(pose,h,scale,verts)<.003*scale)lower=h;else upper=h;
      }
      y=upper;solve(y);
    }
    // At the very first and last instant fade the tiny safety margin of
    // the IK chain back to the untouched standing pose.
    const amount=ease(raw.split/.035);
    if(amount<1)for(let i=11;i<=16;i++){
      const rest=actor.pose?.[i]||[0,0,0];
      pose[i]=pose[i].map((v,k)=>rest[k]+(v-rest[k])*amount);
    }
    return y*amount;
  }
  function supportOffsets(raw,actor){
    const scale=actor.scale||1;
    return raw.rear?[{dx:-raw.dx,dz:-raw.dz},
      {dx:-raw.dx,dz:raw.rear.z*scale-raw.dz}]:[];
  }
  const api=Object.freeze({id,label,category,duration,sample,apply,supportOffsets});
  root.motionCastV2Kneel=api;
  if(typeof module==="object"&&module.exports)module.exports=api;
})(typeof window==="object"?window:globalThis);
