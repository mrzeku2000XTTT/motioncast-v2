(function(root){
  "use strict";
  // Preview-only inspection of authored phase times. These are cues, not
  // measurements of sole or seat collisions.
  function cues(sequence, actorId, frames){
    const p=sequence?.actors?.find(a=>a.id===actorId), fps=sequence?.fps;
    if(!p||!Number.isFinite(fps)||fps<=0||!Number.isInteger(frames)||frames<1)return [];
    const points=[
      ["rise","Rise begins",p.riseStart],
      ["walk","Walk begins",p.walkStart],
      ["stride","Mid-walk", (p.walkStart+p.walkEnd)/2],
      ["stop","Walking ends",p.walkEnd],
      ["lower","Lowering begins",p.sitStart],
      ...(p.interrupt?[["hesitate","Interrupted sit",p.interrupt.lowerEnd],["stand","Back to standing",p.interrupt.riseEnd]]:[["settle","Seating target",p.sitEnd]])
    ];
    return points.filter(([, ,time])=>Number.isFinite(time)&&time>=0)
      .map(([id,label,time])=>({id,label,frame:Math.min(frames-1,Math.round(time*fps))}));
  }
  function cameraPose(camera){
    if(!camera||!Array.isArray(camera.eye)||!Array.isArray(camera.target))return null;
    return {...camera,eye:[...camera.eye],target:[...camera.target],...(Array.isArray(camera.up)?{up:[...camera.up]}:{})};
  }
  const api=Object.freeze({cues,cameraPose});
  root.motionCastV2MovementReview=api;
  if(typeof module==="object"&&module.exports)module.exports=api;
})(typeof window==="object"?window:globalThis);
