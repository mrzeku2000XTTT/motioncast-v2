/* Bounded skeletal pose studies for the V2 explorer rig. No external clips or IK. */
(function(root){
  "use strict";
  const zero=[0,0,0,0],empty={},clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
  const joint={hips:1,spine:2,neck:3,head:4,armL:5,elbowL:6,handL:7,armR:8,elbowR:9,handR:10,legL:11,kneeL:12,footL:13,legR:14,kneeR:15,footR:16};
  const pack=values=>Object.fromEntries(Object.entries(values).map(([key,value])=>[joint[key],Array.isArray(value)?value:[value,0,0]]));
  const point=(at,rootMotion=zero,joints=empty)=>({at,rootMotion,pose:pack(joints)});
  const walk=(left,amount=1,lean=5,bend=21)=>{
    const a=left?1:-1;
    return {hips:[3,8*a,-3*a],spine:[lean,-8*a,3*a],head:[-3,2*a,0],
      armL:[a*23*amount,0,-3],elbowL:-16,armR:[-a*23*amount,0,3],elbowR:-16,
      legL:-a*25*amount,kneeL:a>0?bend:3,footL:a>0?-12:10,
      legR:a*25*amount,kneeR:a<0?bend:3,footR:a<0?-12:10};
  };
  const squat=(depth=1)=>({hips:[8*depth,0,0],spine:18*depth,neck:-12*depth,head:-5*depth,
    legL:-45*depth,kneeL:82*depth,footL:-36*depth,legR:-45*depth,kneeR:82*depth,footR:-36*depth,
    armL:[-20*depth,0,-8*depth],armR:[-20*depth,0,8*depth],elbowL:-26*depth,elbowR:-26*depth});
  const balance=(side=1)=>({hips:[-2,3*side,6*side],spine:[2,-5*side,-13*side],head:[-4,10*side,3*side],
    armL:[-11,0,-26],armR:[-11,0,26],elbowL:-19,elbowR:-19,
    legL:[-8,0,-8*side],legR:[-2,0,-12*side],kneeL:17,kneeR:31,footL:-5,footR:-8});
  const turn=(side=1)=>({hips:[-2,19*side,-2*side],spine:[4,-10*side,4*side],neck:[3,15*side,0],head:[-3,12*side,1*side],
    armL:[-16,6,-10],armR:[11,-5,7],elbowL:-23,elbowR:-14,
    legL:[-13,14*side,0],legR:[12,6*side,0],kneeL:25,kneeR:12,footL:[-6,9*side,0],footR:[4,12*side,0]});
  const data=[];
  function add(id,label,category,duration,points){data.push({id,label,category,duration,points:[point(0),...points]});}
  const L="Locomotion",P="Posture",R="Reaction",G="Gesture";
  add("approach","Approach",L,1.9,[point(.22,[0,-.025,.22,0],walk(true)),point(.53,[.025,.015,.67,0],walk(false)),point(.83,[-.01,-.014,1.08,0],walk(true,.62)),point(1,[0,0,1.18,0])]);
  add("step-back","Step back",L,1.25,[point(.27,[0,-.035,-.19,0],{...walk(false,.55,-9,32),armL:[-26,0,-20],armR:[-19,0,18]}),point(.66,[0,-.018,-.59,0],{...walk(true,.48,-3,25),head:[5,0,0]}),point(1,[0,0,-.71,0])]);
  add("sidestep-left","Sidestep left",L,1.15,[point(.31,[-.30,-.07,.02,0],balance(-1)),point(.7,[-.73,-.02,.04,-5],{...balance(1),neck:[3,-14,5]}),point(1,[-.82,0,.04,0])]);
  add("sidestep-right","Sidestep right",L,1.15,[point(.31,[.30,-.07,.02,0],balance(1)),point(.7,[.73,-.02,.04,5],{...balance(-1),neck:[3,14,-5]}),point(1,[.82,0,.04,0])]);
  add("pivot-left","Pivot left",L,1.1,[point(.2,[0,-.04,0,-7],turn(-1)),point(.61,[-.06,-.03,.08,-73],{...turn(-1),legR:[-17,-23,3],kneeR:33,head:[-5,-22,0]}),point(1,[-.05,0,.08,-90])]);
  add("pivot-right","Pivot right",L,1.1,[point(.2,[0,-.04,0,7],turn(1)),point(.61,[.06,-.03,.08,73],{...turn(1),legL:[-17,23,-3],kneeL:33,head:[-5,22,0]}),point(1,[.05,0,.08,90])]);
  add("quick-dash","Quick dash",L,1.12,[point(.13,[0,-.09,.04,0],squat(.38)),point(.36,[.02,.042,.59,0],walk(true,1.45,16,45)),point(.60,[-.025,.060,1.26,0],walk(false,1.48,18,52)),point(.8,[0,-.045,1.82,0],walk(true,.55,8,33)),point(1,[0,0,2.02,0])]);
  add("hop-forward","Hop forward",L,1.2,[point(.22,[0,-.12,.02,0],squat(.59)),point(.48,[0,.32,.22,0],{...squat(.44),armL:[-53,0,-11],armR:[-53,0,11],head:-8}),point(.70,[0,-.095,.48,0],{...squat(.59),head:10}),point(1,[0,0,.52,0])]);
  add("crouch","Crouch",P,2.1,[point(.26,[0,-.20,-.07,0],squat(.74)),point(.56,[0,-.31,-.11,0],squat(1)),point(.78,[0,-.30,-.105,0],{...squat(.95),head:[-8,12,0]}),point(1)]);
  add("kneel","Kneel on one knee",P,2.3,[point(.28,[-.025,-.09,.05,0],{...squat(.45),legR:28,kneeR:63,footR:-23}),
    point(.57,[-.05,-.31,.07,-3],{...squat(.64),legL:-59,kneeL:76,footL:-15,legR:25,kneeR:105,footR:-50,armL:-33,elbowL:-35,head:15}),
    point(.8,[-.04,-.28,.075,-3],{...squat(.59),legR:26,kneeR:100,head:9}),point(1)]);
  add("lean-in","Lean in",P,1.6,[point(.22,[0,-.016,.03,0],{hips:4,spine:13,neck:-9,head:-5,kneeL:9,kneeR:11,elbowL:-13,elbowR:-13}),
    point(.55,[.015,-.032,.11,0],{hips:7,spine:[21,0,4],neck:-13,head:[-4,6,-2],armL:-17,elbowL:-21,legL:-6,kneeL:16,legR:-9,kneeR:20}),point(1)]);
  add("cross-arms","Cross arms",P,2.1,[point(.20,[0,-.025,0,0],{spine:4,armL:[-36,-8,-18],armR:[-36,8,18],elbowL:-50,elbowR:-50}),
    point(.51,[0,-.016,0,0],{hips:[-3,0,5],spine:[-4,0,-5],head:[5,-4,5],armL:[-30,-26,21],armR:[-32,28,-23],elbowL:[-78,4,9],elbowR:[-80,-4,-9],handL:[10,9,0],handR:[11,-9,0],legR:-5,kneeR:12}),point(.78,[0,-.016,0,0],{spine:[-3,0,-4],head:[6,9,4],armL:[-30,-27,21],armR:[-32,27,-23],elbowL:-78,elbowR:-80,handL:10,handR:11}),point(1)]);
  add("hands-on-hips","Hands on hips",P,1.8,[point(.31,[.014,-.02,0,0],{hips:[-3,0,7],spine:[-7,0,-6],head:[-6,0,4],armL:[-8,5,-39],armR:[-12,-5,39],elbowL:[-44,0,31],elbowR:[-43,0,-31],handL:[7,0,11],handR:[5,0,-10],kneeR:7,footR:5}),
    point(.69,[.012,-.015,0,0],{hips:[-3,0,4],spine:[-6,2,-4],head:[-5,5,2],armL:[-8,5,-38],armR:[-12,-5,38],elbowL:[-44,0,31],elbowR:[-43,0,-31]}),point(1)]);
  add("weight-shift","Shift weight",P,1.7,[point(.25,[-.07,-.035,0,0],{hips:[2,3,-10],spine:[3,-3,7],head:[-4,0,-3],legL:-10,kneeL:18,legR:4,kneeR:5,armL:[-8,0,-6],armR:[4,0,9]}),
    point(.65,[.07,-.035,.011,0],{hips:[-3,-4,13],spine:[-1,3,-8],head:[1,4,4],legL:5,kneeL:5,legR:-14,kneeR:25,armL:[3,0,-11],armR:[-9,0,5]}),point(1)]);
  add("relax-shoulders","Relax shoulders",P,1.5,[point(.20,[0,.018,0,0],{hips:-2,spine:-9,neck:-5,head:-5,armL:[-8,0,-16],armR:[-8,0,16],elbowL:-13,elbowR:-13}),
    point(.59,[0,-.035,0,0],{hips:4,spine:12,neck:6,head:11,armL:[4,0,-3],armR:[4,0,3],kneeL:9,kneeR:9}),point(1)]);
  add("flinch","Flinch",R,.65,[point(.17,[0,-.083,-.038,0],{hips:-9,spine:-19,neck:-8,head:[-17,-12,0],armL:[-42,0,-25],armR:[-26,0,18],elbowL:-56,elbowR:-49,kneeL:27,kneeR:25}),
    point(.42,[.015,-.041,-.02,0],{spine:12,neck:9,head:[10,9,4],armL:-19,armR:-9,elbowL:-23,kneeL:13,kneeR:14}),point(1)]);
  add("recoil","Recoil",R,1.15,[point(.23,[-.014,-.025,-.11,0],{hips:-14,spine:-27,neck:-6,head:[-12,2,-7],armL:[-12,0,-37],armR:[-13,0,37],elbowL:-36,elbowR:-39,legL:-4,kneeL:22,legR:12,kneeR:35}),
    point(.64,[.01,-.055,-.19,0],{hips:-5,spine:-10,neck:7,head:[2,8,0],armL:[-13,0,-15],armR:[-11,0,16],kneeL:16,kneeR:22}),point(1,[0,0,-.21,0])]);
  add("stumble","Stumble and recover",R,1.45,[point(.20,[.05,-.06,.12,0],{...balance(1),spine:[19,12,-14],head:[-10,3,3],armR:[-42,0,45],kneeR:43}),
    point(.51,[.24,-.17,.32,9],{...squat(.55),spine:[26,-16,14],armL:[-51,-6,-41],armR:[-30,4,52],head:[14,-7,9],legL:-40,kneeL:60,kneeR:17}),
    point(.76,[.19,-.03,.45,2],{...balance(-1),armL:[-18,0,-28],armR:[-10,0,38]}),point(1,[.16,0,.47,0])]);
  add("startled-freeze","Startled freeze",R,1.65,[point(.11,[0,.012,-.022,0],{hips:-5,spine:-12,neck:-5,head:[-15,0,-2],armL:[-18,-8,-18],armR:[-18,8,18],elbowL:-32,elbowR:-32,legR:5,kneeR:8}),
    point(.70,[0,.010,-.022,0],{hips:-5,spine:-12,neck:-5,head:[-14,2,-2],armL:[-18,-8,-18],armR:[-18,8,18],elbowL:-32,elbowR:-32,legR:5,kneeR:8}),point(1)]);
  add("look-over-shoulder","Look over shoulder",R,1.65,[point(.28,[.012,-.014,0,3],{hips:[0,14,-4],spine:[-2,25,6],neck:[1,30,-3],head:[-2,24,6],armL:[-12,-10,-8],armR:[12,4,11],kneeR:11,footR:[0,9,0]}),
    point(.62,[.012,-.014,0,5],{hips:[0,14,-4],spine:[-1,29,5],neck:[3,34,-2],head:[5,25,4],armL:[-12,-10,-8],armR:[13,5,11],kneeR:13}),point(1)]);
  add("bow-head","Bow head",R,1.65,[point(.25,[0,-.012,.02,0],{hips:2,spine:6,neck:11,head:17,armL:[3,0,-5],armR:[3,0,5],kneeL:5,kneeR:5}),
    point(.63,[0,-.032,.038,0],{hips:3,spine:13,neck:18,head:26,armL:[8,0,-8],armR:[8,0,8],elbowL:-10,elbowR:-10,kneeL:12,kneeR:13}),point(1)]);
  add("shake-no","Shake head no",R,1.32,[point(.20,[0,-.01,0,0],{spine:[-3,-4,2],neck:[3,-15,5],head:[6,-24,-2],armL:5,armR:6,kneeL:6}),
    point(.39,zero,{spine:[-3,6,-2],neck:[2,18,-3],head:[3,27,3],armR:5,kneeR:6}),
    point(.57,zero,{spine:[-4,-5,2],neck:[1,-15,2],head:[2,-21,-3],armL:4}),
    point(.74,zero,{spine:[-2,2,-1],neck:[2,8,0],head:[2,12,2]}),point(1)]);
  add("wave-hello","Wave hello",G,1.7,[point(.23,[.02,-.01,0,0],{hips:[0,0,4],spine:[0,4,-7],head:[-6,6,4],armL:[-57,-12,-30],elbowL:-78,handL:[8,0,-30],armR:[7,0,6],kneeR:8}),
    point(.39,zero,{spine:[0,4,-6],head:[-6,4,2],armL:[-57,-12,-30],elbowL:-78,handL:[8,0,31]}),
    point(.56,zero,{spine:[0,3,-6],head:[-5,4,3],armL:[-54,-12,-27],elbowL:-76,handL:[8,0,-27]}),
    point(.72,zero,{armL:[-47,-12,-25],elbowL:-69,handL:[6,0,22],head:[-4,3,2]}),point(1)]);
  add("point-ahead","Point ahead",G,1.36,[point(.25,[.025,-.02,.04,0],{hips:[3,-10,-4],spine:[14,16,4],neck:[-8,9,2],head:[-3,9,0],armR:[-71,-2,12],elbowR:-13,handR:[10,4,-4],armL:[8,0,-8],legR:-7,kneeR:17}),
    point(.65,[.028,-.025,.08,0],{hips:[4,-10,-4],spine:[13,17,4],neck:[-8,10,1],head:[-4,12,0],armR:[-84,-3,13],elbowR:-6,handR:[5,4,-3],armL:[14,0,-8],kneeR:17}),point(1)]);
  add("palms-open","Offer open palms",G,1.7,[point(.31,[0,-.017,.034,0],{hips:4,spine:11,neck:-5,head:[-5,0,-3],armL:[-23,-12,-24],armR:[-23,12,24],elbowL:-65,elbowR:-65,handL:[12,32,-5],handR:[12,-32,5],kneeL:10,kneeR:10}),
    point(.69,[0,-.02,.04,0],{spine:10,head:[-4,6,1],armL:[-24,-12,-19],armR:[-24,12,19],elbowL:-58,elbowR:-58,handL:[11,34,-5],handR:[11,-34,5]}),point(1)]);
  add("shrug","Shrug",G,1.26,[point(.29,[0,.014,-.01,0],{hips:-4,spine:-11,neck:-9,head:[4,7,8],armL:[-15,-12,-39],armR:[-15,12,39],elbowL:-73,elbowR:-71,handL:[8,44,0],handR:[8,-44,0],footR:4}),
    point(.51,[.014,.01,-.012,0],{spine:[-5,0,-8],neck:-5,head:[8,3,-6],armL:[-12,-9,-29],armR:[-12,9,29],elbowL:-63,elbowR:-64,handL:[5,33,0],handR:[5,-33,0]}),point(1)]);
  add("two-hand-stop","Raise hands to stop",G,1.48,[point(.24,[0,-.05,-.04,0],{hips:-7,spine:-12,head:-9,armL:[-70,-13,-22],armR:[-69,13,22],elbowL:-45,elbowR:-46,handL:[-21,0,-3],handR:[-21,0,3],kneeL:19,kneeR:19}),
    point(.67,[0,-.041,-.08,0],{hips:-6,spine:-10,head:-5,armL:[-61,-12,-22],armR:[-63,12,22],elbowL:-49,elbowR:-48,handL:[-22,0,-4],handR:[-21,0,4],kneeL:15,kneeR:18}),point(1)]);
  add("beckon","Beckon closer",G,1.53,[point(.19,[.012,-.029,.032,0],{hips:3,spine:7,head:[-2,8,0],armL:[-41,-8,-16],elbowL:-49,handL:[12,22,0],armR:[6,0,4],kneeL:12}),
    point(.39,[0,-.018,.039,0],{spine:8,head:-5,armL:[-37,-8,-13],elbowL:-85,handL:[28,19,0]}),
    point(.56,zero,{spine:6,armL:[-37,-8,-13],elbowL:-53,handL:[6,19,0]}),
    point(.73,zero,{spine:5,armL:[-33,-7,-11],elbowL:-81,handL:[29,18,0]}),point(1)]);
  add("hand-to-chest","Hand to chest",G,1.62,[point(.23,[.011,-.014,0,0],{hips:-3,spine:[-4,7,-3],neck:5,head:[9,4,-3],armR:[-33,-4,-20],elbowR:[-77,-3,-17],handR:[14,26,6],armL:[11,0,-9],kneeR:8}),
    point(.67,[0,-.016,.017,0],{hips:1,spine:[5,6,-2],neck:6,head:[11,1,3],armR:[-29,-3,-18],elbowR:[-78,-2,-17],handR:[16,24,6],armL:[9,0,-8],kneeR:9}),point(1)]);
  add("reach-withdraw","Reach and withdraw",G,1.75,[point(.24,[.01,-.03,.07,0],{hips:7,spine:18,neck:-10,head:-4,armL:[-72,-10,-15],elbowL:-18,handL:[9,13,-3],armR:8,legL:-10,kneeL:22,legR:-7,kneeR:14}),
    point(.54,[0,-.025,.09,0],{hips:6,spine:16,neck:-8,head:1,armL:[-83,-9,-12],elbowL:-8,handL:[5,15,-2],armR:17,kneeL:18,kneeR:15}),
    point(.68,[0,-.05,-.026,0],{hips:-8,spine:-14,neck:7,head:-8,armL:[-20,17,3],elbowL:-84,handL:[22,2,2],armR:13,kneeL:18,kneeR:20}),point(1)]);
  add("natural-walk","Natural walk",L,2.60,[point(1,[0,0,1.80,0])]);
  add("careful-walk","Careful walk",L,3.55,[point(1,[0,0,1.80,0])]);
  add("brisk-walk","Brisk walk",L,1.85,[point(1,[0,0,1.80,0])]);
  const walkStyles=Object.freeze({
    "natural-walk":Object.freeze({style:"natural",stride:.94,ramp:.16}),
    "careful-walk":Object.freeze({style:"careful",stride:.53,ramp:.23}),
    "brisk-walk":Object.freeze({style:"brisk",stride:.77,ramp:.125})
  });
  const grounded=new Map([root.motionCastV2Kneel,root.motionCastV2GroundedLowReach,root.motionCastV2GameJumpPreset,...(root.motionCastV2GameCrouchPresets?.list??[])].filter(Boolean).map(move=>[move.id,move]));
  for(const move of grounded.values())add(move.id,move.label,move.category,move.duration,[point(1)]);
  const stunts=new Map((root.motionCastV2StuntPresets?.list??[]).map(move=>[move.id,move]));
  for(const move of stunts.values())add(move.id,move.label,move.category,move.duration,[point(1)]);
  const byID=new Map(data.map(entry=>[entry.id,entry]));
  function sample(id,normalizedTime){
    const entry=byID.get(id);
    if(!entry)return null;
    const t=clamp(Number.isFinite(normalizedTime)?normalizedTime:0,0,1);
    if(grounded.has(id))return grounded.get(id).sample(t);
    if(stunts.has(id))return stunts.get(id).sample(t);
    const end=entry.points.findIndex(p=>p.at>=t);
    const b=entry.points[Math.max(0,end)],a=entry.points[Math.max(0,end-1)];
    const walk=walkStyles[id];
    if(walk){
      const ramp=walk.ramp,area=1-ramp;
      const progress=walk.style==="natural"
        ?(root.motionCastV2FootGait?.travel?.(t)??t)
        :t<ramp?t*t/(2*ramp*area):t>1-ramp?1-(1-t)**2/(2*ramp*area):(t-ramp/2)/area;
      return {dx:0,dy:0,dz:entry.points.at(-1).rootMotion[2]*progress,yaw:0,pose:{}};
    }
    const u=a===b?0:(t-a.at)/(b.at-a.at),q=u*u*(3-2*u);
    const mix=(x,y)=>x+(y-x)*q;
    const interpolate=(x,y)=>[0,1,2].map(i=>mix(x?.[i]??0,y?.[i]??0));
    const pose={};
    for(const name of new Set([...Object.keys(a.pose),...Object.keys(b.pose)])){
      const angle=interpolate(a.pose[name],b.pose[name]);
      if(angle.some(v=>Math.abs(v)>1e-8))pose[name]=angle;
    }
    const [dx,dy,dz,yaw]=a.rootMotion.map((v,i)=>mix(v,b.rootMotion[i]));
    return {dx,dy,dz,yaw,pose};
  }
  const list=Object.freeze(data.map(({id,label,category,duration})=>Object.freeze({id,label,category,duration})));
  root.motionCastV2PerformancePresets=Object.freeze({list,sample,groundedMove:id=>grounded.get(id)??null,walkStyle:id=>Object.hasOwn(walkStyles,id)?walkStyles[id]:null});
  if(typeof module==="object"&&module.exports)module.exports=root.motionCastV2PerformancePresets;
})(typeof window==="object"?window:globalThis);
