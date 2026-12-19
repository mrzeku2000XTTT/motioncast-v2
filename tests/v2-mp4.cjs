'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const {test} = require('node:test');
const {spawnSync} = require('node:child_process');

const root = path.resolve(__dirname, '..');
function boot(files, additions={}) {
  const context = vm.createContext({console, Blob, Uint8Array, ArrayBuffer, DataView, ...additions});
  context.window = context;
  for (const file of files) vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
  return context;
}
function run(cmd,args,input) {
  const r = spawnSync(cmd,args,{input,maxBuffer:4*1024*1024,timeout:15000});
  assert.ifError(r.error);
  assert.equal(r.status,0,cmd+' '+args.join(' ')+'\n'+r.stderr.toString());
  return r.stdout;
}
const ff=(args,input)=>run('ffmpeg',['-hide_banner','-loglevel','error',...args],input);
const probe=(args,input)=>JSON.parse(run('ffprobe',['-v','error','-of','json',...args],input));
const ffNative = spawnSync('ffmpeg',['-hide_banner','-encoders'],{encoding:'utf8'});
const canProbe = spawnSync('ffprobe',['-version']).status===0;
const hasFixture = ffNative.status===0 && /\blibx264\b/.test(ffNative.stdout) && canProbe;
const width=160,height=96,frameCount=18,gop=6;
function readAvcC(buffer) {
  const marker=buffer.indexOf('avcC');
  assert.ok(marker>=4,'AVC fixture must carry its decoder config');
  const boxLen=buffer.readUInt32BE(marker-4);
  assert.ok(boxLen>=15 && marker-4+boxLen<=buffer.length);
  return new Uint8Array(buffer.subarray(marker+4,marker-4+boxLen));
}
function makeFixture(fps) {
  const mp4=ff(['-f','lavfi','-i','testsrc2=size=160x96:rate='+fps,
    '-frames:v',String(frameCount),'-threads','1','-c:v','libx264','-profile:v','baseline',
    '-pix_fmt','yuv420p','-g',String(gop),'-bf','0','-movflags','frag_keyframe+empty_moov','-f','mp4','pipe:1']);
  const {packets}=probe(['-select_streams','v:0','-show_entries','packet=pos,size,flags','-i','pipe:0'],mp4);
  assert.equal(packets.length,frameCount);
  return {width,height,fps,avcC:readAvcC(mp4),samples:packets.map(p=>{
    const begin=Number(p.pos), end=begin+Number(p.size);
    assert.ok(begin>0 && end<=mp4.length,'native packet must be in its container');
    return {bytes:new Uint8Array(mp4.subarray(begin,end)),key:p.flags.includes('K')};
  })};
}

test('Step-free 30/60 fps samples keep scene time, actor motion, and the hard cut',()=>{
  const {motionCastV2Stage:stage}=boot(['src/v2-stage.js']);
  const plan={fps:24,frames:48,aspect:16/9,actors:[{id:'relay',name:'Relay'}],dialogue:[],performance:[],
    shots:[{start:0,end:24,kind:'wide',target:'relay',motion:'push',fov:50},
      {start:24,end:48,kind:'close',target:'relay',motion:'pull',fov:28}]};
  for(const fps of [30,60]) {
    for(let i=0;i<2*fps;i++) {
      const sourceFrame=i*plan.fps/fps;
      assert.equal(stage.cameraAt(plan,sourceFrame).fov,i<fps?50:28,
        'fractional rendering must not jump to the next shot before its authored cut');
    }
    const p=stage.cameraAt(plan,11*plan.fps/fps);
    assert.notDeepEqual(p,stage.cameraAt(plan,Math.round(11*plan.fps/fps)),
      'fractional samples must not round to already-exportable integer frames');
    const observed=stage.actorsAt(plan,11*plan.fps/fps)[0].pose;
    assert.notDeepEqual(observed,stage.actorsAt(plan,Math.round(11*plan.fps/fps))[0].pose,
      'pose motion actually advances between adjacent scene frames');
  }
  assert.equal(stage.cameraAt(plan,23.99).fov,50);
  assert.equal(stage.cameraAt(plan,24).fov,28);
});

