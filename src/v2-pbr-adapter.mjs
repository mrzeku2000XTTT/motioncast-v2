/* Separate local material stage for Mesh/PBR review. Does not change editor geometry. */
import * as THREE from './pbr-vendor/build/three.module.min.js';
import {GLTFLoader} from './pbr-vendor/examples/jsm/loaders/GLTFLoader.js';
import {finishProfiles,surfaceFinishTile} from './v2-surface-finish.mjs';

const bundledAsset = new URL('./pbr-vendor/assets/GlassVaseFlowers.glb', import.meta.url);
const MAX_ASSET_BYTES = 24 * 1024 * 1024;

const profiles = Object.freeze({
  studio: {background:0x252d38, floor:0x515764, fill:0x85a7e5, key:0xffe9d3, intensity:3.2, ambient:.8, env:.94, direction:[-3.4,5,3.3]},
  dark: {background:0x060c24, floor:0x111a32, fill:0x587bc4, key:0x91b3ff, intensity:.42, ambient:.12, env:.055, direction:[-3.4,3.2,3.6]},
  'dark-warm': {background:0x140b12, floor:0x34242c, fill:0xb0787e, key:0xffbf86, intensity:1.0, ambient:.18, env:.36, direction:[-3.2,3.2,3.6]},
  moonlit: {background:0x080f24, floor:0x20294a, fill:0x759cff, key:0xa8c5ff, intensity:.95, ambient:.19, env:.34, direction:[-3.8,5.4,1.4]},
  candlelit: {background:0x160b12, floor:0x302228, fill:0xbb7584, key:0xffab65, intensity:1.2, ambient:.15, env:.32, direction:[-3,2.1,3.8]},
  warm: {background:0x352731, floor:0x68535a, fill:0xf5aab1, key:0xffca97, intensity:2.9, ambient:.64, env:.86, direction:[-3.1,4,3.7]},
  daylight: {background:0x485870, floor:0x768394, fill:0xb6d5ff, key:0xfff4dd, intensity:3.7, ambient:1.02, env:1.05, direction:[-2.8,6,2.8]},
});

function inspectGLB(bytes) {
  if (bytes.byteLength < 20) throw new Error('The bundled GLB is incomplete.');
  const view = new DataView(bytes);
  const jsonLength = view.getUint32(12,true);
  if (view.getUint32(0,true)!==0x46546c67 || view.getUint32(4,true)!==2 ||
      view.getUint32(8,true)!==bytes.byteLength || view.getUint32(16,true)!==0x4e4f534a ||
      jsonLength < 2 || jsonLength > bytes.byteLength-20) {
    throw new Error('The bundled model is not a valid GLB 2.0 file.');
  }
  const gltfJSON = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,jsonLength)));
  // This preview accepts a known, self-contained file, not user-provided model URLs.
  // Checked before invoking GLTFLoader, which otherwise can fetch texture/buffer URIs.
  if ([...(gltfJSON.buffers || []), ...(gltfJSON.images || [])].some(entry => entry.uri != null)) {
    throw new Error('Material review requires embedded model and texture data.');
  }
  return gltfJSON;
}

function approvedAsset(url) {
  const requested = new URL(String(url ?? bundledAsset.href), import.meta.url);
  if (requested.href !== bundledAsset.href || requested.origin !== new URL(import.meta.url).origin ||
      globalThis.location?.origin !== requested.origin) {
    throw new Error('Material review only opens a bundled MotionCast asset.');
  }
  return requested;
}

async function loadGLB(requested,signal) {
  const response = await fetch(requested,{mode:'same-origin',credentials:'omit',redirect:'error',signal});
  if (!response.ok) throw new Error('The bundled material asset could not be loaded.');
  const advertised = Number(response.headers.get('content-length'));
  if (advertised > MAX_ASSET_BYTES) throw new Error('The bundled material asset is too large.');
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength > MAX_ASSET_BYTES) throw new Error('The bundled material asset is too large.');
  return {bytes,json:inspectGLB(bytes)};
}

function disposeTree(tree) {
  const meshes=new Set(), materials=new Set(), textures=new Set(), images=new Set(), skeletons=new Set();
  tree?.traverse(node => {
    if (node.geometry) meshes.add(node.geometry);
    if (node.skeleton) skeletons.add(node.skeleton);
    for (const mat of Array.isArray(node.material) ? node.material : node.material ? [node.material] : []) {
      materials.add(mat);
      for(const candidate of Object.values(mat)){
        if(!candidate?.isTexture) continue;
        textures.add(candidate);
        const data = candidate.source?.data;
        if(data && typeof data.close==='function') images.add(data);
      }
    }
  });
  for(const object of [...textures,...materials,...meshes,...skeletons]) object.dispose();
  for(const bitmap of images) bitmap.close();
}

