const test=require("node:test"),assert=require("node:assert/strict");
require("../src/v2-texture-atlas.js");
test("Material Lab uses the shipped atlas channels; concrete shares plaster, and leather reads alpha as grain",async()=>{
  const {surfaceFinishTile}=await import("../src/v2-surface-finish.mjs"),atlas=globalThis.motionCastV2TextureMaps;
  assert.ok(atlas&&atlas.size>0);
  const wood=surfaceFinishTile("wood",atlas),fabric=surfaceFinishTile("fabric",atlas);
  const leather=surfaceFinishTile("leather",atlas),plaster=surfaceFinishTile("plaster",atlas);
  const concrete=surfaceFinishTile("concrete",atlas);
  assert.equal(wood.size,atlas.size);assert.equal(wood.data.length,atlas.pixels.length);
  for(let i=0;i<atlas.pixels.length;i+=4){
    assert.equal(wood.height[i],atlas.pixels[i]);
    assert.equal(fabric.height[i],atlas.pixels[i+1]);
    assert.equal(leather.height[i],atlas.pixels[i+3]);
    assert.equal(leather.height[i+3],255);
    assert.equal(plaster.height[i],atlas.pixels[i+2]);
    assert.equal(concrete.height[i],plaster.height[i]);
  }
  assert.notDeepEqual(concrete.data,plaster.data);
});
test("Material Lab contrast is bounded and unsupported or corrupt inputs are rejected",async()=>{
  const {surfaceFinishTile}=await import("../src/v2-surface-finish.mjs"),atlas=globalThis.motionCastV2TextureMaps;
  const flat=surfaceFinishTile("wood",atlas,0);
  assert.ok(flat.data.every((value,i)=>value===(i%4===3?255:224)));
  assert.deepEqual(surfaceFinishTile("wood",atlas,24),surfaceFinishTile("wood",atlas,2));
  assert.equal(surfaceFinishTile("wood",{...atlas,pixels:new Uint8Array(1)}),null);
  for(const material of ["none","auto","constructor",undefined])assert.equal(surfaceFinishTile(material,atlas),null);
});
