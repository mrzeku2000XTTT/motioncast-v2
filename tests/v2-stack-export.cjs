'use strict';
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const path = require('node:path');
const {test} = require('node:test');
const vm = require('node:vm');

function fixture(fps, take) {
  const renderCalls = [], captions = [], disposed = [];
  function canvas() {
    return {
      getContext() {
        return {
          measureText(text) {return {width:text.length*7};},
          fillRect() {},
          fillText(text) {this.owner.caption=text;},
          drawImage(source) {this.owner.content=source.content; this.owner.caption=source.caption;},
          owner:this
        };
      }
    };
  }
  const context = vm.createContext({
    document:{createElement(tag){assert.equal(tag,'canvas');return canvas();}},
    motionCastV2EditProps:{
      offset(doc,groups,blocking) {
        assert.equal(groups.length,1);
        return {...doc,propOffset:doc.propOffset+blocking.prop.dx};
      }
    },
    createWorldRenderer(target,doc) {
      const draw=(camera,options)=>{
        const result={doc,camera,options};
        target.content=result;
        renderCalls.push(result);
      };
      draw.dispose=()=>disposed.push(doc.id);
      return draw;
    }
  });
  context.window=context;
  for(const file of ['v2-stage.js','v2-take.js','v2-mp4-render.js']) {
    vm.runInContext(readFileSync(path.join(__dirname,'../src',file),'utf8'),context,{filename:file});
  }
  const stage=context.motionCastV2Stage;
  const createClip=(id,start,time,name,heading)=>{
    const frames=time*24,rig={id};
    return {
      start,rig,docs:{base:{id,propOffset:heading,objects:[]}},groups:[{key:'prop'}],
      blocking:{prop:{dx:1},relay:{dx:heading,dz:0}},
      plan:{world:id,fps:24,frames,aspect:16/9,
        actors:[{id:'relay',name}],performance:[],
        dialogue:[{speaker:'relay',text:'Let’s go.',start:0,end:frames}],
        shots:[{start:0,end:frames,target:'relay',motion:'push',kind:'wide',fov:50}]}
    };
  };
  const clips=[createClip('loft',0,12,'Relay',2),createClip('snow',288,5,'Scout',5)];
  const plan={fps:24,frames:408};
  const job=context.motionCastV2MP4Render.setupStack({
    plan,clips,width:320,height:180,fps,take,burnCaptions:true,
    sampleScene(localPlan,localFrame,shot,field,hasField,offset,includeMoves,rig){
      const clip=clips.find(c=>c.plan===localPlan);
      assert.ok(clip);
      assert.equal(shot,localPlan.shots[0]);
      assert.equal(field,false);
      assert.equal(hasField,false);
      assert.equal(includeMoves,true);
      assert.equal(rig,clip.rig);
      return {
        cam:stage.cameraAt(localPlan,localFrame),
        people:stage.actorsAt(localPlan,localFrame).map(a=>({...a,x:a.x+offset(a.id).dx}))
      };
    }
  });
  function render(i) {
    job.renderFrame(i/fps,i);
    captions.push(job.canvas.caption);
    assert.equal(job.canvas.content,renderCalls.at(-1));
    return renderCalls.at(-1);
  }
  return {render,clips,job,stage,captions,disposed};
}

for(const fps of [30,60]) test('Scene stack hard cut keeps local pose, framing, set and caption at '+fps+' fps',()=>{
  const {render,clips,job,stage,captions,disposed}=fixture(fps);
  const first=render(0),lastLead=render(12*fps-1),tail=render(12*fps),next=render(12*fps+1);
  assert.deepEqual(lastLead.camera,stage.cameraAt(clips[0].plan,288-24/fps));
  assert.deepEqual(tail.camera,stage.cameraAt(clips[1].plan,0));
  assert.deepEqual(tail.options.characters[0].pose,stage.actorsAt(clips[1].plan,0)[0].pose);
  assert.ok(Math.abs(next.options.time-1/fps)<1e-12);
  assert.deepEqual([first.doc.id,lastLead.doc.id,tail.doc.id,next.doc.id],['loft','loft','snow','snow']);
  assert.equal(lastLead.doc.propOffset,3);
  assert.equal(tail.doc.propOffset,6);
  assert.equal(lastLead.options.characters[0].x,2);
  assert.equal(tail.options.characters[0].x,5);
  assert.equal(tail.options.characterAsset,clips[1].rig);
  assert.deepEqual(captions,['Relay: Let’s go.','Relay: Let’s go.','Scout: Let’s go.','Scout: Let’s go.']);
  assert.deepEqual(disposed,['loft']);
  assert.deepEqual(render(0),first);
  job.dispose();
  assert.deepEqual(disposed,['loft','snow','loft']);
});

test('Recorded stack subrange keeps the global reframing cut at the clip boundary',()=>{
  const fps=60,take={start:264,end:312,cuts:[{frame:288,angle:'high'}]};
  const {render,clips,job,stage}=fixture(fps,take);
  const before=render(59),cut=render(60),tail=render(119),end=render(120);
  assert.equal(before.doc.id,'loft');
  assert.equal(cut.doc.id,'snow');
  assert.equal(cut.options.time,0);
  assert.equal(cut.camera.eye[1],stage.cameraAt(clips[1].plan,0).eye[1]+1.35);
  assert.ok(tail.options.time<1 && end.options.time<1);
  job.dispose();
});
