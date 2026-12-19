/* Isolated, render-only third-person rehearsal. No scene or timeline edits. */
(function(root){
  "use strict";
  const PI=Math.PI, TAU=2*PI, RAD=PI/180, finite=Number.isFinite;
  const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
  const num=(n,d=0)=>finite(n)?n:d, angle=n=>((n+PI)%TAU+TAU)%TAU-PI;
  const MAX_DT=.10, SUBSTEP=1/120, WALK=1.22, FAST=2.00;
  const GRAVITY=9.81, JUMP_VELOCITY=3.42, HEAD_SKIN=.018;
  const RELEASE_BRAKE=55;
  const smooth=x=>{const t=clamp(x,0,1);return t*t*(3-2*t);};
  const copyActor=(a)=>({...a,pose:Object.fromEntries(Object.entries(a.pose||{}).map(([k,v])=>[k,Array.isArray(v)?Array.from(v):v]))});
  function rectangle(x,y,z,w,h,d){
    return [x,y,z,w,h,d].every(finite)&&w>0&&h>0&&d>0?
      {x0:x-w/2,x1:x+w/2,y0:y-h/2,y1:y+h/2,z0:z-d/2,z1:z+d/2}:null;
  }
  function box(object){
    const {center:c,size:s}=object||{};
    if(!Array.isArray(c)||!c.slice(0,3).every(finite))return null;
    if(object.type==="cylinder"){
      const r=num(object.radius);
      return rectangle(...c.slice(0,3),2*r,num(object.height),2*r);
    }
    if(!["box","crag"].includes(object.type)||!Array.isArray(s)||s.length<3)return null;
    const a=num(object.yaw)*RAD,cs=Math.abs(Math.cos(a)),sn=Math.abs(Math.sin(a));
    return rectangle(...c.slice(0,3),s[0]*cs+s[2]*sn,s[1],s[0]*sn+s[2]*cs);
  }
  function boundsFor(actor,room,provided){
    if(provided&&[provided.x0,provided.x1,provided.z0,provided.z1].every(finite)&&
       provided.x0<provided.x1&&provided.z0<provided.z1)return {...provided,floorY:num(provided.floorY)};
    // Take the broadest nearby level walk surface, not a raised tabletop,
    // decorative rug, or tiny accent plane. Camera may still orbit outside it.
    const floors=(room?.objects||[]).flatMap(o=>{
      if(o.type!=="plane"||!Array.isArray(o.center)||!Array.isArray(o.size))return [];
      const [x,y,z]=o.center,[w,d]=o.size;
      if(![x,y,z,w,d].every(finite)||w<3||d<3||y>num(actor.y)+.22||y<num(actor.y)-.45||
        Math.abs(actor.x-x)>w*.5||Math.abs(actor.z-z)>d*.5)return [];
      return [{x0:x-w*.5,x1:x+w*.5,z0:z-d*.5,z1:z+d*.5,floorY:y,area:w*d}];
    }).sort((a,b)=>b.floorY-a.floorY||b.area-a.area);
    if(floors.length)return floors[0];
    const x=num(actor.x),z=num(actor.z);
    return {x0:x-8,x1:x+8,z0:z-8,z1:z+8,floorY:0};
  }
  function groupedBoxes(room,entries,id){
    const solid=[];
    const indices=new Set();
    for(const e of Array.isArray(entries)?entries:[]){
      if(!e||e.key==="actor:"+id)continue;
      const isActor=String(e.key||"").startsWith("actor:");
      const b=rectangle(e.x,e.y,e.z,e.w,e.h,e.d);
      if(!b)continue;
      if(!isActor)for(const i of e.indices||[])indices.add(i);
      solid.push(b);
    }
    (room?.objects||[]).forEach((o,i)=>{
      if(indices.has(i))return;
      const b=box(o);
      if(b)solid.push(b);
    });
    return solid;
  }
  function create(a,{camera,room,entries,bounds,asset}={}){
    if(!a?.id||![a.x,a.z].every(finite))throw Error("Choose a character in the scene first.");
    const scale=clamp(num(a.scale,1),.35,2.5);
    const b=boundsFor(a,room,bounds),boxes=groupedBoxes(room,entries,a.id);
    const radius=clamp(.27*scale,.15,.64),yaw=num(a.yaw)*RAD;
    const eye=camera?.eye,target=camera?.target;
    const camDir=Array.isArray(eye)&&Array.isArray(target)?
      [target[0]-eye[0],target[1]-eye[1],target[2]-eye[2]]:null;
    const viewYaw=camDir && Math.hypot(camDir[0],camDir[2])>.06?Math.atan2(camDir[0],camDir[2]):yaw;
    return {id:a.id,source:copyActor(a),asset,scale,bounds:b,boxes,radius,x:a.x,z:a.z,
      yaw,viewYaw,pitch:.33,speed:0,vx:0,vz:0,distance:0,walkBlend:0,travel:0,
      elevation:0, vy:0, jumpDown:false, grounded:true, crouch:0, walkAge:0, landTime:Infinity, airTime:0};
  }
  function look(s,dx,dy){
    if(!s)return;
    s.viewYaw=angle(s.viewYaw-.0030*clamp(num(dx),-450,450));
    s.pitch=clamp(s.pitch+.0027*clamp(num(dy),-450,450),-.11,1.04);
  }
  const gap=(a,min,max)=>a-clamp(a,min,max);
  function touch(s,b,x,z){
    return Math.hypot(gap(x,b.x0,b.x1),gap(z,b.z0,b.z1));
  }
  const penetration=(s,b,x,z)=>Math.min(x-b.x0+s.radius,b.x1-x+s.radius,z-b.z0+s.radius,b.z1-z+s.radius);
  const crouch=()=>root.motionCastV2GameCrouch;
  const playerHeight=s=>crouch()?.height(s.crouch,s.scale)??1.78*s.scale;
  function headroom(s,minHeight=.95*s.scale){
    const floor=s.bounds.floorY;
    let ceiling=Infinity;
    for(const o of s.boxes){
      if(o.y0<floor+minHeight||touch(s,o,s.x,s.z)>=s.radius)continue;
      ceiling=Math.min(ceiling,o.y0-floor-HEAD_SKIN);
    }
    return ceiling;
  }
  function verticalStep(s,h){
    if(s.grounded)return;
    s.airTime+=h;
    // Use analytic constant-acceleration within each small collision step.
    let y=s.elevation+s.vy*h-GRAVITY*.5*h*h;
    if(s.vy>0){
      const head=playerHeight(s);
      const limit=headroom(s,Math.max(.95*s.scale,head+s.elevation-.025))-head;
      if(y>limit){y=Math.max(s.elevation,limit);s.vy=0;}
    }
    s.vy-=GRAVITY*h;
    if(y<=0&&s.vy<=0){
      s.elevation=0;s.vy=0;s.grounded=true;s.landTime=0;return;
    }
    s.elevation=Math.max(0,y);
  }
  function clear(s,x,z,oldX,oldZ){
    const {bounds:b,radius:r,scale}=s;
    if((x<b.x0+r&&x<oldX)||(x>b.x1-r&&x>oldX)||(z<b.z0+r&&z<oldZ)||(z>b.z1-r&&z>oldZ))return false;
    for(const o of s.boxes){
      // Low props remain horizontal blockers in air: this rehearsal
      // has no vaulting, ledge standing or stair-following controls.
      if(o.y1<=b.floorY+.075||o.y0>=b.floorY+s.elevation+playerHeight(s)+HEAD_SKIN)continue;
      if(touch(s,o,x,z)>=r)continue;
      // Do not trap a character already intersecting a static prop at entry.
      if(penetration(s,o,oldX,oldZ)<=0||penetration(s,o,x,z)>=penetration(s,o,oldX,oldZ)-1e-7)return false;
    }
    return true;
  }
  function step(s,input={},dt=0){
    if(!s)return 0;
    let remain=clamp(num(dt),0,MAX_DT);
    const f=clamp(num(input.forward),-1,1),q=clamp(num(input.strafe),-1,1);
    const n=Math.max(1,Math.hypot(f,q)), sn=Math.sin(s.viewYaw),cs=Math.cos(s.viewYaw);
    if(remain<=0)return 0;
    const jump=!!input.jump&&!s.jumpDown;
    s.jumpDown=!!input.jump;
    if(jump&&s.grounded&&s.crouch<.08&&!input.crouch&&
      headroom(s)>playerHeight(s)+.065){
      s.grounded=false;s.airTime=0;s.vy=JUMP_VELOCITY*Math.sqrt(s.scale);
      // Preserve momentum in a moving takeoff, but allow a stationary jump.
      s.landTime=Infinity;
    }
    let moved=0;
    while(remain>1e-8){
      const h=Math.min(remain,SUBSTEP);remain-=h;
      if(s.grounded)s.crouch=crouch()?.nextDepth(s.crouch,!!input.crouch,h,headroom(s),s.scale)??0;
      const crouching=s.crouch>.025||!!input.crouch;
      const pace=(!crouching&&input.run?FAST:WALK)*Math.sqrt(s.scale)*(crouch()?.pace(s.crouch)??1);
      const targetX=(sn*f-cs*q)/n*pace,targetZ=(cs*f+sn*q)/n*pace;
      const response=1-Math.exp(-(s.grounded?(f||q?13:RELEASE_BRAKE):(f||q?5:.7))*h);
      s.vx+=(targetX-s.vx)*response; s.vz+=(targetZ-s.vz)*response;
      const {x,z}=s;
      if(clear(s,x+s.vx*h,z,x,z))s.x+=s.vx*h; else s.vx=0;
      if(clear(s,s.x,z+s.vz*h,s.x,z))s.z+=s.vz*h; else s.vz=0;
      const dist=Math.hypot(s.x-x,s.z-z);
      if(dist>1e-5){
        const desired=Math.atan2(s.x-x,s.z-z);
        s.yaw=angle(s.yaw+clamp(angle(desired-s.yaw),-h*10,h*10));
      }
      const speed=dist/h;
      s.speed+=(speed-s.speed)*(1-Math.exp(-15*h));
      s.walkBlend+=(clamp(speed/(.60*s.scale),0,1)-s.walkBlend)*(1-Math.exp(-13*h));
      if(s.grounded){
        s.distance+=dist;
        if((f||q)&&dist>1e-6)s.walkAge=Math.min(.60,s.walkAge+h);
        else if(s.speed<.025)s.walkAge=0;
      }
      if(s.landTime<.30)s.landTime+=h;
      verticalStep(s,h);
      moved+=dist;
    }
    s.travel=moved;
    return moved;
  }
  function camera(s){
    const y=s.bounds.floorY,dist=3.18+.37*clamp(s.speed/WALK,0,1);
    const sn=Math.sin(s.viewYaw),cs=Math.cos(s.viewYaw),p=s.pitch;
    const target=[s.x,y+(crouch()?.cameraHeight(s.crouch,s.scale)??1.13*s.scale)+s.elevation*.80,s.z];
    const v=[-sn*Math.cos(p),Math.sin(p),-cs*Math.cos(p)];
    // Ray step toward camera: keep it on the actor side of solid scenery.
    let last=0;
    for(let d=.09;d<=dist;d+=.055){
      const x=target[0]+d*v[0], y=target[1]+d*v[1], z=target[2]+d*v[2];
      if(y<s.bounds.floorY+.095||s.boxes.some(o=>x>o.x0-.065&&x<o.x1+.065&&y>o.y0-.065&&y<o.y1+.065&&z>o.z0-.065&&z<o.z1+.065))break;
      last=d;
    }
    const actual=clamp(last-.06,.10,dist);
    return {eye:target.map((k,i)=>k+actual*v[i]),target,fov:59};
  }
  // Periodic game gait: the support foot stays at a single world-distance
  // anchor. Centering the anchors on the pelvis avoids a long reaching step
  // abruptly exceeding the rig's leg extension limit. Only the swing foot lifts.
  function gameGait(distance,scale,id){
    const length=.365*scale,d=distance/length;
    const i=Math.floor(d),phase=d-i;
    const firstLeft=id!=="relay", swingLeft=!!(i%2)!==firstLeft;
    const u=clamp((phase-.07)/.84,0,1);
    const transfer=smooth(u), clearance=.044*scale*Math.sin(PI*u)**2;
    const stance={forward:(.5-phase)*length,lift:0};
    const swing={forward:(-.5+2*transfer-phase)*length,lift:clearance};
    return {left:swingLeft?swing:stance,right:swingLeft?stance:swing,
      step:i,phase,pelvis:{vertical:.0056*scale*Math.sin((phase-.40)*TAU),
        lateral:(swingLeft?1:-1)*.018*scale*Math.sin(PI*phase)**2}};
  }
  function actor(s){
    const gait=root.motionCastV2FootGait,solve=root.motionCastV2BlockingSequence;
    const {scale,distance,walkBlend}=s;
    const result={...s.source,x:s.x,y:s.bounds.floorY+s.elevation,z:s.z,yaw:s.yaw/RAD,scale,pose:{},clip:"pose"};
    if(solve?.leg){
      const q=gameGait(distance,scale,s.id),m=walkBlend;
      let targets=[q.left,q.right].map(f=>({...f,forward:f.forward*m,lift:f.lift*m}));
      // Soft knees leave destination headroom for foot placement, instead
      // of letting supportRoot pull the character sharply down every stride.
      // Ease the standing-to-walking weight shift independently from the
      // grounded ankle targets. Do not ease the feet a second time: their
      // positions, timing and support swap still match the travel phase.
      const starting=s.grounded&&s.crouch===0&&s.landTime>=.3&&s.walkAge<.56;
      const fade=starting?1-smooth((s.walkAge-.29)/.27):0;
      const settle=m+(m**2.4-m)*fade;
      let baseY=(-.008-.034*settle*(1-s.crouch))*scale+q.pelvis.vertical*settle;
      gait?.upperBody?.(result.pose,q,{amount:s.grounded?m*.58:0,scale,actorId:s.id});
      if(!s.grounded){
        const hang=clamp(s.airTime/.13,0,1)*clamp(s.elevation/(.13*scale),0,1);
        const dx=.10*hang*scale, up=.070*hang*scale;
        targets=[{forward:dx,lift:up},{forward:-dx*.66,lift:up*1.45}];
        result.pose[2]=[5*hang,0,0];result.pose[5]=[-21*hang,0,-9*hang];
        result.pose[8]=[-15*hang,0,9*hang];
      }else{
        if(s.landTime<.23){
          const flex=Math.sin(PI*Math.min(1,s.landTime/.23));
          baseY-=.070*scale*flex;
          const torso=result.pose[2]??[0,0,0];result.pose[2]=[torso[0]+7*flex,torso[1],torso[2]];
        }
        if(s.crouch>0&&crouch()?.lower){
          const lowered=crouch().lower({depth:s.crouch,scale,targets,baseY,pose:result.pose});
          targets=lowered.targets;baseY=lowered.y;
        }
      }
      const y=solve.supportRoot(baseY,targets,scale);
      targets.forEach((f,i)=>solve.leg(result.pose,i?14:11,f.forward,f.lift,y,scale,f.side||0,f.pitch||0));
      result.y+=y;
    }else {
      const phase=distance/(.68*scale)*TAU, swing=Math.sin(phase)*19*walkBlend;
      result.pose={5:[swing,0,0],8:[-swing,0,0],11:[-swing,0,0],14:[swing,0,0]};
    }
    const bottom=s.asset?root.motionCastV2BootBottom?.(s.asset,result):null;
    if(finite(bottom)&&bottom<s.bounds.floorY)result.y+=s.bounds.floorY-bottom;
    return result;
  }
  function follow(desired,previous,seconds){
    const ray=desired.eye.map((v,i)=>v-desired.target[i]),safe=Math.hypot(...ray);
    if(!finite(previous)||previous<0||safe<=previous||safe<1e-8)return {camera:desired,distance:safe};
    const elapsed=clamp(num(seconds),0,.25), distance=safe+(previous-safe)*Math.exp(-elapsed/.16);
    return {camera:{...desired,eye:desired.target.map((v,i)=>v+ray[i]*distance/safe)},distance};
  }
  root.motionCastV2GameMode=Object.freeze({create,look,step,camera,actor,follow});
  if(typeof module==="object"&&module.exports)module.exports=root.motionCastV2GameMode;
})(typeof window==="object"?window:globalThis);
