const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');

function makeRenderer({rejectRich=false,rejectTextures=false}={}){
  const win={devicePixelRatio:1};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/v2-world-render.js'),'utf8'),{window:win});
  const writes=[],calls=[],deletes=[];
  let id=0,options;
  const actions={
    createShader:()=>({}),shaderSource:(s,code)=>s.code=code, getShaderParameter:s=>!(
      rejectRich&&s.code?.includes('attribute vec4 finish;')||rejectTextures&&s.code?.includes('uniform sampler2D')),
    getProgramParameter:()=>true, createProgram:()=>({id:id++}),createTexture:()=>({id:id++}),createBuffer:()=>({id:id++}),
    deleteBuffer:o=>deletes.push(['buffer',o?.id]),deleteProgram:o=>deletes.push(['program',o?.id]),
    getAttribLocation:(s,name)=>({point:0,color:1,surface:2,finish:3})[name]??-1,
    getParameter:()=>[4096,4096],glGetError:()=>0,isContextLost:()=>false,
    bufferData:(t,arr)=>writes.push(Array.from(arr)),
    drawArrays:(t,begin,count)=>calls.push(count)
  };
  const enums={STATIC_DRAW:1,DYNAMIC_DRAW:2,TRIANGLES:3,ARRAY_BUFFER:4,BLEND:5};
  const gl=new Proxy(actions,{get(o,k){if(k==='drawingBufferWidth')return 640;if(k==='drawingBufferHeight')return 360;return o[k]??enums[k]??(()=>null);}});
  const canvas={width:640,height:360,getContext:(type,opts)=>(options=opts,gl)};
  return {win,canvas,writes,calls,deletes,get opts(){return options;}};
}
const cam={eye:[3,2,4],target:[0,.4,0]};
const room=()=>({objects:[
  {type:'plane',name:'concrete floor',center:[0,0,0],size:[10,10],color:[.4,.4,.4]},
  {type:'box',name:'cognac sofa',center:[0,.4,0],size:[1,.8,1],color:[.5,.3,.2]},
  {type:'box',name:'wood wall brass light strip',center:[0,3,0],size:[1,.4,1],color:[.9,.7,.4]},
  {type:'box',name:'brushed brass frame on wood',center:[5,.15,0],size:[.4,.3,.4],color:[.5,.5,.5]},
  {type:'local-mesh',name:'import',center:[0,0,0],triangles:[{points:[[0,0,0],[0,1,0],[1,0,0]],color:[.2,.2,.2]}]}
]});

test('authored scene applies material response and draws one capped grounding pass',()=>{
  const t=makeRenderer(),doc=room();
  const draw=t.win.createWorldRenderer(t.canvas,doc);
  assert.equal(draw.supportsRichMaterials,true);
  const world=t.writes[0], kinds=[];
  for(let i=0;i<world.length;i+=14){
    assert.ok(Math.abs(Math.hypot(...world.slice(i+10,i+13))-1)<1e-6);
    kinds.push(world[i+13]);
  }
  assert.deepEqual([...new Set(kinds)],[3,4,8,7]);
  assert.equal(world.length/14,114);
  draw(cam);
  assert.deepEqual(t.calls,[3,114,3,6]);
  t.calls.length=0;
  draw.replaceProps(doc.objects.filter(o=>o.name!=='cognac sofa'));
  draw(cam);
  assert.deepEqual(t.calls,[3,78,3]); // No floating or off-edge marks.
  draw.dispose();
  assert.equal(t.deletes.filter(d=>d[0]==='program').length,3);
});

test('no-finish override keeps base color; lean game and both shader fallbacks stay usable',()=>{
  for(const [opts,fixture,rich,textured,verts] of [
    [{interactive:true},{},false,true,10],
    [{},{rejectRich:true},false,true,10],
    [{},{rejectRich:true,rejectTextures:true},false,false,6],
    [{},{},true,true,14],
  ]){
    const t=makeRenderer(fixture),doc=room();
    doc.objects[1].surfaceTexture='none';
    const draw=t.win.createWorldRenderer(t.canvas,doc,opts);
    assert.equal(draw.supportsFurnitureTextures,textured);
    assert.equal(draw.supportsRichMaterials,rich);
    assert.equal(t.writes[0].length,114*verts);
    if(rich)assert.equal(t.writes[0][6*14+13],0);
    if(opts.interactive){assert.equal(t.opts.antialias,false);assert.equal(t.opts.preserveDrawingBuffer,false);}
    draw(cam);
    assert.deepEqual(t.calls,rich?[3,114,3,6]:[3,114,3]);
    draw.dispose();
  }
});
