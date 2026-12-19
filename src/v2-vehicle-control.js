/* Browser-only rehearsal: arcade vehicle motion and a chase camera. No scene writes. */
(function(root){
  "use strict";
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const num=(n,d=0)=>Number.isFinite(n)?n:d;
  const dec=(rate,dt)=>-Math.expm1(-rate*dt);
  const angle=n=>((num(n)%360+540)%360)-180;
  const RAD=Math.PI/180, EDGE=.001, MAX_DT=.10, SUBSTEP=1/120;
  const rule=Object.freeze({
    drive:Object.freeze({forward:5.4,reverse:2.35,steer:100,accel:3.6,brake:6.4,fov:57}),
    fly:Object.freeze({forward:7.2,reverse:2.8,steer:97,accel:2.8,brake:4.5,fov:62})
  });
  const cachedBounds=new WeakSet();
  function pair(a,b,p,span){
    a=clamp(num(a,p-span),-10000,10000); b=clamp(num(b,p+span),-10000,10000);
    if(a>=b)return [p-span,p+span];
    return [a,b];
  }
  function box(o){
    const p=[o?.x0,o?.x1,o?.y0,o?.y1,o?.z0,o?.z1];
    if(!p.every(n=>Number.isFinite(n)&&Math.abs(n)<=11000)||!(p[0]<p[1]&&p[2]<p[3]&&p[4]<p[5]))return null;
    return Object.freeze({x0:p[0],x1:p[1],y0:p[2],y1:p[3],z0:p[4],z1:p[5]});
  }
  function validBounds(o,p){
    if(o&&typeof o==="object"&&cachedBounds.has(o))return o;
    const span=p.mode==="fly"?18:10;
    const [x0,x1]=pair(o?.x0,o?.x1,p.x,span),[z0,z1]=pair(o?.z0,o?.z1,p.z,span);
    const floorY=clamp(num(o?.floorY),-1000,1000);
    const ceilingY=clamp(num(o?.ceilingY,floorY+18),floorY,Math.min(1200,floorY+200));
    const radius=clamp(num(o?.radius,p.mode==="fly"?.8:.72),.07,8);
    const vehicleHeight=clamp(num(o?.vehicleHeight,p.mode==="fly"?1.15:1.05),.08,12);
    const modelWidth=num(o?.modelWidth), modelLength=num(o?.modelLength);
    const modelSize=modelWidth>0&&modelLength>0?[clamp(modelWidth,.05,16),clamp(modelLength,.05,16)]:null;
    const boxes=Object.freeze((Array.isArray(o?.boxes)?o.boxes:[]).slice(0,300).map(box).filter(Boolean));
    const out=Object.freeze({x0,x1,z0,z1,floorY,ceilingY,radius,vehicleHeight,modelSize,boxes});
    cachedBounds.add(out);
    return out;
  }
  function across(n,lo,hi,r){
    const safety=Math.min(r,(hi-lo)/2);
    return clamp(n,lo+safety,hi-safety);
  }
  function footprint(b,yaw){
    if(!b.modelSize)return null;
    const a=angle(yaw)*RAD,c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a)),[w,d]=b.modelSize;
    return [(w*c+d*s)/2,(w*s+d*c)/2];
  }
  function gapXZ(o,x,z,b,shape){
    if(!shape)return clearXZ(o,x,z)-b.radius;
    const [w,d]=shape;
    return Math.max(o.x0-x-w,x-w-o.x1,o.z0-z-d,z-d-o.z1);
  }
  function canRotate(b,x,y,z,oldShape,shape){
    if(!shape||!oldShape)return true;
    if(x-shape[0]<b.x0-EDGE||x+shape[0]>b.x1+EDGE||z-shape[1]<b.z0-EDGE||z+shape[1]>b.z1+EDGE)return false;
    return b.boxes.every(o=>penetrationY(o,y,b.vehicleHeight)<=EDGE||
      gapXZ(o,x,z,b,shape)>=Math.min(-EDGE,gapXZ(o,x,z,b,oldShape)-1e-7));
  }
  function create(placement={},bounds){
    const mode=placement.mode;
    if(mode!=="drive"&&mode!=="fly")throw Error("Choose Drive or Fly for this model.");
    const x=clamp(num(placement.x),-9900,9900), z=clamp(num(placement.z),-9900,9900);
    const b=validBounds(bounds,{mode,x,z});
    const upper=Math.max(b.floorY,b.ceilingY-b.vehicleHeight);
    const yaw=angle(placement.yaw),shape=footprint(b,yaw);
    return {mode,yaw,headingOffset:angle(placement.headingOffset),
      x:across(x,b.x0,b.x1,shape?.[0]??b.radius),y:mode==="drive"?b.floorY:clamp(num(placement.y,b.floorY),b.floorY,upper),
      z:across(z,b.z0,b.z1,shape?.[1]??b.radius),speed:0,vy:0,distance:0,bounds:b};
  }
  function clearXZ(o,x,z){
    if(x>=o.x0&&x<=o.x1&&z>=o.z0&&z<=o.z1)return -Math.min(x-o.x0,o.x1-x,z-o.z0,o.z1-z);
    return Math.hypot(x-clamp(x,o.x0,o.x1),z-clamp(z,o.z0,o.z1));
  }
  const penetrationY=(o,y,height)=>Math.min(y+height-o.y0,o.y1-y);
  function horizontal(b,x,z,oldX,oldZ,y,shape){
    return b.boxes.every(o=>{
      if(penetrationY(o,y,b.vehicleHeight)<=EDGE)return true;
      const next=gapXZ(o,x,z,b,shape);
      if(next>=-EDGE)return true;
      // A model starting partly in scenery may retreat, but cannot tunnel deeper.
      return next>gapXZ(o,oldX,oldZ,b,shape)+1e-7;
    });
  }
  function vertical(b,x,z,y,oldY,shape){
    return b.boxes.every(o=>{
      if(gapXZ(o,x,z,b,shape)>=-EDGE)return true;
      const next=penetrationY(o,y,b.vehicleHeight);
      return next<=EDGE||next<penetrationY(o,oldY,b.vehicleHeight)-1e-7;
    });
  }
  const heading=(yaw,offset=0)=>{
    const a=angle(num(yaw)+num(offset))*RAD;
    return [Math.sin(a),Math.cos(a)];
  };
  function step(s,input={},dt=0,bounds){
    if(!s||!rule[s.mode]||(s.mode!=="drive"&&s.mode!=="fly"))throw Error("Choose a playable vehicle first.");
    const b=validBounds(bounds??s.bounds,{mode:s.mode,x:clamp(num(s.x),-9900,9900),z:clamp(num(s.z),-9900,9900)});
    const flight=s.mode==="fly", r=rule[s.mode], target=(x,lo,hi)=>clamp(num(x),lo,hi);
    const t=target(input?.throttle,-1,1), steer=target(input?.steer,-1,1), lift=target(input?.lift,-1,1);
    let remaining=target(dt,0,MAX_DT);
    const upper=Math.max(b.floorY,b.ceilingY-b.vehicleHeight);
    let yaw=angle(s.yaw),shape=footprint(b,yaw),headingOffset=angle(s.headingOffset);
    let x=across(num(s.x),b.x0,b.x1,shape?.[0]??b.radius), y=flight?clamp(num(s.y,b.floorY),b.floorY,upper):b.floorY,
      z=across(num(s.z),b.z0,b.z1,shape?.[1]??b.radius),
      speed=target(s.speed,-r.reverse,r.forward),vy=flight?target(s.vy,-3.4,3.4):0,
      distance=target(s.distance,0,1e9);
    const pace=t*(t<0?r.reverse:r.forward);
    while(remaining>1e-8){
      const h=Math.min(SUBSTEP,remaining); remaining-=h;
      const ox=x,oy=y,oz=z;
      const brake=t===0||speed*t<0;
      speed+=(pace-speed)*dec(brake?r.brake:r.accel,h);
      if(Math.abs(speed)<.001)speed=0;
      // A car turns only when rolling. Steering sign reverses in reverse gear.
      const authority=flight?1:clamp(Math.abs(speed)/1.05,0,1)*(speed<0?-1:1);
      let delta=steer*r.steer*authority*h;
      const turned=footprint(b,yaw+delta);
      if(delta&&canRotate(b,x,y,z,shape,turned)){shape=turned;}
      else if(delta&&shape)delta=0;
      const [sx,sz]=heading(yaw+delta/2,headingOffset);
      yaw=angle(yaw+delta);
      if(flight){
        vy+=(lift*3.4-vy)*dec(lift?4.4:6,h);
        const ny=clamp(y+vy*h,b.floorY,upper);
        if(vertical(b,x,z,ny,y,shape))y=ny;
        if(Math.abs(y-oy)<Math.abs(vy*h)*.99||Math.abs(vy)<.002)vy=0;
      }
      const nx=across(x+sx*speed*h,b.x0,b.x1,shape?.[0]??b.radius);
      if(nx!==x&&horizontal(b,nx,z,x,z,y,shape))x=nx;
      const nz=across(z+sz*speed*h,b.z0,b.z1,shape?.[1]??b.radius);
      if(nz!==z&&horizontal(b,x,nz,x,z,y,shape))z=nz;
      const run=Math.hypot(x-ox,z-oz);
      if(Math.abs(speed)>.01&&run<Math.abs(speed*h)*.06)speed=0;
      distance=Math.min(1e9,distance+Math.hypot(run,y-oy));
    }
    return {mode:s.mode,yaw,headingOffset,x,y,z,speed,vy,distance,bounds:b};
  }
  const point=v=>Array.isArray(v)&&v.length===3&&v.every(n=>Number.isFinite(n)&&Math.abs(n)<1e5);
  function clipToRoom(origin,eye,b){
    const delta=eye.map((n,i)=>n-origin[i]);
    let limit=1;
    const floor=b.floorY+.12;
    if(delta[1]<0&&eye[1]<floor)limit=clamp((floor-origin[1])/delta[1],0,1);
    const reach=Math.hypot(...delta);
    for(const o of b.boxes){
      const lo=[o.x0-.10,o.y0-.10,o.z0-.10],hi=[o.x1+.10,o.y1+.10,o.z1+.10];
      // The actual vehicle or a prop intersecting its aim should not invalidate the chase view.
      if(origin.every((v,k)=>v>lo[k]&&v<hi[k]))continue;
      let near=0,far=limit;
      for(let k=0;k<3;k++){
        if(Math.abs(delta[k])<1e-8){
          if(origin[k]<lo[k]||origin[k]>hi[k])far=-1;
        }else{
          const a=(lo[k]-origin[k])/delta[k],c=(hi[k]-origin[k])/delta[k];
          near=Math.max(near,Math.min(a,c));far=Math.min(far,Math.max(a,c));
        }
      }
      if(near<=far)limit=Math.min(limit,Math.max(0,near-.13/Math.max(.1,reach)));
    }
    return eye.map((v,i)=>origin[i]+delta[i]*limit);
  }
  function camera(s,previous,dt=1/60,options={}){
    if(!s||(s.mode!=="drive"&&s.mode!=="fly"))throw Error("Choose a playable vehicle first.");
    const n=(v,d,l,h)=>clamp(num(v,d),l,h), flight=s.mode==="fly", r=rule[s.mode];
    const x=n(s.x,0,-1e4,1e4), z=n(s.z,0,-1e4,1e4), b=validBounds(s.bounds,{mode:s.mode,x,z});
    const y=n(s.y,b.floorY,b.floorY,b.ceilingY), [sx,sz]=heading(s.yaw,s.headingOffset);
    const distance=n(options?.distance,(flight?4.8:3.75)+b.radius*1.75,1.6,30);
    const height=n(options?.height,(flight?2.55:1.7)+b.vehicleHeight*.50,.65,25);
    const ahead=n(options?.lookAhead,Math.min(2.9,b.radius*.55+.7),0,7);
    const focus=[x,y+b.vehicleHeight*.56,z], goal=[x+sx*ahead,focus[1],z+sz*ahead];
    const goalEye=[x-sx*distance,y+height,z-sz*distance];
    const alpha=dec(9,n(dt,0,0,MAX_DT)), beta=dec(14,n(dt,0,0,MAX_DT));
    let target=point(previous?.target)?goal.map((n,i)=>previous.target[i]+(n-previous.target[i])*beta):goal;
    const eye=point(previous?.eye)?goalEye.map((n,i)=>previous.eye[i]+(n-previous.eye[i])*alpha):goalEye;
    const safeEye=clipToRoom(focus,eye,b);
    // Safeguard the view basis at very tight walls and on abrupt heading changes.
    if(Math.hypot(...safeEye.map((n,i)=>n-target[i]))<.12){target=[x+sx*.36,focus[1],z+sz*.36];}
    return {eye:safeEye,target,fov:n(options?.fov,r.fov,28,86)};
  }
  const api=Object.freeze({create,step,camera,heading});
  root.motionCastV2VehicleControl=api;
  if(typeof module==="object"&&module.exports)module.exports=api;
})(typeof window==="object"?window:globalThis);