for(const fps of [30,60]) test('Native H.264 MP4 mux decodes and seeks correctly at '+fps+' fps',
  {skip:hasFixture?false:'FFmpeg libx264 and ffprobe are required for native media verification'},async()=>{
    const {motionCastV2MP4Mux:mux}=boot(['src/v2-mp4-mux.js']);
    const file=await mux.make(makeFixture(fps));
    assert.ok(file instanceof Blob);
    assert.equal(file.type,'video/mp4');
    const data=Buffer.from(await file.arrayBuffer());
    assert.equal(data.toString('ascii',4,8),'ftyp','must be a real MP4, not renamed WebM');
    const temp=fs.mkdtempSync(path.join(os.tmpdir(),'motioncast-mp4-test-'));
    try {
      const output=path.join(temp,'tested.mp4');
      fs.writeFileSync(output,data);
      const {streams,format,packets}=probe(['-show_streams','-show_format','-show_packets',output]);
      assert.match(format.format_name,/\bmp4\b/);
      assert.equal(streams.length,1,'exactly one video track, without fabricated audio');
      const stream=streams[0];
      assert.equal(stream.codec_name,'h264');
      assert.equal(stream.codec_tag_string,'avc1');
      assert.equal(stream.width,width);
      assert.equal(stream.height,height);
      assert.equal(stream.r_frame_rate,fps+'/1');
      assert.equal(stream.avg_frame_rate,fps+'/1');
      assert.equal(Number(stream.nb_frames),frameCount);
      assert.ok(Math.abs(Number(stream.duration)-frameCount/fps)<0.00001);
      assert.equal(packets.length,frameCount);
      assert.equal(packets.filter(p=>p.flags.includes('K')).length,frameCount/gop);
      assert.ok(packets.every((p,i)=>p.pts===p.dts && Math.abs(Number(p.pts_time)-i/fps)<0.000002 &&
        Math.abs(Number(p.duration_time)-1/fps)<0.000002));
      const full=ff(['-i',output,'-f','rawvideo','-pix_fmt','yuv420p','pipe:1']);
      const frameBytes=width*height*3/2;
      assert.equal(full.length,frameCount*frameBytes,'decoded frames, not just container metadata');
      const seek=ff(['-ss',String(gop/fps),'-i',output,'-frames:v','1','-f','rawvideo','-pix_fmt','yuv420p','pipe:1']);
      assert.deepEqual(seek,full.subarray(gop*frameBytes,(gop+1)*frameBytes),
        'seeking to the next keyframe must return the exact decoded frame');
    }finally{fs.rmSync(temp,{recursive:true,force:true});}
  });

function mockedEncoder({failHardware=false,reorder=false}={}) {
  const info={frames:[],calls:[],supports:[],renders:[],results:[]};
  const avcC=new Uint8Array([1,66,224,31,255,225,0]);
  class VideoFrame {
    constructor(canvas,{timestamp,duration}) {
      this.timestamp=timestamp; this.duration=duration; this.closed=false;
      info.frames.push(this);
      assert.equal(canvas.width,width); assert.equal(canvas.height,height);
    }
    close(){this.closed=true;}
  }
  class VideoEncoder {
    static async isConfigSupported(c) {info.supports.push(c);return {supported:true};}
    constructor({output}) {this.output=output;this.state='unconfigured';this.encodeQueueSize=0;this.index=0;}
    configure(c) {
      info.calls.push(c);
      if(failHardware && c.hardwareAcceleration==='prefer-hardware') throw Error('mock hardware initialization failure');
      this.state='configured';
      assert.equal(c.avc.format,'avc');
    }
    encode(f,{keyFrame}) {
      const index=this.index++;
      this.output({timestamp:f.timestamp+(reorder && index===1?1:0),type:keyFrame?'key':'delta',
        byteLength:5,copyTo(destination){destination.set(new Uint8Array([0,0,0,1,keyFrame?101:65]));}},
        index===0?{decoderConfig:{description:avcC}}:undefined);
    }
    async flush(){}
    close(){this.state='closed';}
  }
  const {motionCastV2MP4Encode:encoder}=boot(['src/v2-mp4-encode.js'],{
    VideoEncoder,VideoFrame,DOMException,setTimeout,clearTimeout,
    motionCastV2MP4Mux:{make(result){info.results.push(result);return new Blob(['mock mux stub'],{type:'video/mp4'});}}
  });
  return {encoder,info};
}

test('The WebCodecs driver renders every 60 fps sample, falls back locally, and releases frames',async()=>{
  const fps=60, seconds=0.072, {encoder,info}=mockedEncoder({failHardware:true});
  const progress=[];
  await encoder.encode({width,height,fps,seconds,canvas:{width,height},
    renderFrame(t,i){info.renders.push([t,i]);},
    onProgress(p){progress.push(p);}
  });
  assert.deepEqual(info.calls.map(c=>c.hardwareAcceleration),['prefer-hardware','no-preference']);
  const count=Math.ceil(seconds*fps);
  assert.equal(info.renders.length,count);
  assert.deepEqual(info.renders,Array.from({length:count},(_,i)=>[i/fps,i]));
  assert.deepEqual(info.frames.map(f=>f.timestamp),Array.from({length:count},(_,i)=>Math.round(i*1e6/fps)));
  assert.equal(info.frames.reduce((a,f)=>a+f.duration,0),Math.round(count*1e6/fps));
  assert.ok(info.frames.every(f=>f.closed));
  assert.equal(info.results.length,1);
  assert.equal(info.results[0].samples.length,count);
  assert.equal(info.results[0].samples[0].key,true);
  assert.ok(progress.some(p=>p.phase==='retrying'));
  assert.equal(progress.at(-1).phase,'done');
  assert.equal(progress.at(-1).ratio,1);
});

