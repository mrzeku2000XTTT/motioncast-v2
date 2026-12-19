const test=require('node:test');
const assert=require('node:assert/strict');
const materials=require('../src/v2-texture-settings.js');
const props=require('../src/v2-edit-props.js');

const base=()=>({lighting:{},objects:[
  {type:"box",name:"Sofa body",center:[0,.45,0],size:[2,.8,1],surfaceTexture:"leather",bevel:.04},
  {type:"box",name:"Sofa foot",center:[.2,.06,0],size:[.1,.12,.1],surfaceTexture:"wood"},
  {type:"cylinder",name:"Coffee table",center:[-2,.55,.5],radius:.5,height:.1,surfaceTexture:"wood"},
  {type:"local-mesh",name:"Imported model",center:[0,0,0],triangles:[]},
]});
const groups=[
  {key:"fixture:sofa",label:"Loft sofa",indices:[0,1],x:0,z:0},
  {key:"fixture:table",label:"Coffee table",indices:[2],x:-2,z:.5},
  {key:"prop:model",label:"Imported model",indices:[3]},
  {key:"fixture:mixed",label:"Mixed group",indices:[2,3]},
];
const recipe={material:"fabric",contrast:1.37,scale:.84};

test('one grouped finish overrides only its own scene geometry and keeps transformations',()=>{
  const doc=base(),out=materials.apply(doc,groups,{"fixture:sofa":recipe});
  assert.equal(doc.objects[0].surfaceTexture,"leather");
  assert.equal(out.objects[0].bevel,.04);
  for(const i of [0,1]) assert.deepEqual(
    [out.objects[i].surfaceTexture,out.objects[i].surfaceContrast,out.objects[i].surfaceScale],
    ["fabric",1.37,.84]);
  assert.equal(out.objects[2],doc.objects[2]);
  assert.equal(out.objects[3],doc.objects[3]);
  const exportDoc=props.offset(out,groups,{"fixture:sofa":{dx:1,dy:.2,dz:.25,yaw:30}});
  assert.equal(exportDoc.objects[0].surfaceTexture,"fabric");
  assert.equal(exportDoc.objects[0].surfaceContrast,1.37);
  assert.notDeepEqual(exportDoc.objects[0].center,out.objects[0].center);
});

test('saved scene overrides survive JSON history and reject unverified keys or imported models',()=>{
  const doc=base(),raw=JSON.parse(JSON.stringify({
    "fixture:sofa":recipe,"fixture:table":{material:"not a material"},
    "fixture:mixed":recipe,"prop:model":recipe,"fixture:missing":recipe
  }));
  const restored=materials.edits(raw,doc,groups);
  assert.deepEqual(Object.keys(restored),["fixture:sofa"]);
  assert.deepEqual(restored["fixture:sofa"],recipe);
  assert.equal(materials.supports(doc,groups[2]),false);
  assert.equal(materials.supports(doc,groups[3]),false);
  assert.equal(materials.apply(doc,groups,{"prop:model":recipe}),doc);
});

test('Auto preserves original multipart finishes and No texture explicitly removes maps',()=>{
  const doc=base();
  assert.equal(materials.apply(doc,groups,{"fixture:sofa":materials.defaults()}),doc);
  const adjusted=materials.apply(doc,groups,{"fixture:sofa":{material:"auto",contrast:.6,scale:3.5}});
  assert.equal(adjusted.objects[0].surfaceTexture,"leather");
  assert.equal(adjusted.objects[1].surfaceTexture,"wood");
  assert.equal(adjusted.objects[0].surfaceContrast,.6);
  assert.equal(adjusted.objects[0].surfaceScale,3);
  assert.equal(materials.apply(doc,groups,{"fixture:sofa":{material:"none"}}).objects[1].surfaceTexture,"none");
});

test('named presets round-trip with target origin, apply to another fixture and update in place',()=>{
  const saved=materials.savePreset([]," Soft lounge ","Loft sofa",recipe);
  const restored=materials.presets(JSON.parse(JSON.stringify(saved.list)));
  assert.deepEqual(restored,[{name:"Soft lounge",targetRole:"Loft sofa",settings:recipe}]);
  const doc=base(),other=materials.apply(doc,groups,{"fixture:table":restored[0].settings});
  assert.equal(other.objects[0],doc.objects[0]);
  assert.equal(other.objects[2].surfaceTexture,"fabric");
  assert.equal(other.objects[2].surfaceContrast,1.37);
  const updated=materials.savePreset(restored,"soft lounge","Coffee table",{material:"plaster",contrast:-2,scale:.01});
  assert.equal(updated.list.length,1);
  assert.deepEqual(updated.list[0].settings,{material:"plaster",contrast:0,scale:.33});
  assert.equal(materials.savePreset([],"  ","chair",recipe),null);
  assert.equal(materials.savePreset([],"Bad","chair",{material:"https://anything"}),null);
});

test('preset limit does not overwrite other named settings',()=>{
  const full=Array.from({length:materials.maxPresets},(_,i)=>({name:"Preset "+i,targetRole:"Furniture",settings:recipe}));
  assert.equal(materials.savePreset(full,"Overflow","chair",recipe),null);
  assert.equal(materials.savePreset(full,"Preset 0","chair",{material:"wood"}).list.length,materials.maxPresets);
});
