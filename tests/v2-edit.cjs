'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {createHash}=require('node:crypto');

const repo=path.resolve(__dirname,'..');
const bytes=rel=>fs.readFileSync(path.join(repo,rel));
const source=rel=>bytes(rel).toString('utf8');
const plain=obj=>JSON.parse(JSON.stringify(obj));
function load(rel,name){
  const sandbox=vm.createContext({Object});
  sandbox.window=sandbox;
  vm.runInContext(source(rel),sandbox,{filename:rel});
  const api=sandbox[name];
  assert.ok(api,name+' not exposed');
  return api;
}
function near(actual,expected,tolerance=1e-8){
  assert.ok(Number.isFinite(actual)&&Math.abs(actual-expected)<tolerance,`${actual} ≉ ${expected}`);
}
const hash=rel=>createHash('sha256').update(bytes(rel)).digest('hex');
test('scene edit moves reconcile with saved snapshots and are resettable/undoable',()=>{
  const {create,sanitize}=load('src/v2-blocking-state.js','motionCastV2BlockingState');
  const initial={'actor:relay':{dx:1,dz:-2}};
  const s=create(initial);
  initial['actor:relay'].dx=99;
  assert.deepEqual(plain(s.get('actor:relay')),{dx:1,dz:-2},'constructor must isolate input');
  assert.deepEqual(plain(s.get('actor:missing')),{dx:0,dz:0});
  assert.equal(s.undo(),false);
  assert.equal(s.move('actor:relay',{dx:-2,dz:1}),true);
  assert.equal(s.canUndo(),true);
  assert.deepEqual(plain(s.get('actor:relay')),{dx:-2,dz:1});
  const saved=s.snapshot();
  assert.ok(Object.isFrozen(saved));
  assert.ok(Object.isFrozen(saved['actor:relay']));
  assert.equal(s.reset(),true);
  assert.deepEqual(plain(s.get('actor:relay')),{dx:0,dz:0});
  assert.deepEqual(plain(saved['actor:relay']),{dx:-2,dz:1});
  assert.equal(s.undo(),true);
  assert.deepEqual(plain(s.get('actor:relay')),plain(saved['actor:relay']));
  const reloaded=create(saved);
  assert.deepEqual(plain(reloaded.get('actor:relay')),plain(saved['actor:relay']));
  const poisoned=JSON.parse('{"__proto__":{"dx":5,"dz":5},"actor:invalid":{"dx":"bogus","dz":null},"actor:valid":{"dx":2,"dz":-3}}');
  const clean=plain(sanitize(poisoned));
  assert.ok(!Object.hasOwn(clean,'__proto__'));
  assert.ok(!Object.hasOwn(clean,'actor:invalid'));
  assert.deepEqual(clean['actor:valid'],{dx:2,dz:-3});
  assert.equal(reloaded.move('actor:relay',{dx:Infinity,dz:0}),false);
  assert.deepEqual(plain(reloaded.get('actor:relay')),plain(saved['actor:relay']));
});

test('preview projection round-trips a floor point for landscape, square, and portrait views',()=>{
  const {project,plane}=load('src/v2-viewport-edit.js','motionCastV2ViewportEdit');
  const cam={eye:[3,2.4,6],target:[-.5,0,0],up:[0,1,0],fov:50,near:.1,far:40};
  const point=[-.1,0,-.8];
  for(const aspect of [16/9,1,9/16]){
    const p=project(cam,aspect,point);
    assert.ok(p&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1);
    const found=plane(cam,aspect,p.x,p.y,0);
    assert.ok(found);
    found.forEach((v,i)=>near(v,point[i]));
  }
  assert.equal(project(cam,1,[3,2.4,6]),null,'eye is in the near clip');
  const horizontal={eye:[0,2,5],target:[0,2,0],fov:50};
  assert.equal(plane(horizontal,1,.5,.5,0),null,'center ray parallel to plane');
});

test('preview picker prioritizes the nearest actual box on its ray',()=>{
  const {pick}=load('src/v2-viewport-edit.js','motionCastV2ViewportEdit');
  const camera={eye:[0,1,8],target:[0,1,0],fov:50,near:.25,far:20};
  const back={key:'prop:rear',x:0,y:1,z:0,w:2,h:2,d:2};
  const front={key:'actor:relay',x:0,y:1,z:3,w:1,h:2,d:1};
  const behind={key:'actor:other',x:0,y:1,z:9,w:1,h:2,d:.1};
  const offAxis={key:'prop:away',x:-8,y:1,z:4,w:1,h:1,d:1};
  assert.equal(pick(camera,1,.5,.5,[behind,back,offAxis,front]),front);
  assert.equal(pick(camera,1,.5,.5,[front,offAxis,back,behind]),front);
  assert.equal(pick(camera,1,.5,.5,[behind,offAxis]),null);
});

test('only generated or imported movable geometry groups, and edits do not mutate source bounds',()=>{
  const {groups,offset}=load('src/v2-edit-props.js','motionCastV2EditProps');
  const box=(name,x)=>({name,type:'box',center:[x,1,0],size:[2,2,2]});
  const imported={name:'My imported prop',type:'local-mesh',center:[4,0,3],triangles:[{points:[[0,0,0],[2,1,0],[0,2,2]],color:[0,0,0]}]};
  const doc={objects:[box('Backdrop',0),box('Gold console · Left foot',2),box('Gold console · Right foot',4),imported]};
  const original=plain(doc);
  const entries=groups(doc,1);
  const parts=entries.find(g=>g.indices.includes(1));
  assert.deepEqual(plain(parts.indices),[1,2]);
  assert.equal(parts.label,'Gold console');
  assert.equal(parts.x,3);
  assert.equal(parts.w,4);
  assert.equal(parts.y,1);
  assert.ok(!entries.some(g=>g.indices.includes(0)));
  const mesh=entries.find(g=>g.indices.includes(3));
  assert.deepEqual([mesh.x,mesh.y,mesh.z,mesh.w,mesh.h,mesh.d],[5,1,4,2,2,2]);
  const amended=offset(doc,entries,{[parts.key]:{dx:1.5,dz:-2},[mesh.key]:{dx:-2,dz:1},'prop:0':{dx:40,dz:40}});
  assert.deepEqual(plain(doc),original);
  assert.deepEqual(plain(amended.objects[0].center),[0,1,0]);
  assert.deepEqual(plain(amended.objects[1].center),[3.5,1,-2]);
  assert.deepEqual(plain(amended.objects[2].center),[5.5,1,-2]);
  assert.deepEqual(plain(amended.objects[3].center),[2,0,4]);
  assert.equal(amended.objects[3].triangles,imported.triangles,'mesh buffers should remain shared');
  assert.equal(groups(plain(doc),1).find(g=>g.indices.includes(3)).key,mesh.key,'the regrouped prop should keep its saved identity');
  const replacement={objects:[...doc.objects.slice(0,-1),{...imported,name:'An unrelated local prop'}]};
  assert.notEqual(groups(replacement,1).find(g=>g.indices.includes(3)).key,mesh.key,'an unrelated object in the same slot must not reuse imported prop offsets');
  const rebase=offset(doc,entries,{});
  assert.deepEqual(plain(rebase),original,'clearing offsets should restore the original scene');
});

