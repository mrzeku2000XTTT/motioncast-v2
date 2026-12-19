'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {create,sanitize}=require('../src/v2-blocking-state.js');
const {groups,offset}=require('../src/v2-edit-props.js');
const {project,pick}=require('../src/v2-viewport-edit.js');

function near(actual,expected,eps=1e-8){
  assert.ok(Number.isFinite(actual)&&Math.abs(actual-expected)<eps,`${actual} ≉ ${expected}`);
}
function vector(actual,expected){
  assert.equal(actual.length,expected.length);
  actual.forEach((value,i)=>near(value,expected[i]));
}

test('legacy floor placements stay compatible and elevation and rotation persist and undo',()=>{
  const key='prop:console';
  const legacy={[key]:{dx:1.5,dz:-2}};
  const state=create(legacy);
  assert.deepEqual(state.snapshot(),legacy);
  assert.equal(state.move(key,{...legacy[key],dy:1.2,yaw:90}),true);
  const edited=state.snapshot();
  assert.deepEqual(edited[key],{dx:1.5,dz:-2,dy:1.2,yaw:90});
  assert.deepEqual(create(JSON.parse(JSON.stringify(edited))).get(key),edited[key]);
  assert.equal(state.move(key,edited[key]),false,'the same transform should not add an undo step');
  assert.equal(state.reset(),true);
  assert.deepEqual(state.snapshot(),{});
  assert.equal(state.undo(),true);
  assert.deepEqual(state.snapshot(),edited);
  assert.equal(state.undo(),true);
  assert.deepEqual(state.snapshot(),legacy);
  assert.equal(state.undo(),false);
});

test('transform validation bounds elevation and rotation without corrupting old records',()=>{
  const clean=sanitize({
    'old':{dx:1,dz:-2},
    'bounded':{dx:0,dz:0,dy:40,yaw:-900},
    'neutral':{dx:0,dz:0,dy:0,yaw:0}
  });
  assert.deepEqual(clean.old,{dx:1,dz:-2});
  assert.deepEqual(clean.bounded,{dx:0,dz:0,dy:4,yaw:-180});
  assert.ok(!Object.hasOwn(clean,'neutral'));
  const state=create(clean);
  assert.equal(state.move('bad',{dx:0,dz:0,dy:Infinity,yaw:15}),false);
  assert.equal(state.move('bad',{dx:0,dz:0,dy:1,yaw:NaN}),false);
  assert.equal(state.move('bad',{dx:0,dz:0,dy:'2',yaw:15}),false);
  assert.deepEqual(state.snapshot(),clean);
});

test('a grouped prop elevates and rotates its components as one around its own center',()=>{
  const box=(name,center,yaw)=>({name,type:'box',center,size:[2,.8,1],yaw,color:[.6,.4,.2]});
  const objects=[
    box('Fixed room',[-5,0,0],0),
    box('Custom console · left',[1,1,2],-25),
    box('Custom console · right',[3,1,2],25)
  ];
  const doc={objects};
  const [consoleGroup]=groups(doc,1);
  assert.deepEqual(consoleGroup.indices,[1,2]);
  const snapshot=JSON.stringify(doc);
  const offsets={[consoleGroup.key]:{dx:2,dy:1.25,dz:-1,yaw:90}};
  const result=offset(doc,[consoleGroup],offsets);
  // The rotated component centers average to the new group center.
  vector(result.objects[1].center,[4,2.25,2]);
  vector(result.objects[2].center,[4,2.25,0]);
  near(result.objects[1].yaw,65);
  near(result.objects[2].yaw,115);
  assert.equal(result.objects[0],objects[0]);
  assert.equal(JSON.stringify(doc),snapshot,'the source scene must remain available for Reset');

  const [moved]=groups(result,1);
  const camera={eye:[4,2.25,8],target:[4,2.25,1],fov:48};
  const p=project(camera,16/9,[moved.x,moved.y,moved.z]);
  near(p.x,.5);
  near(p.y,.5);
  assert.equal(pick(camera,16/9,p.x,p.y,[moved]),moved);
});

test('transforming an imported prop preserves shared local mesh bytes and rotates about group center',()=>{
  const triangles=[{points:[[0,0,0],[2,0,0],[0,2,2]],color:[.4,.5,.6]}];
  const mesh={name:'Table.glb',type:'local-mesh',center:[2,1,4],triangles};
  const doc={objects:[mesh]};
  const [g]=groups(doc,0);
  const moved=offset(doc,[g],{[g.key]:{dx:0,dy:.5,dz:0,yaw:90}}).objects[0];
  vector(moved.center,[2,1.5,6]);
  near(moved.yaw,90);
  assert.equal(moved.triangles,triangles);
  assert.equal(doc.objects[0],mesh);
});
