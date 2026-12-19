(function(root){
 const maxScene=typeof MOTIONCAST_SCENE_MAX==="number"?MOTIONCAST_SCENE_MAX:1800;
 const cap=(v,min,max)=>Math.max(min,Math.min(max,v));
 const wrap=d=>((d+180)%360+360)%360-180;
 const ease=u=>u*u*(3-2*u);
 const validAngle=v=>Number.isFinite(v)?cap(v,-180,180):0;
 function copyPose(value){
   const out={};if(!value||typeof value!=="object")return out;
   for(const [joint,row] of Object.entries(value).slice(0,64)){
     if(/^(0|[1-9][0-9]?)$/.test(joint)&&+joint<64&&Array.isArray(row)&&row.length===3)
       out[joint]=row.map(validAngle);
   }
   return out;
 }
 function cleanPoseKeys(value){
   if(!Array.isArray(value))return [];
   const keys=new Map();
   for(const k of value.slice(0,36))if(k&&Number.isFinite(k.time)&&k.time>=0&&k.time<=maxScene)
     keys.set(Math.round(k.time*100)/100,{time:Math.round(k.time*100)/100,pose:copyPose(k.pose)});
   return [...keys.values()].sort((a,b)=>a.time-b.time);
 }
 function poseAt(keys,t,fallback={}){
   if(!keys?.length)return fallback;
   if(t<=keys[0].time)return keys[0].pose;
   if(t>=keys.at(-1).time)return keys.at(-1).pose;
   const i=keys.findIndex(k=>k.time>=t),a=keys[i-1],b=keys[i];
   if(t===b.time)return b.pose;
   const u=ease(cap((t-a.time)/(b.time-a.time),0,1)),pose={};
   for(const j of new Set([...Object.keys(a.pose),...Object.keys(b.pose)])){
     const aa=a.pose[j]||[0,0,0],bb=b.pose[j]||[0,0,0];
     pose[j]=aa.map((v,k)=>wrap(v+wrap(bb[k]-v)*u));
   }
   return pose;
 }
 function cleanAxisKeys(input){
   const clean={};let total=0;
   for(const [axis,rows] of Object.entries(input||{}).slice(0,51)){
     if(!/^(?:[0-9]|1[0-6]):[0-2]$/.test(axis)||!Array.isArray(rows))continue;
     const keys=new Map();
     for(const row of rows.slice(0,721)){
       if(!Array.isArray(row)||!Number.isInteger(row[0])||row[0]<0||row[0]>maxScene*24||!Number.isFinite(row[1]))continue;
       keys.set(row[0],validAngle(row[1]));
     }
     const list=[...keys].sort((a,b)=>a[0]-b[0]).slice(0,Math.max(0,1500-total));
     if(list.length){clean[axis]=list;total+=list.length;}
   }
   return clean;
 }
 function axisPose(actor,t){
   const base=poseAt(actor.poseKeys,t,actor.pose),tracks=Object.entries(actor.autoPoseKeys||{});
   if(!tracks.length)return base;
   const out=copyPose(base),f=t*24;
   for(const [key,keys] of tracks){
     if(!keys.length||f<keys[0][0])continue;
     const [j,axis]=key.split(":").map(Number);
     let left=0,right=keys.length-1;
     while(right-left>1){const mid=(left+right)>>1;if(keys[mid][0]<=f)left=mid;else right=mid;}
     const [a,x]=keys[left],[b,y]=keys[right];
     (out[j]??=[0,0,0])[axis]=f>=b?y:a===b?x:wrap(x+wrap(y-x)*(f-a)/(b-a));
   }
   return out;
 }
 function cleanCues(value){
   if(!Array.isArray(value))return [];
   return value.slice(0,40).filter(k=>k&&Number.isFinite(k.start)&&Number.isFinite(k.end)&&k.end>k.start&&k.start>=0&&k.end<=maxScene&&["talk","listen"].includes(k.clip))
     .map(k=>({start:k.start,end:k.end,clip:k.clip})).sort((a,b)=>a.start-b.start);
 }
 function dialoguePose(actor,t){
   const cues=actor.dialogueCues||[];
   const cue=cues.find(k=>k.clip==="talk"&&k.start<=t&&t<k.end)||cues.find(k=>k.start<=t&&t<k.end);
   if(!cue)return {};
   const local=t-cue.start,remaining=cue.end-t;
   const intensity=ease(cap(Math.min(local,remaining)/.15,0,1));
   return root.motionCastExtraMotions.sample(cue.clip,local,0,intensity)||{};
 }
 root.motionCastRigTimeline=Object.freeze({copyPose,cleanPoseKeys,poseAt,cleanAxisKeys,axisPose,cleanCues,dialoguePose});
})(typeof window==="object"?window:globalThis);