test('drag projection matches the published V2 renderer camera uniforms, not an unrelated camera model',()=>{
  const calc=load('src/v2-viewport-edit.js','motionCastV2ViewportEdit');
  const view=load('src/v2-world-render.js','createWorldRenderer');
  const uniforms=new Map();
  const truthy=()=>({});
  let aspect=16/9;
  const gl={
    get drawingBufferWidth(){return 900*aspect;},
    drawingBufferHeight:900,
    createShader:truthy,createProgram:truthy,createBuffer:truthy,
    getShaderParameter:()=>true,getProgramParameter:()=>true,
    getAttribLocation:()=>0,getUniformLocation:(_,name)=>name,getParameter:()=>[5000,5000],
    isContextLost:()=>false,
    uniform3fv:(key,value)=>uniforms.set(key,[...value]),
    uniform3f:(key,...value)=>uniforms.set(key,value),
    uniform4f:(key,...value)=>uniforms.set(key,value),
  };
  const glStub=new Proxy(gl,{get(target,key){return key in target?target[key]:()=>{};}});
  const draw=view({getContext:()=>glStub,clientWidth:900,clientHeight:900},{objects:[]});
  const cam={eye:[3,7,8],target:[1,1,-1],up:[.2,1,-.25],fov:66,near:.15,far:100};
  const vertex=[.8,1.5,-.7];
  const dot=(a,b)=>a.reduce((acc,v,i)=>acc+v*b[i],0);
  for(const size of [16/9,4/3,9/16]){
    aspect=size;
    draw(cam,{width:900*aspect,height:900});
    const p=vertex.map((v,i)=>v-uniforms.get('eye')[i]);
    const d=dot(p,uniforms.get('cameraForward'));
    const perspective=uniforms.get('perspective');
    const expectedX=.5+.5*dot(p,uniforms.get('cameraRight'))*perspective[0]/d;
    const expectedY=.5-.5*dot(p,uniforms.get('cameraUp'))*perspective[1]/d;
    const rendered=calc.project(cam,aspect,vertex);
    near(rendered.x,expectedX);
    near(rendered.y,expectedY);
    near(rendered.depth,d);
  }
  draw.dispose();
});

function workspaceHarness(sharedStorage=new Map(),mobile=false,enableRegistry=false,indexedDB){
  class NodeStub {
    constructor(tag='div'){
      this.tagName=tag.toUpperCase();this.children=[];this.dataset={};this.attributes={};
      this.hidden=false;this.open=true;this.textContent='';this.value='';this.listeners=new Map();
      this.width=1280;this.height=720;this.clientWidth=900;this.clientHeight=620;
      this.style={setProperty(k,v){this[k]=v;},removeProperty(k){delete this[k];}};
      this.classList=new Set();this.classList.add=this.classList.add.bind(this.classList);
      this.classList.remove=this.classList.delete.bind(this.classList);
      this.classList.toggle=(k,on)=>on??!this.classList.has(k)?(this.classList.add(k),true):(this.classList.delete(k),false);
      this.captures=new Set();
    }
    append(...nodes){this.children.push(...nodes);}
    add(node){this.append(node);}
    replaceChildren(...nodes){this.children=nodes;}
    removeAttribute(key){delete this[key];}
    setAttribute(k,v){this.attributes[k]=String(v);}
    getAttribute(k){return this.attributes[k]??null;}
    toggleAttribute(k,on){if(on??!Object.hasOwn(this.attributes,k)){this.setAttribute(k,'');return true;}delete this.attributes[k];return false;}
    addEventListener(type,handler){const stack=this.listeners.get(type)||[];stack.push(handler);this.listeners.set(type,stack);}
    emit(type,details={}){
      const e={type,target:this,currentTarget:this,preventDefault(){},stopPropagation(){},stopImmediatePropagation(){},...details};
      for(const handler of this.listeners.get(type)||[])handler(e);
      return e;
    }
    setPointerCapture(id){this.captures.add(id);}
    hasPointerCapture(id){return this.captures.has(id);}
    releasePointerCapture(id){this.captures.delete(id);}
    getBoundingClientRect(){return {left:12,top:44,right:912,bottom:664,width:900,height:620};}
    scrollIntoView(){throw Error('Generating/editing a V2 scene must not scroll the page');}
    focus(opts){assert.equal(opts?.preventScroll,true,'focus must not scroll the generated workspace');}
    matches(selector){return selector.toLowerCase().split(',').includes(this.tagName.toLowerCase());}
    click(){this.emit('click');}
  }
  class OptionStub extends NodeStub{
    constructor(text='',value=''){super('option');this.textContent=text;this.value=String(value);}
  }
  const nodes=new Map();
  const $=id=>{if(!nodes.has(id)){const n=new NodeStub();n.id=id;nodes.set(id,n);}return nodes.get(id);};
  for(const id of ['v2-base','v2-locations','v2-props','v2-rig'])$(id).textContent='{}';
  const clip=$("reference-video-media");
  Object.assign(clip,{currentTime:0,duration:7,videoWidth:1280,readyState:3,paused:true,seeking:false,
    load(){this.currentTime=0;},pause(){this.paused=true;},play(){this.paused=false;return Promise.resolve();}});
  $('result').hidden=true;$('history').hidden=true;$('edit-tools').hidden=true;$('shot-map').hidden=true;
  let nextId=0;
  const pending=new Map();
  const document=new NodeStub('document'), tools=new Map();
  if(enableRegistry)document.modelContext={registerTool(t){tools.set(t.name,t);}};
  document.getElementById=$;
  document.createElement=tag=>new NodeStub(tag);
  document.createElementNS=(_ns,tag)=>new NodeStub(tag);
  document.createDocumentFragment=()=>new NodeStub('fragment');
  document.body=new NodeStub('body');
  const storageOps=[];
  const raf=fn=>{const id=++nextId;pending.set(id,fn);return id;};
  const sandbox=vm.createContext({
    document,AbortController,TextDecoder,indexedDB,Option:OptionStub,performance:{now:()=>0},console,matchMedia:()=>({matches:mobile}),
    localStorage:{getItem:k=>sharedStorage.get(k)??null,setItem(k,v){if(sandbox.failStorage)throw Error("Storage unavailable");storageOps.push(k);sharedStorage.set(k,v);}},
    requestAnimationFrame:raf,cancelAnimationFrame:id=>pending.delete(id),
    setTimeout,clearTimeout,navigator:{clipboard:{writeText:async text=>{sandbox.copied=text;}}},
    ResizeObserver:class {observe(){} disconnect(){}},
    innerWidth:1024,innerHeight:720,URL:{createObjectURL:()=> 'blob:tests',revokeObjectURL(){}}
  });
  sandbox.window=sandbox;
  sandbox.addEventListener=(type,cb)=>document.addEventListener(type,cb);
  vm.runInContext(`
    const planFor=prompt=>({title:prompt,world:'loft',aspect:16/9,fps:24,frames:90,actors:/No cast driving yard/.test(prompt)?[]:[{id:'relay',name:'Relay'},{id:'copper',name:'Copper'}],
      shots:[{start:0,end:45,kind:'wide',target:'both',motion:'orbit'},{start:45,end:90,kind:'close',target:'relay',motion:'push'}],
      dialogue:[],performance:[],warnings:[]});
    const prop=(name,x)=>({name,type:'box',center:[x,.5,0],size:[1,1,1],color:[.8,.4,.2]});
    const unchanged=doc=>({doc,assets:[],warnings:[]});
    window.motionCastV2Director={plan:planFor,benchmarkPrompt:'Benchmark'};
    window.motionCastV2CastPlan={apply:p=>p};
    window.motionCastV2Blueprint={parse:direction=>({direction,parts:[]}),compose:unchanged};
    window.motionCastV2Fabricator={compose:unchanged};
    window.motionCastV2Layout={place:doc=>unchanged({...doc,objects:[...doc.objects,prop('New lamp',2.7)]})};
    window.motionCastV2Stage={worldFor:p=>({objects:[prop('Unmovable room',7),...(/No cast driving yard/.test(p.title)?[{type:'plane',center:[0,0,0],size:[60,60],name:'Practice yard'}]:[])]}),
      cameraAt:(_,frame)=>({eye:[frame<45?0:.4,2.8,7],target:[0,1,0],fov:51}),
      actorsAt:(plan,frame)=>!plan.actors.length?[]:[{id:'relay',name:'Relay',x:-1,y:0,z:0,yaw:0,scale:1},{id:'copper',name:'Copper',x:1,y:0,z:0,yaw:0,scale:1}]};
    window.motionCastV2Export={prompt:plan=>JSON.stringify(plan),handoff:plan=>JSON.stringify(plan)};
    window.draws=[];window.geometries=[];window.nativeOffsets=[];window.vehicleActions=[];
    window.createWorldRenderer=(canvas,world)=>{
      if(window.failDraftRenderer&&canvas.id==='camera-draft-canvas')throw Error('No second renderer');
      const draw=(camera,options)=>{canvas.width=options.width;canvas.height=options.height;window.draws.push({camera,options,canvasId:canvas.id,world});};
      draw.replaceProps=objects=>window.geometries.push(objects);
      draw.setLocalOffset=(...offset)=>window.nativeOffsets.push(offset);
      let selectedVehicle=null;
      draw.startVehicle=id=>{selectedVehicle=id;window.vehicleActions.push({start:id});return true;};
      draw.vehiclePose=pose=>{window.vehicleActions.push({id:selectedVehicle,...pose});return true;};
      draw.stopVehicle=()=>{window.vehicleActions.push({stop:selectedVehicle});selectedVehicle=null;};
      draw.dispose=()=>{};return draw;
    };
  `,sandbox,{filename:'workspace-test-doubles'});
  for(const name of ['v2-blocking-state','v2-viewport-edit','v2-edit-props','v2-requested-cast','v2-scene-lighting','v2-sun-track','v2-followups','v2-camera-map','v2-camera-draft','v2-actor-timing-draft','v2-game-mode','v2-relay-run','v2-vehicle-control','v2-take','v2-mp4-render','v2-release-demos','v2-foot-gait','v2-blocking-sequence','v2-movement-review','v2-dynamic-blocking','v2-performance-presets','v2-performance-queue','v2-glb','v2-scene-builder','v2-reference-video','v2-workspace'])
    vm.runInContext(source('src/'+name+'.js'),sandbox,{filename:'src/'+name+'.js'});
  const flush=(now=16)=>{for(const [id,fn] of [...pending])if(pending.delete(id))fn(now);};
  const generate=prompt=>{$('scene').value=prompt;$('direction').emit('submit');flush();assert.equal($('feedback').textContent,'');assert.equal($('player-error').textContent,'');};
  return {$,flush,generate,sharedStorage,storageOps,sandbox,tools};
}

