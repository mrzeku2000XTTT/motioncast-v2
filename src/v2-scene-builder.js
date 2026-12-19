/* Browser-local Scene Builder shelf. Geometry is preview data, never an upload. */
(function(root){
  "use strict";
  const limits=Object.freeze({assets:12,instances:10,bytes:80*1024*1024,assetTriangles:90000,sceneTriangles:30000});
  const dbName="motioncast.oss.scene-builder.v1", storeName="models";
  const idok=s=>typeof s==="string"&&/^[a-z0-9-]{1,72}$/.test(s);
  const cap=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
  const clean=s=>String(s??"").replace(/[\u0000-\u001f\u007f]/g," ").trim().slice(0,80);
  const fields=["x","y","z","yaw","scale"];
  function transform(o){
    if(!o||fields.some(k=>typeof o[k]!=="number"||!Number.isFinite(o[k])))return null;
    return {x:cap(o.x,-40,40),y:cap(o.y,-4,20),z:cap(o.z,-40,40),yaw:cap(o.yaw,-180,180),scale:cap(o.scale,.1,6)};
  }
  const heading=Object.freeze({"plus-z":0,"minus-z":180,"plus-x":90,"minus-x":-90});
  function control(mode,front){
    if(mode!=="drive"&&mode!=="fly")return {};
    return {controlMode:mode,frontAxis:Object.hasOwn(heading,front)?front:"plus-z"};
  }
  function restore(raw){
    return (Array.isArray(raw)?raw:[]).slice(0,limits.instances).reduce((list,p)=>{
      if(!p||!idok(p.id)||!idok(p.assetId)||list.some(x=>p.id===x.id))return list;
      const t=transform(p);
      if(t)list.push({id:p.id,assetId:p.assetId,label:clean(p.label)||"3D model",...t,...control(p.controlMode,p.frontAxis)});
      return list;
    },[]);
  }
  function makeAsset({id,name,raw},parse){
    if(!idok(id))return null;
    const model=parse(raw);
    const {min,max}=model.bounds;
    const dim=max.map((v,i)=>v-min[i]), largest=Math.max(...dim);
    if(!Number.isFinite(largest)||largest<1e-7)throw Error("The model has no measurable size.");
    const base=[(min[0]+max[0])/2,min[1],(min[2]+max[2])/2];
    const factor=cap(largest,.15,8)/largest;
    const triangles=model.triangles.map(t=>({color:t.color,points:t.points.map(v=>v.map((c,i)=>(c-base[i])*factor))}));
    return {id,name:clean(name).replace(/\.glb$/i,"")||"3D model",bytes:raw.byteLength,size:dim.map(x=>x*factor),triangles,warnings:model.warnings};
  }
  function object(p,a){
    if(!a)return null;
    const t=transform(p);
    if(!t)return null;
    return {type:"shelf-mesh",name:p.label,center:[t.x,t.y,t.z],yaw:t.yaw,meshScale:t.scale,shelfId:p.id,triangles:a.triangles};
  }
  function list(base,placements,assets){
    let triangles=0;const objects=[],missing=[],max=Math.max(0,200-(base?.objects?.length??200));
    let overflow=false;
    for(const p of restore(placements)){
      const a=assets.get(p.assetId);
      if(!a){missing.push(p.label);continue;}
      if(objects.length>=max||triangles+a.triangles.length>limits.sceneTriangles){overflow=true;continue;}
      objects.push(object(p,a));triangles+=a.triangles.length;
    }
    return {objects,triangles,missing,overflow};
  }
  function attach(base,placements,assets){
    const built=list(base,placements,assets);
    return {...built,doc:built.objects.length?{...base,objects:[...base.objects,...built.objects]}:base};
  }
  function open(storage){
    if(!storage)return Promise.resolve(null);
    return new Promise(resolve=>{
      try{
        const q=storage.open(dbName,1);
        q.onupgradeneeded=()=>q.result.createObjectStore(storeName,{keyPath:"id"});
        q.onblocked=q.onerror=()=>resolve(null);
        q.onsuccess=()=>resolve(q.result);
      }catch{resolve(null);}
    });
  }
  function read(db){
    if(!db)return Promise.resolve([]);
    return new Promise(resolve=>{
      try{
        const q=db.transaction(storeName,"readonly").objectStore(storeName).getAll(null,limits.assets);
        q.onsuccess=()=>resolve(q.result);q.onerror=()=>resolve([]);
      }catch{resolve([]);}
    });
  }
  function write(db,record){
    if(!db)return Promise.resolve(false);
    return new Promise(resolve=>{
      try{
        const tx=db.transaction(storeName,"readwrite");
        tx.oncomplete=()=>resolve(true);tx.onerror=tx.onabort=()=>resolve(false);
        tx.objectStore(storeName).put(record);
      }catch{resolve(false);}
    });
  }
  const api=Object.freeze({limits,fields,heading,control,transform,restore,makeAsset,list,attach,open,read,write});
  root.motionCastV2SceneBuilder=api;
  if(typeof module==="object"&&module.exports)module.exports=api;
})(typeof window==="object"?window:globalThis);
