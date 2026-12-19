/* Pure framing controls. A draft is never part of a saved scene. */
(function(root){
  "use strict";
  const finite=Number.isFinite, vec=a=>Array.isArray(a)&&a.length===3&&a.every(finite);
  const limit=(x,lo,hi)=>Math.min(hi,Math.max(lo,finite(x)?x:0));
  const equal=(x,y)=>x.every((v,i)=>Math.abs(v-y[i])<1e-7);
  function reframe(base,{orbit=0,pan=0,aim=0,dolly=0}={}){
    if(!vec(base?.eye)||!vec(base?.target))return null;
    const yaw=limit(orbit,-65,65)*Math.PI/180, move=limit(pan,-1.8,1.8), look=limit(aim,-1.35,1.35);
    const scale=1+limit(dolly,-55,65)/100;
    const dx=base.eye[0]-base.target[0],dz=base.eye[2]-base.target[2];
    const hx=(dx*Math.cos(yaw)+dz*Math.sin(yaw))*scale;
    const hz=(-dx*Math.sin(yaw)+dz*Math.cos(yaw))*scale;
    const distance=Math.hypot(hx,hz);
    const rx=distance>.001?hz/distance:1,rz=distance>.001?-hx/distance:0;
    const target=[base.target[0]+(move+look)*rx,base.target[1],base.target[2]+(move+look)*rz];
    const eye=[base.target[0]+hx+move*rx,base.eye[1],base.target[2]+hz+move*rz];
    if(Math.hypot(...eye.map((v,i)=>v-target[i]))<.2)return null;
    return {...base,eye,target};
  }
  function matches(session,context,frame,revision){
    return !!session&&!!session.context?.shot&&session.frame===frame&&session.revision===revision&&
      session.context.plan===context?.plan&&session.context.clip===context?.clip&&session.context.shot===context?.shot&&session.context.local===context?.local;
  }
  function commit(cameraMap,context,base,cam){
    if(!cameraMap||!context?.shot||!base||!cam)return null;
    const offset=cameraMap.offset(base,cam.eye,cam.target);
    if(!offset)return null;
    const possible=cameraMap.apply(base,offset);
    if(!equal(possible.eye,cam.eye)||!equal(possible.target,cam.target))return null;
    return cameraMap.key(context.plan.cameraEdits,context.shot,context.local,offset);
  }
  const api=Object.freeze({reframe,matches,commit});
  root.motionCastV2CameraDraft=api;
  if(typeof module==="object"&&module.exports)module.exports=api;
})(typeof window==="object"?window:globalThis);
