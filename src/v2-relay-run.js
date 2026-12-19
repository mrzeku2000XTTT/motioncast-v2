/* Relay Run is a temporary game session, never saved into the authored take. */
(function(root){
  "use strict";
  const course=Object.freeze({
    spawn:Object.freeze({x:0,z:.20}),
    cells:Object.freeze([[-.75,1.55],[1.40,2.35],[3.20,1.52]].map(a=>Object.freeze(a))),
    exit:Object.freeze([4.82,2.70])
  });
  function create(limit=45){
    return {remaining:[30,45,60].includes(Number(limit))?Number(limit):45,
      collected:[false,false,false],status:"ready"};
  }
  function advance(s,actor,dt){
    if(!s||!["ready","active"].includes(s.status)||!actor||
      !Number.isFinite(actor.x)||!Number.isFinite(actor.z))return false;
    if(s.status==="ready")return false;
    s.remaining=Math.max(0,s.remaining-Math.max(0,Math.min(.25,Number(dt)||0)));
    if(s.remaining<=0){s.status="lost";return true;}
    if((actor.elevation||0)>.45)return false;
    let changed=false;
    const near=([x,z],r)=>Math.hypot(actor.x-x,actor.z-z)<=r;
    course.cells.forEach((point,i)=>{
      if(!s.collected[i]&&near(point,.49)){s.collected[i]=true;changed=true;}
    });
    if(s.collected.every(Boolean)&&near(course.exit,.58)){s.status="won";return true;}
    return changed;
  }
  function objects(s){
    const out=[];
    const cyl=(name,x,y,z,radius,height,color)=>({name,type:"cylinder",center:[x,y,z],radius,height,color});
    course.cells.forEach(([x,z],i)=>{
      if(s.collected[i])return;
      out.push(cyl("Cell "+(i+1)+" base",x,.025,z,.32,.04,[.14,.43,.37]),
        {name:"Power cell "+(i+1),type:"box",center:[x,.52,z],size:[.29,.68,.28],yaw:28,color:[.29,1,.71]});
    });
    const [x,z]=course.exit,open=s.collected.every(Boolean);
    const color=open?[.24,1,.55]:[.95,.55,.18];
    out.push(cyl("Exit landing pad",x,.025,z,.46,.04,color));
    for(const side of [-1,1])out.push({name:"Exit beacon",type:"box",center:[x+side*.44,.7,z],size:[.105,1.4,.13],color});
    return out;
  }
  const api=Object.freeze({course,create,advance,objects});
  root.motionCastV2RelayRun=api;
  if(typeof module==="object"&&module.exports)module.exports=api;
})(typeof window==="object"?window:globalThis);
