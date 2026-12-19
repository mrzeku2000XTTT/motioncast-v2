const test=require('node:test');
const assert=require('node:assert/strict');
const {refineLoft}=require('../src/v2-furniture.js');
const loft=require('../src/locations.json')['film-loft'].scene;
test('V2 Film Loft detail keeps the original furniture, anchors and input intact',()=>{
  const original=JSON.stringify(loft), refined=refineLoft(loft);
  assert.equal(JSON.stringify(loft),original);
  assert.ok(refined.objects.length>loft.objects.length);
  assert.ok(refined.objects.length<=150);
  assert.equal(refineLoft(refined),refined);
  for(const [i,obj] of loft.objects.entries()) {
    const changed=refined.objects[i];
    assert.equal(changed.name,obj.name);
    for(const k of ['type','center','size','radius','height','rotate','yaw'])
      assert.deepEqual(changed[k],obj[k],obj.name+' '+k);
  }
  for(const name of ['Round coffee table top','Walnut writing desk top','Bed walnut headboard','Cognac sofa upholstered base'])
    assert.equal(refined.objects.filter(x=>x.name===name).length,1);
  const detail=refined.objects.slice(loft.objects.length);
  assert.ok(detail.some(x=>/piping|welt/i.test(x.name)));
  assert.ok(detail.some(x=>/collar|undercut/i.test(x.name)));
  assert.ok(detail.some(x=>/drawer pull/i.test(x.name)));
  assert.ok(detail.some(x=>/stretcher/i.test(x.name)));
  assert.ok(detail.some(x=>/headboard panel/i.test(x.name)));
});
test('unrelated stages do not inherit loft furniture',()=>{
  const room={objects:[{type:'box',name:'sized user object',center:[0,0,0]}]};
  assert.equal(refineLoft(room),room);
});