function neutralEnvironment(renderer,look) {
  // Real IBL, generated entirely locally from a simple photographic softbox rig.
  // Bright overlapping cards give glass and metallic surfaces something to reflect.
  const studio = new THREE.Scene();
  studio.background = new THREE.Color(0x6f7f92);
  const card=(x,y,z,width,height,color,brightness)=>{
    const reflection = new THREE.Mesh(new THREE.PlaneGeometry(width,height),
      new THREE.MeshBasicMaterial({color:new THREE.Color(color).multiplyScalar(brightness),side:THREE.DoubleSide,toneMapped:false}));
    reflection.position.set(x,y,z);
    reflection.lookAt(0,0,0);
    studio.add(reflection);
  };
  card(-4,3,3,3.6,5.2,look.key,4.5);
  card(3.6,1.6,-2,3,4.8,look.fill,2.2);
  card(0,5.4,0,4.1,3.3,0xf6f0ff,3.4);
  card(.75,1.15,4.6,2.2,2.6,0xf4f4ff,1.5);
  const bake = new THREE.PMREMGenerator(renderer);
  try {
    return bake.fromScene(studio,.025,.1,25);
  } finally {
    bake.dispose();
    disposeTree(studio);
  }
}

function aspectRatio(aspect) {
  const raw = Array.isArray(aspect) ? Number(aspect[0])/Number(aspect[1]) :
    aspect && typeof aspect === 'object' ? Number(aspect.width)/Number(aspect.height) : Number(aspect);
  return Number.isFinite(raw) && raw >= .35 && raw <= 3.5 ? raw : 0;
}

/**
 * Load a reviewed bundled asset in its own WebGL2 drawing surface.
 * Render deterministically at scene seconds (no internal animation loop).
 */
