/* Deterministic crouch controller and grounded explorer-rig pose. */
(function(root){
  "use strict";
  const finite=Number.isFinite, unit=x=>Math.min(1,Math.max(0,finite(x)?x:0));
  const STAND=1.78, DROP=.44;
  const height=(depth,scale=1)=>(STAND-DROP*unit(depth))*scale;
  const cameraHeight=(depth,scale=1)=>(1.13-.39*unit(depth))*scale;
  const pace=depth=>1-.45*unit(depth);
  function nextDepth(current,wantsCrouch,dt,headroom=Infinity,scale=1){
    const q=unit(current), time=Math.max(0,Math.min(.10,finite(dt)?dt:0));
    const depth=wantsCrouch?1:unit((STAND-(headroom-(finite(headroom)?.025:0))/scale)/DROP);
    // Direction-dependent easing: quick to duck, slower to stand.
    const next=q+(depth-q)*(1-Math.exp(-(depth>q?15:12)*time));
    return Math.abs(next-depth)<.001?depth:next;
  }
  function lower({depth=0,scale=1,targets=[],baseY=0,pose={}}={}){
    const d=unit(depth);
    if(!d)return {targets,y:baseY};
    const add=(id,x,y=0,z=0)=>{
      const p=pose[id]||[0,0,0];pose[id]=[p[0]+x*d,p[1]+y*d,p[2]+z*d];
    };
    // Chest hinges a little as hips sink, with head compensating to keep
    // game direction readable. Keep the feet underneath the body, not a
    // planted standing pose translated downward.
    add(2,18);add(3,-11.8);add(4,-6.2);
    add(5,-10,0,-4);add(8,-10,0,4);add(6,-16);add(9,-16);
    return {y:baseY-(.419*scale)*d,targets:targets.map(f=>({
      ...f,forward:f.forward||0,lift:Math.min(f.lift||0,(.067-.028*d)*scale)
    }))};
  }
  const api=Object.freeze({nextDepth,height,cameraHeight,pace,lower});
  root.motionCastV2GameCrouch=api;
  if(typeof module==="object"&&module.exports)module.exports=api;
})(typeof window==="object"?window:globalThis);
