/* Scene-frame choreography for the local performance library. */
(function(root){
  "use strict";
  const TAU=Math.PI*2, R=TAU/360, finite=Number.isFinite;
  const normalize=x=>String(x??"").trim().toLowerCase().replace(/[_–—-]/g," ").replace(/\s+/g," ");
  const lib=()=>root.motionCastV2PerformancePresets;
  const all=()=>lib()?.list??[];
  function find(name){const k=normalize(name);return all().find(p=>[p.id,p.label,...(p.aliases??[])].some(x=>normalize(x)===k));}
  const key=c=>c.actorId+"|"+c.startFrame+"|"+c.presetId;
  function request(plan,actorId,presetId,startFrame){
    const actor=plan?.actors?.find(a=>a.id===actorId),preset=find(presetId);
    if(!actor||!preset||!Number.isInteger(startFrame)||startFrame<0)return null;
    return {actorId:actor.id,presetId:preset.id,startFrame,endFrame:startFrame+Math.max(1,Math.round(preset.duration*plan.fps))};
  }
  function parse(plan,text){
    const clean=String(text??"").replace(/"[^"\n]*"|“[^”\n]*”/g," ");
    const cues=[],warnings=[];
    const pattern=/\b(?:at\s+(\d{1,3}(?:\.\d+)?)\s*(?:s|sec(?:onds?)?)\s*,?\s*)?movement\s+([^.:!?;\n]{1,55})\s*:\s*([^.!?;\n]{1,60})/gi;
    let next=0;
    for(const m of clean.matchAll(pattern)){
      const who=normalize(m[2]), found=plan.actors.filter(a=>[a.id,a.name,a.requestedId].some(x=>x&&normalize(x)===who));
      const at=m[1]!==undefined?Math.round(Number(m[1])*plan.fps):next;
      const cue=found.length===1?request(plan,found[0].id,m[3],at):null;
      if(cue)cues.push({...cue,source:"prompt"});
      else warnings.push("Movement cue could not be read: "+m[2]+" · "+m[3]+". Choose a named actor and a movement preset.");
      if(cue)next=cue.endFrame;
      if(cues.length+warnings.length>=60)break;
    }
    return {cues,warnings};
  }
  const s=(sample,k)=>finite(sample?.[k])?sample[k]:0;
  function transform(sample,heading){
    const a=heading*R,dx=s(sample,"dx"),dz=s(sample,"dz");
    return {x:dx*Math.cos(a)+dz*Math.sin(a),z:-dx*Math.sin(a)+dz*Math.cos(a),yaw:s(sample,"yaw")};
  }
  function state(cues,actor,frame){
    let dx=0,dz=0,yaw=0,live=null,raw=null;
    for(const cue of cues){
      if(cue.actorId!==actor.id||cue.startFrame>frame)continue;
      const u=Math.max(0,Math.min(1,(frame-cue.startFrame)/(cue.endFrame-cue.startFrame)));
      const value=lib().sample(cue.presetId,u), d=transform(value,cue.heading);
      dx+=d.x;dz+=d.z;yaw+=d.yaw;
      if(frame<cue.endFrame){raw=value;live=cue;}
    }
    return {dx,dz,yaw,raw,live};
  }
  function sample(compiled,actor,frame,rigAsset){
    const q=state(compiled??[],actor,frame);
    if(!q.live&&!q.dx&&!q.dz&&!q.yaw)return actor;
    const pose={...actor.pose};
    for(const [joint,delta] of Object.entries(q.raw?.pose??{})){
      if(!Array.isArray(delta)||!delta.every(finite))continue;
      const before=pose[joint]??[0,0,0];
      pose[joint]=before.map((v,i)=>v+(delta[i]??0));
    }
    let height=s(q.raw,"dy")*(actor.scale||1),driftX=0,driftZ=0;
    const walk=q.live?lib()?.walkStyle?.(q.live.presetId):null;
    if(q.live&&(walk||["approach","step-back"].includes(q.live.presetId))){
      const length=s(lib().sample(q.live.presetId,1),"dz"), sign=Math.sign(length), distance=Math.abs(s(q.raw,"dz"));
      const walkingForward=sign>0, relaxed=!!walk, gait=root.motionCastV2FootGait;
      const k=gait?.sample(distance,Math.abs(length),{scale:actor.scale||1,stride:(walk?.stride??.57)*(actor.scale||1),
        first:actor.id==="relay"?"right":"left",natural:walkingForward,relaxed,walkStyle:walk?.style});
      const solver=root.motionCastV2BlockingSequence;
      if(k&&solver){
        const scale=actor.scale||1, sway=walkingForward?k.pelvis.lateral:0, side=-s(q.raw,"dx")-sway;
        const drift=transform({dx:sway},q.live.heading);driftX=drift.x;driftZ=drift.z;
        if(walkingForward){
          // The old approach adds overlapping walk poses. Replace only those
          // generated spine/arm beats, not the actor's dialogue or user acting.
          for(const joint of [1,2,3,4,5,6,8,9]){if(actor.pose?.[joint])pose[joint]=[...actor.pose[joint]];else delete pose[joint];}
          gait.upperBody(pose,k,{amount:gait.weight(distance,Math.abs(length),scale),scale,actorId:actor.id,autoLookDown:actor.autoLookDown||0});
        }
        const feet=q.live.presetId==="natural-walk"?gait.rollingTargets(k,scale,rigAsset):[k.left,k.right];
        const targets=feet.map(f=>({forward:f.forward*sign,lift:f.lift,side,pitch:f.pitch||0}));
        const base=(actor.y||0);
        const floorDip=Math.min(1,distance/.12,(Math.abs(length)-distance)/.12)*(k.walkStyle==="careful"?.027:relaxed?.019:.014)*scale;
        const rootY=solver.supportRoot(base+k.pelvis.vertical-floorDip,targets.map(f=>({...f,lift:f.lift+base})),scale);
        const edge=Math.max(0,Math.min(1,distance/.06,(Math.abs(length)-distance)/.06));
        const blend=edge*edge*(3-2*edge), solved={};
        targets.forEach((f,i)=>solver.leg(solved,i?14:11,f.forward,f.lift,rootY-base,scale,f.side,f.pitch));
        for(const [joint,value] of Object.entries(solved)){
          const rest=actor.pose?.[joint]??[0,0,0];
          pose[joint]=value.map((v,i)=>rest[i]*(1-blend)+v*blend);
        }
        height=height*(1-blend)+(rootY-base)*blend;
      }
    }
    const solver=root.motionCastV2BlockingSequence;
    const action=q.live?lib()?.groundedMove?.(q.live.presetId):null;
    const applied=action?.apply?.(pose,actor,q.raw,solver,rigAsset??root.motionCastV2Rig);
    if(finite(applied))height=applied;
    if(q.live?.presetId==="crouch"&&solver){
      const scale=actor.scale||1, depth=Math.max(0,-s(q.raw,"dy"));
      const edge=Math.min(1,depth/.035), blend=edge*edge*(3-2*edge);
      const hip=pose[1]??[0,0,0], rest=actor.pose?.[1]??[0,0,0], spine=pose[2]??[0,0,0];
      pose[1]=hip.map((v,i)=>v+(rest[i]-v)*blend);
      pose[2]=spine.map((v,i)=>v+(hip[i]-rest[i])*blend);
      const target= {side:-s(q.raw,"dx"),forward:-s(q.raw,"dz"),lift:0};
      const solved={};
      for(const n of [11,14])solver.leg(solved,n,target.forward,0,height,scale,target.side);
      for(const [joint,value] of Object.entries(solved)){
        const prior=pose[joint]??[0,0,0];
        pose[joint]=value.map((v,i)=>prior[i]*(1-blend)+v*blend);
      }
    }
    const result={...actor,pose,x:actor.x+q.dx+driftX,y:(actor.y||0)+height,z:actor.z+q.dz+driftZ,yaw:(actor.yaw||0)+q.yaw};
    if(q.live&&rigAsset){
      const bottom=root.motionCastV2BootBottom?.(rigAsset,result);
      // Scene offsets stay editable. Higher soles (including both feet in a hop) are never pulled down.
      const floor=Math.min(actor.y||0,0);
      if(finite(bottom)&&bottom<floor)result.y+=floor-bottom;
    }
    return result;
  }
  function space(doc){
    const floors=[],solid=[],volumes=[];
    for(const o of doc?.objects??[]){
      if(!Array.isArray(o?.center)||!o.center.every(finite))continue;
      const [x,y,z]=o.center, degrees=(o.yaw||0)*R, c=Math.cos(degrees),s=Math.sin(degrees);
      const isBox=o.type==="box",isPlane=o.type==="plane",isCrag=o.type==="crag",isCylinder=o.type==="cylinder", mesh=o.type==="local-mesh";
      if(!isBox&&!isPlane&&!isCrag&&!isCylinder&&!mesh)continue;
      const a=isCylinder?o.radius:isPlane?o.size?.[0]/2:o.size?.[0]/2;
      const b=isCylinder?o.radius:isPlane?o.size?.[1]/2:o.size?.[2]/2;
      const h=isCylinder?o.height/2:isBox||isCrag?o.size?.[1]/2:0, name=String(o.name??"");
      if((isPlane||isBox)&&a>=1&&b>=1&&Math.abs(y+h)<.23&&/floor|deck|plaza|pavement|stage|clearing|road|path|asphalt|ground|rock|snow|regolith|soil|platform|dock/i.test(name)){
        floors.push({x,z,a,b,c,s});continue;
      }
      if(mesh){
        let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity,maxY=-Infinity,minY=Infinity;
        for(const tri of o.triangles??[])for(const v of tri.points??[]){
          const X=v[0]*c+v[2]*s+x,Z=-v[0]*s+v[2]*c+z;
          minX=Math.min(minX,X);maxX=Math.max(maxX,X);minZ=Math.min(minZ,Z);maxZ=Math.max(maxZ,Z);minY=Math.min(minY,v[1]+y);maxY=Math.max(maxY,v[1]+y);
        }
        if([minX,maxX,minZ,maxZ,minY,maxY].every(finite)&&maxY>.10){
          const bounds={x:(minX+maxX)/2,z:(minZ+maxZ)/2,a:(maxX-minX)/2,b:(maxZ-minZ)/2,c:1,s:0,minY,maxY};
          volumes.push(bounds);if(maxY>.20&&minY<1.35)solid.push(bounds);
        }
      }else if(!isPlane&&a>.045&&b>.045&&y+h>.10){
        const bounds={x,z,a,b,c,s,minY:y-h,maxY:y+h};
        volumes.push(bounds);if(bounds.maxY>.20&&bounds.minY<1.35)solid.push(bounds);
      }
    }
    return {floors,solid,volumes};
  }
  function within(o,x,z,pad){
    const a=x-o.x,b=z-o.z;
    return Math.abs(a*o.c-b*o.s)<=o.a+pad&&Math.abs(a*o.s+b*o.c)<=o.b+pad;
  }
  function compile(plan,records,getActors,getWorld){
    const cues=[],skipped=[], stages=new WeakMap();
    const sorted=records.slice(0,100).map(raw=>({raw,c:request(plan,raw.actorId,raw.presetId,raw.startFrame)}))
      .sort((a,b)=>(a.c?.startFrame??Infinity)-(b.c?.startFrame??Infinity));
    for(const {raw,c} of sorted){
      const why=reason=>skipped.push({key:key(raw),reason,record:raw});
      if(!c||c.endFrame>plan.frames){why("That move would end outside the scene.");continue;}
      if(cues.some(v=>v.actorId===c.actorId&&v.startFrame<c.endFrame&&v.endFrame>c.startFrame)){
        why("Same-actor moves cannot overlap. Stack after the last move.");continue;
      }
      if(plan.blockingSequence?.actors.some(a=>a.id===c.actorId)||plan.dynamicPerformance?.byId?.[c.actorId]?.some(v=>v.start*plan.fps<c.endFrame&&v.end*plan.fps>c.startFrame)){
        why("This would overlap the actor’s scripted full-body movement.");continue;
      }
      const actors=getActors(c.startFrame),base=actors.find(a=>a.id===c.actorId);
      if(!base){why("That actor is not on this set at the selected time.");continue;}
      const withEarlier=sample(cues,base,c.startFrame);
      const cue={...c,id:key(c),heading:withEarlier.yaw,source:raw.source??"panel"};
      const action=lib()?.groundedMove?.(c.presetId), count=action?.clearanceHeight?24:12;
      const probes=Array.from({length:count+1},(_,i)=>i/count);
      const motion=probes.map(u=>lib().sample(c.presetId,u));
      const reaches=action?.requireFloor||motion.some(a=>Math.abs(s(a,"dx"))+Math.abs(s(a,"dz"))>.045);
      let failure="";
      const combined=cue?[...cues,cue]:cues;
      for(const u of probes){
        const f=Math.min(c.endFrame-1e-6,c.startFrame+(c.endFrame-c.startFrame)*u);
        const doc=getWorld(f);
        const present=getActors(f), actual=present.find(a=>a.id===c.actorId);
        if(!actual){failure="Actor leaves this set during the move.";break;}
        if(!reaches)continue;
        if(!doc||doc!==getWorld(c.startFrame)){failure="This move cannot cross a location cut.";break;}
        if(!stages.has(doc))stages.set(doc,space(doc));
        const {floors,solid,volumes}=stages.get(doc);
        if(!floors.length){failure="No clear, level floor was found for this travel move.";break;}
        const candidate=sample(combined,actual,f), {x,z}=candidate;
        const pad=.23*(actual.scale||1);
        const rawSample=motion[Math.round(u*count)], rise=action?.clearanceHeight?.(rawSample,actual.scale||1);
        const floor=Number(actual.y)||0;
        if(finite(rise)&&volumes.some(o=>o.minY>=floor+.99*(actual.scale||1)&&o.minY<floor+rise&&within(o,x,z,pad))){
          failure="Not enough overhead clearance for this movement.";break;
        }
        const blockers=finite(rise)?volumes.filter(o=>o.minY<floor+rise&&o.maxY>floor+.14):solid;
        const clear=(x,z,p)=>floors.some(o=>within(o,x,z,-p))&&!blockers.some(o=>within(o,x,z,p));
        const supports=action?.supportOffsets?.(rawSample,actual)?.map(o=>transform(o,cue.heading))??[];
        if(!clear(x,z,pad)||supports.some(o=>!clear(x+o.x,z+o.z,.12*(actual.scale||1)))){
          failure="Not enough clear floor for this move. Choose a stationary preset or move the actor.";break;
        }
        if(present.some(other=>{if(other.id===c.actorId)return false;const p=sample(combined,other,f);return Math.hypot(p.x-x,p.z-z)<.51;})){
          failure="That move is too close to another actor.";break;
        }
      }
      if(failure){why(failure);continue;}
      cues.push(cue);
    }
    return {cues,skipped};
  }
  const api=Object.freeze({parse,request,compile,sample,find,key,space});
  root.motionCastV2PerformanceQueue=api;
  if(typeof module==="object"&&module.exports)module.exports=api;
})(typeof window==="object"?window:globalThis);
