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
  const tape=[],seed={visible:true,position:{x:5,y:7,z:8}},group={rotation:{y:0}};
  class Application{
    constructor(canvas,options){tape.push(["canvas",canvas,options]);}
    async load(url,vars,opts){tape.push(["load",url,opts]);}
    findObjectByName(n){assert.equal(n,"Cube");return seed;}
    setGlobalEvents(on){assert.equal(on,false);}
    setBackgroundColor(){}
    async createObject(kind,opts){tape.push([kind,opts]);return kind==="Group"?group:{};}
    setZoom(n){assert.equal(n,1.55);}
    requestRender(){tape.push(["render"]);}
    dispose(){tape.push(["dispose"]);}
  }
  const canvas={};
  const view=await createEngine(canvas,tri,null,{loadRuntime:async()=>({Application})});
  assert.equal(tape[0][1],canvas);assert.equal(tape[0][2].htmlContentMode,"none");
  assert.equal(seed.visible,false);
  assert.deepEqual(tape.find(row=>row[0]==="Group")[1].position,[5,7,8]);
  assert.equal(tape.find(row=>row[0]==="CustomMesh")[1].parent,group);
  assert.equal(view.triangles,1); assert.equal(view.rotate(Math.PI/6),Math.PI/3);
  view.dispose();view.dispose();assert.equal(tape.filter(row=>row[0]==="dispose").length,1);
});
