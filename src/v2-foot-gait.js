/* Pure straight-path gait in scene meters. Foot offsets are relative to root
 * travel along that path, not joint rotations. A renderer can feed these
 * ankle targets to its own two-bone solver. No elapsed-time state or IK here. */
(function(root){
  "use strict";
  const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
  const smooth=x=>{const t=clamp(x,0,1);return t*t*(3-2*t);};
  const foot=(forward=0,lift=0,planted=true)=>({forward,lift,planted});
  const still=(step=0,phase=0)=>({left:foot(),right:foot(),pelvis:{vertical:0,lateral:0},step,phase});
  // Integrated velocity ramp, then a constant-speed middle. The planted-foot
  // phase depends on distance, so easing never causes the feet to slide.
  function travel(t){
    const u=clamp(t,0,1), ramp=.16, area=1-ramp;
    return u<ramp ? u*u/(2*ramp*area) : u>1-ramp ? 1-(1-u)**2/(2*ramp*area) : (u-ramp/2)/area;
  }
  function weight(distance,total,scale=1){
    return smooth(Math.min(distance,total-distance)/(.19*scale));
  }
  function upperBody(pose,gait,{amount=1,scale=1,direction=1,autoLookDown=0,actorId}={}){
    if(amount<=0)return;
    if(gait.relaxed&&root.motionCastV2WalkUpperBody)return root.motionCastV2WalkUpperBody.apply(pose,gait,{amount,scale,direction,autoLookDown,actorId});
    const add=(joint,x,y=0,z=0)=>{
      const a=pose[joint]??[0,0,0];pose[joint]=[a[0]+x*amount,a[1]+y*amount,a[2]+z*amount];
    };
    // Positive X sends an arm back: a leading left foot sends its own arm
    // back and the opposite arm forward. One alternating swing per step.
    const lead=clamp((gait.left.forward-gait.right.forward)/(.34*scale),-1,1)*direction;
    const sway=clamp(gait.pelvis.lateral/(.028*scale),-1,1);
    add(2,2.2*direction,-4.2*lead,2*sway);
    add(3,-.8-15*autoLookDown,1.4*lead,-.8*sway);
    add(4,-.6-11*autoLookDown,1.1*lead,-.5*sway);
    for(const [arm,elbow,side] of [[5,6,1],[8,9,-1]]){
      const a=pose[arm]??[0,0,0], e=pose[elbow]??[0,0,0];
      // Don't fight a reach, wave or other intentionally posed arm.
      const free=1-smooth((Math.max(Math.abs(a[0]),Math.abs(e[0])*.7)-12)/29);
      add(arm,side*16.5*lead*free,0,-side*2.3*free);
      add(elbow,(-5.5+side*2.4*lead)*free);
    }
  }
  // Five irregular swing windows measured along the 1.80m root path.
  // Tiny first and last swings take up stance and collect the trailing foot.
  // Spacing the middle plants allows heel-to-heel advance without reaching
  // the IK limit or forcing the pelvis down. Stored as meters at nominal size.
  const relaxedStarts=[.02,.245,.685,1.135,1.585];
  const relaxedEnds=[.227,.653,1.103,1.553,1.777];
  const relaxedPlants=[.454,.901,1.348,1.80,1.80];
  const relaxedCuts=[0,.236,.669,1.119,1.569,1.8];
  // Sole support in sagittal plane. On contact, rotate around the real
  // lowest boot vertex instead of the ankle. Counter-translate the ankle
  // so the selected heel/toe still occupies its original ground coordinate.
  const axes=[13,16], soleCache=new WeakMap();
  const soleDefault=[[-.126,-.0367],[-.126,.1567],[-.105,-.0721],[-.105,.1921]];
  function solesFor(asset){
    if(!asset||typeof asset!=="object")return [soleDefault,soleDefault];
    if(soleCache.has(asset))return soleCache.get(asset);
    const rig=asset.rig;
    const soles=axes.map(j=>{
      const head=rig?.joints?.[j]?.head;
      if(!head||!rig?.rest||!rig?.vertexJoints)return soleDefault;
      const heel=[];
      rig.vertexJoints.forEach((id,index)=>{
        if(id!==j)return;const v=rig.rest[index];
        if(Number.isFinite(v?.[1])&&Number.isFinite(v?.[2]))heel.push([v[1]-head[1],v[2]-head[2]]);
      });
      return heel.length?heel:soleDefault;
    });
    soleCache.set(asset,soles);return soles;
  }
  function rollingTargets(gait,scale,asset){
    const soles=solesFor(asset);
    return [gait.left,gait.right].map((foot,i)=>{
      const rolls=foot.roll||0;
      if(!rolls)return {...foot,pitch:0,pivot:0};
      const sole=soles[i], a=rolls*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
      let y=Infinity,anchorZ=0,rotatedZ=0,neutralY=Infinity;
      for(const [dy,dz] of sole){
        neutralY=Math.min(neutralY,dy);
        const low=dy*c-dz*s;
        if(low<y){
          y=low;anchorZ=dz;rotatedZ=dy*s+dz*c;
        }
      }
      return {...foot,forward:foot.forward+(anchorZ-rotatedZ)*scale,lift:foot.lift+(neutralY-y)*scale,pitch:rolls,pivot:anchorZ*scale};
    });
  }
  function footRoll(index,i,u,dNominal){
    const next=index===i?i:i+1;
    const previous=next-2;
    const off=next<relaxedStarts.length?relaxedStarts[next]:Infinity;
    const fade=Math.min(1,dNominal/.11,(1.8-dNominal)/.10);
    if(index===i&&u>0&&u<1){
      const toe=i===0?0:12;
      const heel=i===4?3:9;
      return (toe*(1-smooth(u/.28))-heel*smooth((u-.63)/.37))*fade;
    }
    const tap=next<relaxedStarts.length&&dNominal<=off&&next>0
      ?12*smooth((dNominal-(off-.078))/.078):0;
    let load=0;
    // On the touchdown end of the current swing this is the newest plant.
    const p=index===i&&u===1?i:previous;
    if(p>=0){
      const land=p===4?3:9, dt=dNominal-relaxedEnds[p];
      if(dt>=0)load=-land*(1-smooth(dt/.11));
    }
    return (tap+load)*fade;
  }
  const carefulStarts=[.018,.20,.47,.749,1.026,1.301,1.579];
  const carefulEnds=[.170,.433,.708,.985,1.262,1.543,1.768];
  const carefulPlants=[.300,.575,.855,1.130,1.406,1.80,1.80];
  const carefulCuts=[0,.185,.452,.729,1.006,1.283,1.561,1.8];
  function sample(distance,totalDistance,options={}){
    if(!Number.isFinite(totalDistance)||totalDistance<=1e-8)return still();
    options=options??{};
    const size=clamp(Number.isFinite(options.scale)?options.scale:1,.3,3);
    // One stride is a full same-foot cycle (two alternating steps).
    // Explicit stride is a world distance; fallback scales with the rig.
    const stride=clamp(Number.isFinite(options.stride)?options.stride:.72*size,.18*size,1.04*size);
    const relaxed=options.relaxed===true;
    const careful=relaxed&&options.walkStyle==="careful", brisk=relaxed&&options.walkStyle==="brisk";
    const cuts=careful?carefulCuts:relaxedCuts;
    const starts=careful?carefulStarts:relaxedStarts, ends=careful?carefulEnds:relaxedEnds;
    const plants=careful?carefulPlants:relaxedPlants;
    const count=relaxed?plants.length:Math.max(2,Math.ceil(totalDistance/(stride*.5)));
    const length=totalDistance/count;
    if(!Number.isFinite(length)||length<=0)return still();
    const d=clamp(Number.isFinite(distance)?distance:0,0,totalDistance);
    if(d===0)return still();
    if(d===totalDistance)return still(count-1,1);
    let i,phase,windowStart,windowEnd,dNominal,stepLength=length;
    if(relaxed){
      dNominal=d*1.8/totalDistance;
      i=0;while(i<count-1&&dNominal>=cuts[i+1])i++;
      const start=cuts[i], end=cuts[i+1];
      windowStart=(starts[i]-start)/(end-start);windowEnd=(ends[i]-start)/(end-start);
      phase=clamp((dNominal-start)/(end-start),0,1);stepLength=(end-start)*totalDistance/1.8;
    }else{
      const g=d/length;
      i=Math.min(count-1,Math.floor(g));phase=clamp(g-i,0,1);
    }
    const lead=options.first==="right"?"right":"left";
    const trail=lead==="left"?"right":"left";
    const swing=i%2?trail:lead;
    const stance=swing==="left"?"right":"left";
    // Consecutive swing targets stop at the final root coordinate in the
    // last two steps, so no foot trails behind or teleports at completion.
    const contact=step=>step<0?0:step>=count-2?totalDistance:relaxed
      ?plants[step]*totalDistance/1.8
      :Math.min(totalDistance,(step+1.68)*length);
    const a=contact(i-2),b=contact(i),plantedAt=contact(i-1);
    const takeoff=relaxed?windowStart:.08, touch=relaxed?windowEnd:.89;
    const u=clamp((phase-takeoff)/(touch-takeoff),0,1);
    const transfer=smooth(u);
    const moving=a+(b-a)*transfer;
    const liftHeight=relaxed?Math.min((careful?.029:brisk?.052:.044)*size,(b-a)*.18,length*.25):Math.min(.087*size,(b-a)*.31,length*.43);
    const swingShape=relaxed?u+.26*u*(1-u):u;
    const lift=phase<=takeoff||phase>=touch?0:liftHeight*Math.sin(Math.PI*swingShape)**2;
    const swingFoot=foot(moving-d,lift,phase<=takeoff||phase>=touch);
    const stanceFoot=foot(plantedAt-d);
    if(relaxed&&!careful&&!brisk){
      swingFoot.roll=footRoll(i,i,u,dNominal);
      stanceFoot.roll=footRoll(i+1,i,u,dNominal);
    }
    const fade=smooth(Math.min(d,totalDistance-d)/(.65*length));
    const pulse=Math.sin(Math.PI*phase)**2;
    // A contact settles into a short down beat, then the body rises over
    // the passing foot to the up pose, rather than bouncing on touchdown.
    const rise=options.natural?Math.cos((phase-.64)*2*Math.PI)*.5+.5:pulse;
    const vertical=fade*(relaxed?Math.min((careful?.014:brisk?.026:.022)*size,length*.09)*(rise-.51):
      options.natural?Math.min(.034*size,length*.13)*(rise-.43):Math.min(.040*size,length*.15)*(pulse-.34));
    const lateral=(stance==="left"?-1:1)*fade*(relaxed?Math.min((careful?.014:.022)*size,length*.13):options.natural?Math.min(.030*size,length*.16):Math.min(.035*size,length*.18))*pulse;
    return {left:swing==="left"?swingFoot:stanceFoot,right:swing==="right"?swingFoot:stanceFoot,pelvis:{vertical,lateral},step:i,phase,...(relaxed?{relaxed:true,first:lead,stepLength,...(careful||brisk?{walkStyle:options.walkStyle}:{})}:{})};
  }
  root.motionCastV2FootGait=Object.freeze({sample,travel,weight,upperBody,rollingTargets});
  if(typeof module==="object"&&module.exports)module.exports=root.motionCastV2FootGait;
})(typeof window==="object"?window:globalThis);
