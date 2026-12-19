/* Animated Blender-baked character triangles for the existing MotionCast world pass. */
(() => {
  "use strict";

  const MAX_CAST=24, MAX_FACES=4096, MAX_VERTICES=8192, MAX_CLIPS=12, MAX_CLIP_FRAMES=360;
  const MAX_FRAME_COMPONENTS=12_000_000;
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  const finite=(v,fallback)=>typeof v==="number"&&Number.isFinite(v)?v:fallback;
  const mod=(x,n)=>((x%n)+n)%n;
  const basePalette={
    mint:[.52,1,.82],amber:[1,.74,.33],ice:[.44,.8,1],plum:[.84,.62,1],
    coral:[1,.63,.56],violet:[.82,.66,1],cyan:[.44,.94,.99],red:[1,.56,.55],
    blue:[.45,.69,1],green:[.52,1,.63],gold:[1,.81,.44],white:[1,1,1]
  };
  const tints=Object.values(basePalette);
  const vec3=(a,b)=>(Array.isArray(a)&&a.length===3&&a.every(Number.isFinite)?a:b);
  const color3=(a,b)=>vec3(a,b).map(v=>clamp(v,0,1));
  const channels=(a,b)=>Array.isArray(a)?vec3(a,[b,b,b]):[finite(a,b),finite(a,b),finite(a,b)];

  function compileRig(raw,count) {
    if(!raw||!Array.isArray(raw.joints)||!raw.joints.length||raw.joints.length>64||
      !Array.isArray(raw.rest)||!Array.isArray(raw.vertexJoints)||
      raw.rest.length<count||raw.vertexJoints.length<count) return null;
    const size=raw.joints.length, parents=new Int16Array(size), heads=new Float32Array(size*3);
    const names=raw.joints.map(j=>typeof j?.name==="string"?j.name:"");
    for(let i=0;i<size;i++) {
      const j=raw.joints[i], h=vec3(j?.head,null);
      if(!h||h.some(v=>Math.abs(v)>10000)) return null;
      const parent=typeof j.parent==="string"?names.indexOf(j.parent):j.parent??-1;
      if(!Number.isInteger(parent)||parent< -1||parent>=size||parent===i) return null;
      heads.set(h,i*3);parents[i]=parent;
    }
    const flags=new Uint8Array(size),order=[];
    const visit=i=>{
      if(flags[i]===1) return false;
      if(flags[i]===2) return true;
      flags[i]=1;
      const p=parents[i];
      if(p>=0&&!visit(p)) return false;
      flags[i]=2;order.push(i);return true;
    };
    for(let i=0;i<size;i++) if(!visit(i)) return null;
    const rest=new Float32Array(count*3), bindings=new Int16Array(count);
    for(let i=0;i<count;i++) {
      const v=vec3(raw.rest[i],null), j=raw.vertexJoints[i];
      if(!v||v.some(c=>Math.abs(c)>10000)||!Number.isInteger(j)||j< -1||j>=size) return null;
      rest.set(v,i*3);bindings[i]=j;
    }
    const bootVertices=[];
    for(let i=0;i<count;i++)if(/^Foot\.[LR]$/.test(names[bindings[i]]||""))bootVertices.push(i);
    return {names,parents,heads,order,rest,bindings,bootVertices,
      matrices:new Float32Array(size*9),positions:new Float32Array(size*3),
      posed:new Float32Array(count*3)};
  }

  function poseVertices(rig,pose,indices=null) {
    const {names,parents,heads,order,rest,bindings,matrices,positions,posed}=rig;
    const temp=new Float32Array(9);
    const degrees=Math.PI/180;
    for(const j of order) {
      const a=pose?.[j]??pose?.[names[j]];
      const rx=mod(finite(a?.[0],0),360)*degrees,
        ry=mod(finite(a?.[1],0),360)*degrees, rz=mod(finite(a?.[2],0),360)*degrees;
      const sx=Math.sin(rx),cx=Math.cos(rx),sy=Math.sin(ry),cy=Math.cos(ry),
        sz=Math.sin(rz),cz=Math.cos(rz);
      // Local Euler XYZ applied as Rz * Ry * Rx to column vectors.
      temp[0]=cz*cy;temp[1]=cz*sy*sx-sz*cx;temp[2]=cz*sy*cx+sz*sx;
      temp[3]=sz*cy;temp[4]=sz*sy*sx+cz*cx;temp[5]=sz*sy*cx-cz*sx;
      temp[6]=-sy;temp[7]=cy*sx;temp[8]=cy*cx;
      const p=parents[j], m=j*9, h=j*3;
      if(p<0) {
        matrices.set(temp,m);
        positions[h]=heads[h];positions[h+1]=heads[h+1];positions[h+2]=heads[h+2];
      } else {
        const parent=p*9, previous=p*3;
        const dx=heads[h]-heads[previous],dy=heads[h+1]-heads[previous+1],
          dz=heads[h+2]-heads[previous+2];
        for(let row=0;row<3;row++) {
          const r=parent+row*3;
          const a=matrices[r],b=matrices[r+1],c=matrices[r+2];
          positions[h+row]=positions[previous+row]+a*dx+b*dy+c*dz;
          for(let col=0;col<3;col++)
            matrices[m+row*3+col]=a*temp[col]+b*temp[3+col]+c*temp[6+col];
        }
      }
    }
    for(let n=0;n<(indices?.length??bindings.length);n++) {
      const i=indices?indices[n]:n;
      const j=bindings[i],v=i*3;
      if(j<0) {
        posed[v]=rest[v];posed[v+1]=rest[v+1];posed[v+2]=rest[v+2];continue;
      }
      const m=j*9,h=j*3,x=rest[v]-heads[h],y=rest[v+1]-heads[h+1],z=rest[v+2]-heads[h+2];
      for(let k=0;k<3;k++) {
        const r=m+k*3;
        posed[v+k]=positions[h+k]+matrices[r]*x+matrices[r+1]*y+matrices[r+2]*z;
      }
    }
    return posed;
  }

  function resolveRigPose(p,shotTime,names){
        const authored=p.clip==="pose"?window.motionCastRigTimeline.axisPose(p,shotTime):
          p.clip==="dialogue"?window.motionCastRigTimeline.dialoguePose(p,shotTime):
          window.motionCastExtraMotions.sample(p.clip,p.directionClipTime??shotTime,finite(p.phase,0));
        let applied=authored;
        if(p.posture&&p.posture!=="stand"&&p.clip!=="walk"){
          applied={...authored};
          for(const [id,base] of Object.entries(p.stagingPose||{})){
            const swing=applied[id]||applied[names[id]]||[0,0,0],amount=p.clip==="pose"?1:p.posture==="desk"?.42:.72;
            applied[id]=base.map((x,i)=>x+(swing[i]||0)*amount);
          }
        }
        if(p.directionJoints&&p.clip!=="walk"){
          applied={...applied};
          for(const [name,axes] of Object.entries(p.directionJoints)){
            const j=names.indexOf(name);if(j<0)continue;
            const current=[...(applied[j]||applied[name]||[0,0,0])];
            const fold=(v,d)=>d?((v=fold(v,d.previous)),v+((((d.angle-v+180)%360+360)%360)-180)*d.mix):v;
            for(const [index,d] of Object.entries(axes))current[index]=fold(current[index],d);
            applied[j]=current;
          }
        }
    return applied;
  }
  window.motionCastResolveRigPose=resolveRigPose;

  function compile(asset) {
    if(!asset||typeof asset!=="object"||!Array.isArray(asset.faces)||!asset.faces.length||
      asset.faces.length>MAX_FACES||!asset.clips||typeof asset.clips!=="object") return null;
    const faces=new Uint32Array(asset.faces.length*3), colors=new Float32Array(faces.length);
    const tintMask=new Float32Array(asset.faces.length);
    let maxId=0;
    for(let i=0,k=0;i<asset.faces.length;i++,k+=3) {
      const f=asset.faces[i];
      if(!Array.isArray(f)||f.length!==3||
        f.some(x=>!Number.isInteger(x)||x<0||x>=MAX_VERTICES)) return null;
      faces.set(f,k);
      maxId=Math.max(maxId,f[0],f[1],f[2]);
      const rgb=color3(asset.colors?.[i],[.60,.64,.68]);
      colors.set(rgb,k);
      const max=Math.max(...rgb), min=Math.min(...rgb);
      const defaultMask=max>.16&&max<.96?clamp((max-min-.10)*6,0,1):0;
      tintMask[i]=clamp(finite(asset.tintMask?.[i],defaultMask),0,1);
    }
    const clips=Object.create(null);
    const count=maxId+1,rowSize=count*3;
    let used=0;
    for(const [name,clip] of Object.entries(asset.clips).slice(0,MAX_CLIPS)) {
      if(!clip||typeof clip!=="object"||!Array.isArray(clip.frames)||
        !clip.frames.length||clip.frames.length>MAX_CLIP_FRAMES) continue;
      const fps=finite(clip.fps,0), total=clip.frames.length*rowSize;
      if(fps<=0||fps>120||used+total>MAX_FRAME_COMPONENTS) continue;
      const data=new Float32Array(total);
      let valid=true;
      for(let i=0;i<clip.frames.length&&valid;i++) {
        const frame=clip.frames[i];
        if(!Array.isArray(frame)||frame.length<count) {valid=false; break;}
        for(let k=0;k<count;k++) {
          const p=frame[k], d=i*rowSize+k*3;
          if(!Array.isArray(p)||p.length!==3||
            !p.every(x=>typeof x==="number"&&Number.isFinite(x)&&Math.abs(x)<=10000)) {
            valid=false;break;
          }
          data[d]=p[0];data[d+1]=p[1];data[d+2]=p[2];
        }
      }
      if(!valid) continue;
      clips[name]={fps,data,count:clip.frames.length};
      used+=total;
    }
    const fallback=clips.idle||clips.walk||Object.values(clips)[0];
    const rig=compileRig(asset.rig,count);
    return (fallback||rig)?{faces,colors,tintMask,clips,fallback,rig,rowSize,scratch:new Float32Array(rowSize),palette:asset.palette,wardrobeMeshes:asset.wardrobeMeshes,castMeshes:asset.castMeshes}:null;
  }

  function tintFor(palette,variant) {
    if(variant===undefined||variant===null||variant===""||variant==="original"||variant==="default")
      return null;
    const key=String(variant).toLowerCase();
    const custom=palette?.[key];
    if(Array.isArray(custom)) return color3(custom,[1,1,1]);
    if(Object.prototype.hasOwnProperty.call(basePalette,key)) return basePalette[key];
    let h=0;
    for(let i=0;i<key.length&&i<96;i++) h=Math.imul(h,31)+key.charCodeAt(i)|0;
    return tints[(h>>>0)%tints.length];
  }

  /**
   * Creates one interleaved dynamic VBO. Draw only while the existing world
   * program and enabled point/color attributes are active, with depth enabled.
   * All cast instances are packed into one GL draw, depth-tested against set.
   */
  function createMotionCastCharacterDrawer(gl,point,color,lighting={}) {
    const buffer=gl.createBuffer();
    if(!buffer) return null;
    const hint=vec3(lighting.sun_direction,[-.5,.8,.4]);
    const mag=Math.hypot(...hint);
    const [sx,sy,sz]=mag>1e-10?hint.map(v=>v/mag):[0,1,0];
    const aColor=color3(lighting.ambient_color,[.88,.94,1]);
    const sColor=color3(lighting.sun_color,[1,.97,.91]);
    const ambient=channels(lighting.ambient,.43).map((v,i)=>v*aColor[i]);
    const key=channels(lighting.key,.70).map((v,i)=>v*sColor[i]);
    const doubleSided=!!lighting.double_sided;
    let previousAsset=null, mesh=null, capacity=0, batch=new Float32Array(0), disposed=false;

    function draw(asset,people,time=0) {
      if(disposed||!Array.isArray(people)||!people.length||!asset) return 0;
      if(previousAsset!==asset) {
        previousAsset=asset;
        mesh=compile(asset);
      }
      if(!mesh) return 0;
      const count=Math.min(MAX_CAST,people.length), required=count*mesh.faces.length*6;
      if(required>capacity) {
        capacity=2**Math.ceil(Math.log2(required));
        batch=new Float32Array(capacity);
        gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
        gl.bufferData(gl.ARRAY_BUFFER,capacity*4,gl.DYNAMIC_DRAW);
      }
      const shotTime=finite(time,0);
      const {faces,colors,tintMask,clips,fallback,rig,rowSize,scratch,palette}=mesh;
      let offset=0;
      for(let i=0;i<count;i++) {
        const p=people[i];
        if(!p||typeof p!=="object") continue;
        poseInWorld(mesh,p,shotTime);
        const custom=Array.isArray(p.tint)&&p.tint.length===3&&p.tint.every(v=>Number.isFinite(v)&&v>=0&&v<=1);
        const tint=custom?p.tint:tintFor(palette,p.variant);
        const tr=tint?.[0]??0,tg=tint?.[1]??0,tb=tint?.[2]??0;
        const colorWeight=tint ? (custom ? .84 : .42) : 0;
        for(let j=0;j<faces.length;j+=3) {
          const w=mesh.wardrobeMeshes,cgMesh=mesh.castMeshes,style=p.style,species=style?.species||"robot";
          const face=j/3,layer=w&&face>=w.first?w.layers[face-w.first]:null;
          const index=cgMesh&&face>=cgMesh.first?face-cgMesh.first:-1;
          if(index>=0&&cgMesh.layers[index]!==species)continue;
          if(cgMesh&&species!=="robot"&&cgMesh.baseHead[face])continue;
          if(layer&&layer!==p.wardrobePreset) continue;
          const category=w?.category?.[face], wardrobe=p.wardrobePreset;
          let override=wardrobe&&category ? (category==="shoe"?[.032,.034,.038]:wardrobe==="suit"?[.19,.19,.21]:category==="leg"?[.63,.56,.44]:[.12,.24,.40]) : null;
          if(cgMesh&&style){
            const channel=index>=0?cgMesh.channels[index]:null;
            if(channel&&style[channel])override=style[channel].map((v,i)=>v*colors[j+i]);
            else if(cgMesh.baseHands[face]&&species!=="robot"&&species!=="astronaut"&&style.skin)override=style.skin.map(v=>v*.88);
            else if(index<0&&!layer&&!override&&style.primary&&tintMask[face]>.25)
              override=style.primary.map((v,i)=>v*(.63+.37*colors[j+i]));
          }
          const a=faces[j]*3,b=faces[j+1]*3,c=faces[j+2]*3;
          const ux=scratch[b]-scratch[a],uy=scratch[b+1]-scratch[a+1],uz=scratch[b+2]-scratch[a+2];
          const vx=scratch[c]-scratch[a],vy=scratch[c+1]-scratch[a+1],vz=scratch[c+2]-scratch[a+2];
          const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
          const length2=nx*nx+ny*ny+nz*nz;
          const cos=length2>1e-16?(nx*sx+ny*sy+nz*sz)/Math.sqrt(length2):sy;
          const lambert=doubleSided?Math.abs(cos):Math.max(0,cos);
          const cr=override?.[0]??colors[j],cg=override?.[1]??colors[j+1],cb=override?.[2]??colors[j+2];
          const mix=override?0:colorWeight*tintMask[j/3], value=.48+.52*Math.max(cr,cg,cb);
          const r=clamp((cr+(tr*value-cr)*mix)*(ambient[0]+lambert*key[0]),0,1);
          const g=clamp((cg+(tg*value-cg)*mix)*(ambient[1]+lambert*key[1]),0,1);
          const bL=clamp((cb+(tb*value-cb)*mix)*(ambient[2]+lambert*key[2]),0,1);
          for(let k=0;k<3;k++) {
            const v=faces[j+k]*3;
            batch[offset++]=scratch[v];batch[offset++]=scratch[v+1];batch[offset++]=scratch[v+2];
            batch[offset++]=r;batch[offset++]=g;batch[offset++]=bL;
          }
        }
      }
      if(!offset) return 0;
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER,0,batch.subarray(0,offset));
      gl.vertexAttribPointer(point,3,gl.FLOAT,false,24,0);
      gl.vertexAttribPointer(color,3,gl.FLOAT,false,24,12);
      gl.drawArrays(gl.TRIANGLES,0,offset/6);
      return offset/18;
    }
    return {draw, dispose() {
      if(disposed) return;
      disposed=true;
      previousAsset=null;mesh=null;batch=new Float32Array(0);
      gl.deleteBuffer(buffer);
    }};
  }
  function poseInWorld(mesh,p,shotTime){
    const {clips,fallback,rig,rowSize,scratch}=mesh;
    // Scale in scene meters. The character's local origin is its foot anchor.
    const x=clamp(finite(p.x,0),-1e6,1e6), y=clamp(finite(p.y,0),-1e6,1e6);
    const z=clamp(finite(p.z,0),-1e6,1e6), scale=clamp(finite(p.scale,1),.01,100);
    const angle=mod(finite(p.yaw,0),360)*Math.PI/180;
    const co=Math.cos(angle)*scale, si=Math.sin(angle)*scale;
    const clip=typeof p.clip==="string"&&clips[p.clip]||fallback;
    let a=0,b=0,w=0,data;
    const applied=resolveRigPose(p,shotTime,rig?.names||[]);
    if(rig&&(applied||!clip)) {
      data=poseVertices(rig,applied||p.pose);
    } else {
      const t=mod(mod(p.directionClipTime??shotTime,clip.count/clip.fps)*clip.fps+
        mod(finite(p.phase,0),1)*clip.count,clip.count);
      const frame=Math.floor(t);
      a=frame*rowSize;b=(frame+1)%clip.count*rowSize;w=t-frame;data=clip.data;
    }
    for(let j=0;j<rowSize;j+=3) {
      const px=data[a+j]+(data[b+j]-data[a+j])*w,
            py=data[a+j+1]+(data[b+j+1]-data[a+j+1])*w,
            pz=data[a+j+2]+(data[b+j+2]-data[a+j+2])*w;
      scratch[j]=x+px*co+pz*si;
      scratch[j+1]=y+py*scale;
      scratch[j+2]=z-px*si+pz*co;
    }

    return scratch;
  }
  const captureMeshes=new WeakMap();
  window.motionCastV2BootBottom=(asset,p)=>{
    if(!asset||!p||p.clip!=="pose")return null;
    let mesh=captureMeshes.get(asset);
    if(!mesh){mesh=compile(asset);if(mesh)captureMeshes.set(asset,mesh);}
    const rig=mesh?.rig;
    if(!rig?.bootVertices.length)return null;
    const vertices=poseVertices(rig,p.pose,rig.bootVertices);
    let bottom=Infinity;
    for(const i of rig.bootVertices)bottom=Math.min(bottom,vertices[i*3+1]);
    return finite(p.y,0)+bottom*finite(p.scale,1);
  };
  window.motionCastActorMeshBounds=(asset,p,t)=>{
    if(!asset||!p)return null;
    let mesh=captureMeshes.get(asset);
    if(!mesh){mesh=compile(asset);if(mesh)captureMeshes.set(asset,mesh);}
    if(!mesh)return null;
    const positions=poseInWorld(mesh,p,finite(t,0)),min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    for(let j=0;j<positions.length;j+=3)for(let i=0;i<3;i++){
      const v=positions[j+i];min[i]=Math.min(min[i],v);max[i]=Math.max(max[i],v);
    }
    const sample=Array.from({length:15},(_,i)=>{
      const index=Math.min(positions.length-3,3*Math.floor((i+.5)*(positions.length/3)/15));
      return Array.from(positions.subarray(index,index+3));
    });
    return min.every(Number.isFinite)&&max.every(Number.isFinite)?{min,max,sample}:null;
  };

  window.createMotionCastCharacterDrawer=createMotionCastCharacterDrawer;
})();