test('Aborted or timestamp-shifted WebCodecs export never emits a mislabeled or partial MP4',async()=>{
  {
    const {encoder,info}=mockedEncoder();
    const cancel=new AbortController();
    await assert.rejects(encoder.encode({width,height,fps:30,seconds:0.1,canvas:{width,height},
      signal:cancel.signal,renderFrame(_,i){if(i===1)cancel.abort();}}),{name:'AbortError'});
    assert.equal(info.results.length,0);
    assert.equal(info.frames.length,1);
    assert.equal(info.frames[0].closed,true);
  }
  {
    const {encoder,info}=mockedEncoder({reorder:true});
    await assert.rejects(encoder.encode({width,height,fps:30,seconds:0.1,canvas:{width,height},renderFrame(){}}),
      /reordered a frame/i);
    assert.equal(info.results.length,0);
  }
});

test('The export renderer preserves framing, room changes, edited placement, and optional captions',()=>{
  const opened=[],draws=[],calls=[],lines=[],closed=[];
  const context2D={
    measureText(s){return {width:s.length*8};},
    drawImage(){},fillRect(){},fillText(s){lines.push(s);}
  };
  const {motionCastV2MP4Render:render}=boot(['src/v2-mp4-render.js'],{
    document:{createElement(type){assert.equal(type,'canvas');return {getContext(){return context2D;}};}},
    motionCastV2EditProps:{offset(doc,groups,blocking){
      calls.push('repositioned '+groups.length+' group');
      return {...doc,objects:[{x:doc.objects[0].x+blocking.prop.dx}]};
    }},
    createWorldRenderer(canvas,doc){
      opened.push([doc.key,doc.objects[0].x]);
      const draw=(cam,options)=>draws.push([doc.key,cam.eye[0],options.time,options.characters[0].x,options.width,options.height]);
      draw.dispose=()=>closed.push(doc.key);
      return draw;
    }
  });
  const {width,height}=render.resolution(4/3,1080);
  assert.deepEqual([width,height],[1440,1080]);
  const portrait=render.resolution(9/16,1080), landscape=render.resolution(16/9,720);
  assert.deepEqual([portrait.width,portrait.height],[1080,1920]);
  assert.deepEqual([landscape.width,landscape.height],[1280,720]);
  const plan={fps:24,frames:48,world:'loft',actors:[{id:'copper',name:'Copper'}],
    shots:[{start:0,end:24,location:'base'},{start:24,end:48,location:'field'}],
    dialogue:[{start:24,end:25,speaker:'copper',text:'The world is still moving.'}]};
  const job=render.setup({plan,docs:{base:{key:'base',objects:[{x:1}]},field:{key:'field',objects:[{x:9}]}},
    groups:[{}],blocking:{prop:{dx:3,dz:0},copper:{dx:2,dz:0}},rig:{},width,height,fps:60,burnCaptions:true,
    sampleScene(_p,frame,shot,field,_hasField,offset){
      assert.equal(field,shot.location==='field');
      return {cam:{eye:[frame,0,0]},people:[{x:3+offset('copper').dx}]};
    }
  });
  assert.equal(job.canvas.width,1440);
  assert.equal(job.canvas.height,1080);
  job.renderFrame(59/60,59);job.renderFrame(1,60);job.renderFrame(61/60,61);job.dispose();
  assert.deepEqual(opened,[['base',4],['field',9]]);
  assert.deepEqual(calls,['repositioned 1 group']);
  assert.deepEqual(closed,['base','field']);
  assert.ok(Math.abs(draws[0][1]-23.6)<1e-12);
  assert.deepEqual(draws.map(c=>[c[0],c[3],c[4],c[5]]),[
    ['base',5,1440,1080],['field',5,1440,1080],['field',5,1440,1080]]);
  assert.ok(draws[0][2]<1 && draws[1][2]===1 && draws[2][2]>1);
  assert.deepEqual(lines,['Copper: The world is still moving.','Copper: The world is still moving.']);
});
