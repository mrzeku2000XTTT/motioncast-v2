(function(root){
  "use strict";
  const tiers=Object.freeze([360,480,600,720]);
  function create(mode="auto"){
    return {mode:["auto","performance","quality"].includes(mode)?mode:"auto",tier:2,fps:0,seconds:0,frames:0,fast:0,slow:0,worst:0,long:0,lastLong:0,lastWorst:0};
  }
  function sample(s,seconds){
    if(!s||!Number.isFinite(seconds)||seconds<=0)return false;
    s.seconds+=seconds;s.frames++;s.worst=Math.max(s.worst,seconds);if(seconds>.025)s.long++;
    if(s.seconds<1)return false;
    s.fps=Math.round(s.frames/s.seconds);s.lastWorst=s.worst;s.lastLong=s.long;s.seconds=0;s.frames=0;s.worst=0;s.long=0;
    if(s.mode==="auto"){
      s.fast=s.fps>=59?s.fast+1:0;s.slow=s.fps<55?s.slow+1:0;
      if(s.slow>=2&&s.tier>0){s.tier--;s.slow=0;}
      else if(s.fast>=5&&s.tier<tiers.length-1){s.tier++;s.fast=0;}
    }
    return true;
  }
  function resolution(base,mode){
    const w=base?.width,h=base?.height;
    if(!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0)return null;
    const max=mode.mode==="performance"?360:mode.mode==="quality"?720:tiers[mode.tier]??600;
    const ratio=Math.min(1,max/h,max*16/9/w);
    return {width:Math.max(2,Math.round(w*ratio)),height:Math.max(2,Math.round(h*ratio))};
  }
  function physicsSlices(seconds){
    let remaining=Number.isFinite(seconds)?Math.min(.25,Math.max(0,seconds)):0;
    const slices=[];
    while(remaining>1e-8){const slice=Math.min(.075,remaining);slices.push(slice);remaining-=slice;}
    return slices;
  }
  const api=Object.freeze({create,sample,resolution,physicsSlices});
  root.motionCastV2GameQuality=api;
  if(typeof module==="object"&&module.exports)module.exports=api;
})(typeof window==="object"?window:globalThis);
