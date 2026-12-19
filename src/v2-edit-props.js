/* Bounds and move groups for V2-only authored stage props. */
(function(root) {
  "use strict";
  const finite=Number.isFinite;
  const xyz=v=>Array.isArray(v)&&v.length===3&&v.every(finite);
  const validSize=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(x=>finite(x)&&x>0);
  const min0=()=>[Infinity,Infinity,Infinity], max0=()=>[-Infinity,-Infinity,-Infinity];
  const numberBytes=new DataView(new ArrayBuffer(8));
  const hashWord=(h,value)=>Math.imul(h^value,0x01000193)>>>0;
  const hex=value=>(value>>>0).toString(16).padStart(8,"0");
  const clean=value=>String(value??"").replace(/[\u0000-\u001f\u007f]/g," ").trim();
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  function hashText(text) {
    let h=0x811c9dc5;
    for(let i=0;i<text.length;i++) h=hashWord(h,text.charCodeAt(i));
    return hex(h);
  }
  function radiusSample(o) {
    return Number.isInteger(o.segments)&&o.segments>=3&&o.segments<=64?o.segments:20;
  }
  function objectBounds(o) {
    if(!o||typeof o!=="object")return null;
    const center=xyz(o.center)?o.center:[0,0,0];
    const angle=((finite(o.yaw)?o.yaw:0)%360)*Math.PI/180, c=Math.cos(angle), s=Math.sin(angle);
    const lo=min0(),hi=max0();
    let fingerprint;
    function merge(px,py,pz) {
      const x=center[0]+px*c+pz*s, y=center[1]+py, z=center[2]-px*s+pz*c;
      if(!finite(x)||!finite(y)||!finite(z))return;
      lo[0]=Math.min(x,lo[0]);lo[1]=Math.min(y,lo[1]);lo[2]=Math.min(z,lo[2]);
      hi[0]=Math.max(x,hi[0]);hi[1]=Math.max(y,hi[1]);hi[2]=Math.max(z,hi[2]);
    }
    function box(x,y,z) {
      for(const sx of [-1,1])for(const sy of [-1,1])for(const sz of [-1,1])merge(sx*x,sy*y,sz*z);
    }
    switch(o.type) {
      case "box":
        if(!validSize(o.size,3))return null;
        box(o.size[0]/2,o.size[1]/2,o.size[2]/2);
        break;
      case "plane":
        if(!validSize(o.size,2))return null;
        box(o.size[0]/2,0,o.size[1]/2);
        break;
      case "ring":
      case "cylinder": {
        if(!finite(o.radius)||o.radius<=0)return null;
        const ring=o.type==="ring";
        if(!ring&&(!finite(o.height)||o.height<=0))return null;
        const steps=radiusSample(o), x=o.radius, half=ring?0:o.height/2;
        if(!ring){merge(0,half,0);merge(0,-half,0);}
        for(let i=0;i<steps;i++){
          const a=2*Math.PI*i/steps, u=Math.cos(a), v=Math.sin(a);
          if(ring) {
            merge(u*x,v*x,0);
            // With odd segment counts a vertex on the inner boundary can be extreme.
            if(finite(o.inner)&&o.inner>0&&o.inner<x)merge(u*o.inner,v*o.inner,0);
          }else {
            merge(u*x,half,v*x);merge(u*x,-half,v*x);
          }
        }
        break;
      }
      case "crag": {
        if(!validSize(o.size,3))return null;
        // Match the world renderer's generated rim vertices and summit.
        const [x,h,z]=o.size, rough=finite(o.seed)?o.seed:0;
        [[0,1],[.32,.69],[.65,.36],[.88,.14]].forEach(([u,r],row)=>{
          for(let j=0;j<9;j++){
            const a=j*Math.PI*2/9, wobble=1+.18*Math.sin(j*2.71+rough);
            merge(x*.5*r*wobble*Math.cos(a)+x*.19*u,h*(u+.09*u*Math.sin(j+rough+row)),z*.5*r*wobble*Math.sin(a)-z*.12*u);
          }
        });
        merge(x*.20,h,-z*.14);
        break;
      }
      case "local-mesh": {
        if(!Array.isArray(o.triangles)||!o.triangles.length||o.triangles.length>30000)return null;
        // Don't retain/copy GLB vertex data. Fingerprint this bounded, already-decoded mesh
        // so JSON history cannot move a different import merely named the same thing.
        let h=hashWord(0x811c9dc5,o.triangles.length);
        const mixNumber=value=>{
          numberBytes.setFloat64(0,value,true);
          h=hashWord(hashWord(h,numberBytes.getUint32(0,true)),numberBytes.getUint32(4,true));
        };
        for(const triangle of o.triangles){
          if(!Array.isArray(triangle?.points)||triangle.points.length!==3)continue;
          for(const p of triangle.points)if(xyz(p)){
            merge(p[0],p[1],p[2]);
            mixNumber(p[0]);mixNumber(p[1]);mixNumber(p[2]);
          }
          if(xyz(triangle.color))for(const v of triangle.color)mixNumber(v);
        }
        fingerprint=hex(h);
        break;
      }
      default:return null;
    }
    return lo.every(finite)&&hi.every(finite)?{lo,hi,fingerprint}:null;
  }
  function groups(doc,startIndex,options={}) {
    const objects=Array.isArray(doc?.objects)?doc.objects:[];
    const start=Number.isInteger(startIndex)?Math.min(objects.length,Math.max(0,startIndex)):objects.length;
    const blueprintStart=Number.isInteger(options?.blueprintStart)?Math.max(start,options.blueprintStart):objects.length;
    const blueprintEnd=Number.isInteger(options?.blueprintEnd)?options.blueprintEnd:blueprintStart;
    const entries=[], ordinals=new Map(), blueprints=new Map();
    let previous=null;
    for(let i=start;i<objects.length;i++){
      const o=objects[i], b=objectBounds(o);
      if(!b){previous=null;continue;}
      const named=clean(o.name);
      const groupable=!!named&&o.type!=="local-mesh";
      const blueprint=groupable&&i>=blueprintStart&&i<blueprintEnd;
      const compound=groupable&&!blueprint&&named.includes(" · ");
      const label=(compound?named.split(" · ",1)[0].trim():named)||"Untitled prop";
      const kind=o.type==="local-mesh"?"model":blueprint?"blueprint":compound?"built":"set";
      const identity=JSON.stringify([kind,label,b.fingerprint||""]);
      let group=blueprint?blueprints.get(identity):groupable&&previous?.identity===identity?previous:null;
      if(!group) {
        const ordinal=ordinals.get(identity)??0;
        ordinals.set(identity,ordinal+1);
        const key="prop:"+kind+":"+ordinal+":"+label.slice(0,100)+":"+hashText(identity);
        group={identity,key,label,indices:[],lo:min0(),hi:max0()};
        entries.push(group);
        if(blueprint)blueprints.set(identity,group);
      }
      group.indices.push(i);
      for(let axis=0;axis<3;axis++){
        group.lo[axis]=Math.min(group.lo[axis],b.lo[axis]);
        group.hi[axis]=Math.max(group.hi[axis],b.hi[axis]);
      }
      previous=blueprint?null:group;
    }
    return entries.map(g=>({
      key:g.key,label:g.label,indices:g.indices,
      x:(g.lo[0]+g.hi[0])/2,y:(g.lo[1]+g.hi[1])/2,z:(g.lo[2]+g.hi[2])/2,
      w:g.hi[0]-g.lo[0],h:g.hi[1]-g.lo[1],d:g.hi[2]-g.lo[2]
    }));
  }
  // Translation and yaw are absolute edits relative to the authored group pose.
  // Keep older dx/dz-only history valid without requiring a storage migration.
  function transform(delta) {
    const defaults={dx:0,dy:0,dz:0,yaw:0};
    if(!delta||typeof delta!=="object")return defaults;
    for(const key of Object.keys(defaults)){
      const item=Object.getOwnPropertyDescriptor(delta,key);
      if(!item)continue;
      if(!finite(item.value))return null;
      const max=key==="yaw"?180:100;
      defaults[key]=Math.max(-max,Math.min(max,item.value))||0;
    }
    return defaults;
  }
  function rotation(yaw){
    const angle=yaw*Math.PI/180;
    return {c:Math.cos(angle),s:Math.sin(angle)};
  }
  function movedEntry(entry,delta){
    const t=transform(delta);
    if(!entry||!t)return entry;
    const {dx,dy,dz,yaw}=t, {c,s}=rotation(yaw);
    // Rotating the original world AABB gives a conservative pick bound.
    const w=Math.abs(c)*entry.w+Math.abs(s)*entry.d;
    const d=Math.abs(s)*entry.w+Math.abs(c)*entry.d;
    return {...entry,x:entry.x+dx,y:entry.y+dy,z:entry.z+dz,w,d};
  }
  function offset(doc,entries,edits) {
    const objects=Array.isArray(doc?.objects)?doc.objects.slice():[];
    const read=edits&&typeof edits.get==="function"?key=>edits.get(key)
      :key=>edits&&own(edits,key)?edits[key]:null;
    for(const g of Array.isArray(entries)?entries:[]){
      if(!g||typeof g.key!=="string"||!Array.isArray(g.indices))continue;
      const t=transform(read(g.key));
      if(!t)continue;
      const {dx,dy,dz,yaw}=t;
      if(!dx&&!dy&&!dz&&!yaw)continue;
      const pivotX=finite(g.x)?g.x:0, pivotZ=finite(g.z)?g.z:0;
      const {c,s}=rotation(yaw);
      for(const index of g.indices){
        if(!Number.isInteger(index)||index<0||index>=objects.length||!objects[index])continue;
        const original=doc.objects[index], position=xyz(original.center)?original.center:[0,0,0];
        const x=position[0]-pivotX,z=position[2]-pivotZ;
        const center=yaw?[pivotX+x*c+z*s+dx,position[1]+dy,pivotZ-x*s+z*c+dz]
          :[position[0]+dx,position[1]+dy,position[2]+dz];
        objects[index]={...original,center,...(yaw?{yaw:(finite(original.yaw)?original.yaw:0)+yaw}:{})};
      }
    }
    return {...doc,objects};
  }
  const api=Object.freeze({groups,offset,movedEntry});
  root.motionCastV2EditProps=api;
  if(typeof module==="object"&&module.exports)module.exports=api;
})(typeof window==="object"?window:globalThis);
