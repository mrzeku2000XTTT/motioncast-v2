/* Contiguous scene-time takes; wall-clock pauses are never recorded. */
(function(root){
  "use strict";
  const angles=Object.freeze({original:0,left:-37,right:37,high:0});
  const validAngle=a=>typeof a==="string"&&Object.hasOwn(angles,a);
  function begin(start,frames){
    if(!Number.isInteger(start)||!Number.isInteger(frames)||start<0||start>=frames)return null;
    return {mode:"recording",start,frames,at:start,angle:"original",draft:"original",cuts:[]};
  }
  function pause(t,frame){
    if(t?.mode!=="recording")return null;
    const at=Math.min(t.frames,Math.max(t.at+1,frame+1));
    return {...t,mode:"paused",at,draft:t.angle};
  }
  function angle(t,value){return t?.mode==="paused"&&validAngle(value)?{...t,draft:value}:null;}
  function resume(t){
    if(t?.mode!=="paused"||t.at>=t.frames)return null;
    const cuts=t.draft===t.angle?t.cuts:[...t.cuts,{frame:t.at,angle:t.draft}];
    return {...t,mode:"recording",angle:t.draft,cuts};
  }
  function finish(t,frame){
    if(!t||t.mode==="ready")return null;
    const end=t.mode==="paused"?t.at:Math.min(t.frames,Math.max(t.at+1,frame+1));
    if(end<=t.start)return null;
    return {...t,mode:"ready",end,cuts:t.cuts.filter(k=>k.frame<end)};
  }
  function sourceFrame(index,sourceFps,outputFps,start,end){
    return Math.min(start+index*sourceFps/outputFps,end-1e-7);
  }
  function at(t,frame){
    return t?.cuts?.findLast(e=>e.frame<=frame)?.angle??"original";
  }
  function camera(c,a){
    if(!validAngle(a)||a==="original")return c;
    const r=angles[a]*Math.PI/180,dx=c.eye[0]-c.target[0],dz=c.eye[2]-c.target[2];
    return {...c,eye:[c.target[0]+dx*Math.cos(r)+dz*Math.sin(r),c.eye[1]+(a==="high"?1.35:0),c.target[2]+dz*Math.cos(r)-dx*Math.sin(r)]};
  }
  const api=Object.freeze({begin,pause,angle,resume,finish,sourceFrame,at,camera,validAngle});
  root.motionCastV2Take=api;
  if(typeof module==="object"&&module.exports)module.exports=api;
})(typeof window==="object"?window:globalThis);
