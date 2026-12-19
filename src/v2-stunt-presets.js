/* Original non-contact robot stage poses. Explicit timeline cues only.
   No other-actor references, hit events, contact physics, or weapon props. */
(function(root){
  "use strict";
  const category="Fight Choreography", empty=Object.freeze({});
  const track=(id,label,duration,points)=>Object.freeze({id,label,duration,category,sample(normalizedTime){
    const t=Math.max(0,Math.min(1,Number.isFinite(normalizedTime)?normalizedTime:0));
    const blank={dx:0,dy:0,dz:0,yaw:0,pose:{}};
    if(t===0||t===1)return blank;
    const marks=[[0,empty],...points,[1,empty]];
    const i=marks.findIndex(([f])=>f>=t), [start,a]=marks[i-1], [end,b]=marks[i];
    const u=(t-start)/(end-start),mix=u*u*(3-2*u);
    for(const key of new Set([...Object.keys(a),...Object.keys(b)]))
      blank.pose[key]=[0,1,2].map(k=>(a[key]?.[k]??0)*(1-mix)+(b[key]?.[k]??0)*mix);
    return blank;
  }});
  const list=Object.freeze([
    track("stunt-guard","Stunt guard",1.28,[
      [.22,{2:[-4,4,2],3:[5,2,-2],5:[-63,1,-25],6:[-42,-4,-9],7:[6,10,-8],8:[-58,-1,30],9:[-49,2,8],10:[8,-12,9]}],
      [.62,{2:[-3,-4,-2],3:[3,-1,2],5:[-66,2,-28],6:[-46,-3,-8],7:[5,9,-9],8:[-57,-2,27],9:[-49,3,7],10:[7,-10,8]}],
      [.80,{2:[-1,-1,0],5:[-50,0,-20],6:[-33,-2,-6],8:[-42,0,22],9:[-40,2,6]}]
    ]),
    track("stunt-feint","Stunt feint",.92,[
      [.19,{2:[-2,10,6],3:[3,-7,-6],5:[-29,3,-35],6:[-38,-9,-8],7:[11,-5,-16],8:[-17,-6,26],9:[-32,4,6],10:[9,12,14]}],
      [.44,{2:[1,-15,-7],3:[1,12,8],5:[-61,-7,-52],6:[-52,9,-15],7:[-6,-17,18],8:[-8,1,16],9:[-18,2,8],10:[5,5,6]}],
      [.65,{2:[-2,-4,-2],3:[0,7,1],5:[-40,-3,-28],6:[-44,4,-10],7:[2,-8,7],8:[-13,0,15],9:[-20,2,4]}]
    ]),
    track("stunt-recoil","Stunt recoil",1.12,[
      [.18,{2:[-9,9,10],3:[4,-6,-7],4:[-4,0,-2],5:[-41,-2,-37],6:[-56,7,-3],7:[14,-8,-13],8:[-28,3,48],9:[-72,-5,14],10:[12,9,16]}],
      [.38,{2:[-5,2,6],3:[4,-2,-4],4:[4,3,0],5:[-37,0,-29],6:[-46,3,-4],7:[6,-3,-7],8:[-39,2,38],9:[-63,-3,10],10:[5,5,11]}],
      [.62,{2:[2,-3,-4],3:[-2,5,3],4:[3,-2,1],5:[-19,0,-15],6:[-27,2,-2],8:[-23,1,21],9:[-32,-2,5]}]
    ])
  ]);
  const api=Object.freeze({list});
  root.motionCastV2StuntPresets=api;
  if(typeof module==="object"&&module.exports)module.exports=api;
})(typeof window==="object"?window:globalThis);
