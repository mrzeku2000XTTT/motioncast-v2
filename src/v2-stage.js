/* Deterministic stage sampling for V2. Does not read or mutate V1 project state. */
(function (root) {
  "use strict";
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
  const smooth = (t) => (t = clamp(t), t * t * (3 - 2 * t));
  const progress = (frame, start, end) => clamp((frame - start) / Math.max(1, end - start));
  const lerp = (a,b,t) => a + (b-a)*t;
  // Valid subframes extend up to (but never include) the exclusive scene end.
  // The integer preview and out-of-range scrubbing retain their old endpoints.
  const sampleFrame=(frame,frames)=>frame>=frames ? frames-1 : Math.max(0,frame);
  const diag = Math.PI / 180;
  const Actor = {
    relay: {variant:"mint", tint:[.36,.96,.70], x:-1.06, z:0.20, yaw:92},
    copper: {variant:"amber", tint:[1,.43,.095], x:1.06, z:0.12, yaw:-88}
  };
  const response = {
    lean:     [[2, 12, 0, 0], [3, -9, 1, 0], [4, 4, 0, 0]],
    recoil:   [[2, -11, 0, 2], [3, 8, 0, 0], [4, -6, 0, -3]],
    reach:    [[2, 5, 0, -3], [5,-59,-14,-13], [6,-28,0,-5], [7,12,0,-8]],
    withdraw: [[2, -7, 0, 3], [5,-16,12,10], [6,-59,0,-13], [7,18,0,0]],
    down:     [[3, 16, 0, 0], [4, 12, -4, 2]],
    away:     [[2, 1, 13, -3], [3, 4, 25, 0], [4, 1, 10, -2]],
    palm:     [[5,-31,-12,-21], [6,-54,0,-7], [7,11,30,-10]],
    nod:      [[3,15,0,0], [4,11,0,1]],
    wave:     [[5,-46,-12,-24], [6,-77,0,-13], [7,13,0,-25]]
  };
  function envelope(f, start, end) {
    const n=end-start;
    if(n<=0||f<start||f>=end) return 0;
    return smooth((f-start)/Math.max(1,Math.min(10,n*.28))) *
           smooth((end-f)/Math.max(1,Math.min(13,n*.38)));
  }
  function actorsAt(plan, frame) {
    const end = plan.frames;
    const f = sampleFrame(frame,end);
    return plan.actors.map(({id, name}, index) => {
      const relay=id==="relay", saved=Actor[id] ?? Actor[index ? "copper" : "relay"];
      const local=f / (plan.fps||24), phase=relay ? .2 : 1.8, pose={};
      const add=(i, a, b, c, w=1) => {
        const p=pose[i]??=[0,0,0]; p[0]+=a*w; p[1]+=b*w; p[2]+=c*w;
      };
      const facing=relay ? 1 : -1;
      let yaw=saved.yaw-facing*(1-smooth(progress(f, 0, 15)))*27;
      let x=plan.actors.length<2 ? 0 : saved.x, y=0, z=saved.z, autoLookDown=0;
      add(2, .65*Math.sin(local*1.4+phase), 0, .6*Math.sin(local*.91+phase));
      add(4, .75*Math.sin(local*1.2+phase), 0, .8*Math.cos(local*.74+phase));
      const line=plan.dialogue.find(d=>d.start<=f&&f<d.end);
      if(line) {
        const t=f-line.start, lead=envelope(f,line.start,line.end);
        const some=relay?(line.start%11)*.31:1.7+(line.start%13)*.24;
        if(line.speaker===id) {
          const pulse=clamp(.27+.33*Math.sin(t*.19+some)+.32*Math.sin(t*.095+1), 0, .92);
          const anger=/panic|anger|disbelief/i.test(line.delivery);
          const restrained=/quiet|whisper|shame|fragile|nervous/i.test(line.delivery);
          add(2, anger ? 6 : -2, (relay? 2 : -3)*pulse, relay ? -2 : 2, lead);
          add(3, -3+5*pulse, 2*Math.sin(t*.13+phase), 2*pulse, lead);
          if(!restrained) {
            add(relay?5:8,-10-pulse*(anger?25:12),0,relay?-9:9,lead);
            add(relay?6:9,-16-pulse*11,0,0,lead);
          }
        } else {
          const listening=envelope(f,line.start+(relay?11:8),line.end);
          add(3, relay?2:-2, relay?4:-3, relay?-1:3, listening);
          add(2, relay?-1:2, 0, relay?0:1.5, listening);
        }
      }
      for(const cue of plan.performance||[]) {
        if(cue.actor!==id||!response[cue.action]) continue;
        const t=f-cue.start;
        let e=envelope(f,cue.start,cue.end);
        if(cue.autoListener&&cue.action==="down")autoLookDown+=e;
        if(cue.action==="nod") e*= .55+.45*Math.sin(t*.37);
        if(cue.action==="away"&&cue.end>=end-3) {
          const turn=smooth(progress(f,cue.start,Math.min(cue.end-1,cue.start+28)));
          yaw -= facing*108*turn;
          z-=.12*turn;
          e=turn;
        }
        for(const [joint,a,b,c] of response[cue.action]) add(joint, a,b,
          cue.action==="wave"&&joint===7 ? c+23*Math.sin(t*.43) : c,e);
        if(cue.action==="lean") x+=facing*.09*e;
        if(cue.action==="recoil") x-=facing*.07*e;
      }
      return {id,name,variant:saved.variant,tint:[...saved.tint],clip:"pose",x,y,z,yaw,scale:1,pose,...(autoLookDown?{autoLookDown}:{})};
    });
  }
  function cameraAt(plan, frame) {
    const f=sampleFrame(frame,plan.frames);
    const index=Math.max(0,plan.shots.findIndex(s=>s.start<=f&&f<s.end));
    const shot=plan.shots[index], prior=plan.shots[index-1];
    // Each shot is a half-open range. Interpolation never crosses a cut.
    const u=progress(f,shot.start,shot.end-1);
    const p=smooth(u), side=shot.target==="copper"?1:-1;
    const focal=clamp(Number(shot.fov)||41,20,70);
    const a=plan.actors.length===1?0:side;
    const v=plan.aspect<1?1.32:plan.aspect<1.45?1.12:1;
    const focalScale=Math.tan(41*diag/2)/Math.tan(focal*diag/2);
    let x,y,z,tx,ty,tz=0;
    if(shot.kind==="ots"&&a) {
      x=-side*2.06; y=1.65; z=.99-(side<0?.065:0)-(v-1)*.37; tx=side*.94;ty=1.47;tz=.14;
    } else if(shot.kind==="close") {
      tx=a*1.06;ty=1.51;tz=.15;
      const distance=prior?.kind==="close"&&prior.target===shot.target ? .85 : 1;
      x=a*(1.06-.96*focalScale*distance);y=1.54;z=tz+1.63*v*focalScale*distance;
    } else if(shot.kind==="medium"||(shot.kind==="ots"&&!a)) {
      tx=a*.98;ty=1.23;tz=.12;
      x=a*(1.06-1.44*focalScale);y=1.48;z=tz+2.65*v*focalScale;
    } else {
      const intro=shot.start===0;
      tx=0;ty=intro?1.06:1.04;tz=intro?-.82:-.10;
      x=(intro?1.12:-.97)*v;y=intro?2.26:1.78;
      z=(intro?5.6:4.65)*v*(shot.kind==="two"?.88:1);
    }
    if(shot.motion==="slide"||shot.motion==="slide-left"||shot.motion==="slide-right") {
      const shift=(p-.5)*(shot.kind==="ots"?.17:.55)*(shot.motion==="slide-left"?-1:1);
      x+=shift;
    } else if(shot.motion==="orbit") {
      const angle=(p-.50)*.24,c=Math.cos(angle),s=Math.sin(angle),hx=x-tx,hz=z-tz;
      x=tx+hx*c+hz*s;z=tz-hx*s+hz*c;
    } else if(shot.motion!=="hold") {
      const amount=shot.kind==="ots" ? (shot.motion==="pull"?lerp(.965,1.035,p):lerp(1.035,.965,p)) : shot.motion==="pull"?lerp(.92,1.12,p):lerp(1.08,.92,p);
      x=tx+(x-tx)*amount;z=tz+(z-tz)*amount;y=ty+(y-ty)*amount;
    }
    if(shot.track) {
      const trackId=typeof shot.track==="string" ? shot.track : shot.trackActor || shot.target;
      const sample=(at) => {
        const actors=actorsAt(plan,at);
        const selected=actors.find(actor=>actor.id===trackId);
        if(selected) return [selected.x, selected.z];
        return actors.reduce((pair,actor)=>[pair[0]+actor.x/actors.length,pair[1]+actor.z/actors.length],[0,0]);
      };
      const start=sample(shot.start), now=sample(f), dx=now[0]-start[0], dz=now[1]-start[1];
      x+=dx; z+=dz; tx+=dx; tz+=dz;
    }
    return {eye:[x,y,z], target:[tx,ty,tz], fov:focal};
  }
  const graphite=[.105,.122,.145], gunmetal=[.21,.23,.26],
    floor=[.13,.15,.17], teal=[.17,.58,.56], amber=[.94,.49,.16],
    dark=[.058,.072,.087], slate=[.26,.30,.33], nickel=[.42,.45,.47];
  function laboratory() {
    const objects=[];
    const add=(o)=>objects.push(o);
    const box=(name,center,size,color,yaw=0)=>add({type:"box",name,center,size,color,yaw});
    const plane=(name,center,size,color)=>add({type:"plane",name,center,size,color});
    const cylinder=(name,center,radius,height,color,segments=32)=>add({type:"cylinder",name,center,radius,height,color,segments});
    const ring=(name,center,radius,inner,color,yaw=0)=>add({type:"ring",name,center,radius,inner,color,yaw,segments:40});
    plane("Basalt subfloor",[0,-.045,0],[26,24],dark);
    cylinder("Circular buried foundation",[0,-.16,-.8],8,.3,graphite);
    cylinder("Central performance stage",[0,-.035,0],3.48,.07,floor,48);
    cylinder("Recessed ring approach",[0,-.045,0],3.62,.04,slate,48);
    cylinder("Capsule pedestal",[0,.11,-3.4],.86,.25,gunmetal);
    cylinder("Capsule base gasket",[0,.25,-3.4],.69,.08,teal);
    cylinder("Empty capsule backing",[0,1.18,-3.76],.52,1.81,[.105,.23,.26]);
    cylinder("Capsule roof",[0,2.21,-3.4],.71,.13,gunmetal);
    cylinder("Capsule roof marker",[0,2.29,-3.4],.57,.045,teal);
    for(const s of [-1,1]) {
      box("Capsule polycarbonate frame",[s*.61,1.23,-3.23],[.065,1.88,.07],nickel);
      box("Capsule indicator",[s*.64,1.28,-3.22],[.026,1.06,.026],teal);
      box("Capsule overhead conduit",[s*.72,2.42,-3.65],[.15,.08,1.23],gunmetal);
      box("Operator console body",[s*2.67,.58,-2.12],[1.53,1.19,.64],graphite,s*14);
      box("Operator console surface",[s*2.67,1.18,-2.08],[1.62,.12,.71],slate,s*14);
      box("Console display bezel",[s*2.62,1.5,-2.39],[1.16,.53,.10],dark,s*14);
      box("Console display",[s*2.6,1.5,-2.32],[1.06,.42,.035],[.14,.44,.45],s*14);
      box("Console indicator bar",[s*2.68,1.25,-1.93],[.88,.027,.046],amber,s*14);
      box("Photograph frame",[s*1.94,1.37,-2.05],[.19,.25,.06],[.49,.35,.23],s*14);
      box("Faded photograph of two figures",[s*1.94,1.38,-2.01],[.154,.21,.012],[.73,.65,.50],s*14);
      box("Photograph dark silhouette",[s*1.97,1.35,-1.999],[.043,.105,.012],gunmetal,s*14);
      box("Photograph warm silhouette",[s*1.90,1.36,-1.998],[.040,.09,.012],[.48,.32,.24],s*14);
    }
    for(let i=0;i<13;i++) {
      const a=(i-6)*12*diag, s=Math.sin(a), c=Math.cos(a), yaw=-a/diag;
      box("Radial chamber wall "+(i+1),[s*7.1,2.52,-c*7.1],[1.62,5.05,.44],graphite,yaw);
      box("Catwalk fascia "+(i+1),[s*6.62,3.09,-c*6.62],[1.49,.27,.63],gunmetal,yaw);
      if(i%2===0){
        box("Structural rib "+(i/2+1),[s*6.68,2.69,-c*6.68],[.29,5.38,.48],slate,yaw);
        box("Wall practical "+(i/2+1),[s*6.38,2.59,-c*6.38],[.064,1.28,.067],amber,yaw);
      }
      box("Ceiling baffle "+(i+1),[s*5.82,4.76,-c*5.82],[1.46,.15,1.42],gunmetal,yaw);
    }
    for(let i=0;i<47;i++) {
      const row=i<24?0:1, col=i-row*24, n=row===0?24:23;
      const a=(col-(n-1)/2)*.106, s=Math.sin(a),c=Math.cos(a),yaw=-a/diag;
      box("Memory module "+String(i+1).padStart(2,"0"),
        [s*5.95,1.04+row*.58,-c*5.95],[.47,.39,.35],i===46?amber:[.19,.32,.34],yaw);
      box("Module status lamp "+(i+1),
        [s*5.758,1.15+row*.58,-c*5.758],[.26,.056,.014],i===46?amber:teal,yaw);
    }
    for(let i=0;i<12;i++) {
      const a=(i-5.5)*.17, s=Math.sin(a),c=Math.cos(a);
      box("Recessed deck guide "+(i+1),[s*3.71,-.002,-c*3.71],[.15,.018,.36],teal,-a/diag);
    }
    ring("Capsule service halo",[0,3.06,-4.33],.66,.60,teal);
    box("Overhead beam",[0,4.38,-1.38],[9.4,.22,.53],gunmetal);
    box("World-space ceiling emitter",[0,4.245,-1.38],[4.3,.04,.24],[.72,.86,.89]);
    return {title:"Underground Memory Restoration Laboratory",objects,lighting:{
      sun_direction:[-.39,.83,.43],sun_color:[1,.994,.98],ambient_color:[.94,.96,1],
      ambient:.55,key:.73,double_sided:true,sky_top:[.044,.061,.078],sky_bottom:[.09,.12,.14],
      fog_color:[.10,.144,.173],fog_near:6.5,fog_far:15,fog_strength:.58
    }};
  }
  function worldFor(plan) {
    const factory=root.motionCastV2WorldParts?.[plan.world];
    if(typeof factory==="function") return factory(plan);
    if (plan.world==="broadcast" && root.motionCastV2Broadcast) return root.motionCastV2Broadcast.worldFor(plan);
    if (plan.world==="lab") return laboratory();
    if (plan.world==="loft" && root.motionCastV2Locations?.["film-loft"]?.scene) {
      const loft=clone(root.motionCastV2Locations["film-loft"].scene);
      return root.motionCastV2Furniture?.refineLoft(loft)??loft;
    }
    if ((plan.world==="castle"||plan.world==="transit") && root.motionCastWorldGenerator) {
      const theme=plan.world==="castle"?"castle":"terminal";
      return root.motionCastWorldGenerator.generate({theme,seed:"motioncast-v2-stage-r1"}).scene;
    }
    return clone(root.motionCastV2Base || laboratory());
  }
  root.motionCastV2Stage=Object.freeze({cameraAt,actorsAt,worldFor});
  if(typeof module==="object"&&module.exports)module.exports=root.motionCastV2Stage;
})(typeof window==="object"?window:globalThis);