test('generated MotionCast V2 keeps editing and playback in the player with a fixed viewport',()=>{
  const html=source('src/v2.html'), js=source('src/v2-workspace.js');
  const lock=html.match(/body:has\(#result:not\(\[hidden\]\)\)\s*\{[^}]+\}/)?.[0];
  assert.ok(lock,'lock applies when a scene has been generated');
  assert.match(lock,/height:\s*100dvh/);
  assert.match(lock,/overflow:\s*hidden/);
  assert.match(html,/<details\b[^>]+id="direction-dock"/);
  assert.match(html,/#scene-tools\s*\{[^}]*overflow:\s*auto/);
  const player=html.slice(html.indexOf('id="player"'),html.indexOf('id="player-error"'));
  for(const id of ['picture','edit-target','edit-left','edit-right','edit-near','edit-far','edit-undo','edit-reset','seek','full'])
    assert.ok(player.includes(`id="${id}"`),id+' must remain accessible inside fullscreen');
  assert.match(html,/(?:#picture|[.]surface canvas)[^{]*\{[^}]*touch-action:\s*none/);
  assert.doesNotMatch(js,/\.scrollIntoView\s*\(/);
});

const historyKey='motioncast.oss.workspace.v1';
const latestCast=(sandbox,id)=>sandbox.draws.at(-1)?.options.characters.find(a=>a.id===id);
const savedScene=({sharedStorage},prompt)=>JSON.parse(sharedStorage.get(historyKey)).find(e=>e.prompt===prompt);
function pointerAt(harness,point,id=7){
  const { $,sandbox }=harness;
  const camera=sandbox.draws.at(-1).camera;
  const canvas=$('picture'), r=canvas.getBoundingClientRect(), aspect=canvas.width/canvas.height;
  const w=Math.min(r.width,r.height*aspect),v=w/aspect;
  const p=sandbox.motionCastV2ViewportEdit.project(camera,aspect,point);
  assert.ok(p);
  return {clientX:r.left+(r.width-w)/2+p.x*w,clientY:r.top+(r.height-v)/2+p.y*v,pointerId:id,button:0};
}

test('real V2 workspace wiring selects in the painted canvas, drafts and commits a move, scrubs, and restores exact-prompt placements',async()=>{
  const h=workspaceHarness(), {$,sandbox,generate,flush}=h;
  const prompt='A loft with Relay and Copper and one lamp';
  generate(prompt);
  assert.equal($('result').hidden,false);
  assert.ok($('edit-target').children.some(o=>o.value==='actor:relay'));
  assert.ok($('edit-target').children.some(o=>o.textContent==='New lamp'));
  assert.ok(!($('edit-target').children.some(o=>o.textContent==='Unmovable room')));
  assert.equal($('edit-tools').hidden,false,'generated scenes must surface nudge/Undo and Reset controls');

  const bad={clientX:420,clientY:45,pointerId:6,button:0}; // Top letterbox, not stage.
  $('picture').emit('pointerdown',bad);
  assert.equal($('edit-target').value,'');
  assert.equal($('picture').hasPointerCapture(6),false);
  const from=pointerAt(h,[-1,.45,0]);
  const to={...from,clientX:from.clientX+32,clientY:from.clientY-8};
  $('picture').emit('pointerdown',from);
  assert.equal($('edit-target').value,'actor:relay');
  assert.ok($('picture').hasPointerCapture(7));
  $('picture').emit('pointermove',to);
  flush();
  assert.ok(Math.abs(latestCast(sandbox,'relay').x+1)>.08,'the actor preview must move');
  assert.deepEqual(savedScene(h,prompt).blocking,{},'uncommitted drag must not mutate history');
  $('picture').emit('pointercancel',to);
  assert.equal(latestCast(sandbox,'relay').x,-1,'cancel must remove the visual move');

  $('picture').emit('pointerdown',from);
  $('picture').emit('pointermove',to);
  flush();
  $('picture').emit('pointerup',to);
  const offset=savedScene(h,prompt).blocking['actor:relay'];
  assert.ok(Math.abs(offset.dx)>.08);
  near(latestCast(sandbox,'relay').x,-1+offset.dx);
  near(latestCast(sandbox,'relay').z,offset.dz);

  $('seek').value='51';$('seek').emit('input');
  near(latestCast(sandbox,'relay').x,-1+offset.dx);
  assert.match($('time').textContent,/f52/,'scrub advances timeline without losing the move');
  $('copy-prompt').click();
  await Promise.resolve();
  const copied=JSON.parse(sandbox.copied);
  assert.deepEqual(copied.blocking['actor:relay'],offset);
  assert.deepEqual(copied.placementEdits.find(e=>e.id==='actor:relay'),{id:'actor:relay',label:'Relay',...offset});

  generate(prompt+' revised');
  assert.equal(latestCast(sandbox,'relay').x,-1,'a changed prompt must not inherit old placement edits');
  assert.deepEqual(savedScene(h,prompt+' revised').blocking,{});
  const reloaded=workspaceHarness(h.sharedStorage);
  const option=reloaded.$('saved').children.find(o=>o.textContent===prompt);
  assert.ok(option,'saved scene should be available after reload');
  reloaded.$('saved').value=option.value;
  reloaded.$('restore').click();
  near(latestCast(reloaded.sandbox,'relay').x,-1+offset.dx);
  assert.ok([...h.storageOps,...reloaded.storageOps].every(k=>k===historyKey),'editing may write only to the V2 storage namespace');
});

test('workspace nudge and Undo move only the selected added prop and leave cast untouched',()=>{
  const h=workspaceHarness(new Map(),true), {$,sandbox,generate}=h;
  const prompt='Scene with Relay and Copper and a movable lamp';
  generate(prompt);
  assert.equal($('direction-dock').open,false,'mobile closes the prompt drawer after generation');
  const lamp=$('edit-target').children.find(o=>o.textContent==='New lamp');
  assert.ok(lamp);
  $('edit-target').value=lamp.value;
  $('edit-target').emit('change');
  $('edit-right').click();
  near(sandbox.geometries.at(-1).find(o=>o.name==='New lamp').center[0],2.85);
  near(sandbox.geometries.at(-1).find(o=>o.name==='Unmovable room').center[0],7);
  near(latestCast(sandbox,'relay').x,-1);
  assert.equal($('edit-undo').disabled,false);
  assert.deepEqual(savedScene(h,prompt).blocking[lamp.value],{dx:.15,dz:0});
  $('edit-undo').click();
  near(sandbox.geometries.at(-1).find(o=>o.name==='New lamp').center[0],2.7);
  assert.deepEqual(savedScene(h,prompt).blocking,{});
  $('edit-left').click();
  $('edit-reset').click();
  near(sandbox.geometries.at(-1).find(o=>o.name==='New lamp').center[0],2.7);
});

test('dragging an imported model changes its draw only and never reuploads its mesh',()=>{
  const model={name:'Imported sample',type:'local-mesh',center:[1,0,2],
    triangles:[{points:[[0,0,0],[.5,0,0],[0,.5,0]],color:[.6,.7,.8]}]};
  const base={name:'Base set',type:'box',center:[0,0,0],size:[1,1,1],color:[.2,.3,.4]};
  const draws=[],uploads=[];
  let bufferCount=0,boundBuffer,localOffset=[0,0,0];
  const gl={
    drawingBufferWidth:1280,drawingBufferHeight:720,
    createShader:()=>({}),createProgram:()=>({}),createBuffer:()=>++bufferCount,
    getShaderParameter:()=>true,getProgramParameter:()=>true,
    getAttribLocation:()=>0,getUniformLocation:(_,name)=>name,
    getParameter:()=>[16384,16384],isContextLost:()=>false,
    bindBuffer:(_,b)=>{boundBuffer=b;},
    bufferData:(_,data)=>{uploads.push([boundBuffer,data.length]);},
    uniform3fv:(key,value)=>{if(key==='localOffset')localOffset=[...value];},
    drawArrays:(_,__,count)=>{draws.push({buffer:boundBuffer,count,localOffset:[...localOffset]});},
  };
  const glStub=new Proxy(gl,{get(target,key){return key in target?target[key]:()=>{};}});
  const box=vm.createContext({});box.window=box;
  vm.runInContext(source('src/v2-world-render.js'),box);
  box.createMotionCastCharacterDrawer=()=>({draw(){draws.push({localOffset:[...localOffset],cast:true});},dispose(){}});
  const renderer=box.createWorldRenderer({getContext:()=>glStub,clientWidth:1280,clientHeight:720},{objects:[base,model]});
  const originalUploadCount=uploads.length;
  renderer.setLocalOffset(2.3,-.6);
  renderer({eye:[0,2,6],target:[0,1,0],fov:50});
  assert.equal(uploads.length,originalUploadCount);
  assert.equal(draws.length,4);
  assert.deepEqual(draws[1].localOffset,[0,0,0],'base world stays still');
  assert.deepEqual(draws[2].localOffset,[2.3,0,-.6],'imported-model draw receives X/Z transform');
  assert.equal(draws[2].count,3,'one triangle from fixture GLB mesh');
  assert.deepEqual(draws[3],{localOffset:[0,0,0],cast:true},'cast must not inherit local mesh transform');
  renderer.dispose();
});

test("browser-agent tools expose and validate a complete pause-to-cut take",async()=>{
  const h=workspaceHarness(new Map(),false,true);
  const call=async(name,args={})=>JSON.parse((await h.tools.get("motioncast_"+name).execute(args)).content[0].text);
  assert.equal(h.tools.size,7);
  assert.equal((await call("visual_guide")).ok,true);
  const generated=await call("scene",{revision:0,action:"generate",direction:"8-second Film Loft. Relay and Copper."});
  assert.equal(generated.ok,true);
  const rev=generated.state.revision;
  const stale=await call("seek",{revision:rev-1,frame:5});
  assert.equal(stale.ok,false);
  const sought=await call("seek",{revision:rev,frame:5});
  assert.equal(sought.state.frame,5);
  const running=await call("take",{revision:sought.state.revision,action:"start"});
  const paused=await call("take",{revision:running.state.revision,action:"pause"});
  assert.equal(paused.state.take.nextFrame,6);
  const angled=await call("take",{revision:paused.state.revision,action:"preview_angle",angle:"left"});
  assert.equal(angled.state.frame,paused.state.frame);
  assert.deepEqual(angled.state.take.cuts,[]);
  const resumed=await call("take",{revision:angled.state.revision,action:"resume"});
  assert.deepEqual(resumed.state.take.cuts,[{frame:6,angle:"left"}]);
  const ready=await call("take",{revision:resumed.state.revision,action:"finish"});
  assert.equal(ready.state.take.state,"ready");
  assert.equal(ready.state.take.startFrame,5);
  assert.equal(ready.state.take.endFrameExclusive,7);
});

test("release demo buttons prefill only, keep the active timeline, and restore the draft",()=>{
  const h=workspaceHarness();
  const { $ }=h;
  $('scene').value="Unsent draft";
  $('release-latest').emit("click");
  assert.equal($('result').hidden,true);
  assert.match($('scene').value,/12-second empty scene in the Film Loft/);
  assert.match($('release-message').textContent,/V104.*Generate Scene/);
  assert.equal(h.sharedStorage.size,0);
  $('release-restore').emit("click");
  assert.equal($('scene').value,"Unsent draft");
  h.generate("Film Loft, Relay and Copper");
  $('seek').value=49;$('seek').emit('input');
  const saved=h.sharedStorage.get(historyKey);
  $('scene').value="Draft with open scene";
  $('release-select').value=97;
  $('release-load').emit("click");
  assert.match($('release-message').textContent,/V97.*Generate New Scene/);
  assert.equal($('seek').value,49);
  assert.equal(h.sharedStorage.get(historyKey),saved);
  $('release-restore').emit("click");
  assert.equal($('scene').value,"Draft with open scene");
});

function draftFrame(h,value){
  h.$("seek").value=value;h.$("seek").emit("input");h.flush();
}
function draftAdjust(h,field="orbit",value=28){
  h.$("camera-draft-"+field).value=value;h.$("camera-draft-"+field).emit("input");h.flush();
}
function cameraDraw(h,id){return h.sandbox.draws.findLast(d=>d.canvasId===id);}
function comparison(h){
  h.$("camera-draft-toggle").emit("click");h.flush();
  assert.equal(h.$("camera-draft-controls").hidden,false,h.$("camera-draft-notice").textContent);
  assert.equal(h.$("surface").inert,true);
  assert.deepEqual(plain(cameraDraw(h,"picture").camera),plain(cameraDraw(h,"camera-draft-canvas").camera),"initial draft and reference at the same frame");
}

test("real camera comparison keeps the reference and saved plan still, then applies one local key",()=>{
  const h=workspaceHarness(), { $,sandbox,generate,storageOps,sharedStorage }=h;
  const prompt="Draft proof loft with Relay and Copper";
  generate(prompt);draftFrame(h,19);
  $("copy-handoff").click();const baseline=sandbox.copied;
  const before=sharedStorage.get(historyKey),writes=storageOps.length;
  comparison(h);
  const reference=cameraDraw(h,"picture");
  draftAdjust(h,"orbit",29);draftAdjust(h,"pan",.8);draftAdjust(h,"dolly",-25);
  const proposed=cameraDraw(h,"camera-draft-canvas");
  assert.equal($("seek").value,19);assert.equal(proposed.options.time,19/24);
  assert.equal(reference.options.time,proposed.options.time);
  assert.deepEqual(plain(reference.options.characters),plain(proposed.options.characters));
  assert.deepEqual(plain(reference.world),plain(proposed.world));
  assert.notDeepEqual(plain(reference.camera),plain(proposed.camera));
  assert.deepEqual(plain(cameraDraw(h,"picture").camera),plain(reference.camera));
  assert.equal(storageOps.length,writes);assert.equal(sharedStorage.get(historyKey),before);
  $("copy-handoff").click();assert.equal(sandbox.copied,baseline);
  $("camera-draft-apply").click();
  const changes=savedScene(h,prompt).cameraEdits;
  assert.equal(storageOps.length,writes+1);
  assert.deepEqual(changes[0].map(k=>k.frame),[19]);assert.equal($("seek").value,19);
  assert.equal($("camera-draft-controls").hidden,true);assert.equal($("surface").inert,false);
  assert.deepEqual(plain(cameraDraw(h,"picture").camera),plain(proposed.camera));
  draftFrame(h,20);
  assert.notDeepEqual(plain(cameraDraw(h,"picture").camera),plain(reference.camera));
  const next=workspaceHarness(sharedStorage);
  next.$("saved").value=0;next.$("restore").click();next.flush();draftFrame(next,19);
  assert.deepEqual(plain(cameraDraw(next,"picture").camera),plain(proposed.camera));
});

test("discard, Escape, timeline change and second renderer failure never save a draft",()=>{
  const h=workspaceHarness(),{$,sandbox,generate,storageOps,sharedStorage}=h;
  generate("Escape proof loft with Relay");draftFrame(h,15);
  const before=sharedStorage.get(historyKey),count=storageOps.length,reference=plain(cameraDraw(h,"picture").camera);
  for(const end of [
    ()=>$("camera-draft-discard").click(),
    ()=>$("player").emit("keydown",{key:"Escape",target:$("camera-draft-orbit")}),
    ()=>draftFrame(h,16)
  ]){
    comparison(h);draftAdjust(h,"aim",.9);end();
    assert.equal($("camera-draft-controls").hidden,true);assert.equal($("surface").inert,false);
    assert.deepEqual(plain(cameraDraw(h,"picture").camera),reference);
    assert.equal(sharedStorage.get(historyKey),before);assert.equal(storageOps.length,count);
  }
  sandbox.failDraftRenderer=true;$("camera-draft-toggle").click();
  assert.equal($("camera-draft-controls").hidden,true);
  assert.match($("camera-draft-notice").textContent,/unchanged/i);
  assert.equal($("player-error").textContent,"");draftFrame(h,17);
  assert.equal(cameraDraw(h,"picture").options.time,17/24);
});

test("stack comparison keys only the scene-two local frame and cannot apply after scrubbing into scene one",()=>{
  const h=workspaceHarness(),{$,sandbox,generate,storageOps,sharedStorage}=h;
  generate("Stack camera opening");$("scene").value="Stack camera second location";$("append-scene").click();h.flush();
  assert.match($("overview").textContent,/2 scenes/);
  const get=()=>JSON.parse(sharedStorage.get(historyKey)).find(e=>e.sceneClips);
  const beforeStack=structuredClone(get());
  draftFrame(h,12);const first=plain(cameraDraw(h,"picture").camera);
  draftFrame(h,102);comparison(h);
  const ref=cameraDraw(h,"picture");
  draftAdjust(h,"orbit",36);
  const pro=cameraDraw(h,"camera-draft-canvas");
  assert.equal(ref.options.time,12/24);assert.equal(pro.options.time,12/24);
  assert.deepEqual(plain(ref.options.characters),plain(pro.options.characters));
  assert.deepEqual(get(),beforeStack);
  draftFrame(h,12);$("camera-draft-apply").click();
  assert.equal($("camera-draft-controls").hidden,true);assert.deepEqual(get(),beforeStack);
  draftFrame(h,102);comparison(h);
  draftAdjust(h,"orbit",36);const valid=plain(cameraDraw(h,"camera-draft-canvas").camera);
  const n=storageOps.length;$("camera-draft-apply").click();
  assert.equal(storageOps.length,n+1);assert.deepEqual(get().sceneClips[0],beforeStack.sceneClips[0]);
  assert.deepEqual(get().sceneClips[1].cameraEdits[0].map(k=>k.frame),[12]);
  assert.deepEqual(plain(cameraDraw(h,"picture").camera),valid);
  draftFrame(h,12);assert.deepEqual(plain(cameraDraw(h,"picture").camera),first);
});

test("MP4 download path closes comparison and renders only the saved camera",async()=>{
  const h=workspaceHarness(),{$,sandbox,generate,storageOps}=h;
  generate("MP4 excludes draft camera");draftFrame(h,16);
  comparison(h);draftAdjust(h,"pan",.95);
  const unchanged=plain(cameraDraw(h,"picture").camera), changed=plain(cameraDraw(h,"camera-draft-canvas").camera);
  assert.notDeepEqual(unchanged,changed);
  const writes=storageOps.length;
  $("mp4-rate").value="30";$("mp4-size").value="720";$("mp4-captions").checked=false;
  let exported;
  sandbox.motionCastV2MP4Encode={async encode(pipeline){
    pipeline.renderFrame(null,20);
    exported=plain(sandbox.draws.at(-1).camera);
    return {size:100};
  }};
  $("mp4-start").click();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(exported,unchanged);
  assert.equal($("camera-draft-controls").hidden,true);
  assert.equal($("seek").value,16);assert.equal(storageOps.length,writes);
  assert.match($("mp4-status").textContent,/MP4 ready/);
});

function timingForFirst(h){
  h.$("perf-open").click();h.flush();
  const row=h.$("perf-list").children[0], button=row?.children.find(e=>e.textContent==="Timing");
  assert.ok(button,"timeline cue exposes the Timing action");
  button.click();h.flush();
  assert.equal(h.$("actor-timing-controls").hidden,false);
  assert.equal(h.$("surface").inert,true);
}
function timingStart(h,seconds){
  h.$("actor-timing-start").value=String(seconds);h.$("actor-timing-start").emit("input");h.flush();
}
test("timing comparison resamples one cue on a separate canvas, then applies and persists only that cue",()=>{
  const h=workspaceHarness(),{$,sandbox,generate,sharedStorage,storageOps}=h;
  const prompt="10 seconds featuring Relay and Copper. At 0.5 seconds, Movement Relay: shrug. At 2 seconds, Movement Copper: shrug.";
  generate(prompt);draftFrame(h,26);
  $("copy-handoff").click();const before=sandbox.copied,beforeStorage=sharedStorage.get(historyKey),writes=storageOps.length;
  timingForFirst(h);
  const original=cameraDraw(h,"picture");
  assert.deepEqual(plain(original.options.characters),plain(cameraDraw(h,"camera-draft-canvas").options.characters));
  timingStart(h,1.2);
  const draft=cameraDraw(h,"camera-draft-canvas");
  assert.equal(draft.options.time,26/24);assert.equal($("seek").value,26);
  assert.deepEqual(plain(draft.camera),plain(original.camera));
  assert.notDeepEqual(plain(draft.options.characters[0]),plain(original.options.characters[0]));
  assert.deepEqual(plain(draft.options.characters[1]),plain(original.options.characters[1]));
  assert.deepEqual(plain(cameraDraw(h,"picture").options.characters),plain(original.options.characters));
  $("copy-handoff").click();assert.equal(sandbox.copied,before);
  assert.equal(sharedStorage.get(historyKey),beforeStorage);assert.equal(storageOps.length,writes);
  $("actor-timing-apply").click();
  assert.equal($("actor-timing-controls").hidden,true);assert.equal($("seek").value,26);
  assert.equal(storageOps.length,writes+1);
  assert.deepEqual(savedScene(h,prompt).promptTiming,[{key:"relay|12|shrug",startFrame:29}]);
  const after=plain(cameraDraw(h,"picture").options.characters);
  assert.deepEqual(after,plain(draft.options.characters));
  const reopened=workspaceHarness(sharedStorage);
  reopened.$("saved").value=0;reopened.$("restore").click();reopened.flush();draftFrame(reopened,26);
  assert.deepEqual(plain(cameraDraw(reopened,"picture").options.characters),after);
});
test("timing preview rejects overlap, invalid frames, and drops uncommitted changes on discard or scrub",()=>{
  const h=workspaceHarness(),{$,generate,sharedStorage,storageOps}=h;
  generate("10 seconds starring Relay. At 0.5 seconds, Movement Relay: shrug. At 2 seconds, Movement Relay: shrug.");
  draftFrame(h,26);
  const before=sharedStorage.get(historyKey), writes=storageOps.length;
  timingForFirst(h);timingStart(h,1.5);
  assert.equal($("actor-timing-apply").disabled,true);
  assert.match($("actor-timing-status").textContent,/overlap/);
  timingStart(h,3);
  assert.equal($("actor-timing-apply").disabled,true);
  assert.match($("actor-timing-status").textContent,/outside/);
  timingStart(h,.2);
  assert.equal($("actor-timing-apply").disabled,false);
  $("actor-timing-discard").click();
  assert.equal($("actor-timing-controls").hidden,true);
  timingForFirst(h);timingStart(h,.2);draftFrame(h,25);
  assert.equal($("actor-timing-controls").hidden,true);assert.equal($("surface").inert,false);
  assert.equal(sharedStorage.get(historyKey),before);assert.equal(storageOps.length,writes);
});
test("retiming an added cue rewrites only its panel slot; a failed renderer leaves reference intact",()=>{
  const h=workspaceHarness(),{$,sandbox,generate,sharedStorage,storageOps}=h;
  const prompt="10 seconds starring Relay and Copper.";
  generate(prompt);draftFrame(h,10);
  $("perf-open").click();$("perf-actor").value="relay";$("perf-preset").value="shrug";
  $("perf-add").click();$("perf-close").click();draftFrame(h,20);
  timingForFirst(h);timingStart(h,.875);
  $("actor-timing-apply").click();
  assert.equal(savedScene(h,prompt).movementCues[0].startFrame,21);
  assert.deepEqual(savedScene(h,prompt).promptTiming,[]);
  const copy=sharedStorage.get(historyKey), n=storageOps.length;
  sandbox.failDraftRenderer=true;
  $("perf-open").click();$("perf-list").children[0].children.find(e=>e.textContent==="Timing").click();
  assert.equal($("actor-timing-controls").hidden,true);assert.equal($("surface").inert,false);
  assert.match($("camera-draft-notice").textContent,/unchanged/);assert.equal(storageOps.length,n);
  assert.equal(sharedStorage.get(historyKey),copy);
});

test("retiming must not silently activate a different previously skipped cue",()=>{
  const h=workspaceHarness(),{$,generate,sharedStorage,storageOps}=h;
  // First shrug ends ~1.75s; the second was skipped because it overlaps it.
  const prompt="10 seconds starring Relay. At 0.5 seconds, Movement Relay: shrug. At 1 second, Movement Relay: shrug.";
  generate(prompt);draftFrame(h,22);
  const before=sharedStorage.get(historyKey),writes=storageOps.length;
  timingForFirst(h);
  assert.equal($("perf-list").children.length,1,"only the first cue was active");
  timingStart(h,2.35);
  assert.equal($("actor-timing-apply").disabled,true);
  assert.match($("actor-timing-status").textContent,/change whether another movement runs/);
  $("actor-timing-apply").click();
  assert.equal(storageOps.length,writes);assert.equal(sharedStorage.get(historyKey),before);
});

test("cached timing row still opens after blocking recompiles the same cue ID",()=>{
  const h=workspaceHarness(),{$,generate}=h;
  generate("10 seconds starring Relay. At 0.5 seconds, Movement Relay: shrug.");
  draftFrame(h,26);$("perf-open").click();
  const row=$("perf-list").children[0];
  $("edit-target").value="actor:relay";$("edit-target").emit("change");$("edit-right").click();h.flush();
  assert.equal($("perf-list").children[0],row,"same ID retains the existing Timing button");
  row.children.find(e=>e.textContent==="Timing").click();
  assert.equal($("actor-timing-controls").hidden,false);
});

test("timing applies for the current session but does not claim storage succeeded",()=>{
  const h=workspaceHarness(),{$,sandbox,generate,sharedStorage,storageOps}=h;
  const prompt="10 seconds starring Relay. At 0.5 seconds, Movement Relay: shrug.";
  generate(prompt);draftFrame(h,26);timingForFirst(h);timingStart(h,1.2);
  const expected=plain(cameraDraw(h,"camera-draft-canvas").options.characters);
  const before=sharedStorage.get(historyKey),writes=storageOps.length;
  sandbox.failStorage=true;$("actor-timing-apply").click();
  assert.match($("camera-draft-notice").textContent,/session.*History couldn’t be saved/);
  assert.equal(sharedStorage.get(historyKey),before);assert.equal(storageOps.length,writes);
  assert.deepEqual(plain(cameraDraw(h,"picture").options.characters),expected);
  assert.deepEqual(savedScene(h,prompt).promptTiming,[]);
});

function mockShelfStorage(rows=new Map()){
  const db={
    createObjectStore(){},
    transaction(_,mode){
      const tx={objectStore:()=>({
        getAll(_query,limit){const req={};queueMicrotask(()=>{req.result=[...rows.values()].slice(0,limit);req.onsuccess();});return req;},
        put(row){assert.equal(mode,'readwrite');rows.set(row.id,row);queueMicrotask(()=>tx.oncomplete());}
      })};
      return tx;
    }
  };
  return {rows,open(){const q={};queueMicrotask(()=>{q.result=db;q.onsuccess();});return q;}};
}
const settleShelf=()=>new Promise(resolve=>setImmediate(resolve));
function builderGLB(name,color){
  const bin=Buffer.alloc(36);
  [0,0,0,2,0,0,.5,1,.5].forEach((v,i)=>bin.writeFloatLE(v,i*4));
  let json=Buffer.from(JSON.stringify({asset:{version:"2.0"},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],
    meshes:[{primitives:[{attributes:{POSITION:0},material:0}]}],materials:[{pbrMetallicRoughness:{baseColorFactor:[...color,1]}}],
    buffers:[{byteLength:36}],bufferViews:[{buffer:0,byteLength:36}],accessors:[{bufferView:0,componentType:5126,count:3,type:"VEC3"}]}));
  json=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]);
  const head=Buffer.alloc(20),chunk=Buffer.alloc(8);
  [0x46546c67,2,20+json.length+8+bin.length,json.length,0x4e4f534a].forEach((v,i)=>head.writeUInt32LE(v,i*4));
  chunk.writeUInt32LE(bin.length,0);chunk.writeUInt32LE(0x004e4942,4);
  const b=Buffer.concat([head,json,chunk,bin]);
  return {name:name+".glb",size:b.length,arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)};
}
const sceneProps=sandbox=>sandbox.geometries.at(-1).filter(o=>o.type==="shelf-mesh");
test('Scene Builder imports two local GLBs, independently transforms copies, and restores a different scene without moving the playhead',async()=>{
  const indexedDB=mockShelfStorage(),h=workspaceHarness(new Map(),false,false,indexedDB);
  const { $,sandbox,generate,sharedStorage}=h;
  const prompt="Set dressing rehearsal";
  await settleShelf();generate(prompt);
  $('seek').value=36;$('seek').emit('input');
  $('builder-open').emit('click');assert.equal($('builder-panel').hidden,false);
  const red=builderGLB('Red rover',[1,0,0]),mint=builderGLB('Mint crate',[0,1,0]);
  $('builder-files').files=[red,mint];$('builder-files').emit('change');
  await settleShelf();assert.equal(indexedDB.rows.size,2);
  assert.match($('builder-status').textContent,/Red rover, Mint crate/);
  const options=$('builder-asset').children;
  $('builder-asset').value=options.find(o=>o.textContent.startsWith('Red rover')).value;
  $('builder-place').emit('click');
  $('builder-duplicate').emit('click');
  $('builder-asset').value=options.find(o=>o.textContent.startsWith('Mint crate')).value;
  $('builder-place').emit('click');
  const before=sceneProps(sandbox);
  assert.equal(before.length,3);
  assert.equal(before[0].triangles,before[1].triangles,'copies reuse parsed GLB triangle data');
  assert.notEqual(before[0].shelfId,before[1].shelfId,'copies have independent identity');
  const [red1,red2,crate]=before;
  $('builder-instance').value=red2.shelfId;$('builder-instance').emit('change');
  $('builder-x').value='4.5';$('builder-yaw').value='60';$('builder-scale').value='1.3';
  $('builder-transform').emit('submit');
  const after=sceneProps(sandbox);
  assert.deepEqual(plain(after[0]),plain(red1));assert.deepEqual(plain(after[2]),plain(crate));
  assert.deepEqual([after[1].center[0],after[1].yaw,after[1].meshScale],[4.5,60,1.3]);
  assert.equal($('seek').value,36);
  const saved=savedScene(h,prompt).builderPlacements;
  assert.equal(saved.length,3);assert.equal(saved[1].x,4.5);
  assert.doesNotMatch(sharedStorage.get(historyKey),/"triangles"|"raw"/);
  const reload=workspaceHarness(sharedStorage,false,false,indexedDB);
  const box=reload.$("saved");box.value="0";reload.$("restore").emit("click");
  await settleShelf();
  assert.deepEqual(plain(sceneProps(reload.sandbox)),plain(after));
  reload.$("builder-open").emit("click");
  assert.equal(reload.$("builder-asset").children.length,3);
  reload.$("builder-instance").value=red2.shelfId;reload.$("builder-instance").emit("change");
  reload.$("builder-remove").emit("click");
  assert.deepEqual(plain(sceneProps(reload.sandbox)),plain([red1,crate]));
  assert.equal(indexedDB.rows.size,2,'removing a placement leaves its shelf model');
  reload.generate("Empty new set");
  assert.equal(sceneProps(reload.sandbox).length,0,'a new scene starts without the other scene’s placements');
});
test('Scene Builder degrades honestly to this tab when no IndexedDB is available', async()=>{
  const h=workspaceHarness(),{ $,sandbox,generate }=h;
  generate("Tab only");$("builder-open").emit("click");
  $("builder-files").files=[builderGLB("Folding chair",[.25,.25,.25])];$("builder-files").emit("change");
  await settleShelf();assert.match($("builder-status").textContent,/this tab only/);
  $("builder-place").emit("click");assert.equal(sceneProps(sandbox).length,1);assert.match($("builder-status").textContent,/only available in this tab/);
});

test('saved vehicle modes enable no-cast Game Mode; keyboard steering, lift, and follow stay temporary',async()=>{
  const indexedDB=mockShelfStorage(),h=workspaceHarness(new Map(),false,false,indexedDB);
  const { $,sandbox,generate,sharedStorage,flush}=h;
  const prompt="No cast driving yard";
  await settleShelf();generate(prompt);
  $('seek').value=32;$('seek').emit('input');
  const initialCamera=plain(sandbox.draws.at(-1).camera);
  $('builder-open').emit('click');
  $('builder-files').files=[builderGLB('Practice rover',[1,0,0]),builderGLB('Practice shuttle',[0,1,0])];
  $('builder-files').emit('change');await settleShelf();
  const opts=$('builder-asset').children;
  function place(label,mode){
    $('builder-asset').value=opts.find(item=>item.textContent.startsWith(label)).value;
    $('builder-place').emit('click');
    $('builder-control').value=mode;$('builder-control').emit('change');
    $('builder-front').value='minus-z';$('builder-transform').emit('submit');
    assert.match($('builder-status').textContent,new RegExp("now "+mode));
    return savedScene(h,prompt).builderPlacements.at(-1);
  }
  const rover=place("Practice rover","drive"), shuttle=place("Practice shuttle","fly");
  assert.equal($('game-toggle').hidden,false);
  const sceneJSON=sharedStorage.get(historyKey), beforeProps=plain(sceneProps(sandbox));
  $('builder-close').emit('click');$('game-toggle').emit('click');
  const select=row=>{$('game-pick').value='vehicle:'+row.id;$('game-pick').emit('change');};
  const key=(type,code)=>sandbox.document.emit(type,{code,target:$('picture')});
  let tick=100;
  const frames=n=>{for(let i=0;i<n;i++){flush(tick);tick+=40;}};
  select(rover);assert.match($('game-actor').textContent,/Driving Practice rover/);
  const first=sandbox.vehicleActions.at(-1), firstCam=plain(sandbox.draws.at(-1).camera);
  assert.ok(firstCam.eye[2]>first.z,"chase must begin behind a model with −Z front");
  key('keydown','KeyW');frames(28);
  const front=sandbox.vehicleActions.at(-1), follow=plain(sandbox.draws.at(-1).camera);
  assert.equal(front.id,rover.id);assert.ok(front.z<first.z-1,"W drives toward the selected model front");
  assert.ok(follow.target[2]<firstCam.target[2]-1,"camera must follow movement");
  key('keydown','KeyD');frames(18);
  assert.ok(sandbox.vehicleActions.at(-1).x>front.x+.2,"D must turn right in chase view");
  key('keyup','KeyD');key('keyup','KeyW');
  select(shuttle);assert.match($('game-actor').textContent,/Flying Practice shuttle/);
  const grounded=sandbox.vehicleActions.at(-1);
  key('keydown','Space');frames(23);key('keyup','Space');
  const raised=sandbox.vehicleActions.at(-1);
  assert.equal(raised.id,shuttle.id);assert.ok(raised.y>grounded.y+1,"Space must lift flight assets");
  assert.ok(sandbox.draws.at(-1).camera.target[1]>grounded.y+.9);
  key('keydown','KeyC');frames(17);key('keyup','KeyC');
  assert.ok(sandbox.vehicleActions.at(-1).y<raised.y-.3,"C must descend");
  $('game-exit').emit('click');
  assert.equal(sandbox.vehicleActions.at(-1).stop,shuttle.id);
  assert.equal($('seek').value,32);assert.deepEqual(plain(sandbox.draws.at(-1).camera),initialCamera);
  assert.deepEqual(plain(sceneProps(sandbox)),beforeProps);assert.equal(sharedStorage.get(historyKey),sceneJSON);
  const reload=workspaceHarness(sharedStorage,false,false,indexedDB);
  reload.$('saved').value='0';reload.$('restore').emit('click');await settleShelf();
  reload.$('game-toggle').emit('click');
  assert.ok(reload.$('game-pick').children.some(item=>item.textContent.startsWith('Drive · Practice rover')));
  assert.ok(reload.$('game-pick').children.some(item=>item.textContent.startsWith('Fly · Practice shuttle')));
});

test('Game renderer moves only the selected GLB using uniforms and restores authored geometry on exit',()=>{
  const make=load('src/v2-world-render.js','createWorldRenderer');
  const buffers=[], draws=[], poses=[], noop=()=>{}, object=()=>({});
  const gl={createBuffer:object,createShader:object,createProgram:object,
    getParameter:()=>[4000,4000],getShaderParameter:()=>true,getProgramParameter:()=>true,isContextLost:()=>false,
    getAttribLocation:()=>0,getUniformLocation:(_,n)=>n,
    bufferData:(_,raw)=>buffers.push(Array.from(raw)),drawArrays:(_,offset,n)=>draws.push(n),
    uniform3fv:(name,v)=>{if(name==='localOffset'&&v.some(n=>n!==0))poses.push([...v]);},
    drawingBufferWidth:960,drawingBufferHeight:540};
  const context=new Proxy(gl,{get(target,key){return key in target?target[key]:noop;}});
  const mesh=(id,x,color)=>({type:'shelf-mesh',shelfId:id,center:[x,0,0],yaw:0,meshScale:1,
    triangles:[{points:[[0,0,0],[0,0,1],[1,0,0]],color}]});
  const first=mesh('rover',1,[1,0,0]), second=mesh('shuttle',4,[0,0,1]);
  const doc={objects:[first,second],materialTextures:false};
  const renderer=make({getContext:()=>context,clientWidth:960,clientHeight:540},doc);
  const original=buffers[0];
  assert.equal(original.length,36);
  assert.equal(renderer.startVehicle('rover'),true);assert.equal(buffers.at(-2).length,18);
  assert.equal(buffers.at(-2)[0],4,"parked sibling keeps authored location");
  const uploadCount=buffers.length, camera={eye:[0,3,5],target:[0,.5,0],fov:55};
  for(let i=1;i<=50;i++){renderer.vehiclePose({x:i,y:0,z:-2,yaw:5*i});renderer(camera);}
  assert.equal(buffers.length,uploadCount,"steps must not reupload triangles");
  assert.deepEqual(poses.at(-1),[50,0,-2]);assert.deepEqual(draws.slice(-3),[3,3,3]);
  renderer.stopVehicle();assert.deepEqual(buffers.at(-1),original);
  assert.equal(first.center[0],1);assert.equal(second.center[0],4);
});

test('local reference follows the editor frame and offset, marks a clip time, and does not enter scene history',async()=>{
  const h=workspaceHarness(),{ $,sandbox,generate,flush,sharedStorage }=h;
  let creates=0,revokes=0;sandbox.URL.createObjectURL=()=>{creates++;return 'blob:ref-'+creates;};
  sandbox.URL.revokeObjectURL=()=>{revokes++;};
  generate("Reference parking scene");
  const history=sharedStorage.get(historyKey);
  $("reference-video-toggle").emit("click");
  assert.equal($("reference-video-controls").hidden,false);
  $("reference-video-file").files=[{name:"my private scene.mp4",size:1200}];
  $("reference-video-file").emit("change");
  const media=$("reference-video-media");
  media.emit("loadedmetadata");
  assert.equal($("reference-video-view").hidden,false);
  assert.equal(media.src,"blob:ref-1");
  assert.equal(media.muted,true);
  $('seek').value=30;$('seek').emit("input");near(media.currentTime,1.25);
  $("reference-video-offset").value="0.5";$("reference-video-offset").emit("input");near(media.currentTime,1.75);
  assert.match($("reference-video-clock").textContent,/1\.75 s/);
  $("reference-video-label").value="Red car turns";
  $("reference-video-mark").emit("click");
  assert.match($("reference-video-notes").children[0].children[0].textContent,/1\.75 s · Red car turns · manual note/);
  assert.equal($("reference-video-detect").hidden,true);
  $('seek').value=12;$('seek').emit("input");near(media.currentTime,1);
  $("reference-video-notes").children[0].children[1].emit("click");
  assert.equal($('seek').value,30);near(media.currentTime,1.75);
  $("play").emit("click");flush(40);assert.equal(media.paused,false);
  $("play").emit("click");assert.equal(media.paused,true);
  $("reference-video-offset").value="-6";$("reference-video-offset").emit("input");
  assert.equal(media.currentTime,0);assert.match($("reference-video-empty").textContent,/hasn’t started/);
  $("camera-draft-toggle").emit("click");
  assert.equal($("reference-video-view").hidden,true);
  $("reference-video-toggle").emit("click");
  assert.equal($("reference-video-view").hidden,false);
  assert.equal($("camera-draft-view").hidden,true);
  assert.equal(sharedStorage.get(historyKey),history);
  assert.doesNotMatch(sharedStorage.get(historyKey),/blob:|private scene|Red car/);
  $("reference-video-clear").emit("click");
  assert.equal(revokes,1);assert.equal($("reference-video-notes").children.length,0);
  assert.equal($("reference-video-view").hidden,true);
  assert.equal($("reference-video-controls").hidden,false);
  await Promise.resolve();
});
test('reference time math clips offsets at media range boundaries and refuses unsupported files',()=>{
  const r=load('src/v2-reference-video.js','motionCastV2ReferenceVideo');
  assert.equal(r.validFile({name:"parking.webm",size:1000}),true);
  assert.equal(r.validFile({name:"big.mp4",size:r.maxBytes+1}),false);
  assert.equal(r.validFile({name:"notes.svg",size:10}),false);
  assert.deepEqual(plain(r.position(1,-3,8)),{time:0,range:"before"});
  assert.deepEqual(plain(r.position(2,1,8)),{time:3,range:"inside"});
  assert.deepEqual(plain(r.position(9,1,8)),{time:7.999,range:"after"});
  assert.equal(r.position(2,0,Infinity),null);
});

test('marking a car never stages it until explicit click; the stand-in then becomes an editable static placement independent of the private note',async()=>{
  const h=workspaceHarness(new Map(),false,false,mockShelfStorage()),{ $,sandbox,generate,sharedStorage }=h;
  const prompt="Car reference review";
  await settleShelf();generate(prompt);
  const before=sharedStorage.get(historyKey);
  sandbox.fetch=async(url,opts)=>{
    assert.equal(url,"./assets/Red-parking-sedan.glb");assert.equal(opts.mode,"same-origin");
    const glb=bytes('dist/assets/Red-parking-sedan.glb');
    return {ok:true,arrayBuffer:async()=>glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.byteLength)};
  };
  $("reference-video-toggle").emit("click");
  $("reference-video-file").files=[{name:"red car.mp4",size:200}];$("reference-video-file").emit("change");
  $("reference-video-media").emit("loadedmetadata");$('seek').value=34;$('seek').emit("input");
  $("reference-video-label").value="Red car at end of lane";$("reference-video-kind").value="car";
  $("reference-video-mark").emit("click");
  assert.equal(sharedStorage.get(historyKey),before);
  $("reference-video-notes").children[0].children.find(el=>el.textContent.startsWith("Place stand-in")).emit("click");
  await settleShelf();
  const places=savedScene(h,prompt).builderPlacements;
  assert.equal(places.length,1);assert.equal(places[0].controlMode,undefined);
  assert.match(places[0].label,/Red-parking-sedan/);assert.equal($('seek').value,34);
  assert.equal(sceneProps(sandbox).length,1);
  assert.match($("reference-video-status").textContent,/not an exact reconstruction/);
  $("reference-video-notes").children[0].children.at(-1).emit("click");
  assert.equal($("reference-video-notes").children.length,0);
  assert.equal(sceneProps(sandbox).length,1);
  assert.doesNotMatch(sharedStorage.get(historyKey),/at end of lane|\\.mp4|blob:/);
});