export async function createMaterialReview(canvas,{assetURL,aspect,lightDirection,signal}={}) {
  if (!canvas?.getContext) throw new Error('Material review needs its own canvas.');
  const params = {antialias:true,alpha:false,depth:true,preserveDrawingBuffer:true,powerPreference:'high-performance'};
  const context = canvas.getContext('webgl2',params);
  if (!context || context.isContextLost()) throw new Error('WebGL 2 is unavailable. The scene editor is unaffected.');

  const requestedAsset=approvedAsset(assetURL);
  const requestedLight = typeof lightDirection==='string' ? lightDirection : lightDirection?.id;
  const lightId=Object.hasOwn(profiles,requestedLight)?requestedLight:'studio';
  const look=profiles[lightId];
  const fixedAspect=aspectRatio(aspect);
  const scene = new THREE.Scene();
  let renderer, environmentTarget, loadedScene, disposed=false;
  function dispose() {
    if(disposed) return;
    disposed=true;
    if(environmentTarget) environmentTarget.dispose();
    // Renderer owns GPU buffers, but loaded geometry, materials and images are our assets.
    if(loadedScene && !loadedScene.parent) disposeTree(loadedScene);
    scene.environment = null;
    disposeTree(scene);
    for (const node of scene.children) node.shadow?.dispose?.();
    renderer?.dispose();
  }

  try {
    renderer = new THREE.WebGLRenderer({canvas,context,...params});
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.AgXToneMapping;
    renderer.toneMappingExposure=1.02;
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=THREE.PCFShadowMap;
    renderer.setClearColor(look.background,1);
    scene.background=new THREE.Color(look.background);

    const {bytes,json}=await loadGLB(requestedAsset,signal);
    const gltf=await new GLTFLoader().parseAsync(bytes,bundledAsset.href.replace(/[^/]+$/,''));
    loadedScene=gltf.scene;
    if (signal?.aborted) throw signal.reason ?? new DOMException('Aborted','AbortError');
    if (!loadedScene) throw new Error('The bundled model has no scene.');
    const model = new THREE.Group();
    model.add(loadedScene);
    scene.add(model);
    // The source is a comparison sample: two vases, one simple alpha-blend
    // and one glass transmission/volume. Review only the real material variant.
    const alphaVase=loadedScene.getObjectByName('GlassAlpha'), alphaFlowers=loadedScene.getObjectByName('Flowers1');
    const physicalVase=loadedScene.getObjectByName('GlassTransmission'), physicalFlowers=loadedScene.getObjectByName('Flowers2');
    const hasPhysicalPair=!!(alphaVase && alphaFlowers && physicalVase && physicalFlowers);
    if(hasPhysicalPair) alphaVase.visible=alphaFlowers.visible=false;
    model.updateMatrixWorld(true);
    const box=new THREE.Box3();
    if(hasPhysicalPair) box.expandByObject(physicalVase,true).expandByObject(physicalFlowers,true);
    else box.setFromObject(loadedScene,true);
    const size=box.getSize(new THREE.Vector3()), center=box.getCenter(new THREE.Vector3());
    const modelSize=Math.max(size.x,size.y,size.z);
    if(!Number.isFinite(modelSize) || modelSize<=.00001) throw new Error('The bundled asset has no usable geometry.');
    // Keep geometry/orientation and all material parameters intact, only normalize
    // the object as a whole and place its measured lower bound above the floor.
    const scale=2.45/modelSize;
    model.scale.setScalar(scale);
    model.position.set(-center.x*scale,-box.min.y*scale+.014,-center.z*scale);
    let meshCount=0;
    const materials=new Set(), texturedMaterials=new Set();
    loadedScene.traverseVisible(node=>{
      if(!node.isMesh) return;
      meshCount++;
      node.castShadow=true;
      node.receiveShadow=true;
      for(const mat of Array.isArray(node.material)?node.material:[node.material]){
        if(!mat) continue;
        materials.add(mat);
        if(Object.values(mat).some(value=>value?.isTexture)) texturedMaterials.add(mat);
      }
    });
    if(!meshCount) throw new Error('The bundled asset has no visible mesh.');

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200,200),new THREE.MeshStandardMaterial({color:look.floor,roughness:.78,metalness:.05}));
    floor.rotation.x=-Math.PI/2;
    floor.receiveShadow=true;
    scene.add(floor);
    scene.fog=new THREE.Fog(look.background,9.5,48);
    scene.add(new THREE.HemisphereLight(look.fill,0x493333,look.ambient));
    const key=new THREE.DirectionalLight(look.key,look.intensity);
    key.position.set(...look.direction);
    key.target.position.set(0,.8,0);
    key.castShadow=true;
    key.shadow.mapSize.set(1024,1024);
    Object.assign(key.shadow.camera,{left:-3,right:3,top:3,bottom:-3,near:.1,far:18});
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.normalBias=.016;
    key.shadow.bias=-.00012;
    key.shadow.radius=2.4;
    scene.add(key,key.target);
    const rim = new THREE.DirectionalLight(look.fill,look.intensity*.38);
    rim.position.set(3.1,2.7,-3.5);
    scene.add(rim);
    environmentTarget = neutralEnvironment(renderer,look);
    scene.environment = environmentTarget.texture;
    scene.environmentIntensity=look.env;

    const camera=new THREE.PerspectiveCamera(34,1,.05,100);
    const target=new THREE.Vector3(0,.5*size.y*scale+.014,0);
    const sphereRadius = Math.min(2.2,.5*size.length()*scale);
    let lastWidth=0,lastHeight=0,lastDPR=0;
    function render(seconds=0) {
      if(disposed || context.isContextLost()) return false;
      const width=Math.max(1,Math.round(canvas.clientWidth || canvas.width || 640));
      const height=Math.max(1,Math.round(canvas.clientHeight || canvas.height || 360));
      const deviceDensity=Math.min(globalThis.devicePixelRatio||1,1.5,1920/Math.max(width,height));
      if(width!==lastWidth || height!==lastHeight || deviceDensity!==lastDPR) {
        renderer.setPixelRatio(deviceDensity);
        renderer.setSize(width,height,false);
        lastWidth=width;
        lastHeight=height;
        lastDPR=deviceDensity;
      }
      const liveAspect=fixedAspect||width/height;
      let viewWidth=width, viewHeight=height;
      if(width/height>liveAspect) viewWidth=Math.max(1,Math.round(height*liveAspect));
      else viewHeight=Math.max(1,Math.round(width/liveAspect));
      const x=Math.floor((width-viewWidth)/2),y=Math.floor((height-viewHeight)/2);
      camera.aspect=viewWidth/viewHeight;
      camera.updateProjectionMatrix();
      const horizontalFOV=Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*camera.aspect);
      const minHalfAngle=Math.min(horizontalFOV,THREE.MathUtils.degToRad(camera.fov/2));
      const distance=Math.max(3.8,sphereRadius/Math.sin(minHalfAngle)*1.11);
      const t=Number.isFinite(seconds)?Math.max(0,seconds):0;
      const azimuth=.45+(t%48)*Math.PI/24;
      const elevation=.18;
      camera.position.set(Math.sin(azimuth)*distance, target.y+Math.sin(elevation)*distance, Math.cos(azimuth)*distance);
      camera.lookAt(target);
      renderer.setScissorTest(false);
      renderer.clear();
      renderer.setViewport(x,y,viewWidth,viewHeight);
      renderer.setScissor(x,y,viewWidth,viewHeight);
      renderer.setScissorTest(true);
      renderer.render(scene,camera);
      renderer.setScissorTest(false);
      return true;
    }
    render(0);
    const info=Object.freeze({
      asset: 'Glass Vase Flowers',
      filename: 'GlassVaseFlowers.glb',
      license: 'CC0',
      lightId,
      meshCount,
      materialCount: materials.size,
      texturedMaterialCount: texturedMaterials.size,
      embeddedImageCount: json.images?.length||0,
      displayedVariant: hasPhysicalPair ? 'glass transmission' : 'all meshes',
      textures: texturedMaterials.size>0,
      extensions: Object.freeze([...(json.extensionsUsed||[])]),
    });
    return {render,dispose,info};
  } catch(error) {
    dispose();
    throw error;
  }
}

