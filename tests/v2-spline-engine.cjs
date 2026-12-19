const test=require("node:test"),assert=require("node:assert/strict");
const moduleReady=import("../src/v2-spline-engine.mjs");
const tri=new Float32Array([0,0,0,1,0,0, 1,0,0,1,0,0, 0,1,0,1,0,0]);
test("compile adapter uses centered geometry and no scene-format conversion",async()=>{
  const {packGeometry}=await moduleReady;
  const [mesh]=packGeometry(tri);
  assert.equal(mesh.color,"#ff0000");
  assert.deepEqual([...mesh.vertices],[-102.5,-102.5,0, 102.5,-102.5,0, -102.5,102.5,0]);
  assert.throws(()=>packGeometry(new Float32Array(18006*6)),/supports up to/);
  assert.throws(()=>packGeometry(new Float32Array(18)),/no visible/);
});
test("runtime uses real canvas API geometry, turns proxy, and disposes once",async()=>{
  const {createEngine}=await moduleReady;
  const tape=[],seed={visible:true,position:{x:5,y:7,z:8}},group={rotation:{y:0},scale:{x:1,y:2,z:3}};
  class Application{
    constructor(canvas,options){tape.push(["canvas",canvas,options]);}
    async load(url,vars,opts){tape.push(["load",url,opts]);}
    findObjectByName(n){assert.equal(n,"Cube");return seed;}
    setGlobalEvents(on){assert.equal(on,false);}
    setBackgroundColor(){}
    async createObject(kind,opts){tape.push([kind,opts]);return kind==="Group"?group:{};}
    setZoom(){assert.fail("Preview zoom must not touch the starter camera");}
    requestRender(){tape.push(["render"]);}
    dispose(){tape.push(["dispose"]);}
  }
  const canvas={};
  const view=await createEngine(canvas,tri,null,{loadRuntime:async()=>({Application})});
  assert.equal(tape[0][1],canvas);assert.equal(tape[0][2].htmlContentMode,"none");
  assert.equal(tape[0][2].renderMode,"continuous");
  assert.equal(seed.visible,false);
  assert.deepEqual(tape.find(row=>row[0]==="Group")[1].position,[5,7,8]);
  assert.equal(tape.find(row=>row[0]==="CustomMesh")[1].parent,group);
  assert.equal(view.triangles,1); assert.equal(view.rotate(Math.PI/6),Math.PI/3);
  assert.equal(view.zoomState().percent,100);
  assert.deepEqual(group.scale,{x:1,y:2,z:3});
  assert.equal(view.zoomBy(1).percent,120); assert.equal(group.scale.x,1.2);
  assert.equal(view.zoomBy(-1).percent,100);
  assert.equal(view.zoomBy(-1).percent,83); assert.equal(group.scale.x,.83);
  assert.equal(view.resetZoom().percent,100); assert.deepEqual(group.scale,{x:1,y:2,z:3});
  assert.equal(group.rotation.y,Math.PI/3,"Reset zoom should not undo the set rotation");
  for(let i=0;i<12;i++)view.zoomBy(1);
  assert.deepEqual(view.zoomState(),{percent:200,atMin:false,atMax:true,atDefault:false});
  for(let i=0;i<12;i++)view.zoomBy(-1);
  assert.deepEqual(view.zoomState(),{percent:55,atMin:true,atMax:false,atDefault:false});
  const beforeDispose=group.scale.x;
  view.dispose();view.resetZoom();view.dispose();
  assert.equal(group.scale.x,beforeDispose);
  assert.equal(tape.filter(row=>row[0]==="dispose").length,1);
});

test("Spline engine dialog exposes a compact keyboard-friendly zoom group",()=>{
  const fs=require("node:fs"),html=fs.readFileSync("src/v2.html","utf8"),workspace=fs.readFileSync("src/v2-workspace.js","utf8");
  for(const [name,label] of [["out","Zoom out"],["in","Zoom in"],["reset","Reset zoom"]]){
    assert.ok(html.includes('<button id="spline-engine-zoom-'+name+'" type="button" disabled>'+label+'</button>'));
    assert.ok(workspace.includes('button("spline-engine-zoom-'+name+'"'));
  }
  assert.match(html,/role="group" aria-label="Canvas zoom"/);
  assert.match(html,/#spline-engine-zoom button\{min-height:44px/);
  assert.match(html,/@media\(max-width:540px\)\{#spline-engine-dialog\{/);
});

test("Spline wheel zoom accumulates a trackpad gesture without step bursts, handles mouse units and resets",async()=>{
  const {createWheelZoom}=await moduleReady;const wheel=createWheelZoom();
  const evt=(timeStamp,deltaY,deltaMode=0,extra={})=>({timeStamp,deltaY,deltaMode,deltaX:0,...extra});
  assert.equal(wheel.step(evt(0,-10)),0);
  assert.equal(wheel.step(evt(12,-13)),0);
  assert.equal(wheel.step(evt(24,-25)),1);
  assert.equal(wheel.step(evt(32,-400)),0);
  assert.equal(wheel.step(evt(80,-500)),0);
  assert.equal(wheel.step(evt(110,-5)),1,"At most one pending step after cooldown");
  assert.equal(wheel.step(evt(340,3,1)),-1,"Three conventional scroll lines make one step");
  assert.equal(wheel.step(evt(570,-1,2),380),1);
  wheel.reset();
  assert.equal(wheel.step(evt(660,-30)),0);
  assert.equal(wheel.step(evt(668,25)),0,"A reversed gesture does not inherit the prior direction");
  assert.equal(wheel.step(evt(900,23)),0,"A long gap drops partial travel");
  assert.equal(wheel.step(evt(910,25)),-1);
});
test("ignored horizontal/zero, browser zoom and non-cancelable events never move Spline camera",async()=>{
  const {createWheelZoom}=await moduleReady;const wheel=createWheelZoom();
  const e={deltaX:0,deltaY:-60,deltaMode:0,timeStamp:0};
  for(const extra of [{deltaY:0},{deltaX:70},{deltaX:-60},{ctrlKey:true},{metaKey:true},{cancelable:false},{deltaY:NaN}])
    assert.equal(wheel.step({...e,...extra}),null);
  assert.equal(wheel.step(e),1);
  const fs=require("node:fs"),workspace=fs.readFileSync("src/v2-workspace.js","utf8");
  const handler=workspace.slice(workspace.indexOf('canvas.addEventListener("wheel",event=>{'),workspace.indexOf('button("spline-engine-open",async()=>'));
  assert.match(handler,/if\(!dialog\.open\|\|!view\|\|!wheelZoom\)return/);
  assert.match(handler,/if\(direction===null\)return;\s*event\.preventDefault/);
  assert.match(handler,/passive:false,capture:true/);
});
