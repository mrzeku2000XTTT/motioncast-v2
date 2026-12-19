/* Camera-space helpers shared by the V2 viewport editor and its tests. */
(function(root){
  "use strict";
  const finite=Number.isFinite;
  const vec=v=>Array.isArray(v)&&v.length===3&&v.every(finite);
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const sub=(a,b)=>a.map((n,i)=>n-b[i]);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const len=a=>Math.hypot(...a);
  const unit=a=>{const n=len(a);return n>1e-10?a.map(x=>x/n):null;};
  const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
  function basis(camera,aspect){
    if(!camera||!vec(camera.eye)||!vec(camera.target)||!finite(aspect)||aspect<=0)return null;
    const forward=unit(sub(camera.target,camera.eye));
    if(!forward)return null;
    let hint=vec(camera.up)?camera.up:[0,1,0];
    if(len(cross(forward,hint))<1e-9){
      const k=forward.findIndex(x=>Math.abs(x)===Math.min(...forward.map(Math.abs)));
      hint=[0,1,2].map(i=>i===k?1:0);
    }
    const right=unit(cross(forward,hint));
    const up=cross(right,forward);
    const tan=Math.tan(clamp(finite(camera.fov)?camera.fov:50,1,179)*Math.PI/360);
    const near=Math.max(.0001,finite(camera.near)?camera.near:.075);
    const far=Math.max(near+.01,finite(camera.far)?camera.far:250);
    return {eye:camera.eye,forward,right,up,tan,aspect,near,far};
  }
  function project(camera,aspect,point){
    const b=basis(camera,aspect);
    if(!b||!vec(point))return null;
    const v=sub(point,b.eye),depth=dot(v,b.forward);
    if(depth<b.near||depth>b.far)return null;
    return {x:.5+.5*dot(v,b.right)/(depth*b.tan*b.aspect),
      y:.5-.5*dot(v,b.up)/(depth*b.tan),depth};
  }
  function ray(camera,aspect,normX,normY){
    const b=basis(camera,aspect);
    if(!b||!finite(normX)||!finite(normY))return null;
    const x=(2*normX-1)*b.tan*b.aspect,y=(1-2*normY)*b.tan;
    // Forward component is one, so t below is the rendered camera-space depth.
    const d=b.forward.map((f,i)=>f+x*b.right[i]+y*b.up[i]);
    return {eye:b.eye,d,near:b.near,far:b.far};
  }
  function plane(camera,aspect,normX,normY,y){
    const r=ray(camera,aspect,normX,normY);
    if(!r||!finite(y)||Math.abs(r.d[1])<1e-9)return null;
    const t=(y-r.eye[1])/r.d[1];
    if(t<r.near||t>r.far)return null;
    return [r.eye[0]+t*r.d[0],y,r.eye[2]+t*r.d[2]];
  }
  function hit(r,entry){
    if(!entry||![entry.x,entry.y,entry.z].every(finite))return null;
    let lo=r.near,hi=r.far;
    const center=[entry.x,entry.y,entry.z],sizes=[entry.w,entry.h,entry.d];
    for(let i=0;i<3;i++){
      const half=Math.max(.035,finite(sizes[i])?Math.abs(sizes[i])/2:.2);
      const mn=center[i]-half-r.eye[i],mx=center[i]+half-r.eye[i],dir=r.d[i];
      if(Math.abs(dir)<1e-9){if(mn>0||mx<0)return null;continue;}
      const a=mn/dir,b=mx/dir;
      lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));
      if(lo>hi)return null;
    }
    return lo;
  }
  function pick(camera,aspect,normX,normY,entries){
    const r=ray(camera,aspect,normX,normY);
    if(!r||!Array.isArray(entries)||normX<0||normX>1||normY<0||normY>1)return null;
    let result=null,depth=Infinity;
    for(const entry of entries){
      const t=hit(r,entry);
      if(t!==null&&t<depth){depth=t;result=entry;}
    }
    return result;
  }
  const api=Object.freeze({project,plane,pick});
  root.motionCastV2ViewportEdit=api;
  if(typeof module==="object"&&module.exports)module.exports=api;
})(typeof window==="object"?window:globalThis);