const finite3=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const lerp=(a,b,t)=>a+(b-a)*t;
const lower=(n,a,b,fallback)=>Number.isFinite(n)?Math.max(a,Math.min(b,n)):fallback;
const vecOr=(v,fallback)=>finite3(v)?v:fallback;
const scalarMean=(v,fallback)=>finite3(v)?(v[0]+v[1]+v[2])/3:Number.isFinite(v)?v:fallback;
const srgbToLinear=x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4;
function v2Color(values,fallback) {
  return new THREE.Color().setRGB(...vecOr(values,fallback),THREE.SRGBColorSpace);
}
function v2Background(lighting,look) {
  const a=lighting.sky_bottom,b=lighting.sky_top;
  if(!finite3(a)||!finite3(b)) return new THREE.Color(look.background);
  const h=64,pixels=new Uint8Array(h*4);
  for(let i=0;i<h;i++) {
    for(let c=0;c<3;c++) pixels[i*4+c]=Math.round(lower(lerp(a[c],b[c],i/(h-1)),0,1,0)*255);
    pixels[i*4+3]=255;
  }
  const texture=new THREE.DataTexture(pixels,1,h);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.magFilter=texture.minFilter=THREE.LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

/** An isolated, real Three.js color-versus-light comparison using the editor's local atlas. */
export function createSurfaceFinishReview(canvas,{atlas}={}) {
  const params={antialias:true,alpha:false,depth:true,preserveDrawingBuffer:true,powerPreference:"high-performance"};
  const context=canvas?.getContext?.("webgl2",params);
  if(!context||context.isContextLost())throw Error("WebGL 2 is unavailable. You can still edit and apply furniture textures.");
  const scene=new THREE.Scene();
  const reference=new THREE.MeshBasicMaterial();
  const lit=new THREE.MeshStandardMaterial({metalness:0});
  let renderer,tiles=null,colorMap=null,bumpMap=null,lastKey="",lastScale=-1,lastAngle=NaN;
  let disposed=false,lastWidth=0,lastHeight=0;
  function dispose() {
    if(disposed)return;
    disposed=true;
    tiles?.dispose();reference.dispose();lit.dispose();
    colorMap?.dispose();bumpMap?.dispose();
    renderer?.dispose();
  }
  try {
    renderer=new THREE.WebGLRenderer({canvas,context,...params});
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.AgXToneMapping;
    renderer.toneMappingExposure=1.08;
    scene.background=new THREE.Color(0x172225);
    const ambient=new THREE.HemisphereLight(0xd2e7ff,0x595654,1.0);
    const key=new THREE.DirectionalLight(0xffe2c5,3.0);
    scene.add(ambient,key);
    // Do not bake an environment cubemap for a small on-demand swatch.
    // Direct directional and hemisphere lights give the PBR side reflectance
    // and normal detail without starting a costly offscreen GPU workload.

    const shape=new THREE.Shape();
    shape.moveTo(-.58,-.49);shape.lineTo(.58,-.49);shape.lineTo(.58,.49);
    shape.lineTo(-.58,.49);shape.closePath();
    tiles=new THREE.ExtrudeGeometry(shape,{depth:.13,bevelEnabled:true,bevelSize:.085,bevelThickness:.10,bevelSegments:3,steps:1});
    const position=tiles.getAttribute("position"),uv=tiles.getAttribute("uv");
    for(let i=0;i<uv.count;i++)uv.setXY(i,(position.getX(i)+.68)/1.36,(position.getY(i)+.60)/1.2);
    uv.needsUpdate=true;
    for(const [x,material] of [[-.82,reference],[.82,lit]]) {
      const chip=new THREE.Mesh(tiles,material);
      chip.position.x=x;chip.rotation.set(.14,-.17,0);
      scene.add(chip);
    }
    const camera=new THREE.PerspectiveCamera(34,1,.1,50);
    function makeMap(data,size) {
      const map=new THREE.DataTexture(data,size,size);
      map.wrapS=map.wrapT=THREE.RepeatWrapping;
      map.minFilter=THREE.LinearMipmapLinearFilter;map.magFilter=THREE.LinearFilter;
      map.generateMipmaps=true;map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
      map.needsUpdate=true;
      return map;
    }
    function render(settings={},angle=35) {
      if(disposed||context.isContextLost())return false;
      const material=Object.hasOwn(finishProfiles,settings.material)?settings.material:"wood";
      const contrast=lower(settings.contrast,0,2,1),scale=lower(settings.scale,.33,3,1);
      const spec=finishProfiles[material],materialKey=material+":"+contrast;
      const width=Math.max(1,Math.round(canvas.clientWidth||canvas.width||640));
      const height=Math.max(1,Math.round(canvas.clientHeight||canvas.height||360));
      const azimuth=lower(angle,-75,75,35)*Math.PI/180;
      if(materialKey===lastKey&&scale===lastScale&&width===lastWidth&&height===lastHeight&&azimuth===lastAngle)
        return {label:spec.label,hasTile:!!colorMap};
      if(materialKey!==lastKey) {
        const tile=surfaceFinishTile(material,atlas,contrast);
        colorMap?.dispose();bumpMap?.dispose();
        colorMap=tile?makeMap(tile.data,tile.size):null;bumpMap=tile?makeMap(tile.height,tile.size):null;
        reference.map=lit.map=colorMap;lit.bumpMap=bumpMap;
        reference.color.setHex(spec.color);lit.color.copy(reference.color);
        lit.roughness=spec.roughness;lit.bumpScale=spec.bump*contrast;
        reference.needsUpdate=lit.needsUpdate=true;
        lastKey=materialKey;lastScale=-1;
      }
      if(scale!==lastScale) {
        const repeat=material==="plaster"?.68:material==="concrete"?1.45:1;
        colorMap?.repeat.set(scale*repeat,scale*repeat);
        bumpMap?.repeat.set(scale*repeat,scale*repeat);
        lastScale=scale;
      }
      if(width!==lastWidth||height!==lastHeight) {
        renderer.setSize(width,height,false);
        camera.aspect=width/height;
        camera.position.set(0,.25,Math.max(2.7,5.25/camera.aspect));
        camera.lookAt(0,0,0);camera.updateProjectionMatrix();
        lastWidth=width;lastHeight=height;
      }
      lastAngle=azimuth;
      key.position.set(4*Math.sin(azimuth),1.75,4*Math.cos(azimuth));
      renderer.render(scene,camera);
      return {label:spec.label,hasTile:!!colorMap};
    }
    return {render,dispose};
  }catch(error){dispose();throw error;}
}

function installPBRGeometry(room,packed) {
  if (!(packed instanceof Float32Array) || packed.length%18!==0) {
    throw new Error('The V2 room geometry could not be read.');
  }
  const vCount=packed.length/6;
  let g=room.geometry,p=g.getAttribute('position'),c=g.getAttribute('color');
  if(!p || p.count!==vCount) {
    room.geometry=new THREE.BufferGeometry();
    g.dispose();
    g=room.geometry;
    p=new THREE.BufferAttribute(new Float32Array(vCount*3),3).setUsage(THREE.DynamicDrawUsage);
    c=new THREE.BufferAttribute(new Float32Array(vCount*3),3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position',p);
    g.setAttribute('color',c);
    g.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(vCount*3),3).setUsage(THREE.DynamicDrawUsage));
  }
  for(let k=0,i=0;k<packed.length;k+=6,i+=3) {
    p.array[i]=packed[k];
    p.array[i+1]=packed[k+1];
    p.array[i+2]=packed[k+2];
    c.array[i]=srgbToLinear(packed[k+3]);
    c.array[i+1]=srgbToLinear(packed[k+4]);
    c.array[i+2]=srgbToLinear(packed[k+5]);
  }
  p.needsUpdate=true;
  c.needsUpdate=true;
  g.computeVertexNormals();
}

