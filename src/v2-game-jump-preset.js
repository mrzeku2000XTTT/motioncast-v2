/* Keyframeable version of the browser rehearsal's stationary jump. */
(function(root){
  "use strict";
  const id="jump-land",label="Jump and land",category="Locomotion",duration=1.40;
  const gravity=9.81,speed=3.42,flight=2*speed/gravity,launch=.23,land=launch+flight,apex=speed*speed/(2*gravity);
  const unit=t=>Math.max(0,Math.min(1,t)), E=t=>{const u=unit(t);return u*u*(3-2*u);};
  function sample(u){
    if(u<=0||u>=1)return {dx:0,dy:0,dz:0,yaw:0,pose:{},air:0,tuck:0,loading:0};
    const t=u*duration, age=t-launch, airborne=age>=0&&age<flight;
    const air=airborne?Math.max(0,speed*age-.5*gravity*age*age):0;
    const load=t<launch?E(t/.137)*(1-E((t-.137)/(.093))):0;
    const settle=t>=land?E((t-land)/.090)*(1-E((t-land-.090)/(duration-land-.090))):0;
    const tuck=airborne?Math.sin(Math.PI*age/flight)**1.7:0;
    const pose={};
    const add=(i,x,y,z)=>{if(Math.abs(x)+Math.abs(y)+Math.abs(z)>1e-8)pose[i]=[x,y,z];};
    const lean=13*load+17*settle+5*tuck;
    add(2,lean,0,1.5*tuck);add(3,-.62*lean,0,0);add(4,-.15*lean,0,0);
    add(5,12*load-27*tuck-14*settle,0,-9*tuck-4*settle);
    add(8,10*load-22*tuck-13*settle,0,8*tuck+4*settle);
    add(6,-11*load-21*tuck-13*settle,0,0);add(9,-9*load-16*tuck-11*settle,0,0);
    return {dx:0,dy:air-.093*load-.119*settle,dz:0,yaw:0,pose,air,tuck,loading:Math.max(load,settle)};
  }
  function apply(pose,actor,raw,solver){
    if(!solver)return (actor.scale||1)*raw.dy;
    const scale=actor.scale||1, q=raw.tuck||0;
    const hips=pose[1]||[0,0,0], torso=pose[2]||[0,0,0];
    // No hip joint rotation while constraining the soles against the floor.
    pose[1]=[0,0,0];pose[2]=torso.map((v,i)=>v+hips[i]);
    const targets=[{forward:.094*q*scale,lift:.080*q*scale},
      {forward:-.072*q*scale,lift:.111*q*scale}];
    const height=solver.supportRoot((raw.dy-raw.air)*scale,targets,scale);
    const blend=E(Math.max(q,raw.loading)/.12);
    for(const [i,target] of targets.entries()){
      const n=i?14:11;
      solver.leg(pose,n,target.forward,target.lift,height,scale);
      for(let j=n;j<=n+2;j++){
        const prev=actor.pose?.[j]||[0,0,0];
        pose[j]=pose[j].map((v,k)=>prev[k]+(v-prev[k])*blend);
      }
    }
    return raw.air*scale+height*blend;
  }
  function clearanceHeight(_raw,scale=1){
    // Conservative full rendered height over the highest point of the arc.
    return (1.78+apex+.022)*scale;
  }
  const api=Object.freeze({id,label,category,duration,sample,apply,clearanceHeight,requireFloor:true,flight,apex});
  root.motionCastV2GameJumpPreset=api;
  if(typeof module==="object"&&module.exports)module.exports=api;
})(typeof window==="object"?window:globalThis);
