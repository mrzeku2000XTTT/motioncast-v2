/* V2 blocking edits. Immutable snapshots; browser persistence is owned by the workspace. */
(function(root){
  "use strict";
  const MAX_ITEMS=250,MAX_OFFSET=100,MAX_HEIGHT=4,MAX_YAW=180,MAX_UNDO=40;
  const plain=Object.prototype;
  const objectSource=Function.prototype.toString.call(Object);
  const ZERO=Object.freeze({dx:0,dz:0});
  const own=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
  function data(obj,key){
    const descriptor=Object.getOwnPropertyDescriptor(obj,key);
    return descriptor&&own(descriptor,"value")?descriptor.value:undefined;
  }
  const validKey=key=>typeof key==="string"&&key.length>0&&key.length<=240&&
    !/[\u0000-\u001f\u007f]/.test(key)&&!["__proto__","constructor","prototype"].includes(key);
  function validMap(obj){
    if(!obj||typeof obj!=="object"||Array.isArray(obj))return false;
    const proto=Object.getPrototypeOf(obj);
    if(proto===null||proto===plain)return true;
    // A plain object copied from another JavaScript realm has its own Object.prototype.
    const ctor=data(proto,"constructor");
    return Object.getPrototypeOf(proto)===null&&typeof ctor==="function"&&
      Function.prototype.toString.call(ctor)===objectSource;
  }
  const clamp=(v,limit)=>Math.max(-limit,Math.min(limit,v))||0;
  function axis(v,key,limit){
    const descriptor=Object.getOwnPropertyDescriptor(v,key);
    if(!descriptor)return 0;
    return own(descriptor,"value")&&Number.isFinite(descriptor.value)?clamp(descriptor.value,limit):NaN;
  }
  function readOffset(v){
    if(!validMap(v))return null;
    const dx=axis(v,"dx",MAX_OFFSET),dz=axis(v,"dz",MAX_OFFSET);
    const dy=axis(v,"dy",MAX_HEIGHT),yaw=axis(v,"yaw",MAX_YAW);
    if(!Number.isFinite(dx)||!Number.isFinite(dz)||!Number.isFinite(dy)||!Number.isFinite(yaw))return null;
    // Keep older saves and consumers' {dx,dz} shape unchanged by default.
    return Object.freeze(dy||yaw?{dx,dz,dy,yaw}:{dx,dz});
  }
  const hasOffset=v=>v.dx||v.dz||data(v,"dy")||data(v,"yaw");
  const sameOffset=(a,b)=>a.dx===b.dx&&a.dz===b.dz&&
    (data(a,"dy")||0)===(data(b,"dy")||0)&&(data(a,"yaw")||0)===(data(b,"yaw")||0);
  function sanitize(input){
    const clean={};
    if(validMap(input)){
      for(const key of Object.keys(input).slice(0,MAX_ITEMS)){
        if(!validKey(key))continue;
        const v=readOffset(data(input,key));
        if(v&&hasOffset(v))clean[key]=v;
      }
    }
    return Object.freeze(clean);
  }
  function create(initial){
    let value=sanitize(initial);
    const undoHistory=[];
    function replace(next){
      undoHistory.push(value);
      if(undoHistory.length>MAX_UNDO)undoHistory.shift();
      value=Object.freeze(next);
      return true;
    }
    return Object.freeze({
      get(key){ return validKey(key)&&own(value,key)?value[key]:ZERO; },
      move(key,offset){
        if(!validKey(key))return false;
        const v=readOffset(offset);
        if(!v)return false;
        const exists=own(value,key), previous=exists?value[key]:ZERO;
        if(sameOffset(previous,v))return false;
        if(!exists&&Object.keys(value).length>=MAX_ITEMS)return false;
        const next={...value};
        if(hasOffset(v))next[key]=v;
        else delete next[key];
        return replace(next);
      },
      undo(){
        if(!undoHistory.length)return false;
        value=undoHistory.pop();
        return true;
      },
      reset(){ return Object.keys(value).length>0&&replace({}); },
      snapshot(){ return value; },
      canUndo(){ return undoHistory.length>0; }
    });
  }
  root.motionCastV2BlockingState=Object.freeze({create,sanitize});
  if(typeof module==="object"&&module.exports)module.exports=root.motionCastV2BlockingState;
})(typeof window==="object"?window:globalThis);