/**
 * Render existing V2 room geometry and one licensed GLB in the same scene.
 * This object-only path deliberately does not replace the animated cast renderer.
 * Use a fresh dedicated WebGL2 canvas for live preview and for export.
 */
export async function createPBRStage(canvas,{assetURL,doc,assetCenter,assetSize=.38,lightDirection,sunTrack,signal,noAsset=false}={}) {
  const worldGeometry=globalThis.motionCastV2WorldGeometry;
  if(typeof worldGeometry!=='function' || !doc || !Array.isArray(doc.objects)) {
    throw new Error('The real-material stage needs an existing V2 room.');
  }
  if(!canvas?.getContext) throw new Error('The real-material stage needs its own canvas.');
  const requestedAsset=noAsset?null:approvedAsset(assetURL);
  const params={antialias:true,alpha:false,depth:true,preserveDrawingBuffer:true,powerPreference:'high-performance'};
  const context=canvas.getContext('webgl2',params);
  if(!context||context.isContextLost()) throw new Error('Real-material scenes need WebGL 2. The standard preview is still available.');
  const scene=new THREE.Scene();
  const config=doc.lighting||{};
  const lightingId=typeof lightDirection==='string'?lightDirection:lightDirection?.id;
  const lightId=Object.hasOwn(profiles,lightingId)?lightingId:'studio';
  const look=profiles[lightId];

  let renderer,background,environmentTarget,loadedScene,disposed=false;
  const dispose=()=>{
    if(disposed) return;
    disposed=true;
    if(background?.isTexture) background.dispose();
    scene.background=null;
    environmentTarget?.dispose();
    scene.environment=null;
    if(loadedScene && !loadedScene.parent) disposeTree(loadedScene);
    disposeTree(scene);
    for(const node of scene.children) node.shadow?.dispose?.();
    renderer?.dispose();
  };

  try {
    renderer=new THREE.WebGLRenderer({canvas,context,...params});
    renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.AgXToneMapping;
    renderer.toneMappingExposure=lightId==="dark"?.80:1.04;
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=THREE.PCFShadowMap;
    renderer.setPixelRatio(1);
    // Keep glass transmission affordable without changing the video frame size.
    renderer.transmissionResolutionScale=.75;
    background=v2Background(config,look);
    scene.background=background;
    const fogStrength=lower(config.fog_strength,0,1,0.7);
    if(fogStrength>.002) {
      const near=lower(config.fog_near,1,1000,12);
      const far=lower(config.fog_far,near+.001,2000,80);
      scene.fog=new THREE.Fog(v2Color(config.fog_color,[.41,.47,.55]),near,near+(far-near)/fogStrength);
    }

    const placement=new THREE.Group();
    scene.add(placement);
    let json=null,hasPhysicalPair=false,dimensions=[],meshCount=0;
    const materials=new Set(),texturedMaterials=new Set();
    if(!noAsset) {
      const source=await loadGLB(requestedAsset,signal);
      json=source.json;
      loadedScene=(await new GLTFLoader().parseAsync(source.bytes,bundledAsset.href.replace(/[^/]+$/,''))).scene;
      if(signal?.aborted) throw signal.reason??new DOMException('Aborted','AbortError');
      if(!loadedScene) throw new Error('The licensed material asset has no 3D scene.');
      const physicalVase=loadedScene.getObjectByName('GlassTransmission');
      const physicalFlowers=loadedScene.getObjectByName('Flowers2');
      const alphaVase=loadedScene.getObjectByName('GlassAlpha');
      const alphaFlowers=loadedScene.getObjectByName('Flowers1');
      hasPhysicalPair=!!(physicalVase&&physicalFlowers&&alphaVase&&alphaFlowers);
      if(hasPhysicalPair) alphaVase.visible=alphaFlowers.visible=false;
      loadedScene.updateMatrixWorld(true);
      const box=new THREE.Box3();
      if(hasPhysicalPair) box.expandByObject(physicalVase,true).expandByObject(physicalFlowers,true);
      else box.setFromObject(loadedScene,true);
      const dim=box.getSize(new THREE.Vector3()),center=box.getCenter(new THREE.Vector3());
      const largest=Math.max(dim.x,dim.y,dim.z);
      if(!Number.isFinite(largest)||largest<=.00001) throw new Error('The material asset has no visible geometry.');
      const scale=lower(assetSize,.025,8,.38)/largest;
      dimensions=dim.toArray().map(x=>x*scale);
      const fit=new THREE.Group();
      fit.scale.setScalar(scale);
      fit.position.set(-center.x*scale,-box.min.y*scale+.003,-center.z*scale);
      fit.add(loadedScene);
      placement.add(fit);
      loadedScene.traverseVisible(node=>{
        if(!node.isMesh) return;
        meshCount++;
        node.castShadow=true;
        node.receiveShadow=true;
        for(const mat of Array.isArray(node.material)?node.material:[node.material]) {
          if(!mat) continue;
          materials.add(mat);
          if(Object.values(mat).some(candidate=>candidate?.isTexture)) texturedMaterials.add(mat);
        }
      });
      if(!meshCount) throw new Error('The material asset has no visible mesh.');
    } else if(signal?.aborted) {
      throw signal.reason??new DOMException('Aborted','AbortError');
    }

    const room=new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshStandardMaterial({
      color:0xffffff,vertexColors:true,side:THREE.DoubleSide,roughness:.86,metalness:.025,
    }));
    room.frustumCulled=false;
    room.receiveShadow=true;
    // A second geometry batch casts shadows only for small, freestanding room
    // objects. Large enclosure geometry is excluded so an implied open-window
    // light isn't blocked by the entire room's modeled ceiling and back walls.
    const shadowCaster=new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshBasicMaterial({
      colorWrite:false,depthWrite:false,side:THREE.DoubleSide,
    }));
    shadowCaster.frustumCulled=false;
    shadowCaster.castShadow=true;
    scene.add(room,shadowCaster);

    const initial=doc.objects.find(o=>o?.type==='local-mesh');
    const location=vecOr(assetCenter,vecOr(initial?.center,[0,0,0]));
    const floorCenter=new THREE.Vector3().fromArray(location);
    let worldCache=null;
    const shade=(objects)=>{
      if(disposed) throw new Error('The real-material stage is unavailable.');
      const worldProps=objects.filter(o=>o?.type!=='local-mesh');
      // Dragging/dropping only the textured GLB should not recompile the room.
      // V2 blocking replaces edited prop entries (does not mutate them in place).
      if(!worldCache || worldProps.length!==worldCache.length || worldProps.some((o,i)=>o!==worldCache[i])) {
        const furniture=worldProps.filter(o=>{
          if(!o || !['box','cylinder','ring'].includes(o.type) || !finite3(o.center) || o.center[1]<.03 || o.center[1]>3.2) return false;
          if(/\b(?:wall|ceiling|ground|facade|fascia|panelling|paneling|beam|frame|mullion|trim|window|overhead|skirting|railing|mountain|platform)\b/i.test(String(o.name||''))) return false;
          return o.size?.length===3?Math.max(...o.size)<4.5:Number(o.radius)>0 && Number(o.radius)<2.1;
        });
        installPBRGeometry(room,worldGeometry({...doc,objects:worldProps}));
        shadowCaster.visible=!!furniture.length;
        if(furniture.length) installPBRGeometry(shadowCaster,worldGeometry({...doc,objects:furniture}));
        worldCache=worldProps;
      }
      const target=objects.find(o=>o?.type==='local-mesh' && (!initial?.name||initial.name===o.name));
      if(target||!initial) {
        placement.visible=true;
        placement.position.fromArray(vecOr(target?.center,location));
        placement.rotation.y=THREE.MathUtils.degToRad(lower(target?.yaw,-3600,3600,0));
      }else placement.visible=false;
    };
    shade(doc.objects);

    const ambientScale=lower(scalarMean(config.ambient,look.ambient),0,2,look.ambient);
    const ambience=new THREE.HemisphereLight(v2Color(config.ambient_color,[.88,.94,1]),new THREE.Color(lightId==="dark"?0x1c2944:0x594539),Math.max(.06,ambientScale*1.12));
    scene.add(ambience);
    const strength=lower(scalarMean(config.key,.70),0,2,.70);
    const baseIntensity=lightId==='studio'?strength*3:look.intensity;
    const baseColor=v2Color(config.sun_color,[1,.97,.91]);
    const baseDirection=new THREE.Vector3().fromArray(vecOr(config.sun_direction,look.direction)).normalize();
    const key=new THREE.DirectionalLight(baseColor,baseIntensity);
    key.castShadow=true;
    key.target.position.copy(floorCenter);
    key.position.copy(floorCenter).addScaledVector(baseDirection,7);
    key.shadow.mapSize.set(1024,1024);
    Object.assign(key.shadow.camera,{left:-3.6,right:3.6,top:3.6,bottom:-3.6,near:.1,far:22});
    key.shadow.camera.updateProjectionMatrix();
    key.shadow.normalBias=.007;
    key.shadow.bias=-.0001;
    key.shadow.radius=2.25;
    scene.add(key,key.target);
    environmentTarget=neutralEnvironment(renderer,look);
    scene.environment=environmentTarget.texture;
    scene.environmentIntensity=(lightId==='studio'?Math.min(1,Math.max(.15,ambientScale*1.36)):look.env);

    const camera=new THREE.PerspectiveCamera(50,1,.075,250);
    const targetPoint=new THREE.Vector3(),forward=new THREE.Vector3(),scratch=new THREE.Vector3();
    const maxView=context.getParameter(context.MAX_VIEWPORT_DIMS);
    const sunSample=typeof sunTrack==='function'?sunTrack:typeof sunTrack?.sample==='function'?seconds=>sunTrack.sample(seconds):null;
    let widthBefore=0,heightBefore=0,fovBefore=0,nearBefore=0,farBefore=0;
    function draw(cam,size={}) {
      if(disposed||context.isContextLost()) throw new Error('The real-material stage is unavailable.');
      if(!finite3(cam?.eye)||!finite3(cam?.target)) throw new Error('A valid V2 camera is required.');
      const width=Math.floor(lower(size.width,1,maxView[0],canvas.width||640)),height=Math.floor(lower(size.height,1,maxView[1],canvas.height||360));
      const fov=lower(cam.fov,1,179,50),near=lower(cam.near,.0001,1e4,.075),far=lower(cam.far,near+.01,1e5,Math.max(250,near+.01));
      if(width!==widthBefore || height!==heightBefore) renderer.setSize(width,height,false);
      if(width!==widthBefore || height!==heightBefore || fov!==fovBefore || near!==nearBefore || far!==farBefore) {
        camera.aspect=width/height;camera.fov=fov;camera.near=near;camera.far=far;camera.updateProjectionMatrix();
        widthBefore=width;heightBefore=height;fovBefore=fov;nearBefore=near;farBefore=far;
      }
      camera.position.fromArray(cam.eye);
      targetPoint.fromArray(cam.target);
      forward.subVectors(targetPoint,camera.position);
      if(forward.lengthSq()<1e-20) throw new Error('Camera eye and target must be different.');
      forward.normalize();
      camera.up.fromArray(vecOr(cam.up,[0,1,0]));
      if(scratch.crossVectors(forward,camera.up).lengthSq()<1e-18) {
        const a=Math.abs(forward.x),b=Math.abs(forward.y),c=Math.abs(forward.z);
        camera.up.set(a<=b&&a<=c?1:0,b<a&&b<=c?1:0,c<a&&c<b?1:0);
      }
      camera.lookAt(targetPoint);
      if(sunSample) {
        const light=sunSample(Number.isFinite(size.time)?Math.max(0,size.time):0);
        if(light&&typeof light==='object') {
          scratch.fromArray(vecOr(light.direction,baseDirection.toArray()));
          if(scratch.lengthSq()>1e-9) key.position.copy(floorCenter).addScaledVector(scratch.normalize(),7);
          key.color.copy(v2Color(light.color,vecOr(config.sun_color,[1,.97,.91])));
          key.intensity=lower(light.intensity,0,20,baseIntensity*lower(light.intensityScale,0,8,1));
        }
      }
      renderer.render(scene,camera);
    }
    draw.replaceProps=shade;
    // Existing regular renderer separately applies local offset. This stage
    // reads the final transformed local-mesh center/yaw in replaceProps.
    draw.setLocalTransform=()=>{};
    draw.setLocalOffset=()=>{};
    draw.dispose=dispose;
    const info=Object.freeze({asset:noAsset?null:'Glass Vase Flowers',filename:noAsset?null:'GlassVaseFlowers.glb',license:noAsset?null:'CC0',
      lightId,meshCount,materialCount:materials.size,texturedMaterialCount:texturedMaterials.size,
      embeddedImageCount:json?.images?.length||0,textures:texturedMaterials.size>0,dimensions:Object.freeze(dimensions),
      displayedVariant:noAsset?'procedural room':hasPhysicalPair?'glass transmission':'all meshes',assetOnly:true});
    return {draw,dispose,info};
  }catch(error) {
    dispose();
    throw error;
  }
}
