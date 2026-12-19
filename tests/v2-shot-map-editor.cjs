const {test}=require("node:test"),assert=require("node:assert/strict"),vm=require("node:vm");
const source=require("node:fs").readFileSync(require("node:path").join(__dirname,"../src/v2-workspace.js"),"utf8");
const cameraMap=require("../src/v2-camera-map");
function editor(){
  const el=new Map(),board={
    events:{},pointers:new Set(),focus(){},
    addEventListener(type,fn){this.events[type]=fn;},
    getBoundingClientRect(){return {left:0,top:0,width:320,height:180};},
    setPointerCapture(id){this.pointers.add(id);},hasPointerCapture(id){return this.pointers.has(id);},
    releasePointerCapture(id){this.pointers.delete(id);},
  };
  const $=id=>{
    if(id==="camera-board")return board;
    if(!el.has(id))el.set(id,{hidden:false,textContent:"",setAttribute(){},focus(){},addEventListener(){}});
    return el.get(id);
  };
  const scope={$,cameraMap,updates:0,writes:0,invalidations:0};
  vm.runInNewContext(`
    const shot={start:0,end:120}, plan={cameraEdits:{}}, otherShot={start:0,end:120}, otherPlan={cameraEdits:{}};
    const clip={start:144,plan}; let sceneStack={clips:[clip]};
    const mapBase={eye:[0,2,4],target:[0,1,0]};
    let lastCam=mapBase, frame=168, playing=true, mapView=null, mapDrag=null, mapPick="eye", take=null, renderJob=null, sceneRevision=0;
    const label=t=>(t/24).toFixed(2)+" s";
    const button=()=>{}, stop=()=>{playing=false;};
    const mapContext=()=>({clip,plan,local:frame-clip.start,shot});
    const sampleScene=(p,n,s)=>({baseCam:mapBase,cam:cameraMap.apply(mapBase,cameraMap.sample(p.cameraEdits,s,n))});
    const persistShotCameras=c=>{if(c.plan===plan)writes++;};
    const clearVideo=()=>{invalidations++;};
    function update(f){frame=f;if(mapDrag&&mapDrag.frame!==frame)cancelMapDrag(false);updates++;lastCam=previewMapSample(plan,f-clip.start,shot).cam;}
    function toggleMap(){}
    ${source.slice(source.indexOf("  function mapPoint("),source.indexOf("  function recompileMoves("))}
    initCameraTools();
    Object.assign(globalThis,{
      view:()=>lastCam, plan, otherPlan, exported:()=>sampleScene(plan,frame-clip.start,shot).cam,
      other:()=>previewMapSample(otherPlan,frame-clip.start,otherShot).cam,
      seek:update, time:()=>frame, isPlaying:()=>playing, play:()=>{playing=true;},
    });
  `,scope);
  function fire(type,x,y,id=1,target=null){
    board.events[type]({clientX:x,clientY:y,button:0,pointerId:id,
      target:{closest:s=>s===target?{}:null},preventDefault(){}});
  }
  function keydown(key){board.events.keydown({key,preventDefault(){}});}
  return {scope,fire,keydown};
}
test("drag holds a global frame, previews only, then saves the exact endpoint on the correct clip",()=>{
  const {scope:s,fire}=editor();
  fire("pointerdown",160,117,1,"#map-eye");
  assert.equal(s.isPlaying(),false);
  fire("pointermove",169,117);
  assert.equal(s.time(),168);assert.equal(s.view().eye[0],1);
  assert.equal(s.exported().eye[0],0);assert.equal(s.other().eye[0],0);
  assert.equal(s.writes,0);
  fire("pointerup",178,117);
  assert.equal(s.view().eye[0],2);assert.equal(s.exported().eye[0],2);assert.equal(s.view().eye[1],2);
  assert.equal(s.plan.cameraEdits[0][0].frame,24);
  assert.equal(s.writes,1);assert.equal(s.invalidations,1);
  s.seek(156);assert.equal(s.view().eye[0],1);
});
test("aim moves independently; Escape, seek and pointer-cancel do not create or export draft keys",()=>{
  const {scope:s,fire,keydown}=editor();
  fire("pointerdown",160,81,1,"#map-aim");
  fire("pointermove",169,81);
  assert.equal(s.view().target[0],1);assert.equal(s.view().eye[0],0);
  keydown("Escape");
  assert.equal(s.view().target[0],0);assert.equal(s.writes,0);
  for(const cancel of [()=>s.seek(169),()=>fire("pointercancel",169,81)]){
    fire("pointerdown",160,81,1,"#map-aim");
    fire("pointermove",169,81);
    cancel();fire("pointerup",169,81);
    assert.equal(s.view().target[0],0);assert.equal(s.writes,0);
  }
});
test("a click is not a key; keyboard framing stops playback at the same frame",()=>{
  const {scope:s,fire,keydown}=editor();
  fire("pointerdown",175,95);fire("pointerup",175,95);
  assert.equal(s.writes,0);
  s.play();keydown("ArrowRight");
  assert.equal(s.isPlaying(),false);assert.equal(s.time(),168);
  assert.equal(s.exported().eye[0],.15);assert.equal(s.writes,1);
});
