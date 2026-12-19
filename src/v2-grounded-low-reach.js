/* A planted hip-hinge and one-handed low reach. No picking up or attaching props. */
(function(root){
  "use strict";
  const number=(x)=>Number.isFinite(x)?x:0;
  const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
  const ease=(lo,hi,x)=>{
    const u=clamp((x-lo)/(hi-lo),0,1);
    return u*u*u*(u*(u*6-15)+10);
  };
  function sample(time){
    const t=clamp(number(time),0,1);
    const hinge=ease(.05,.50,t)*(1-ease(.66,1,t));
    const knees=ease(.025,.45,t)*(1-ease(.65,.99,t));
    const reach=ease(.22,.55,t)*(1-ease(.66,.91,t));
    const face=ease(.16,.53,t)*(1-ease(.64,.95,t));
    if(t===0||t===1)return {dx:0,dy:0,dz:0,yaw:0,pose:{}};
    return {
      // Body shifts back as the chest hinges forward. Feet are world-locked
      // in apply(), not translated with this local root counterweight.
      dx:-.019*knees,
      dy:-.235*knees,
      dz:-.110*hinge,
      yaw:0,
      pose:{
        2:[41*hinge,-4.0*reach,-1.8*reach],
        3:[-15*face,1.5*face,1.2*face],
        4:[-5*face,1.0*face,0],
        5:[-11*hinge,-4.2*reach,-20.5*hinge],
        6:[-96*hinge,0,5.5*reach],
        7:[3*reach,0,0],
        8:[-57*reach-11*hinge,2.8*reach,3.0*hinge],
        9:[-6*reach,0,-1.6*reach],
        10:[8.5*reach,1.8*reach,0]
      }
    };
  }
  function apply(pose,actor,raw,solver){
    if(!pose||!actor||!raw||!solver?.leg)return;
    const scale=clamp(Number.isFinite(actor.scale)?actor.scale:1,.3,3);
    const depth=Math.max(0,-number(raw.dy)), height=-depth*scale;
    const edge=ease(0,.006,depth);
    if(!edge)return;
    const solved={};
    for(const id of [11,14])solver.leg(solved,id,-number(raw.dz),0,height,scale,-number(raw.dx));
    // Root and Hips rotations affect fixed ankle anchors; retain those authored
    // rotations outside the active reach and use neutral parent axes within it.
    for(const id of [0,1]){
      const value=pose[id]??[0,0,0];
      pose[id]=value.map(x=>number(x)*(1-edge));
    }
    for(const [id,target] of Object.entries(solved)){
      const base=actor.pose?.[id]??[0,0,0];
      pose[id]=target.map((x,i)=>number(base[i])+(x-number(base[i]))*edge);
    }
  }
  const api=Object.freeze({id:"bend-reach",label:"Bend and reach",category:"Posture",duration:2.65,sample,apply});
  root.motionCastV2GroundedLowReach=api;
  if(typeof module==="object"&&module.exports)module.exports=api;
})(typeof window==="object"?window:globalThis);
