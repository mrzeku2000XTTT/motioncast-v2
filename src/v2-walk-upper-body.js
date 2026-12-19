/* Upper-body overlap for the relaxed walk. No changes to root, leg IK, or acting cues. */
(function(root){
  "use strict";
  const num=(v,f=0)=>Number.isFinite(v)?v:f;
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const ease=v=>{const t=clamp(v,0,1);return t*t*(3-2*t);};
  const jointState=(pose,id)=>Array.isArray(pose[id])?pose[id]:[0,0,0];
  function apply(pose,gait,{amount=1,scale=1,direction=1,autoLookDown=0}={}){
    amount=clamp(num(amount),0,1);
    if(!amount||!pose||!gait)return;
    const size=clamp(num(scale,1),.3,3), travel=direction<0?-1:1;
    const phase=num(gait.step)+clamp(num(gait.phase),0,1);
    const first=gait.first==="right"?-1:1;
    const harmonic=delay=>-first*travel*Math.cos(Math.PI*(phase-delay));
    const lead=clamp((num(gait.left?.forward)-num(gait.right?.forward))/(.36*size),-1,1)*travel;
    // At shorter steps (including the stop), let foot separation reduce the
    // gesture. The gradual travel weight supplied by the caller handles rest.
    const realLead=delay=>.23*lead+.77*harmonic(delay);
    const sway=clamp(num(gait.pelvis?.lateral)/(.025*size),-1,1);
    const glance=clamp(num(autoLookDown),0,1);
    const add=(id,x,y=0,z=0)=>{
      const p=jointState(pose,id);pose[id]=[num(p[0])+x*amount,num(p[1])+y*amount,num(p[2])+z*amount];
    };
    const chest=realLead(.04);
    const careful=gait.walkStyle==="careful",brisk=gait.walkStyle==="brisk";
    const swingSize=careful?.70:brisk?1.18:1;
    // A small chest counter-turn and a mostly level head. Only subtract the
    // baseline listener's automatic down cue, not the user's authored eyeline.
    add(2,(careful?1.35:brisk?1.65:.6)*travel,-2.85*chest*swingSize,.95*sway);
    add(3,-.45-15*glance,1.05*chest,-.36*sway);
    add(4,(careful?1.25:-.18)-11*glance,.48*chest,-.23*sway);
    for(const [upper,elbow,wrist,side,delay,arc] of [[5,6,7,1,.075,7.8],[8,9,10,-1,.125,6.9]]){
      const a=jointState(pose,upper), e=jointState(pose,elbow), h=jointState(pose,wrist);
      // Scale out locomotion for a deliberate reach/wave/point, including
      // poses driven by shoulder abduction or wrist rotation rather than flex.
      const intent=Math.max(Math.abs(num(a[0])),Math.abs(num(a[1]))*.92,Math.abs(num(a[2]))*1.16,
        Math.abs(num(e[0]))*.77,Math.abs(num(e[2])),Math.abs(num(h[0]))*.78,Math.abs(num(h[2]))*.85);
      const free=1-ease((intent-9)/21);
      if(free<=0)continue;
      const swing=side*realLead(delay);
      const follow=side*harmonic(delay+.115),flextip=side*harmonic(delay+.22);
      add(upper,free*swingSize*(arc*swing+.4*follow),free*.43*swing,-side*.81*free);
      add(elbow,free*((careful?-7.3:brisk?-6.4:-5.7)+2.9*follow*swingSize),free*.52*follow,0);
      add(wrist,free*1.6*flextip,0,free*.43*flextip);
    }
  }
  const api=Object.freeze({apply});
  root.motionCastV2WalkUpperBody=api;
  if(typeof module==="object"&&module.exports)module.exports=api;
})(typeof window==="object"?window:globalThis);
