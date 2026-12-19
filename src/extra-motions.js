/* Original procedural MotionCast performance clips, using Relay local XYZ degrees.
 * Coordinates are Y-up, +Z forward. No root or leg transforms in standing clips.
 * Each clip loops back through a quiet pose with a continuous motion envelope.
 */
(function(root) {
  "use strict";
  const TAU=2*Math.PI;
  const finite=(x,fallback=0)=>typeof x==="number"&&Number.isFinite(x)?x:fallback;
  const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
  const mod=(x,m)=>((x%m)+m)%m;
  function ease(a,b,t) {
    const u=clamp((t-a)/(b-a),0,1);
    return u*u*u*(u*(u*6-15)+10);
  }
  function take(t,a,b,c,d) {
    return ease(a,b,t)*(1-ease(c,d,t));
  }
  function add(p,j,x=0,y=0,z=0) {
    const r=p[j]||(p[j]=[0,0,0]);
    r[0]+=x;r[1]+=y;r[2]+=z;
  }
  function rest(p,t,d) {
    const w=TAU*t/d, sway=Math.sin(w), breath=Math.sin(2*w-.3);
    add(p,"Spine",1.2*breath,.55*sway,.44*Math.sin(w+.4));
    add(p,"Neck",-.40*breath,0,-.33*Math.sin(w+.4));
    add(p,"Head",-.45*breath,-.70*sway,0);
    add(p,"UpperArm.L",-3.0-.85*breath,-1.0,2.1);
    add(p,"UpperArm.R",-2.75-.80*breath,1.0,-2.6);
    add(p,"Forearm.L",-3.7,0,0);
    add(p,"Forearm.R",-4.4,0,0);
  }

  const defs={
    talk:{label:"Talk",duration:3.6,apply(p,t) {
      // Two thought accents, one small deferred reply; shoulders don't rock together.
      const lift=take(t,.16,.50,2.42,3.13);
      const first=take(t,.31,.63,.77,1.15), second=take(t,1.34,1.69,1.83,2.20);
      const close=take(t,2.20,2.38,2.50,2.91);
      add(p,"Spine",-2.25*lift,3.4*second,-1.0*first);
      add(p,"Neck",-.8*first+1.25*close,3.1*first-2.0*second);
      add(p,"Head",4.7*first-3.0*second+2.9*close,6.0*first-5.3*second,2.4*second);
      add(p,"UpperArm.L",-12*lift-22*first,4.0*lift,9.0*lift+3.8*first);
      add(p,"Forearm.L",-18.0*lift-22.0*first,0,6.0*first);
      add(p,"Hand.L",7.5*first,9*lift,-6.3*first);
      add(p,"UpperArm.R",-9*lift-18*second,-6*second,-11*second);
      add(p,"Forearm.R",-9*lift-27*second,0,-6*second);
      add(p,"Hand.R",4.0*second,-8.0*second,5.0*second);
    }},
    listen:{label:"Listen",duration:3.8,apply(p,t) {
      // Look to the other performer; late acknowledgement stays much smaller than Nod.
      const turn=take(t,.14,.68,3.06,3.58);
      const check=take(t,1.78,2.09,2.24,2.55);
      const ack=take(t,2.45,2.59,2.68,2.86);
      add(p,"Spine",-1.4*turn,-4.2*turn,-1.8*turn);
      add(p,"Neck",-1.6*turn,-7.0*turn,3.2*turn);
      add(p,"Head",-2.1*turn+3.4*ack,-10.5*turn+5.2*check,4.3*turn-2.5*check);
      add(p,"UpperArm.L",2.8*turn,0,-1.8*turn);
      add(p,"Forearm.R",-3.7*ack);
    }},
    wave:{label:"Wave",duration:3.05,apply(p,t) {
      // Raise, three wrist-led beats, then lower; forearm and wrist follow through separately.
      const raise=take(t,.19,.77,2.13,2.84);
      const start=take(t,.68,.86,1.92,2.15);
      const roll=Math.sin(TAU*(t-.77)*2.42)*start;
      const trail=Math.sin(TAU*(t-.85)*2.42)*start;
      add(p,"Spine",-2.3*raise,-3.0*raise,-3.5*raise);
      add(p,"Head",-2.4*raise,3.8*raise,6.1*raise+1.2*roll);
      add(p,"UpperArm.L",-24.0*raise,4.6*raise,51.5*raise+2.7*roll);
      add(p,"Forearm.L",-31.5*raise,0,67.0*raise+13.0*roll);
      add(p,"Hand.L",-7.5*raise,4.3*trail,19.0*trail);
      add(p,"UpperArm.R",1.5*raise,0,3.0*raise);
    }},
    point:{label:"Point",duration:2.70,apply(p,t) {
      // Gaze leads the hand to an off-camera mark; fingers are not individually rigged.
      const eyes=take(t,.10,.43,2.08,2.55);
      const reach=take(t,.36,.80,1.70,2.37);
      const prep=take(t,.18,.37,.48,.77);
      const settle=take(t,.75,.90,1.01,1.22);
      add(p,"Spine",-2.9*reach,7.1*eyes,-2.4*reach);
      add(p,"Neck",-2.4*eyes,8.8*eyes);
      add(p,"Head",2.9*eyes,11.5*eyes,-2.4*eyes);
      add(p,"UpperArm.L",-75.0*reach-10.0*prep,17.5*reach,24.0*reach);
      add(p,"Forearm.L",-11.5*reach-29.0*prep+3.8*settle,0,-11.0*reach);
      add(p,"Hand.L",1.7*settle,-7.5*reach,-3.0*reach);
      add(p,"UpperArm.R",4.2*reach,0,1.4*reach);
    }},
    nod:{label:"Nod",duration:2.30,apply(p,t) {
      // Anticipation, main chin drop, and a smaller return nod.
      const up=take(t,.14,.28,.37,.51), down=take(t,.39,.56,.67,.87);
      const re=take(t,.73,.93,.99,1.13), again=take(t,.98,1.15,1.26,1.52);
      const flex=19.0*down+8.5*again-8.2*up-5.5*re;
      add(p,"Head",flex,2.6*up-1.5*again,1.4*down);
      add(p,"Neck",.23*flex,0,0);
      add(p,"Spine",2.1*down+.55*again,0,-1.2*up);
    }},
    "turn-cue":{label:"Turn cue",duration:3.45,apply(p,t) {
      // Head leads, chest catches up, then the character recovers. Feet remain on marks.
      const head=take(t,.18,.65,2.43,3.22);
      const shoulder=take(t,.43,.99,2.12,2.93);
      const settle=take(t,.69,.84,.98,1.23);
      add(p,"Spine",-1.5*shoulder,19.5*shoulder,2.7*shoulder);
      add(p,"Neck",.5*head,8.0*head);
      add(p,"Head",-3.3*head,19.8*head+4.5*settle,-3.5*head);
      add(p,"UpperArm.L",-3.7*shoulder,2.7*shoulder,3.8*shoulder);
      add(p,"UpperArm.R",4.7*shoulder,-2.3*shoulder,2.3*shoulder);
      add(p,"Forearm.R",-5.0*shoulder);
    }},
  };
  function lookup(name) {
    if(typeof name!=="string")return null;
    const id=name.toLowerCase();
    return Object.prototype.hasOwnProperty.call(defs,id)?defs[id]:id==="turn"?defs["turn-cue"]:null;
  }
  function sample(name, seconds=0, phase=0, intensity=1) {
    const spec=lookup(name);
    if(!spec)return null;
    const strength=clamp(finite(intensity,1),0,1.25);
    const d=spec.duration,t=mod(mod(finite(seconds),d)+mod(finite(phase),1)*d,d);
    const pose={};
    rest(pose,t,d);
    spec.apply(pose,t);
    if(strength!==1)for(const r of Object.values(pose))for(let i=0;i<3;i++)r[i]*=strength;
    return pose;
  }
  const presets=Object.freeze(Object.entries(defs).map(([id,s])=>Object.freeze({id,label:s.label,duration:s.duration})));
  root.motionCastExtraMotions=Object.freeze({
    presets, has:name=>!!lookup(name), duration:name=>lookup(name)?.duration??0,sample
  });
})(typeof window==="object"?window:globalThis);
