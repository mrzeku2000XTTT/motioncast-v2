/* Film Loft performance: deterministic chair rise, travelled steps, and sofa sit. */
(function(root){
  "use strict";
  const TAU=Math.PI*2,R=Math.PI/180, U=.328,L=.344;
  const unit=x=>Math.max(0,Math.min(1,x));
  const ease=x=>{x=unit(x);return x*x*(3-2*x);};
  const lerp=(a,b,t)=>a+(b-a)*t;
  const yaw=(a,b,t)=>a+(((b-a+540)%360)-180)*t;
  const direction=(a,b)=>Math.atan2(b[0]-a[0],b[1]-a[1])/R;
  function parse(plan,text){
    if(plan.world!=="loft"||!plan.actors?.length||plan.frames<plan.fps*8)return null;
    const prose=String(text??"").replace(/"[^"\n]*"|“[^”\n]*”/g," ");
    if(!/\b(?:rise|rises|stand(?:s)? up|get(?:s)? up)\b/i.test(prose)||
       !/\bwalk(?:s|ing)?\b/i.test(prose)||
       !/\b(?:sit(?:s)?(?: down)?|settle(?:s)?)\s+(?:down\s+)?(?:on|onto|into)\s+(?:the\s+)?(?:sofa|couch)\b/i.test(prose))return null;
    if(/\b(?:do not|don't|never|without)\s+(?:stand|rise|walk|sit|settle)\b/i.test(prose))return null;
    const group=/\b(?:they|both|together|the (?:pair|two|characters))\b/i.test(prose)||/\bRelay\s+and\s+Copper\b/i.test(prose);
    const name=prose.match(/\b(Relay|Copper)\s+(?:rise|rises|stands? up|gets? up)\b/i)?.[1]?.toLowerCase();
    const interrupted=new Set(Array.from(prose.matchAll(/\b(Relay|Copper)\s+(?:starts?|begins?)\s+to\s+sit(?:\s+down)?\s+(?:on|onto|into)\s+(?:the\s+)?(?:couch|sofa)\b[^.!?;\n]{0,70}\b(?:stops?|pauses?|hesitates?)\s+halfway(?:\s+down)?\b[^.!?;\n]{0,35}\bstands?\s+back\s+up\b/gi),m=>m[1].toLowerCase()));
    const actors=name&&interrupted.has(name)?plan.actors.filter(a=>a.id===name):group?plan.actors.slice(0,2):name?plan.actors.filter(a=>a.id===name):plan.actors.length===1?plan.actors:[];
    if(!actors.length)return null;
    const seconds=plan.frames/plan.fps, factor=Math.min(1,seconds/12);
    const stagedFollow=actors.length===1&&actors[0].id==="copper"&&interrupted.has("copper")&&plan.actors.some(a=>a.id==="relay")&&
      /\bRelay\s+(?:follows|walks\s+(?:after|behind))\s+Copper\b/i.test(prose);
    return {kind:"chair-to-sofa",fps:plan.fps,...(stagedFollow?{wantsFollower:"relay",reactionCut:Math.round(10.75*plan.fps)}:{}),actors:actors.map((a,i)=>({
      id:a.id,index:i,chair:[i===0?-.38:.70,.30],seat:[i===0?-3.30:-2.45,-1.18],riseStart:(.55+i*.38)*factor,
      riseEnd:(1.62+i*.38)*factor,walkStart:(2.20+i*.58)*factor,walkEnd:(7.25+i*.75)*factor,
      sitStart:(7.96+i*.80)*factor,sitEnd:(9.20+i*.85)*factor,
      ...(interrupted.has(a.id)?{interrupt:{depth:.45,lowerEnd:(8.56+i*.80)*factor,holdEnd:(8.91+i*.80)*factor,riseEnd:(9.61+i*.80)*factor}}:{}),
    }))};
  }
  function furniture(sequence){
    const out=[];
    for(const p of sequence.actors){
      const [x,z]=p.chair, name="Starting chair "+(p.index+1),wo=[.38,.26,.18],up=[.30,.34,.31];
      const box=(part,c,s,color)=>out.push({name:name+" · "+part,type:"box",center:c,size:s,color});
      box("seat",[x,.428,z],[.52,.10,.50],up);
      box("back",[x,.68,z-.22],[.52,.42,.075],up);
      for(const a of [-1,1])for(const b of [-1,1])box("leg",[x+a*.205,.20,z+b*.185],[.065,.40,.068],wo);
    }
    return out;
  }
  function route(p){
    const [x,z]=p.chair,[sx,sz]=p.seat;
    const stop=[sx,sz+.32], corner=[-2.47,-.86];
    // Do not give Copper an almost-zero-length direction change at the seat.
    return [[x,z+.30],[x-.38,z+.52],[-1.63,.73],[-2.32,.02],...(Math.hypot(stop[0]-corner[0],stop[1]-corner[1])>.14?[corner]:[]),stop];
  }
  function routeAt(points,f,distances){
    const total=distances.at(-1),d=unit(f)*total;
    let idx=distances.findIndex((v,i)=>i>0&&v>=d);
    if(idx<1)idx=points.length-1;
    const i=idx-1,a=points[i],b=points[i+1],u=(d-distances[i])/(distances[i+1]-distances[i]);
    const head=direction(a,b),prev=i>0?direction(points[i-1],a):head,next=i+2<points.length?direction(b,points[i+2]):head;
    return {x:lerp(a[0],b[0],u),z:lerp(a[1],b[1],u),yaw:u<.25?yaw(prev,head,.5+.5*ease(u/.25)):u>.75?yaw(head,next,.5*ease((u-.75)/.25)):head,d};
  }
  function pathDistances(points){
    const ds=[0];
    for(let i=1;i<points.length;i++)ds.push(ds.at(-1)+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
    return ds;
  }
  function stageFollower(sequence,doc){
    if(!sequence.wantsFollower)return sequence;
    const parts=doc?.objects??[], sofa=parts.find(p=>/\bsofa upholstered base\b/i.test(p.name||""));
    const arm=parts.filter(p=>/\bsofa arm\b/i.test(p.name||"")).sort((a,b)=>b.center[0]-a.center[0])[0];
    const clearance=root.motionCastV2PerformanceQueue?.space(doc);
    if(!sofa||!arm||!clearance?.floors?.length)return sequence;
    const mover=sequence.actors[0], [x,z]=mover.chair;
    const edge=sofa.center[0]+sofa.size[0]*.5;
    const end=[edge+.53,sofa.center[2]+.49], start=[x+1.15,z+.55];
    const points=[start,[x+.82,z-.72],end];
    const ds=pathDistances(points);
    const inside=(o,px,pz,pad)=>{const dx=px-o.x,dz=pz-o.z;return Math.abs(dx*o.c-dz*o.s)<=o.a+pad&&Math.abs(dx*o.s+dz*o.c)<=o.b+pad;};
    const begin=mover.walkStart+.64, finish=mover.sitStart-.51;
    for(let i=0;i<=80;i++){
      const t=i/80, p=routeAt(points,smoothTravel(t),ds);
      const other=sample(sequence,{id:mover.id,scale:1,pose:{}},(begin+t*(finish-begin))*sequence.fps);
      if(!clearance.floors.some(o=>inside(o,p.x,p.z,-.22))||clearance.solid.some(o=>inside(o,p.x,p.z,.26))||
         Math.hypot(other.x-p.x,other.z-p.z)<.70)return sequence;
    }
    return {...sequence,observer:{id:sequence.wantsFollower,points,ds,begin,finish}};
  }
  function smoothTravel(u){
    u=unit(u);const r=.16,k=1-r;
    return u<r?u*u/(2*r*k):u>1-r?1-(1-u)*(1-u)/(2*r*k):(u-r*.5)/k;
  }
  function supportRoot(rootY,targets,scale){
    for(const a of targets){
      const horiz=Math.hypot(a.forward,a.side||0)/scale;
      const ceiling=Math.sqrt(Math.max(.04,(U+L-.004)**2-horiz*horiz));
      rootY=Math.min(rootY,a.lift+scale*(ceiling-(.806-.134)));
    }
    return rootY;
  }
  function anchor(point,side,scale){
    const a=point.yaw*R;return {x:point.x+side*.113*scale*Math.cos(a),z:point.z-side*.113*scale*Math.sin(a)};
  }
  function relativeFoot(x,z,heading,world,side,lift,scale){
    const a=heading*R,dx=world.x-x,dz=world.z-z;
    return {side:dx*Math.cos(a)-dz*Math.sin(a)-side*.113*scale,forward:dx*Math.sin(a)+dz*Math.cos(a),lift};
  }
  function pivotFeet(x,z,from,to,heading,phase,scale){
    return [1,-1].map((side,i)=>{
      const first=anchor({x,z,yaw:from},side,scale),last=anchor({x,z,yaw:to},side,scale);
      const q=unit((phase-i*.5)/.5), u=ease(q);
      return relativeFoot(x,z,heading,{x:lerp(first.x,last.x,u),z:lerp(first.z,last.z,u)},side,.045*scale*Math.sin(Math.PI*q)**2,scale);
    });
  }
  function leg(pose,n,forward,lift,rootY,scale,side=0,footPitch=0){
    const v=.806+(rootY-lift)/scale-.134, x=side/scale,z=forward/scale;
    const vertical=Math.hypot(x,v), roll=Math.atan2(x,v);
    const distance=Math.min(U+L-.0003,Math.hypot(z,vertical));
    const knee=Math.acos(Math.max(-1,Math.min(1,(distance*distance-U*U-L*L)/(2*U*L))));
    const hip=-Math.atan2(z,vertical)-Math.atan2(L*Math.sin(knee),U+L*Math.cos(knee));
    pose[n]=[hip/R,0,roll/R];pose[n+1]=[knee/R,0,0];
    const pitch=hip+knee,cp=Math.cos(pitch),sp=Math.sin(pitch),cr=Math.cos(roll),sr=Math.sin(roll);
    const toe=footPitch*R,ct=Math.cos(toe),st=Math.sin(toe);
    // Multiply inverse shin world rotation by the desired foot world pitch.
    pose[n+2]=[Math.atan2(-cr*sp*ct+cp*st,cp*ct+cr*sp*st)/R,Math.asin(-sr*sp)/R,Math.atan2(-sr*cp,cr)/R];
  }
  function sample(sequence,actor,frame){
    const p=sequence?.actors.find(a=>a.id===actor.id);
    if(!p){
      const mark=sequence?.observer;
      if(mark?.id!==actor.id)return actor;
      const target=sample(sequence,{...actor,id:"copper",pose:{}},frame), t=frame/sequence.fps, scale=actor.scale||1;
      const u=unit((t-mark.begin)/(mark.finish-mark.begin)), travelled=smoothTravel(u), path=routeAt(mark.points,travelled,mark.ds);
      const look=direction([path.x,path.z],[target.x,target.z]);
      const facing=yaw(look,path.yaw,ease(u/.17)*ease((1-u)/.20));
      const pose={...actor.pose}, len=mark.ds.at(-1);
      const step=root.motionCastV2FootGait.sample(path.d,len,{scale,stride:.56*scale,first:"right"});
      const feet=[step.left,step.right].map((foot,i)=>{
        const side=i===0?1:-1, point=routeAt(mark.points,(path.d+foot.forward)/len,mark.ds);
        // Feet plant to path locations; at the endpoints they align to the performer.
        if(u<=0||u>=1)return {forward:0,lift:0,side:0};
        const turn=ease(u/.17)*ease((1-u)/.20);
        const pointLook=direction([point.x,point.z],[target.x,target.z]);
        return relativeFoot(path.x,path.z,facing,anchor({...point,yaw:yaw(pointLook,point.yaw,turn)},side,scale),side,foot.lift,scale);
      });
      const y=supportRoot(-.006*scale+step.pelvis.vertical,feet,scale);
      feet.forEach((f,i)=>leg(pose,i?14:11,f.forward,f.lift,y,scale,f.side));
      return {...actor,x:path.x,z:path.z,y,yaw:facing,pose};
    }
    const t=frame/sequence.fps,scale=actor.scale||1;
    const floorY=-.010*scale,points=route(p),distances=[0];
    for(let i=1;i<points.length;i++)distances.push(distances.at(-1)+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
    const pose={...actor.pose}, [cx,cz]=p.chair,[sx,sz]=p.seat;
    let x=cx,z=cz,rootY=.478-.723*scale,heading=0,lean=5,reaching=0,left=0,right=0,leftLift=0,rightLift=0,feet=null;
    if(t<p.riseEnd){
      const a=ease((t-p.riseStart)/(p.riseEnd-p.riseStart));
      z=cz+.30*a;rootY=lerp(rootY,floorY,a);left=right=.30*(1-a);
      lean=5*(1-a)+19*Math.sin(Math.PI*a);reaching=14*Math.sin(Math.PI*a);
    }else if(t<p.walkStart){
      x=points[0][0];z=points[0][1];rootY=floorY;
      const pTurn=unit((t-p.riseEnd)/(p.walkStart-p.riseEnd)),to=direction(points[0],points[1]);
      heading=yaw(0,to,ease(pTurn));feet=pivotFeet(x,z,0,to,heading,pTurn,scale);lean=0;
    }else if(t<p.walkEnd){
      const u=unit((t-p.walkStart)/(p.walkEnd-p.walkStart));
      const total=distances.at(-1), path=routeAt(points,smoothTravel(u),distances);
      ({x,z,yaw:heading}=path);
      const gait=root.motionCastV2FootGait.sample(path.d,total,{scale,stride:.59*scale,first:p.index?"right":"left"});
      const r=heading*R, stance=gait.pelvis.lateral;
      x+=Math.cos(r)*stance;z-=Math.sin(r)*stance;
      rootY=floorY+gait.pelvis.vertical;
      feet=[gait.left,gait.right].map((f,i)=>{
        const side=i===0?1:-1,current=routeAt(points,(path.d+f.forward)/total,distances);
        return relativeFoot(x,z,heading,anchor(current,side,scale),side,f.lift,scale);
      });
      const envelope=ease(u/.13)*ease((1-u)/.13);
      const phase=Math.PI*(gait.step+gait.phase),swing=14*Math.sin(phase)*envelope;
      lean=3*envelope;
      for(const [i,dx,dz] of [[5,swing,-2],[8,-swing,2],[6,-6,0],[9,-6,0]]){
        const a=pose[i]??[0,0,0];pose[i]=[a[0]+dx*(i===5||i===8?1:envelope),a[1],a[2]+dz*envelope];
      }
    }else if(t<p.sitStart){
      x=sx;z=sz+.32;rootY=floorY;lean=0;
      const pTurn=unit((t-p.walkEnd)/(p.sitStart-p.walkEnd)),from=direction(points.at(-2),points.at(-1));
      heading=yaw(from,0,ease(pTurn));feet=pivotFeet(x,z,from,0,heading,pTurn,scale);
    }else{
      const h=p.interrupt;
      const a=h?h.depth*ease((t-p.sitStart)/(h.lowerEnd-p.sitStart))*(1-ease((t-h.holdEnd)/(h.riseEnd-h.holdEnd))):ease((t-p.sitStart)/(p.sitEnd-p.sitStart));
      x=sx;z=sz+.32*(1-a);rootY=lerp(floorY,.609-.723*scale,a);
      left=right=.32*a;lean=15*Math.sin(Math.PI*a)+3*a;reaching=23*Math.sin(Math.PI*a)+11*a;
    }
    const spine=pose[2]??[0,0,0];pose[2]=[spine[0]+lean,spine[1],spine[2]];
    if(sequence.observer&&p.interrupt){
      const turn=ease((t-p.sitStart)/.55);
      const head=pose[4]??[0,0,0];pose[4]=[head[0],head[1]+38*turn,head[2]];
      pose[2][1]+=19*turn;
    }
    if(reaching){
      for(const i of [5,8]){const a=pose[i]??[0,0,0];pose[i]=[a[0]-reaching,a[1],a[2]];}
      for(const i of [6,9]){const a=pose[i]??[0,0,0];pose[i]=[a[0]-reaching*.75,a[1],a[2]];}
    }
    if(feet){
      rootY=supportRoot(rootY,feet,scale);
      feet.forEach((f,i)=>leg(pose,i===0?11:14,f.forward,f.lift,rootY,scale,f.side));
    }else {leg(pose,11,left,leftLift,rootY,scale);leg(pose,14,right,rightLift,rootY,scale);}
    return {...actor,x,y:rootY,z,yaw:heading,pose};
  }
  const api=Object.freeze({parse,furniture,stageFollower,sample,leg,supportRoot,smoothTravel});
  root.motionCastV2BlockingSequence=api;
  if(typeof module==="object"&&module.exports)module.exports=api;
})(typeof window==="object"?window:globalThis);
