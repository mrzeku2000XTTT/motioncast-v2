/* Bounded Film Loft body blocking on the scene clock; no external assets. */
(function(root){
  "use strict";
  const R=Math.PI/180;
  const clamp=(a,l,h)=>Math.min(h,Math.max(l,a)), lerp=(a,b,t)=>a+(b-a)*t;
  const ease=u=>{u=clamp(u,0,1);return u*u*(3-2*u);};
  const angle=(a,b,t)=>a+(((b-a+540)%360)-180)*t;
  const yaw=(x,z)=>Math.atan2(x,z)/R;
  const actorId=s=>s.toLowerCase();
  const intent=/\b(Relay|Copper)\s+(?:(?:quickly|slowly|carefully)\s+)?(walks?\s+towards?\s+(Relay|Copper)(?:\s+and\s+stops?)?|(?:takes?\s+(?:a|one)\s+step\s+back|steps?\s+(?:back(?:ward|wards)?|away))|(?:crouch(?:es)?|squats?)(?:\s+to\s+inspect(?:\s+the\s+floor)?)?|(?:stands?\s+(?:back\s+)?up|rises?(?:\s+from\s+the\s+crouch)?))\b/i;
  const timed=/^at\s+(\d{1,3}(?:\.\d+)?)\s*(?:seconds?|secs?|s)\s*[:,]?\s*/i;
  function label(kind){return {approach:"Walks over and stops",back:"Steps back",crouch:"Crouches to inspect",stand:"Stands from the crouch"}[kind];}
  function parse(plan,text,excluded){
    if(plan.world!=="loft"||!plan.actors?.length||!Number.isFinite(plan.fps))return null;
    const cast=plan.actors.filter(a=>["relay","copper"].includes(a.id));
    if(!cast.length)return null;
    const clean=String(text??"").replace(/"[^"\n]*"|“[^”\n]*”/g," ");
    const clauses=clean.split(/(?<!\d)\.(?!\d)|\.(?!\d)|[!?;\n]/g); // preserve decimal timestamps
    const initial=Object.fromEntries(cast.map(a=>[a.id,{
      x:cast.length<2?0:a.id==="relay"?-1.06:1.06,z:a.id==="relay"?.20:.12,
      yaw:a.id==="relay"?92:-88,low:0,
    }]));
    const byId=Object.fromEntries(cast.map(a=>[a.id,[]])),requests=[];
    let cursor=.8;
    for(const part of clauses){
      const phrase=part.trim(), when=timed.exec(phrase), match=intent.exec(phrase.replace(timed,""));
      if(!match||/\b(?:don't|do not|never|without)\b/i.test(phrase))continue;
      const id=actorId(match[1]), raw=match[2];
      const kind=/^walk/i.test(raw)?"approach":/^step|^take/i.test(raw)?"back":/^crouch|^squat/i.test(raw)?"crouch":"stand";
      const other=match[3]?actorId(match[3]):null;
      const start=when?Number(when[1]):cursor;
      cursor=Math.max(cursor,start+2.35);
      requests.push({id,kind,other,start});
      if(requests.length>=16)break;
    }
    if(!requests.length)return null;
    const warnings=[];
    const cues=[];
    const currentAt=(id,time)=>{
      const cue=byId[id].findLast(c=>c.start<=time);
      if(!cue)return initial[id];
      const u=ease((time-cue.start)/(cue.end-cue.start));
      const from=cue.from,to=cue.to;
      return {x:lerp(from.x,to.x,u),z:lerp(from.z,to.z,u),yaw:angle(from.yaw,to.yaw,u),low:lerp(from.low,to.low,u)};
    };
    for(const req of requests.sort((a,b)=>a.start-b.start)){
      const {id,kind,other,start}=req,title=label(kind),duration={approach:1.65,back:1.0,crouch:1.12,stand:1.1}[kind],end=start+duration;
      if(!initial[id]||excluded?.includes(id)){warnings.push(title+" was skipped because that actor is not available for this movement.");continue;}
      if(end>plan.frames/plan.fps||byId[id].at(-1)?.end>start){warnings.push(title+" was skipped because it would overlap another move or run past the scene.");continue;}
      const from={...currentAt(id,start)},to={...from};
      if(kind==="crouch"||kind==="stand"){
        if(kind==="stand"&&!from.low){if(byId[id].length)warnings.push("Stand from crouch was skipped: "+id+" is already standing.");continue;}
        to.low=kind==="crouch"?1:0;
      }else{
        if(from.low){warnings.push(title+" was skipped: stand up from the crouch first.");continue;}
        if(kind==="approach"){
          const p=initial[other]&&other!==id?currentAt(other,start):null;
          if(!p){warnings.push("Walk toward someone needs a second actor in the scene.");continue;}
          const dx=p.x-from.x,dz=p.z-from.z,d=Math.hypot(dx,dz);
          if(d<1.03){warnings.push(title+" was skipped because the actors are already close.");continue;}
          const go=Math.min(1.7,d-1.03);
          to.x+=go*dx/d;to.z+=go*dz/d;to.yaw=yaw(dx,dz);
        }else{
          to.x-=Math.sin(from.yaw*R)*.62;to.z-=Math.cos(from.yaw*R)*.62;
        }
        to.x=clamp(to.x,-2.05,2.05);to.z=clamp(to.z,-.35,1.05);
        if(Math.hypot(to.x-from.x,to.z-from.z)<.08){warnings.push(title+" was skipped at the edge of the clear floor area.");continue;}
      }
      const cue={id,kind,label:title,start,end,from,to};
      byId[id].push(cue);cues.push(cue);
    }
    return {fps:plan.fps,cues,byId,initial,warnings};
  }
  function sample(plan,actor,frame){
    const cues=plan?.byId[actor.id];if(!cues?.length)return actor;
    const t=frame/plan.fps, prior=cues.findLast(c=>c.start<=t);
    const pose={...actor.pose}, scale=actor.scale||1;
    let f=0,gait=0,distance=0,travel=1;
    let state=plan.initial[actor.id];
    if(prior){
      const {from,to,start,end,kind}=prior,u=clamp((t-start)/(end-start),0,1);
      const walking=kind==="approach"||kind==="back";
      const walkU=kind==="approach"?clamp((u-.19)/.81,0,1):u;
      f=walking?ease(walkU):ease(u);
      state={x:lerp(from.x,to.x,f),z:lerp(from.z,to.z,f),yaw:angle(from.yaw,to.yaw,kind==="approach"?ease(u/.40):f),low:lerp(from.low,to.low,f)};
      if(walking&&u<1){
        gait=ease(walkU/.29)*ease((1-walkU)/.27);
        distance=Math.hypot(to.x-from.x,to.z-from.z)*f;
        travel=kind==="back"?-1:1;
      }
    }
    const travelLength=prior?Math.hypot(prior.to.x-prior.from.x,prior.to.z-prior.from.z):0;
    const gaitAPI=root.motionCastV2FootGait;
    const track=gaitAPI.sample(distance,travelLength,{scale,stride:.59*scale,first:actor.id==="relay"?"right":"left",natural:travel>0});
    const sideways=track.pelvis.lateral;
    const base=root.motionCastV2BlockingSequence;
    if(gait){
      state={...state,x:state.x+sideways*Math.cos(state.yaw*R),z:state.z-sideways*Math.sin(state.yaw*R)};
    }
    const targets=[track.left,track.right].map(k=>({forward:gait?k.forward*travel:0,lift:gait?k.lift:0,side:gait?-sideways:0}));
    const rootY=base.supportRoot((-.013-.285*state.low)*scale+(gait?track.pelvis.vertical:0),targets,scale);
    targets.forEach((k,i)=>base.leg(pose,i?14:11,k.forward,k.lift,rootY,scale,k.side));
    const add=(i,x,z=0)=>{const a=pose[i]??[0,0,0];pose[i]=[a[0]+x,a[1],a[2]+z];};
    // Keep the semantic poses, but gait embellishments follow actual foot
    // contact instead of an unrelated clock that can reverse mid-step.
    gaitAPI.upperBody(pose,track,{amount:gaitAPI.weight(distance,travelLength,scale),scale,direction:travel,autoLookDown:actor.autoLookDown||0});
    add(2,21*state.low);
    add(3,6*state.low);add(4,14*state.low);
    add(5,-17*state.low);add(8,-9*state.low);
    add(6,-19*state.low);add(9,-13*state.low);
    return {...actor,x:state.x,y:rootY,z:state.z,yaw:state.yaw,pose};
  }
  const api=Object.freeze({parse,sample});
  root.motionCastV2DynamicBlocking=api;
  if(typeof module==="object"&&module.exports)module.exports=api;
})(typeof window==="object"?window:globalThis);
