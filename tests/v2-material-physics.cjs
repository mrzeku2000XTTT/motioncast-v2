const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const catalog=require('../src/v2-material-catalog.js'),sun=require('../src/v2-sun-track.js'),glb=require('../src/v2-glb.js');
test('V2 selects only the licensed matching shelf asset; the main geometry uses one physical vase',()=>{
  assert.equal(catalog.match('put a glass vase with flowers on the table')?.id,'glass-vase-flowers');
  for(const p of ['no glass vase','remove the glass vase','make a textured ceramic teapot','Relay says: "Glass vase"'])assert.equal(catalog.match(p),null,p);
  const data=fs.readFileSync('src/pbr-vendor/assets/GlassVaseFlowers.glb');
  const bin=data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength);
  const all=glb.parse(bin),one=glb.parse(bin,{rootNames:['Flowers2','GlassTransmission']});
  assert.ok(one.triangleCount>1000&&one.triangleCount<all.triangleCount);
});
test('sunlight directions produce repeatable camera-time lighting and sunset changes intensity',()=>{
  assert.equal(sun.parse('No moving sunlight. A quiet room.',5),null);
  const track=sun.parse('Sunlight moves across the room.',5);
  assert.deepEqual(sun.sample(track,2),sun.sample(track,2));
  assert.notDeepEqual(sun.sample(track,0).direction,sun.sample(track,5).direction);
  const end=sun.parse('The sun sets.',5);
  assert.ok(sun.sample(end,5).intensityScale<sun.sample(end,0).intensityScale);
});
test('local Cannon floor drop is identical at the same 30 and 60 fps timestamps',async()=>{
  const {parseDrop,bakeDrop}=await import('../src/v2-physics.mjs'),e={key:'prop:crate',label:'Custom blue crate 1',h:1,w:1,d:1};
  const q=parseDrop('Drop the crate from 2 meters.',[e]);assert.equal(q.key,e.key);
  assert.match(parseDrop('Drop the crate from 2 meters.',[]).unsupported,/No movable prop/);
  assert.equal(parseDrop('Don’t drop the crate from 2 meters.',[e]),null);
  const dyn=bakeDrop({entry:e,height:2,seconds:5});assert.equal(dyn.sample(0).dy,2);assert.ok(dyn.sample(.5).dy<1);assert.ok(dyn.sample(2).dy<1e-7);
  for(let i=0;i<150;i++)assert.deepEqual(dyn.sample(i/30),dyn.sample((2*i)/60));
});
