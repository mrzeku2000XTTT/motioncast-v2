/* Independent MotionCast geometry and WebGL renderer. No imports or network. */
(() => {
  "use strict";

  const plus = (a,b) => a.map((v,i) => v+b[i]);
  const minus = (a,b) => a.map((v,i) => v-b[i]);
  const cross = (a,b) => [
    a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]
  ];
  const dot = (a,b) => a.reduce((s,v,i) => s+v*b[i],0);
  const unit = (a,fallback) => {
    const n = Math.hypot(...a);
    return n > 1e-10 ? a.map(v => v/n) : fallback;
  };
  const clamp = (v,min,max) => Math.max(min,Math.min(max,v));
  function scalar(v, label) {
    if (!Number.isFinite(v) || Math.abs(v)>1e9) throw new Error(label+" must be a finite number in range.");
    return v;
  }
  function vec(v,n,label) {
    if (!Array.isArray(v) || v.length!==n) throw new Error(label+" needs "+n+" numbers.");
    return v.map(x => scalar(x,label));
  }
  function rgb(v,label) {
    const a = vec(v,3,label);
    if (a.some(c=>c<0||c>1)) throw new Error(label+" values must be from zero to one.");
    return a;
  }
  function positivePair(v,n,label) {
    const a = vec(v,n,label);
    if (a.some(c=>c<=0)) throw new Error(label+" must be positive.");
    return a;
  }
  function shaderProgram(gl, vertexCode, fragmentCode) {
    const compile = (kind, code) => {
      const shader = gl.createShader(kind);
      if (!shader) throw new Error("Could not allocate a WebGL shader.");
      gl.shaderSource(shader,code);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(shader);
        gl.deleteShader(shader);
        throw new Error("Could not compile WebGL shader: "+log);
      }
      return shader;
    };
    const vertex=compile(gl.VERTEX_SHADER,vertexCode);
    let fragment, program;
    try {
      fragment=compile(gl.FRAGMENT_SHADER,fragmentCode);
      program=gl.createProgram();
      if (!program) throw new Error("Could not allocate a WebGL program.");
      gl.attachShader(program,vertex);
      gl.attachShader(program,fragment);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program,gl.LINK_STATUS))
        throw new Error("Could not link a WebGL program: "+gl.getProgramInfoLog(program));
      return program;
    } catch(err) {
      if(program) gl.deleteProgram(program);
      throw err;
    } finally {
      gl.deleteShader(vertex);
      if(fragment) gl.deleteShader(fragment);
    }
  }

  const materialIds=Object.freeze({none:0,wood:1,fabric:2,concrete:3,leather:4,plaster:5});
  function materialFor(o) {
    if(o.type==="local-mesh"||o.type==="shelf-mesh")return 0;
    if(typeof o.surfaceTexture==="string"&&Object.hasOwn(materialIds,o.surfaceTexture))
      return materialIds[o.surfaceTexture];
    const name=typeof o.name==="string"?o.name.toLowerCase():"";
    if(/\b(oak|walnut|wood(?:en)?|timber|bark|plank(?:ing)?|skirting)\b|forest trunk|coffee table top/.test(name))return 1;
    if(/\b(?:leather|cognac sofa)\b|^sofa (?:seat|back) cushion [0-9]+$/.test(name))return 4;
    if(/\b(fabric|rug|carpet|linen|wool|cushion|pillow|upholster(?:y|ed)|woven|curtain|canvas)\b/.test(name))return 2;
    if(/\b(?:plaster|stucco|drywall|gypsum)\b/.test(name))return 5;
    if(o.type==="crag"||/\b(concrete|cement|asphalt|masonry|stone|rubble|granite|rocky|brick)\b/.test(name))return 3;
    return 0;
  }
  const materialUV=Object.freeze({1:[2.0,.54],2:[3.0,3.2],3:[.97,.97],4:[2.1,2.1],5:[.31,.31]});
  function finishFor(o,material) {
    if(o.type==="local-mesh"||o.type==="shelf-mesh")return 0;
    if(typeof o.surfaceTexture==="string"&&Object.hasOwn(materialIds,o.surfaceTexture))return material;
    const name=typeof o.name==="string"?o.name.toLowerCase():"";
    if(/\b(emitter|light strip|neon tube|led strip|screen glow)\b/.test(name))return 8;
    if(/\b(metal|chrome|brass|steel|aluminium|aluminum|copper|iron|titanium|gunmetal)\b/.test(name))return 7;
    return material||6;
  }
  // Photo weave and pores are finer than the authored fallback. Repeat them
  // less densely so mipmapping doesn't erase the detail at normal framing.
  const photographicUV=Object.freeze({2:[.71,.71],4:[.74,.74]});
  function surfaceSeed(name) {
    let key=7;
    for(const ch of (typeof name==="string"?name:"").slice(0,120))key=(Math.imul(key,31)+ch.charCodeAt(0))|0;
    return [(key&255)/255,((key>>>8)&255)/255];
  }
  function surfaceCoords(o,a,b,c,material,seed,contrast,scale,imageMapped) {
    const n=cross(minus(b,a),minus(c,a)).map(Math.abs);
    const floor=n[1]>=n[0]&&n[1]>=n[2], side=n[0]>=n[2];
    const plane=floor?[0,2]:side?[2,1]:[0,1];
    if(material===1&&floor&&Array.isArray(o.size)&&o.size[0]>(o.size.length===2?o.size[1]:o.size[2]))
      plane.reverse();
    const [sx,sy]=(imageMapped&&photographicUV[material])||materialUV[material], [du,dv]=seed;
    return p=>[p[plane[0]]*sx*scale+du,p[plane[1]]*sy*scale+dv,material,contrast];
  }
  // The scene/selection still owns the same box and full dimensions.
  // Only the visual surface is chamfered, within the original six planes.
  function chamferBox(half,radius,tri,quad) {
    const inner=half.map(n=>n-radius);
    const side=(normal,sign,axisA,signA,axisB,signB)=>{
      const p=[0,0,0];
      p[normal]=sign*half[normal];
      p[axisA]=signA*inner[axisA];
      p[axisB]=signB*inner[axisB];
      return p;
    };
    const face=points=>{
      // All points are planar. Confirm consistent outward winding so the edge
      // bands get their own light response rather than an inverted dark seam.
      const n=cross(minus(points[1],points[0]),minus(points[2],points[0]));
      const oriented=dot(n,points[0])<0?[points[0],...points.slice(1).reverse()]:points;
      if(oriented.length===3)tri(...oriented); else quad(...oriented);
    };
    for(let axis=0;axis<3;axis++){
      const a=(axis+1)%3,b=(axis+2)%3;
      for(const sign of [-1,1])
        face([side(axis,sign,a,-1,b,-1),side(axis,sign,a,1,b,-1),
              side(axis,sign,a,1,b,1),side(axis,sign,a,-1,b,1)]);
    }
    for(let a=0;a<3;a++){
      const b=(a+1)%3,c=(a+2)%3;
      for(const first of [-1,1])for(const second of [-1,1])
        face([side(a,first,b,second,c,-1),side(b,second,a,first,c,-1),
              side(b,second,a,first,c,1),side(a,first,b,second,c,1)]);
    }
    for(const x of [-1,1])for(const y of [-1,1])for(const z of [-1,1])
      face([side(0,x,1,y,2,z),side(1,y,0,x,2,z),side(2,z,0,x,1,y)]);
  }
  function compile(doc,textured=false,imageMapped=null,rich=false) {
    const l=doc.lighting || {};
    const sun=unit(vec(l.sun_direction??[-.5,.8,.4],3,"Sun direction"),[0,1,0]);
    const sunColor=rgb(l.sun_color??[1,.97,.91],"Sun color");
    const ambColor=rgb(l.ambient_color??[.88,.94,1],"Ambient color");
    const channel=(v,d,label)=>Array.isArray(v)?vec(v,3,label):[0,1,2].map(()=>scalar(v??d,label));
    const ambient=channel(l.ambient,.43,"Ambient");
    const key=channel(l.key,.70,"Key light");
    const objects=doc.objects??[];
    if(!Array.isArray(objects)||objects.length>200) throw new Error("Use up to 200 scene objects.");
    const out=[];
    for (const [index,o] of objects.entries()) {
      const label="Object "+(index+1);
      if(!o || typeof o!=="object" || Array.isArray(o)) throw new Error(label+" is invalid.");
      const center=vec(o.center??[0,0,0],3,label+" center");
      const color=rgb(o.color??[.5,.5,.5],label+" color");
      const material=textured?materialFor(o):0;
      const finish=rich?finishFor(o,material):0;
      const surfaceShift=material?surfaceSeed(o.name):null;
      const surfaceScale=Number.isFinite(o.surfaceScale)?clamp(o.surfaceScale,.33,3):1;
      // A contrast control for sampled albedo detail; not a roughness/specular map.
      const hasImage=!!imageMapped?.[material];
      const detailContrast=(Number.isFinite(o.surfaceContrast)?clamp(o.surfaceContrast,0,2):1)*
        (hasImage?material===2||material===4?1.75:1.30:1);
      const yaw=scalar(o.yaw??0,label+" yaw")*Math.PI/180, c=Math.cos(yaw), s=Math.sin(yaw);
      const world=([x,y,z]) => plus(center,[x*c+z*s,y,-x*s+z*c]);
      const tri=(a,b,c) => {
        const aa=world(a), bb=world(b), cc=world(c);
        const normal=unit(cross(minus(bb,aa),minus(cc,aa)),[0,1,0]);
        const nd=dot(normal,sun);
        const diffuse=l.double_sided?Math.abs(nd):Math.max(0,nd);
        const shade=color.map((v,i)=>clamp(v*(ambient[i]*ambColor[i]+diffuse*key[i]*sunColor[i]),0,1));
        if(textured) {
          const uv=material?surfaceCoords(o,a,b,c,material,surfaceShift,detailContrast,surfaceScale,hasImage):()=>[0,0,0,1];
          if(rich){
            // One flat normal per face; the original baked diffuse and color stay intact.
            const response=[...normal,finish];
            out.push(...aa,...shade,...uv(a),...response,...bb,...shade,...uv(b),...response,...cc,...shade,...uv(c),...response);
          }else out.push(...aa,...shade,...uv(a),...bb,...shade,...uv(b),...cc,...shade,...uv(c));
        } else out.push(...aa,...shade,...bb,...shade,...cc,...shade);
      };
      const quad=(a,b,c,d)=>{tri(a,b,c);tri(a,c,d);};
      if(o.type==="local-mesh"||o.type==="shelf-mesh") {
        if(!Array.isArray(o.triangles)||!o.triangles.length||o.triangles.length>30000)throw Error("Local model exceeds the preview geometry budget.");
        for(const piece of o.triangles){
          const pts=piece.points,color=rgb(piece.color,label+" material");
          const scale=o.type==="shelf-mesh"?clamp(scalar(o.meshScale??1,label+" mesh scale"),.1,6):1;
          const [a,b,c]=pts.map(v=>world(vec(v,3,label+" vertex").map(n=>n*scale)));
          const normal=unit(cross(minus(b,a),minus(c,a)),[0,1,0]), nd=dot(normal,sun);
          const diffuse=l.double_sided?Math.abs(nd):Math.max(0,nd);
          const shade=color.map((v,i)=>clamp(v*(ambient[i]*ambColor[i]+diffuse*key[i]*sunColor[i]),0,1));
          if(rich){
            const neutral=[0,0,0,1,0,0,1,0];
            out.push(...a,...shade,...neutral,...b,...shade,...neutral,...c,...shade,...neutral);
          }
          else if(textured)out.push(...a,...shade,0,0,0,1,...b,...shade,0,0,0,1,...c,...shade,0,0,0,1);
          else out.push(...a,...shade,...b,...shade,...c,...shade);
        }
      } else if(o.type==="plane") {
        const [x,z]=positivePair(o.size,2,label+" size").map(v=>v/2);
        quad([-x,0,-z],[-x,0,z],[x,0,z],[x,0,-z]);
      } else if(o.type==="crag") {
        const [x,h,z]=positivePair(o.size,3,label+" size");
        if(Math.max(x,h,z)>1000)throw Error(label+" is too large.");
        const rough=Number.isFinite(o.seed)?o.seed:0;
        const sides=9,rings=[{u:0,r:1},{u:.32,r:.69},{u:.65,r:.36},{u:.88,r:.14}];
        const rows=rings.map(({u,r},row)=>Array.from({length:sides},(_,j)=>{
          const a=j*2*Math.PI/sides, wobble=1+.18*Math.sin(j*2.71+rough);
          return [x*.5*r*wobble*Math.cos(a)+x*.19*u, h*(u+.09*u*Math.sin(j+rough+row)),z*.5*r*wobble*Math.sin(a)-z*.12*u];
        }));
        for(let k=1;k<rows.length;k++)for(let j=0;j<sides;j++){
          const n=(j+1)%sides;quad(rows[k-1][j],rows[k][j],rows[k][n],rows[k-1][n]);
        }
        for(let j=0;j<sides;j++)tri(rows.at(-1)[j],[x*.20,h,-z*.14],rows.at(-1)[(j+1)%sides]);
      } else if(o.type==="box") {
        const [x,y,z]=positivePair(o.size,3,label+" size").map(v=>v/2);
        const bevel=Number.isFinite(o.bevel)?clamp(o.bevel,0,Math.min(x,y,z)*.9):0;
        if(bevel>1e-5)chamferBox([x,y,z],bevel,tri,quad);
        else {
          const b=[[-x,-y,-z],[x,-y,-z],[x,-y,z],[-x,-y,z]];
          const t=b.map(p=>[p[0],y,p[2]]);
          quad(b[0],b[1],b[2],b[3]); quad(t[3],t[2],t[1],t[0]);
          for(let i=0;i<4;i++) {const j=(i+1)%4;quad(b[i],t[i],t[j],b[j]);}
        }
      } else if (o.type==="cylinder" || o.type==="ring") {
        const n=scalar(o.segments??20,label+" segments"), r=scalar(o.radius,label+" radius");
        if(!Number.isInteger(n)||n<3||n>64||r<=0) throw new Error(label+" needs 3–64 whole segments and a positive radius.");
        const circle=Array.from({length:n},(_,i)=>[Math.cos(2*Math.PI*i/n),Math.sin(2*Math.PI*i/n)]);
        if(o.type==="cylinder") {
          const h=scalar(o.height,label+" height")/2;
          if(h<=0) throw new Error(label+" height must be positive.");
          const b=circle.map(([x,z])=>[r*x,-h,r*z]), t=circle.map(([x,z])=>[r*x,h,r*z]);
          for(let i=0;i<n;i++) {
            const j=(i+1)%n;
            quad(b[i],t[i],t[j],b[j]);tri([0,-h,0],b[i],b[j]);tri([0,h,0],t[j],t[i]);
          }
        } else {
          const inrad=scalar(o.inner,label+" inner radius");
          if(inrad<=0||inrad>=r) throw new Error(label+" inner radius must be between zero and its radius.");
          const outer=circle.map(([x,y])=>[r*x,r*y,0]), inner=circle.map(([x,y])=>[inrad*x,inrad*y,0]);
          for(let i=0;i<n;i++) {const j=(i+1)%n;quad(outer[i],outer[j],inner[j],inner[i]);}
        }
      } else {
        throw new Error(label+" type is unknown: "+String(o.type));
      }
    }
    return new Float32Array(out);
  }

  const vertexWorld=`
    uniform vec3 localOffset;
    uniform vec3 localPivot;
    uniform vec3 localRotation;
    attribute vec3 point, color;
    uniform vec3 eye, cameraRight, cameraUp, cameraForward;
    uniform vec4 perspective;
    varying mediump vec3 shade;
    varying mediump float viewDepth;
    void main(void) {
      vec3 q=point-localPivot;
      vec3 p=vec3(q.x*localRotation.x+q.z*localRotation.y,q.y,q.z*localRotation.x-q.x*localRotation.y)+localPivot+localOffset-eye;
      float d=dot(p,cameraForward);
      gl_Position=vec4(dot(p,cameraRight)*perspective.x,
                       dot(p,cameraUp)*perspective.y,
                       perspective.z*d+perspective.w,d);
      shade=color;
      viewDepth=d;
    }`;
  const fragmentWorld=`
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    uniform vec3 fogColor;
    uniform vec3 fogValues;
    varying mediump vec3 shade;
    varying mediump float viewDepth;
    void main(void) {
      float fog=clamp((viewDepth-fogValues.x)*fogValues.y,0.0,1.0);
      fog=fog*fog*(3.0-2.0*fog)*fogValues.z;
      gl_FragColor=vec4(mix(shade,fogColor,fog),1.0);
    }`;
  const vertexTextured=vertexWorld.replace("attribute vec3 point, color;","attribute vec3 point, color;\n    attribute vec4 surface;\n    varying mediump vec4 surfaceDetail;")
    .replace("shade=color;","shade=color;\n      surfaceDetail=surface;");
  const fragmentTextured=fragmentWorld.replace("uniform vec3 fogColor;","uniform vec3 fogColor;\n    uniform sampler2D surfacePatterns;\n    varying mediump vec4 surfaceDetail;")
    .replace("gl_FragColor=vec4(mix(shade,fogColor,fog),1.0);",`
      vec3 albedo=shade;
      if(surfaceDetail.z>.5){
        vec4 pattern=texture2D(surfacePatterns,surfaceDetail.xy);
        float kind=surfaceDetail.z;
        float detail=0.0;
        if(kind<1.5){
          // Directional grain changes the hue very slightly as well as the value.
          detail=(pattern.r-.5)*.34*surfaceDetail.w;
          albedo*=vec3(1.0+detail*1.08,1.0+detail,1.0+detail*.87);
        }else{
          if(kind<2.5)detail=(pattern.g-.5)*.35;
          else if(kind<3.5)detail=(pattern.b-.5)*.40;
          else if(kind<4.5)detail=(pattern.a-.5)*.30;
          // Shared mineral tile, but plaster is larger-scaled and distinctly quieter.
          else detail=(pattern.b-.5)*.11;
          albedo*=1.0+detail*surfaceDetail.w;
        }
      }
      gl_FragColor=vec4(mix(albedo,fogColor,fog),1.0);`);
  // The rich pass keeps one atlas sample per mapped pixel. At large scales,
  // material colors still read as authored; grain also modulates the shine.
  const vertexRich=vertexTextured
    .replace("attribute vec4 surface;","attribute vec4 surface;\n    attribute vec4 finish;\n    varying mediump vec4 response;\n    varying mediump vec3 fromCamera;")
    .replace("surfaceDetail=surface;","surfaceDetail=surface;\n      response=finish;\n      fromCamera=p/max(1.0,max(abs(p.x),max(abs(p.y),abs(p.z)))/8192.0);");
  const fragmentRich=fragmentWorld.replace("uniform vec3 fogColor;",`uniform vec3 fogColor;
    uniform sampler2D surfacePatterns;
    uniform vec3 finishSun, finishKey;
    varying mediump vec4 surfaceDetail, response;
    varying mediump vec3 fromCamera;`)
    .replace("gl_FragColor=vec4(mix(shade,fogColor,fog),1.0);",`
      vec3 color=shade;
      float kind=response.w;
      if(kind>.5){
        // Rescale before the dot product, including when fragment highp
        // isn't available. Vertex scaling also keeps the varying finite.
        vec3 aim=-fromCamera;
        aim/=max(.001,max(abs(aim.x),max(abs(aim.y),abs(aim.z))));
        vec3 V=aim*inversesqrt(max(.0001,dot(aim,aim)));
        vec3 N=response.xyz;
        if(dot(N,V)<0.0) N=-N;
        float facing=max(0.0,dot(N,V));
        float grazing=1.0-facing;
        float warmSky=.66+.34*N.y;
        float grain=0.0;
        float gloss=18.0, reflectance=.046;
        vec3 reflectionTint=vec3(1.0);
        if(kind<5.5){
          vec4 detail=texture2D(surfacePatterns,surfaceDetail.xy)-.5;
          if(kind<1.5){
            grain=detail.r;
            color*=vec3(1.0)+grain*surfaceDetail.w*vec3(.81,.70,.55);
            gloss=22.0; reflectance=.085;
          } else if(kind<2.5){
            grain=detail.g;
            color*=1.0+grain*surfaceDetail.w*.56;
            gloss=10.0; reflectance=.028;
            color+=vec3(.035,.041,.047)*grazing*grazing*min(vec3(1.0),shade*2.7);
          } else if(kind<3.5){
            grain=detail.b;
            color*=1.0+grain*surfaceDetail.w*.54;
            gloss=9.0; reflectance=.018;
          } else if(kind<4.5){
            grain=detail.a;
            color*=1.0+grain*surfaceDetail.w*.54;
            gloss=24.0; reflectance=.13;
            reflectionTint=vec3(1.0,.88,.73);
          } else {
            grain=detail.b;
            color*=1.0+grain*surfaceDetail.w*.25;
            gloss=8.0; reflectance=.013;
          }
        } else if(kind>7.5){
          // A visible lighting fixture is self-bright, not a fake light source.
          color+=.17*shade;
          reflectance=.0;
        } else if(kind>6.5){
          gloss=38.0; reflectance=.20;
          reflectionTint=mix(vec3(.78,.88,.97),min(vec3(1.0),shade*2.6),.55);
        }
        float keyFacing=max(0.0,dot(N,finishSun));
        vec3 halfway=V+finishSun;
        float nDotH=clamp(dot(N,halfway)*inversesqrt(max(1e-4,dot(halfway,halfway))),0.0,1.0);
        float sheen=pow(nDotH,gloss)*keyFacing*(.64+.36*facing);
        color*=.88+.16*warmSky;
        color+=reflectionTint*finishKey*reflectance*(sheen*(1.0+grain*.52)+.10*grazing*grazing*warmSky);
      }
      gl_FragColor=vec4(mix(clamp(color,0.0,1.0),fogColor,fog),1.0);`);
  // Local, mipmapped data texture: R wood, G cloth, B mineral, A leather.
  // Alpha carries pore variation only; no scene opacity is changed.
  const patternSize=128, tau=Math.PI*2;
  let patternPixels=null,lastMap=null,cachedMaps=null;
  function cell(x,y,salt) {
    let h=Math.imul(x+1,374761393)^Math.imul(y+1,668265263)^Math.imul(salt+1,1274126177);
    h=Math.imul(h^(h>>>13),1274126177);
    return ((h^(h>>>16))>>>0)/4294967295;
  }
  function ripple(x,y,nx,ny,salt){
    const px=x*nx,py=y*ny,i=Math.floor(px),j=Math.floor(py);
    const a=px-i,b=py-j,u=a*a*(3-2*a),v=b*b*(3-2*b);
    const l=cell(i%nx,j%ny,salt),r=cell((i+1)%nx,j%ny,salt);
    const m=cell(i%nx,(j+1)%ny,salt),n=cell((i+1)%nx,(j+1)%ny,salt);
    return (l+(r-l)*u)*(1-v)+(m+(n-m)*u)*v-.5;
  }
  function buildPatterns(){
    if(patternPixels)return patternPixels;
    const out=new Uint8Array(patternSize*patternSize*4);
    for(let j=0;j<patternSize;j++)for(let i=0;i<patternSize;i++){
      const u=i/patternSize,v=j/patternSize, off=4*(j*patternSize+i), fleck=cell(i,j,9)-.5;
      const warp=.026*Math.sin(tau*v)+.105*ripple(u,v,4,3,2)+.025*ripple(u,v,7,3,10);
      const axis=u+warp;
      const wood=.50+.069*Math.sin(tau*(axis*5+v))+.049*Math.sin(tau*(axis*17-v))+
        .028*Math.sin(tau*axis*37)+.31*ripple(u,v,22,3,3)+.16*ripple(u,v,6,3,4)+.03*fleck;
      const thread1=Math.cos(tau*(u*20+.17*ripple(u,v,5,6,11)));
      const thread2=Math.cos(tau*(v*19+.13*ripple(u,v,6,5,12)));
      const cloth=.50+.088*thread1+.065*thread2+.030*thread1*thread2+
        .20*ripple(u,v,5,5,5)+.055*fleck;
      const stone=.50+.29*ripple(u,v,4,4,8)+.29*ripple(u,v,12,12,7)+.16*ripple(u,v,29,29,6)+.08*fleck;
      const pore=ripple(u,v,29,25,13);
      const leather=.515+.20*ripple(u,v,6,7,14)+.13*ripple(u,v,17,15,15)+
        .10*pore-1.2*Math.max(0,-pore-.21)**2+.05*fleck;
      out[off]=Math.round(clamp(wood,0,1)*255);out[off+1]=Math.round(clamp(cloth,0,1)*255);
      out[off+2]=Math.round(clamp(stone,0,1)*255);out[off+3]=Math.round(clamp(leather,0,1)*255);
    }
    return patternPixels=out;
  }
  const channelOffsets=Object.freeze({r:0,g:1,b:2,a:3});
  function getPatterns(allowBundled){
    const pixels=buildPatterns(), fallback={pixels,size:patternSize,mapped:[]};
    const maps=allowBundled?window.motionCastV2TextureMaps:null;
    if(!maps)return fallback;
    if(maps===lastMap)return cachedMaps;
    lastMap=maps;
    cachedMaps=fallback;
    const size=maps.size,source=maps.pixels, c=maps.channels;
    if(![64,128,256,512].includes(size)||!ArrayBuffer.isView(source)||source.BYTES_PER_ELEMENT!==1||
      source.length!==size*size*4||!c||typeof c!=="object")return fallback;
    const from=k=>Object.hasOwn(c,k)&&typeof c[k]==="string"&&Object.hasOwn(channelOffsets,c[k])?channelOffsets[c[k]]:undefined;
    // Plaster and concrete use the same mineral tile, with separate scales and contrast.
    const channels=[from("wood"),from("fabric"),from("plaster")??from("concrete"),from("leather")];
    if(channels.every(i=>i===undefined))return fallback;
    const out=new Uint8Array(size*size*4);
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const i=4*(y*size+x);
      const procedural=4*(Math.floor(y*patternSize/size)*patternSize+Math.floor(x*patternSize/size));
      for(let k=0;k<4;k++)out[i+k]=channels[k]===undefined?pixels[procedural+k]:source[i+channels[k]];
    }
    const mapped=Object.freeze([false,channels[0]!==undefined,channels[1]!==undefined,channels[2]!==undefined,
      channels[3]!==undefined,channels[2]!==undefined]);
    return cachedMaps={pixels:out,size,mapped};
  }
  function patternTexture(gl,allowBundled){
    const t=gl.createTexture?.();
    if(!t)return null;
    try {
      const atlas=getPatterns(allowBundled);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D,t);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,atlas.size,atlas.size,0,gl.RGBA,gl.UNSIGNED_BYTE,atlas.pixels);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
      return {texture:t,mapped:atlas.mapped};
    } catch {
      gl.deleteTexture(t);
      return null;
    }
  }
  const vertexSky=`
    attribute vec2 point;
    varying mediump float height;
    void main(void) {
      gl_Position=vec4(point,0.0,1.0);
      height=(1.0-point.y)*0.5;
    }`;
  const fragmentSky=`
    precision mediump float;
    uniform vec3 skyTop, skyBottom;
    varying mediump float height;
    void main(void) { gl_FragColor=vec4(mix(skyTop,skyBottom,height),1.0); }`;

  // Bounded, depth-tested contact shading on actual floor planes. This is
  // deliberately neither a shadow map nor a light source; floating pieces and
  // ungrounded scenery don't cast a contact mark.
  function contactGeometry(objects) {
    const valid3=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
    const floors=objects.filter(o=>o?.type==="plane"&&valid3(o.center)&&Array.isArray(o.size)&&
      o.size.length===2&&o.size.every(x=>Number.isFinite(x)&&x>=2.5));
    if(!floors.length)return new Float32Array();
    const marks=[];
    for(const o of objects){
      if(!o||!valid3(o.center)||!["box","cylinder"].includes(o.type))continue;
      const [w,h,d]=o.type==="box"?(Array.isArray(o.size)?o.size:[]):[2*o.radius,o.height,2*o.radius];
      if(![w,h,d].every(x=>Number.isFinite(x)&&x>=.045)||Math.max(w,d)>6.5||w*d<.075||h<.14)continue;
      const [x,y,z]=o.center,bottom=y-h/2;
      const yaw=(Number.isFinite(o.yaw)?o.yaw:0)*Math.PI/180, rx=w*.55+.11, rz=d*.55+.11;
      let support=null;
      for(const f of floors){
        const [cx,cy,cz]=f.center;
        const gap=bottom-cy,t=-(Number.isFinite(f.yaw)?f.yaw:0)*Math.PI/180,fc=Math.cos(t),fs=Math.sin(t);
        const lx=(x-cx)*fc+(z-cz)*fs,lz=(z-cz)*fc-(x-cx)*fs;
        const c=Math.abs(Math.cos(yaw+t)),s=Math.abs(Math.sin(yaw+t));
        if(gap>=-.035&&gap<=.19&&Math.abs(lx)+rx*c+rz*s<=f.size[0]/2&&
          Math.abs(lz)+rx*s+rz*c<=f.size[1]/2&&(!support||cy>support.center[1]))support=f;
      }
      if(!support)continue;
      const gap=Math.max(0,bottom-support.center[1]),alpha=.30*(1-.58*gap/.19);
      marks.push([x,support.center[1]+.003,z,Math.cos(yaw),Math.sin(yaw),rx,rz,alpha,w*d]);
    }
    marks.sort((a,b)=>b[8]-a[8]);
    const out=[];
    for(const [x,y,z,c,s,rx,rz,alpha] of marks.slice(0,24)){
      for(const [u,v] of [[-1,-1],[-1,1],[1,1],[-1,-1],[1,1],[1,-1]]){
        out.push(x+u*rx*c+v*rz*s,y,z+v*rz*c-u*rx*s,u,v,alpha);
      }
    }
    return new Float32Array(out);
  }
  const fragmentContact=fragmentWorld.replace("gl_FragColor=vec4(mix(shade,fogColor,fog),1.0);",`
      float alpha=(1.0-smoothstep(.16,1.0,length(shade.xy)))*shade.z*(1.0-fog);
      gl_FragColor=vec4(.045,.052,.067,alpha);`);
  function createContacts(gl,objects) {
    const buffer=gl.createBuffer();
    if(!buffer)return null;
    let program;
    try{program=shaderProgram(gl,vertexWorld,fragmentContact);}
    catch{gl.deleteBuffer(buffer);return null;}
    const uniforms=Object.fromEntries(["localOffset","localPivot","localRotation","eye","cameraRight",
      "cameraUp","cameraForward","perspective","fogValues"].map(n=>[n,gl.getUniformLocation(program,n)]));
    const point=gl.getAttribLocation(program,"point"),shade=gl.getAttribLocation(program,"color");
    const nil=[0,0,0],unturned=[1,0,0];
    let count=0;
    function update(visible){
      const data=contactGeometry(visible);
      count=data.length/6;
      if(!count)return;
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);
    }
    gl.useProgram(program);
    gl.uniform3fv(uniforms.localOffset,nil);gl.uniform3fv(uniforms.localPivot,nil);gl.uniform3fv(uniforms.localRotation,unturned);
    update(objects);
    return {
      update,
      draw(eye,right,up,forward,focal,aspect,near,far,fogNear,fogFar,fogStrength){
        if(!count)return;
        const w=uniforms;
        gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
        gl.enableVertexAttribArray(point);gl.enableVertexAttribArray(shade);
        gl.vertexAttribPointer(point,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(shade,3,gl.FLOAT,false,24,12);
        gl.uniform3fv(w.eye,eye);gl.uniform3fv(w.cameraRight,right);gl.uniform3fv(w.cameraUp,up);gl.uniform3fv(w.cameraForward,forward);
        gl.uniform4f(w.perspective,focal/aspect,focal,(far+near)/(far-near),-2*far*near/(far-near));
        gl.uniform3f(w.fogValues,fogNear,1/(fogFar-fogNear),fogStrength);
        gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
        gl.drawArrays(gl.TRIANGLES,0,count);
        gl.depthMask(true);gl.disable(gl.BLEND);
        gl.disableVertexAttribArray(point);gl.disableVertexAttribArray(shade);
      },
      dispose(){gl.deleteBuffer(buffer);gl.deleteProgram(program);}
    };
  }
  function createWorldRenderer(canvas,doc,options={}) {
    if (!canvas || typeof canvas.getContext!=="function") throw new Error("A canvas is needed for rendering.");
    if (!doc || typeof doc!=="object") throw new Error("A scene document is required.");
    const local=doc.objects?.filter(o=>o.type==="local-mesh")||[];
    const localGeometry=local.length?compile({...doc,objects:local}):null;
    const objects=doc.objects?.filter(o=>o.type!=="local-mesh");
    const l=doc.lighting||{};
    const fogNear=scalar(l.fog_near??12,"Fog near");
    const fogFar=Math.max(scalar(l.fog_far??80,"Fog far"),fogNear+.001);
    const fogStrength=clamp(scalar(l.fog_strength??1,"Fog strength"),0,1);
    const fogColor=rgb(l.fog_color??[.41,.47,.55],"Fog color");
    const skyTop=rgb(l.sky_top??[.12,.19,.31],"Sky top");
    const skyBottom=rgb(l.sky_bottom??[.59,.65,.71],"Sky bottom");
    const opts={powerPreference:"high-performance",alpha:false,antialias:!options.interactive,depth:true,preserveDrawingBuffer:!options.interactive};
    const gl=canvas.getContext("webgl",opts)||canvas.getContext("experimental-webgl",opts);
    if (!gl) throw new Error("WebGL is unavailable. Enable hardware acceleration or use a supported browser.");
    let patterns=doc.materialTextures!==false?patternTexture(gl,doc.materialTextures!=="procedural"):null,world;
    let rich=false;
    if(patterns&&!options.interactive&&doc.materialShading!==false){
      try{world=shaderProgram(gl,vertexRich,fragmentRich);rich=true;}catch{/* older WebGL drivers retain the legacy textured pass */}
    }
    try{world??=shaderProgram(gl,patterns?vertexTextured:vertexWorld,patterns?fragmentTextured:fragmentWorld);}
    catch(err){
      if(!patterns)throw err;
      gl.deleteTexture(patterns.texture);patterns=null;
      world=shaderProgram(gl,vertexWorld,fragmentWorld);
    }
    const stride=rich?14:patterns?10:6;
    let geometry;
    try{geometry=compile({...doc,objects},!!patterns,patterns?.mapped,rich);}
    catch(err){if(patterns)gl.deleteTexture(patterns.texture);gl.deleteProgram(world);throw err;}
    let sky;
    try {sky=shaderProgram(gl,vertexSky,fragmentSky);}
    catch(err) {if(patterns)gl.deleteTexture(patterns.texture);gl.deleteProgram(world);throw err;}
    const worldBuffer=gl.createBuffer(), skyBuffer=gl.createBuffer(), modelBuffer=localGeometry?gl.createBuffer():null;
    if(!worldBuffer||!skyBuffer||(localGeometry&&!modelBuffer)) {
      if(modelBuffer) gl.deleteBuffer(modelBuffer);
      if(patterns)gl.deleteTexture(patterns.texture);
      gl.deleteProgram(world);gl.deleteProgram(sky);
      if(worldBuffer) gl.deleteBuffer(worldBuffer);
      if(skyBuffer) gl.deleteBuffer(skyBuffer);
      throw new Error("Could not allocate WebGL geometry.");
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,worldBuffer);
    gl.bufferData(gl.ARRAY_BUFFER,geometry,gl.STATIC_DRAW);
    if(modelBuffer){gl.bindBuffer(gl.ARRAY_BUFFER,modelBuffer);gl.bufferData(gl.ARRAY_BUFFER,localGeometry,gl.STATIC_DRAW);}
    gl.bindBuffer(gl.ARRAY_BUFFER,skyBuffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    const worldPoint=gl.getAttribLocation(world,"point"), worldColor=gl.getAttribLocation(world,"color");
    const worldSurface=patterns?gl.getAttribLocation(world,"surface"):-1;
    const sampler=patterns?gl.getUniformLocation(world,"surfacePatterns"):null;
    const finishAttrib=rich?gl.getAttribLocation(world,"finish"):-1;
    if(rich){
      const direction=unit(vec(l.sun_direction??[-.5,.8,.4],3,"Sun direction"),[0,1,0]);
      const key=Array.isArray(l.key)?l.key:[l.key??.70,l.key??.70,l.key??.70];
      const tint=rgb(l.sun_color??[1,.97,.91],"Sun color");
      gl.useProgram(world);
      gl.uniform3fv(gl.getUniformLocation(world,"finishSun"),direction);
      gl.uniform3fv(gl.getUniformLocation(world,"finishKey"),tint.map((c,i)=>c*clamp(key[i],0,1.5)));
    }
    const cast=window.createMotionCastCharacterDrawer?.(gl,worldPoint,worldColor,l);
    const contacts=rich?createContacts(gl,objects??[]):null;
    const skyPoint=gl.getAttribLocation(sky,"point");
    const w={};
    for(const name of ["localOffset","localPivot","localRotation","eye","cameraRight","cameraUp","cameraForward","perspective","fogColor","fogValues"])
      w[name]=gl.getUniformLocation(world,name);
    const sTop=gl.getUniformLocation(sky,"skyTop"),sBottom=gl.getUniformLocation(sky,"skyBottom");
    const cap=gl.getParameter(gl.MAX_VIEWPORT_DIMS);
    let disposed=false,localShift=[0,0,0],localPivot=[0,0,0],localTurn=[1,0,0];
    let props=doc.objects??[],vehicle=null,vehicleBuffer=null,transientBuffer=null,transientCount=0;
    function uploadWorld(nextProps,active=null) {
      const visible=nextProps.filter(o=>o.type!=="local-mesh"&&(!active||o.shelfId!==active));
      const next=compile({lighting:l,objects:visible},!!patterns,patterns?.mapped,rich);
      gl.bindBuffer(gl.ARRAY_BUFFER,worldBuffer);
      gl.bufferData(gl.ARRAY_BUFFER,next,gl.DYNAMIC_DRAW);geometry=next;
      contacts?.update(visible);
    }
    function draw(cam,size) {
      if(disposed) throw new Error("This renderer was disposed.");
      if(gl.isContextLost()) throw new Error("The WebGL context was lost. Reopen the page to restore it.");
      const eye=vec(cam.eye,3,"Camera eye");
      const target=vec(cam.target,3,"Camera target");
      if(Math.hypot(...minus(target,eye))<1e-10) throw new Error("Camera eye and target must be different.");
      const forward=unit(minus(target,eye),[0,0,-1]);
      let hint=vec(cam.up??[0,1,0],3,"Camera up");
      if(Math.hypot(...cross(forward,hint))<1e-9) {
        const k=forward.findIndex(v=>Math.abs(v)===Math.min(...forward.map(Math.abs)));
        hint=[0,1,2].map(i=>i===k?1:0);
      }
      const right=unit(cross(forward,hint),[1,0,0]),up=cross(right,forward);
      const near=Math.max(.0001,scalar(cam.near??.075,"Camera near"));
      const far=Math.max(near+.01,scalar(cam.far??250,"Camera far"));
      const focal=1/Math.tan(clamp(scalar(cam.fov??50,"Camera FOV"),1,179)*Math.PI/360);
      let wantW=size?.width, wantH=size?.height;
      if(wantW==null||wantH==null){
        const dpr=clamp(window.devicePixelRatio||1,1,2);
        const cssW=canvas.clientWidth||canvas.width||640,cssH=canvas.clientHeight||canvas.height||360;
        if(size?.renderAspect>0&&!size.width&&!size.height){
          wantW=Math.min(cssW,cssH*size.renderAspect)*dpr;wantH=wantW/size.renderAspect;
        }else{wantW??=cssW*dpr;wantH??=cssH*dpr;}
      }
      const budget=size?.pixelBudget||Infinity;
      const scale=Math.min(1,cap[0]/wantW,cap[1]/wantH,Math.sqrt(budget/(wantW*wantH)));
      const width=Math.max(1,Math.floor(wantW*scale)),height=Math.max(1,Math.floor(wantH*scale));
      if(!Number.isFinite(width)||!Number.isFinite(height)) throw new Error("Invalid render resolution.");
      if(canvas.width!==width) canvas.width=width;
      if(canvas.height!==height) canvas.height=height;
      gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
      gl.disable(gl.BLEND);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.SCISSOR_TEST);
      gl.depthMask(true);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(sky);
      gl.bindBuffer(gl.ARRAY_BUFFER,skyBuffer);
      gl.enableVertexAttribArray(skyPoint);
      gl.vertexAttribPointer(skyPoint,2,gl.FLOAT,false,0,0);
      gl.uniform3fv(sTop,skyTop);gl.uniform3fv(sBottom,skyBottom);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.disableVertexAttribArray(skyPoint);
      const aspect=gl.drawingBufferWidth/gl.drawingBufferHeight;
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LESS);
      gl.useProgram(world);
      gl.bindBuffer(gl.ARRAY_BUFFER,worldBuffer);
      gl.enableVertexAttribArray(worldPoint);gl.enableVertexAttribArray(worldColor);
      gl.vertexAttribPointer(worldPoint,3,gl.FLOAT,false,stride*4,0);
      gl.vertexAttribPointer(worldColor,3,gl.FLOAT,false,stride*4,12);
      if(worldSurface>=0){
        gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,patterns.texture);gl.uniform1i(sampler,0);
        gl.enableVertexAttribArray(worldSurface);
        gl.vertexAttribPointer(worldSurface,4,gl.FLOAT,false,stride*4,24);
      }
      if(finishAttrib>=0){
        gl.enableVertexAttribArray(finishAttrib);
        gl.vertexAttribPointer(finishAttrib,4,gl.FLOAT,false,stride*4,40);
      }
      gl.uniform3fv(w.localOffset,[0,0,0]);gl.uniform3fv(w.localPivot,[0,0,0]);gl.uniform3fv(w.localRotation,[1,0,0]);gl.uniform3fv(w.eye,eye);gl.uniform3fv(w.cameraForward,forward);
      gl.uniform3fv(w.cameraRight,right);gl.uniform3fv(w.cameraUp,up);
      gl.uniform4f(w.perspective,focal/aspect,focal,(far+near)/(far-near),-2*far*near/(far-near));
      gl.uniform3fv(w.fogColor,fogColor);
      gl.uniform3f(w.fogValues,fogNear,1/(fogFar-fogNear),fogStrength);
      gl.drawArrays(gl.TRIANGLES,0,geometry.length/stride);
      if(worldSurface>=0){
        gl.disableVertexAttribArray(worldSurface);
        gl.vertexAttrib4f(worldSurface,0,0,0,1);
      }
      if(finishAttrib>=0){
        gl.disableVertexAttribArray(finishAttrib);
        gl.vertexAttrib4f(finishAttrib,0,0,1,0);
      }
      if(transientCount){
        gl.bindBuffer(gl.ARRAY_BUFFER,transientBuffer);
        gl.vertexAttribPointer(worldPoint,3,gl.FLOAT,false,24,0);
        gl.vertexAttribPointer(worldColor,3,gl.FLOAT,false,24,12);
        gl.drawArrays(gl.TRIANGLES,0,transientCount);
      }
      if(modelBuffer){
        gl.bindBuffer(gl.ARRAY_BUFFER,modelBuffer);
        gl.uniform3fv(w.localOffset,localShift);gl.uniform3fv(w.localPivot,localPivot);gl.uniform3fv(w.localRotation,localTurn);
        gl.vertexAttribPointer(worldPoint,3,gl.FLOAT,false,24,0);
        gl.vertexAttribPointer(worldColor,3,gl.FLOAT,false,24,12);
        gl.drawArrays(gl.TRIANGLES,0,localGeometry.length/6);
        gl.uniform3fv(w.localOffset,[0,0,0]);gl.uniform3fv(w.localPivot,[0,0,0]);gl.uniform3fv(w.localRotation,[1,0,0]);
      }
      if(vehicle){
        // One reusable mesh buffer plus a pose uniform; rehearsal does not rebuild the world per frame.
        gl.bindBuffer(gl.ARRAY_BUFFER,vehicleBuffer);
        gl.uniform3fv(w.localOffset,vehicle.position);gl.uniform3fv(w.localPivot,[0,0,0]);
        gl.uniform3fv(w.localRotation,vehicle.turn);
        gl.vertexAttribPointer(worldPoint,3,gl.FLOAT,false,24,0);
        gl.vertexAttribPointer(worldColor,3,gl.FLOAT,false,24,12);
        gl.drawArrays(gl.TRIANGLES,0,vehicle.vertices);
        gl.uniform3fv(w.localOffset,[0,0,0]);gl.uniform3fv(w.localRotation,[1,0,0]);
      }
      cast?.draw(size?.characterAsset,size?.characters,size?.time);
      gl.disableVertexAttribArray(worldPoint);gl.disableVertexAttribArray(worldColor);
      contacts?.draw(eye,right,up,forward,focal,aspect,near,far,fogNear,fogFar,fogStrength);
    }
    draw.setLocalOffset=(dx,dz)=>{localShift=[dx,0,dz];localPivot=[0,0,0];localTurn=[1,0,0];};
    draw.setLocalTransform=(o,g)=>{
      const angle=(o?.yaw||0)*Math.PI/180;
      localShift=[o?.dx||0,o?.dy||0,o?.dz||0];localPivot=[g?.x||0,0,g?.z||0];
      localTurn=[Math.cos(angle),Math.sin(angle),0];
    };
    draw.replaceProps=objects=>{
      if(disposed||gl.isContextLost())throw new Error("The 3D view is unavailable.");
      uploadWorld(objects,vehicle?.id);props=objects;
    };
    if(options.interactive&&!patterns)draw.replaceTransientProps=objects=>{
      if(disposed||gl.isContextLost())return false;
      if(!objects.length){transientCount=0;return true;}
      const next=compile({lighting:l,objects});
      transientBuffer??=gl.createBuffer();
      if(!transientBuffer)return false;
      gl.bindBuffer(gl.ARRAY_BUFFER,transientBuffer);
      gl.bufferData(gl.ARRAY_BUFFER,next,gl.DYNAMIC_DRAW);
      transientCount=next.length/6;
      return true;
    };
    draw.startVehicle=id=>{
      if(disposed||gl.isContextLost())return false;
      const mesh=props.find(o=>o.type==="shelf-mesh"&&o.shelfId===id);
      if(!mesh)return false;
      const base=compile({lighting:l,objects:[{...mesh,center:[0,0,0]}]});
      vehicleBuffer??=gl.createBuffer();
      if(!vehicleBuffer)return false;
      uploadWorld(props,id);
      gl.bindBuffer(gl.ARRAY_BUFFER,vehicleBuffer);gl.bufferData(gl.ARRAY_BUFFER,base,gl.STATIC_DRAW);
      vehicle={id,vertices:base.length/6,position:[...mesh.center],turn:[1,0,0],authoredYaw:mesh.yaw??0};
      return true;
    };
    draw.vehiclePose=({x,y,z,yaw}={})=>{
      if(!vehicle||![x,y,z,yaw].every(Number.isFinite))return false;
      const angle=(yaw-vehicle.authoredYaw)*Math.PI/180;
      vehicle.position=[x,y,z];vehicle.turn=[Math.cos(angle),Math.sin(angle),0];return true;
    };
    draw.stopVehicle=()=>{
      if(!vehicle)return;
      vehicle=null;
      if(!disposed&&!gl.isContextLost())uploadWorld(props);
    };
    draw.dispose=()=> {
      if(disposed) return;
      disposed=true;
      cast?.dispose();
      contacts?.dispose();
      if(patterns)gl.deleteTexture(patterns.texture);
      gl.deleteBuffer(worldBuffer);gl.deleteBuffer(skyBuffer);if(modelBuffer)gl.deleteBuffer(modelBuffer);if(vehicleBuffer)gl.deleteBuffer(vehicleBuffer);if(transientBuffer)gl.deleteBuffer(transientBuffer);
      gl.deleteProgram(world);gl.deleteProgram(sky);
    };
    draw.supportsFurnitureTextures=!!patterns;
    draw.supportsRichMaterials=rich;
    draw.imageMappedSurfaces=Object.freeze(Object.keys(materialIds).filter(k=>patterns?.mapped[materialIds[k]]));
    return draw;
  }
  window.motionCastV2WorldGeometry=doc=>compile({...doc,objects:(doc?.objects||[]).filter(o=>o.type!=="local-mesh"),
    lighting:{ambient:1,key:0,ambient_color:[1,1,1]}});
  window.createWorldRenderer = createWorldRenderer;
})();
