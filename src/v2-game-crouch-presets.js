/* Timeline-native versions of Game Mode's grounded crouch controls. */
(function(root){
  "use strict";
  const finite=Number.isFinite;
  const unit=x=>Math.min(1,Math.max(0,finite(x)?x:0));
  const smooth=x=>{const t=unit(x);return t*t*(3-2*t);};
  const window=(u,a,b)=>unit((u-a)/(b-a));
  const rise="game-crouch-rise", walk="game-crouch-walk", travel=1.48;
  const stop=()=>({dx:0,dz:0,lift:0});
  // Integrated triangular ramps with most of the travel at constant pace.
  function travelProgress(t){
    t=unit(t);
    const r=.18,k=1-r;
    return t<r?t*t/(2*r*k):t>1-r?1-(1-t)*(1-t)/(2*r*k):(t-r*.5)/k;
  }
  function sample(id,normalizedTime){
    const u=unit(normalizedTime),travelling=id===walk;
    const settle=travelling?.21:.26, stand=travelling?.84:.71;
    const depth=smooth(window(u,0,settle))*(1-smooth(window(u,stand,1)));
    const progress=travelling?travelProgress(window(u,settle,stand)):0;
    return {dx:0,dy:0,dz:travelling?progress*travel:0,yaw:0,pose:{},crouchDepth:depth,travelling};
  }
  function targets(raw,actor){
    if(!raw.travelling||raw.dz<=0||raw.dz>=travel)return [stop(),stop()];
    const size=actor.scale||1,gait=root.motionCastV2FootGait;
    const q=gait?.sample(raw.dz,travel,{scale:size,stride:.54*size,natural:true,first:actor.id==="relay"?"right":"left"});
    if(!q)return [stop(),stop()];
    return [q.left,q.right].map(f=>({forward:f.forward,lift:Math.min(f.lift,.038*size),side:0}));
  }
  function apply(pose,actor,raw,solver){
    if(!raw||!solver?.leg||!root.motionCastV2GameCrouch)return;
    const depth=raw.crouchDepth,size=actor.scale||1;
    if(depth<=0)return 0;
    const move=targets(raw,actor), base=-.010*size*depth;
    // Keep the complete toe-to-floor solution even during an in-between pose.
    const {targets:feet,y}=root.motionCastV2GameCrouch.lower({depth,scale:size,targets:move,baseY:base,pose});
    const planted=solver.supportRoot(y,feet,size), solved={};
    for(let i=0;i<2;i++)solver.leg(solved,i?14:11,feet[i].forward||0,feet[i].lift||0,planted,size);
    const mix=smooth(depth/.12);
    for(const [k,anim] of Object.entries(solved)){
      const src=pose[k]||[0,0,0];
      pose[k]=anim.map((a,i)=>src[i]+(a-src[i])*mix);
    }
    return planted*mix;
  }
  function clearanceHeight(raw,scale=1){
    const depth=Number.isFinite(raw?.crouchDepth)?raw.crouchDepth:0;
    return root.motionCastV2GameCrouch?.height(depth,scale)??(1.78-.44*depth)*scale;
  }
  function supportOffsets(raw,actor){
    const width=.113*(actor.scale||1);
    return targets(raw,actor).map((f,i)=>({dx:i?-width:width,dz:f.forward||0}));
  }
  const list=Object.freeze([
    {id:rise,label:"Game Crouch and Rise",category:"Posture",duration:2.10,requireFloor:true,
      sample:u=>sample(rise,u),apply,clearanceHeight,supportOffsets},
    {id:walk,label:"Game Crouch Walk",category:"Locomotion",duration:3.20,requireFloor:true,
      sample:u=>sample(walk,u),apply,clearanceHeight,supportOffsets}
  ].map(Object.freeze));
  root.motionCastV2GameCrouchPresets=Object.freeze({list});
  if(typeof module==="object"&&module.exports)module.exports=root.motionCastV2GameCrouchPresets;
})(typeof window==="object"?window:globalThis);
