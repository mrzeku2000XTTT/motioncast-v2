/* Top-down camera keyframes. Shot-local controls augment preserved authored motion. */
(function(root){
  "use strict";
  const v=Array.isArray, n=Number.isFinite, max=20, keyLimit=64;
  const limit=(a,b)=>Math.max(-b,Math.min(b,a)), vec=a=>v(a)&&a.length===3&&a.every(n);
  const zero=[0,0,0,0];
  const project=([x,,z])=>[160+x*9,90+(z-1)*9];
  const world=(x,y)=>[(x-160)/9,(y-90)/9+1];
  function viewport(points=[]){
    const p=points.filter(a=>v(a)&&n(a[0])&&n(a[2]));
    if(!p.length)return {project,world,scale:9,cx:0,cz:1};
    const xs=p.map(a=>a[0]),zs=p.map(a=>a[2]);
    const loX=Math.min(...xs),hiX=Math.max(...xs),loZ=Math.min(...zs),hiZ=Math.max(...zs);
    const cx=(loX+hiX)/2,cz=(loZ+hiZ)/2, scale=Math.min(23,288/Math.max(5,hiX-loX),148/Math.max(4,hiZ-loZ));
    return {scale,cx,cz,project:([x,,z])=>[160+(x-cx)*scale,90+(z-cz)*scale],
      world:(x,y)=>[(x-160)/scale+cx,(y-90)/scale+cz]};
  }
  function framing(cam,aspect){
    if(!vec(cam?.eye)||!vec(cam?.target)||!n(aspect)||aspect<=0||!n(cam.fov))return null;
    const [x,y,z]=cam.eye,[tx,ty,tz]=cam.target,dx=tx-x,dz=tz-z,len=Math.hypot(dx,dz);
    if(len<.04)return null;
    const half=Math.hypot(dx,ty-y,dz)*Math.tan(cam.fov*Math.PI/360)*aspect;
    const px=-dz/len*half,pz=dx/len*half;
    return {left:[tx+px,ty,tz+pz],right:[tx-px,ty,tz-pz],width:2*half,hfov:2*Math.atan(Math.tan(cam.fov*Math.PI/360)*aspect)*180/Math.PI};
  }
  function editOK(a){return v(a)&&a.length===4&&a.every(q=>n(q)&&Math.abs(q)<=max);}
  function apply(base,d){
    if(!editOK(d))return base;
    const eye=[base.eye[0]+d[0],base.eye[1],base.eye[2]+d[1]];
    const target=[base.target[0]+d[2],base.target[1],base.target[2]+d[3]];
    if(Math.hypot(...target.map((q,i)=>q-eye[i]))<.14)return base;
    return {...base,eye,target};
  }
  function offset(base,eye,target){
    if(!vec(base?.eye)||!vec(base?.target)||!vec(eye)||!vec(target))return null;
    if(Math.hypot(...target.map((q,i)=>q-eye[i]))<.20)return null;
    return [eye[0]-base.eye[0],eye[2]-base.eye[2],target[0]-base.target[0],target[2]-base.target[2]].map(q=>limit(q,max));
  }
  function points(list,shot){
    if(editOK(list))return [{frame:shot.start,offset:[...list]}];
    if(!v(list))return [];
    const valid=new Map();
    for(const k of list.slice(0,keyLimit)){
      if(Number.isInteger(k?.frame)&&k.frame>=shot.start&&k.frame<shot.end&&editOK(k.offset))valid.set(k.frame,{frame:k.frame,offset:[...k.offset]});
    }
    return [...valid.values()].sort((a,b)=>a.frame-b.frame);
  }
  function restore(edits,shots){
    return Object.fromEntries(shots.flatMap(shot=>{
      const ks=points(Object.hasOwn(edits??{},shot.start)?edits[shot.start]:null,shot);
      return ks.length?[[shot.start,ks]]:[];
    }));
  }
  function key(edits,shot,frame,d){
    if(!Number.isInteger(frame)||frame<shot.start||frame>=shot.end||!editOK(d))return null;
    const ks=points(edits?.[shot.start],shot), existing=ks.some(k=>k.frame===frame);
    if(ks.length>=keyLimit&&!existing)return null;
    return {...edits,[shot.start]:[...ks.filter(k=>k.frame!==frame),{frame,offset:[...d]}].sort((a,b)=>a.frame-b.frame)};
  }
  function unkey(edits,shot,frame){
    const ks=points(edits?.[shot.start],shot).filter(k=>k.frame!==frame);
    const out={...edits};
    if(ks.length)out[shot.start]=ks;else delete out[shot.start];
    return out;
  }
  function sample(edits,shot,frame){
    const keys=edits?.[shot?.start];if(!keys?.length)return zero;
    const b=keys.findIndex(k=>k.frame>=frame);
    if(b===-1)return keys.at(-1).offset;
    const to=keys[b];
    if(frame===to.frame)return to.offset;
    const from=keys[b-1]??{frame:shot.start,offset:zero};
    const t=Math.max(0,Math.min(1,(frame-from.frame)/(to.frame-from.frame||1))), u=t*t*(3-2*t);
    return from.offset.map((o,i)=>o+(to.offset[i]-o)*u);
  }
  const api=Object.freeze({project,world,viewport,framing,apply,offset,restore,key,unkey,sample});
  root.motionCastV2CameraMap=api;
  if(typeof module==="object"&&module.exports)module.exports=api;
})(typeof window==="object"?window:globalThis);
