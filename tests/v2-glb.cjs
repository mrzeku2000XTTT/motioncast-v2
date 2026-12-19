'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const root=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f));
const context=vm.createContext({console,TextDecoder,TextEncoder,ArrayBuffer,DataView,Uint8Array});
context.window=context;
vm.runInContext(read('src/v2-glb.js').toString('utf8'),context,{filename:'src/v2-glb.js'});
const importer=context.motionCastV2GLB;
assert.equal(typeof importer?.parse,'function');
const data=value=>JSON.parse(JSON.stringify(value));
const castBuffer=bytes=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);

function fixture(change=()=>{}){
  const body=Buffer.alloc(44);
  const points=[[0,0,0],[1,0,0],[0,1,0]];
  points.flat().forEach((n,i)=>body.writeFloatLE(n,i*4));
  [0,1,2].forEach((n,i)=>body.writeUInt16LE(n,36+i*2));
  const doc={
    asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],
    nodes:[{mesh:0,translation:[1,2,3]}],
    meshes:[{primitives:[{attributes:{POSITION:0},indices:1,mode:4,material:0}]}],
    materials:[{pbrMetallicRoughness:{baseColorFactor:[.25,.5,.75,1]}}],
    buffers:[{byteLength:42}],
    bufferViews:[{buffer:0,byteOffset:0,byteLength:36},{buffer:0,byteOffset:36,byteLength:6}],
    accessors:[
      {bufferView:0,componentType:5126,count:3,type:'VEC3',min:[0,0,0],max:[1,1,0]},
      {bufferView:1,componentType:5123,count:3,type:'SCALAR',min:[0],max:[2]}
    ]
  };
  change(doc,body);
  const json=Buffer.from(JSON.stringify(doc));
  const padding=Buffer.alloc((4-json.length%4)%4,0x20);
  const prefix=Buffer.alloc(20), binChunk=Buffer.alloc(8);
  prefix.writeUInt32LE(0x46546c67,0);
  prefix.writeUInt32LE(2,4);
  prefix.writeUInt32LE(20+json.length+padding.length+binChunk.length+body.length,8);
  prefix.writeUInt32LE(json.length+padding.length,12);
  prefix.writeUInt32LE(0x4e4f534a,16);
  binChunk.writeUInt32LE(body.length,0);
  binChunk.writeUInt32LE(0x004e4942,4);
  return Buffer.concat([prefix,json,padding,binChunk,body]);
}
test('V2 GLB parser imports indexed geometry, node translation, material and bounds',()=>{
  const parsed=importer.parse(castBuffer(fixture()));
  assert.equal(parsed.triangles.length,1);
  assert.deepEqual(data(parsed.triangles[0].points),[[1,2,3],[2,2,3],[1,3,3]]);
  assert.deepEqual(data(parsed.triangles[0].color),[.25,.5,.75]);
  assert.deepEqual(data(parsed.bounds.min),[1,2,3]);
  assert.deepEqual(data(parsed.bounds.max),[2,3,3]);
  assert.ok(Array.isArray(parsed.warnings));
});
test('V2 GLB imports the original rover fixture with deterministic finite static mesh',()=>{
  const bytes=castBuffer(read('dist/assets/Red-rover.glb'));
  const a=importer.parse(bytes), b=importer.parse(bytes);
  assert.ok(a.triangles.length>100,'must import actual asset triangles rather than a placeholder');
  for(const t of a.triangles){
    assert.equal(t.points.length,3);
    assert.ok(t.points.every(p=>p.length===3&&p.every(Number.isFinite)));
    assert.ok(t.color.length===3&&t.color.every(x=>x>=0&&x<=1));
  }
  assert.ok(a.bounds.min.every((x,i)=>Number.isFinite(x)&&x<a.bounds.max[i]));
  assert.deepEqual(data(a),data(b));
});
test('V2 GLB rejects non-GLB, unsupported version and truncated files',()=>{
  const original=fixture();
  assert.throws(()=>importer.parse(castBuffer(Buffer.from('{}'))));
  const version=Buffer.from(original);
  version.writeUInt32LE(1,4);
  assert.throws(()=>importer.parse(castBuffer(version)));
  assert.throws(()=>importer.parse(castBuffer(original.subarray(0,original.length-4))));
});
test('V2 GLB denies external buffer URI, invalid index and overflowing positions accessor',()=>{
  assert.throws(()=>importer.parse(castBuffer(fixture(d=>{d.buffers[0].uri='https://example.invalid/outside.glb';}))));
  assert.throws(()=>importer.parse(castBuffer(fixture((d,b)=>b.writeUInt16LE(9000,40)))));
  assert.throws(()=>importer.parse(castBuffer(fixture(d=>{d.accessors[0].count=2**30;}))));
});
