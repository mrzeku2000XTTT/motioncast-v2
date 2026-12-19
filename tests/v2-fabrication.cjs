'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {createHash}=require('node:crypto');

const repo=path.resolve(__dirname,'..');
const bytes=f=>fs.readFileSync(path.join(repo,f));
const text=f=>bytes(f).toString('utf8');
const data=value=>JSON.parse(JSON.stringify(value));
const context=vm.createContext({console});
context.window=context;
function boot(files) {
  for (const file of files)
    vm.runInContext(text(file),context,{filename:file});
}
test('Character fabrication builds distinct physical species on the same poseable rig',()=>{
  boot(['src/v2-cast-geometry.js']);
  const original=vm.runInContext('('+text('src/explorer.json')+')',context);
  const prior=data(original);
  const {build}=context.motionCastV2CastGeometry;
  const result=build(original), metadata=result.castMeshes;
  assert.deepEqual(data(original),prior,'must not mutate shared legacy asset');
  assert.deepEqual(data(result.rig.joints),prior.rig.joints);
  assert.ok(result.faces.length>prior.faces.length,'requires new rather than recolored geometry');
  assert.equal(result.faces.length,result.colors.length);
  assert.equal(result.rig.rest.length,result.rig.vertexJoints.length);
  assert.equal(metadata.first,prior.faces.length);
  assert.deepEqual(data(result.faces.slice(0,metadata.first)),prior.faces);
  const signature=[];
  for(const kind of ['whale','human','astronaut','alien']){
    const faces=result.faces.slice(metadata.first).filter((face,i)=>metadata.layers[i]===kind);
    assert.ok(faces.length>10,'missing fabricated '+kind+' geometry');
    const points=faces.flatMap(f=>f.map(v=>result.rig.rest[v]));
    assert.ok(points.every(p=>p?.length===3&&p.every(Number.isFinite)));
    signature.push(createHash('sha256').update(JSON.stringify(points)).digest('hex'));
  }
  assert.equal(new Set(signature).size,4);
  assert.deepEqual(data(result),data(build(original)),'repeat build must match');
});
test('Generated named performers retain distinct style and identity across the full timeline',()=>{
  boot(['src/v2-director.js','src/v2-cast-plan.js','src/v2-stage.js']);
  const prompt=`Create a 12-second scene in a film loft.
Cast:
@Ava: A human with warm tan skin wearing a navy jacket, 1.75 meters tall.
@Nova: A green alien wearing a purple suit, 1.55 meters tall.

Wide shot, then cut to a close-up.
Ava says, "I can explain." Nova says, "You have twelve seconds."`;
  const director=context.motionCastV2Director;
  const cast=context.motionCastV2CastPlan;
  const stage=context.motionCastV2Stage;
  const p=cast.apply(director.plan(prompt),prompt);
  assert.equal(p.frames,288);
  const actors=p.actors;
  for(const [who,species] of [['Ava','human'],['Nova','alien']]){
    const actor=actors.find(a=>a.name.toLowerCase()===who.toLowerCase());
    assert.ok(actor,who+' was not cast');
    assert.equal(actor.style.species,species);
    for(const channel of ['skin','primary']) assert.ok(actor.style[channel].length===3&&actor.style[channel].every(n=>Number.isFinite(n)&&n>=0&&n<=1));
    assert.ok(Number.isFinite(actor.style.height)&&actor.style.height>0);
  }
  assert.equal(new Set(actors.map(a=>a.id)).size,actors.length);
  assert.deepEqual(data(cast.apply(director.plan(prompt),prompt)),data(p));
  const identity=f=>data(stage.actorsAt(p,f).map(a=>[a.id,a.name]));
  const opening=identity(0), ending=identity(287);
  assert.deepEqual(opening,ending);
  assert.ok(opening.some(([,name])=>name.toLowerCase()==='ava'));
  assert.ok(opening.some(([,name])=>name.toLowerCase()==='nova'));
  assert.deepEqual(data(stage.cameraAt(p,143)),data(stage.cameraAt(p,143)));
  assert.equal(p.shots[0].start,0);
  assert.equal(p.shots.at(-1).end,288);
});
test('Prompt fabrication creates distinct real meshes, with deterministic geometry and no mutation',()=>{
  boot(['src/v2-fabricator.js']);
  const legacy={lighting:{},objects:[{name:'Base floor',type:'plane',size:[8,8],color:[.5,.5,.5],center:[0,0,0]}]};
  const before=data(legacy);
  const {compose}=context.motionCastV2Fabricator;
  const aPrompt='Build a custom blue arch 3m wide and 2.4m tall on the left. Add a purple console at the back. Create two small red beacons on the right. Build a 2 x 3 x 4 m gold box at the center.';
  const bPrompt='Build a custom green arch 2m wide and 3m tall. Add a tall purple beacon at the center.';
  const a=compose(legacy,aPrompt), b=compose(legacy,bPrompt);
  for(const result of [a,b]){
    assert.ok(result.assets.length>0,'fabrication recognized no assets');
    assert.ok(result.doc.objects.length>legacy.objects.length,'should add physical scene geometry');
    assert.ok(result.doc.objects.length<=200,'production renderer object budget');
  }
  const words=a.assets.map(x=>x.name??x.label??String(x)).join(' ');
  assert.match(words,/arch/i);
  assert.match(words,/console/i);
  assert.match(words,/beacon/i);
  assert.match(words,/box/i);
  assert.deepEqual(data(legacy),before,'input world was mutated');
  assert.deepEqual(data(a),data(compose(legacy,aPrompt)));
  assert.notDeepEqual(data(a.doc.objects),data(b.doc.objects));
  const renderer=text('src/v2-world-render.js');
  const marker='window.createWorldRenderer = createWorldRenderer;';
  assert.ok(renderer.includes(marker));
  vm.runInContext(renderer.replace(marker,marker+' window.testCompileFabrication=compile;'),context);
  const compiled=context.testCompileFabrication(a.doc);
  assert.ok(compiled.length>18&&compiled.every(Number.isFinite),'fabricated props failed real renderer compile');
});
test('JSON blueprints compile as data-only geometry and enforce the scene budget',()=>{
  boot(['src/v2-blueprint.js']);
  const {parse,compose,sample}=context.motionCastV2Blueprint;
  const fromSample=parse(sample);
  assert.equal(fromSample.parts.length,2);
  assert.doesNotMatch(fromSample.direction,/motioncast-assets/);
  const fence=(parts)=>'Wide shot.\n```motioncast-assets\n'+JSON.stringify({parts})+'\n```';
  const ring={name:'Signal halo',type:'ring',center:[2,1,-2],color:[1,.65,.3],radius:.8,inner_radius:.7,yaw:35};
  const fromRing=parse(fence([ring])).parts[0];
  assert.equal(fromRing.inner,.7);
  assert.equal(fromRing.yaw,35);
  const base={objects:[],lighting:{}};
  const scene=compose(base,[...fromSample.parts,fromRing]);
  assert.equal(scene.assets.length,2);
  assert.equal(scene.doc.objects.length,3);
  assert.ok(context.testCompileFabrication(scene.doc).every(Number.isFinite));
  assert.deepEqual(data(base.objects),[]);
  const rejected=compose({objects:Array.from({length:196},()=>fromRing)},[fromRing]);
  assert.equal(rejected.assets.length,0);
  assert.ok(rejected.warnings.some(w=>/budget/i.test(w)));
  const invalid=[
    {...ring,type:'remote-mesh',uri:'https://example.invalid/outside.glb'},
    {...ring,center:[80,0,0]},
    {...ring,color:[1.2,0,0]},
    {...ring,inner_radius:.9}
  ];
  for(const p of invalid) assert.throws(()=>parse(fence([p])),/Asset blueprint/);
  assert.throws(()=>parse(fence(Array.from({length:33},()=>ring))),/Asset blueprint/);
});
