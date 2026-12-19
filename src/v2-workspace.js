(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const key="motioncast.oss.workspace.v1";
  const director=window.motionCastV2Director,stage=window.motionCastV2Stage,exporter=window.motionCastV2Export;
  window.motionCastV2Base=JSON.parse($("v2-base").textContent);
  window.motionCastV2Rig=JSON.parse($("v2-rig").textContent);
  window.motionCastV2Locations=JSON.parse($("v2-locations").textContent);
  const propCatalog=JSON.parse($("v2-props").textContent);
  let current=null,draw=null,frame=0,origin=0,playing=false,raf=0,history=[],references=[],localModel=null,modelRead=0,viewStage="",geoTick=-1,stageDocs={},rigAsset=window.motionCastV2Rig;
  const editMath=window.motionCastV2ViewportEdit, propEdit=window.motionCastV2EditProps, textures=window.motionCastV2TextureSettings;
  let textureBase=null,textureEdits=Object.create(null),texturePresets=[],textureControlKey="";
  try{texturePresets=textures.presets(JSON.parse(localStorage.getItem(textures.storageKey)||"[]"));}catch{}
  const editState=window.motionCastV2BlockingState,blockingSequence=window.motionCastV2BlockingSequence,dynamicBlocking=window.motionCastV2DynamicBlocking;
  let renderJob=null,mp4URL="",axisDraft=null,assetJob=0,physical=null,materialReview=null,materialAbort=null;
  const materialCache=new Map();
  const followups=window.motionCastV2Followups;
  let requestLog=[],sceneInputs=null,sceneExtras=null;
  const builder=window.motionCastV2SceneBuilder,builderAssets=new Map();
  let builderState=[],builderSelection="",builderDb=null,builderUploadBusy=false,builderLoading=false,builderStartup=null,builderSerial=0;
  const axisNames={x:"dx",y:"dy",z:"dz",yaw:"yaw"},rotaries={};
  let blocking=editState.create(),promptKey="",groups=[],lastCam=null,entries=[],selected="",drag=null,renderPending=0,dirtyProps=false,activeNames={};
  const classicPicture=$("picture"), pbrPicture=$("picture-pbr");
  let picture=classicPicture, pbrLive=null;
  const cameraMap=window.motionCastV2CameraMap, moves=window.motionCastV2PerformanceQueue;
  const takeAPI=window.motionCastV2Take;
  let take=null, sceneRevision=0, pendingAssets=false;
  let sceneStack=null;
  const referenceAPI=window.motionCastV2ReferenceVideo;
  let referenceVideo=null,referencePanelOpen=false,referenceNotes=[],referenceNoteSerial=0,referenceFileJob=0,referenceScan=null,referenceOwner=null;
  const referenceNode=name=>$("reference-video-"+name);
  const referenceProxy=Object.freeze({car:["","Original sample sedan"],chair:["oak lounge chair","Oak lounge chair"],couch:["modular sofa","Harbor modular sofa"],
    sofa:["modular sofa","Harbor modular sofa"],bed:["studio bed","Studio bed"],"potted plant":["potted plant","Potted studio tree"]});
  function referenceStatus(message){referenceNode("status").textContent=message;}
  function detectorAvailable(){
    const d=window.motionCastV2ReferenceDetector;
    try{return typeof d?.detectFrame==="function"&&(typeof d.available==="function"?!!d.available():d.available===true);}
    catch{return false;}
  }
  function cancelReferenceScan(){
    if(referenceScan){referenceScan.abort();referenceScan=null;}
  }
  function referenceChrome(){
    const media=referenceVideo?.state(), shown=referencePanelOpen&&!!media?.name;
    $("player").classList.toggle("reference-compare",shown);
    referenceNode("controls").hidden=!referencePanelOpen;referenceNode("view").hidden=!shown;
    referenceNode("scene-label").hidden=!shown;
    referenceNode("toggle").setAttribute("aria-expanded",String(referencePanelOpen));
    referenceNode("shortname").textContent=media?.name??"";
    referenceNode("offset").disabled=!media?.name;referenceNode("clear").hidden=!media?.name;
    referenceNode("replace").textContent=media?.name?"Replace video":"Choose video";
    if(!media?.name){referenceNode("clock").textContent="";referenceNode("empty").hidden=true;}
    const ready=detectorAvailable();
    referenceNode("detect").hidden=!ready;
    referenceNode("detect").disabled=!media?.duration||!!referenceScan;
    referenceNode("mark").disabled=!media?.duration;
    referenceNode("detection-note").textContent=ready?
      "Detect at playhead suggests common objects in one frame. Suggestions are not exact 3D reconstructions.":
      "Automatic detection isn’t available here. Add your own timecoded object notes.";
  }
  function setReferencePanel(open,resync=true){
    if(!referenceVideo)return;
    referencePanelOpen=!!open;
    if(open){closeTimingDraft();closeCameraDraft();showSceneBuilder(false);showPerformance(false);leaveGhost(false);}
    else cancelReferenceScan();
    referenceVideo.show(open);
    referenceChrome();
    if(open&&resync)syncReference();
  }
  function removeReferenceVideo(message=""){
    if(!referenceVideo)return;
    referenceFileJob++;cancelReferenceScan();referenceVideo.clear();referenceOwner=null;
    referenceNotes=[];referenceNode("label").value="";referenceNode("kind").value="";referenceNode("offset").value="0";
    renderReferenceNotes();referenceChrome();referenceStatus(message);
  }
  function syncReference(run=playing){
    if(!referenceVideo||!referencePanelOpen||!current)return;
    const p=referenceVideo.sync(frame/current.fps,run&&!game);
    const output=referenceNode("clock"), placeholder=referenceNode("empty");
    if(!p){
      output.textContent="";
      placeholder.hidden=!referenceVideo.state().name;
      placeholder.textContent="Reading the video…";return;
    }
    const clock="Clip "+p.time.toFixed(2)+" s / "+p.duration.toFixed(2)+" s";
    if(output.textContent!==clock)output.textContent=clock;
    placeholder.hidden=p.range==="inside";
    const text=p.range==="before"?"Clip hasn’t started at this scene time.":"Clip is past its end at this scene time.";
    if(!placeholder.hidden&&placeholder.textContent!==text)placeholder.textContent=text;
  }
  function sceneFrameForReference(at){
    if(!current)return null;
    const sample=Math.round((at-referenceVideo.state().offset)*current.fps);
    return sample>=0&&sample<current.frames?sample:null;
  }
  function referenceProxyKind(entry){
    const kind=entry.source==="detected"?entry.label.toLowerCase():entry.kind;
    return Object.hasOwn(referenceProxy,kind)?kind:null;
  }
  function referenceProxyFor(entry){return referenceProxy[referenceProxyKind(entry)];}
  async function placeReferenceCar(row){
    const id="sample-red-parking-sedan", owner=current, source=referenceVideo.state().identity;
    const valid=()=>owner===current&&referenceVideo.state().identity===source&&referenceNotes.includes(row)&&!builderReason();
    try{
      row.pending=true;renderReferenceNotes();
      referenceStatus("Opening the original sample sedan…");
      if(builderLoading)await builderStartup;
      let asset=builderAssets.get(id);
      if(!asset){
        const response=await fetch("./assets/Red-parking-sedan.glb",{mode:"same-origin"});
        if(!response.ok)throw Error("The built-in sedan could not load.");
        const raw=await response.arrayBuffer();
        if(!valid())return;
        if(builderAssets.size>=builder.limits.assets||builderBytes()+raw.byteLength>builder.limits.bytes)
          throw Error("The Asset shelf is full. The scene was not changed.");
        const record={id,name:"Red-parking-sedan.glb",raw};
        const item=builder.makeAsset(record,window.motionCastV2GLB.parse);
        if(!item||builderTriSum()+item.triangles.length>builder.limits.assetTriangles)throw Error("The Asset shelf has reached its geometry limit.");
        const persisted=await builder.write(builderDb,record);
        asset=builderAssets.get(id)??{...item,persisted};builderAssets.set(id,asset);
      }
      if(!valid())return;
      const placement=newBuilderPlacement(asset);
      if(!restageBuilder([...builderState,placement],placement.id,placement.label+" placed.")){
        referenceStatus($("builder-status").textContent||"The sedan could not be placed.");return;
      }
      row.applied=true;
      referenceStatus("Placed the sample sedan, not an exact reconstruction. Adjust or remove it in Scene Builder. Removing this note won’t remove the sedan.");
    }catch(err){if(valid())referenceStatus(String(err?.message??err).slice(0,180));}
    finally{row.pending=false;if(referenceNotes.includes(row))renderReferenceNotes();}
  }
  function useReferenceProxy(id){
    const row=referenceNotes.find(r=>r.id===id), kit=row&&referenceProxyFor(row);
    if(!kit||row.applied||row.pending||sceneStack||take||renderJob||!draw){
      referenceStatus("Open an editable single scene to add an approximation.");return;
    }
    if(referenceProxyKind(row)==="car"){
      const reason=builderReason();if(reason){referenceStatus(reason);return;}
      void placeReferenceCar(row);return;
    }
    // Never copy annotation or detector text into Scene Direction. Only a known
    // local prop command, requested by a user click, may change the set.
    const field=$("scene"), draft=field.value,before=requestLog.length;
    try{field.value="Add one "+kit[0]+" on the right.";applyDirection();}
    finally{field.value=draft;}
    if(requestLog.length>before&&requestLog.at(-1)?.applied){
      row.applied=true;renderReferenceNotes();
      referenceStatus("Added "+kit[1]+" as an editable stand-in. Adjust it using Move. Removing this note won’t remove the prop.");
    }else referenceStatus($("direction-status").textContent||"The scene could not place this stand-in.");
  }
  function renderReferenceNotes(){
    const list=referenceNode("notes");
    list.replaceChildren(...referenceNotes.slice().sort((a,b)=>a.at-b.at||a.id-b.id).map(entry=>{
      const row=document.createElement("li"), text=document.createElement("span");
      const certainty=entry.source==="detected"?" · suggestion "+Math.round(entry.score*100)+"%":" · manual note";
      text.textContent=entry.at.toFixed(2)+" s · "+entry.label+certainty+(entry.applied?" · stand-in added":"");
      const jump=document.createElement("button"), remove=document.createElement("button");
      jump.type=remove.type="button";jump.textContent="Jump";remove.textContent="Remove note";
      jump.disabled=sceneFrameForReference(entry.at)===null;
      jump.addEventListener("click",()=>{
        const f=sceneFrameForReference(entry.at);if(f===null||takeBusy()||renderJob)return;
        stop();update(f);
      });
      remove.addEventListener("click",()=>{
        referenceNotes=referenceNotes.filter(r=>r.id!==entry.id);renderReferenceNotes();
      });
      row.append(text,jump);
      const kit=referenceProxyFor(entry);
      if(kit&&!entry.applied){
        const apply=document.createElement("button");apply.type="button";apply.disabled=!!entry.pending;apply.textContent=entry.pending?"Opening stand-in…":"Place stand-in: "+kit[1];
        apply.addEventListener("click",()=>useReferenceProxy(entry.id));row.append(apply);
      }
      row.append(remove);return row;
    }));
  }
  function setReferenceFile(file){
    if(!file||!referenceVideo||!current)return;
    if(!referenceAPI.validFile(file)){const note="Choose a nonempty .mp4 or .webm file up to 250 MiB.";
      if(referencePanelOpen)referenceStatus(note);else referenceNode("file-status").textContent=note;return;}
    try{
      referenceFileJob++;cancelReferenceScan();stop();referenceVideo.attach(file);referenceOwner=promptKey;referenceNotes=[];
      referenceNode("offset").value="0";referenceNode("file-status").textContent="";
      renderReferenceNotes();setReferencePanel(true);referenceStatus("Opening local video…");
    }catch(err){referenceChrome();referenceStatus(err.message);}
  }
  function waitForReferenceFrame(video,wanted,signal){
    return new Promise((resolve,reject)=>{
      const clean=()=>{clearTimeout(timer);video.removeEventListener("seeked",check);video.removeEventListener("loadeddata",check);signal.removeEventListener("abort",abort);};
      const check=()=>{if(video.readyState>=2&&!video.seeking&&Math.abs(video.currentTime-wanted)<.075){clean();resolve();}};
      const abort=()=>{clean();reject(Error("Detection cancelled."));};
      const timer=setTimeout(()=>{clean();reject(Error("Couldn’t read the frame at the playhead. Try another time."));},3000);
      if(signal.aborted){abort();return;}
      video.addEventListener("seeked",check);video.addEventListener("loadeddata",check);signal.addEventListener("abort",abort,{once:true});check();
    });
  }
  async function scanReferenceFrame(){
    if(!detectorAvailable()||!referencePanelOpen||!current||referenceScan||takeBusy()||renderJob)return;
    const state=referenceVideo.state(), video=referenceNode("media"), plan=current;
    const p=referenceAPI.position(frame/current.fps,state.offset,state.duration);
    if(!p||p.range!=="inside"){referenceStatus("Move the playhead to a visible part of the clip.");return;}
    if(referenceNotes.length>=40){referenceStatus("This clip has 40 review notes. Remove one before adding more.");return;}
    stop();syncReference(false);const abort=new AbortController();referenceScan=abort;referenceChrome();
    referenceStatus("Checking this reference frame on this device…");
    try{
      await waitForReferenceFrame(video,p.time,abort.signal);
      if(playing||video.seeking||Math.abs(video.currentTime-p.time)>.075)throw Error("The playhead moved. Pause on a frame and try again.");
      const results=await window.motionCastV2ReferenceDetector.detectFrame(video,{signal:abort.signal});
      if(abort.signal.aborted||plan!==current||state.identity!==referenceVideo.state().identity)return;
      const at=p.time;
      let count=0;
      for(const item of (Array.isArray(results)?results:[]).slice(0,12)){
        const label=typeof item?.label==="string"?item.label.replace(/[\u0000-\u001f\u007f]/g," ").trim().slice(0,70):"",score=item?.score;
        if(!label||!Number.isFinite(score)||score<.55||score>1||referenceNotes.length>=40)continue;
        if(referenceNotes.some(n=>n.source==="detected"&&n.label===label&&Math.abs(n.at-at)<.04))continue;
        referenceNotes.push({id:++referenceNoteSerial,at,label,score,source:"detected"});count++;
      }
      renderReferenceNotes();
      referenceStatus(count?count+" candidate"+(count===1?"":"s")+" found on this frame. Review before placing any stand-in.":
        "No new confident object candidates in this frame. You can mark one manually.");
    }catch(err){if(!abort.signal.aborted)referenceStatus(String(err?.message??err).slice(0,160));}
    finally{if(referenceScan===abort){referenceScan=null;referenceChrome();}}
  }
  function initReferenceVideo(){
    if(!referenceAPI)return;
    const media=referenceNode("media");referenceVideo=referenceAPI.create(media,{status:referenceStatus});
    button("reference-video-toggle",()=>{if(!game)setReferencePanel(!referencePanelOpen);});
    button("reference-video-replace",()=>referenceNode("file").click());
    button("reference-video-clear",()=>removeReferenceVideo("Reference video removed. Your scene is unchanged."));
    referenceNode("file").addEventListener("change",e=>{
      const file=e.target.files?.[0];e.target.value="";setReferenceFile(file);
    });
    media.addEventListener("loadedmetadata",()=>{
      if(referenceVideo.metadata()){referenceChrome();syncReference();referenceStatus("Reference synchronized to this scene’s playhead.");}
      else referenceChrome();
    });
    media.addEventListener("error",()=>{
      if(referenceVideo.matching())removeReferenceVideo("This browser couldn’t decode the video. Try exporting H.264 MP4 or WebM.");
    });
    referenceNode("offset").addEventListener("input",e=>{
      const raw=e.target.value.trim();if(!raw||!referenceVideo.setOffset(Number(raw)))return;
      cancelReferenceScan();syncReference();renderReferenceNotes();referenceChrome();
    });
    referenceNode("offset").addEventListener("change",e=>{e.target.value=String(referenceVideo.state().offset);});
    button("reference-video-mark",()=>{
      if(!current||takeBusy()||renderJob)return;
      const st=referenceVideo.state(), p=referenceAPI.position(frame/current.fps,st.offset,st.duration);
      const note=referenceNode("label"), text=note.value.trim().slice(0,70), kind=referenceNode("kind").value;
      if(!p||p.range!=="inside"){referenceStatus("Move the playhead to a visible part of the clip first.");return;}
      if(!text){note.focus({preventScroll:true});referenceStatus("Name the object you see.");return;}
      if(referenceNotes.length>=40){referenceStatus("This clip has 40 review notes. Remove one before adding more.");return;}
      stop();referenceNotes.push({id:++referenceNoteSerial,at:p.time,label:text,source:"manual",kind:Object.hasOwn(referenceProxy,kind)?kind:""});
      note.value="";referenceNode("kind").value="";renderReferenceNotes();referenceStatus("Marked "+text+" at clip "+p.time.toFixed(2)+" s.");
    });
    button("reference-video-detect",scanReferenceFrame);
    window.addEventListener("pagehide",e=>{if(!e.persisted){cancelReferenceScan();referenceVideo.clear();}});
    referenceChrome();
  }
  const draftAPI=window.motionCastV2CameraDraft,draftFields=["orbit","pan","aim","dolly"];
  let cameraDraft=null;
  const draftNode=name=>$("camera-draft-"+name);
  function closeCameraDraft(message="",focus=false){
    const d=cameraDraft;
    if(!d)return false;
    cameraDraft=null;
    try{d.pipeline?.dispose?.();}catch{}
    $("player").classList.remove("camera-compare");$("surface").inert=false;
    $("camera-reference-label").hidden=true;draftNode("view").hidden=true;draftNode("controls").hidden=true;
    draftNode("toggle").setAttribute("aria-expanded","false");
    draftNode("notice").textContent=message;
    if(focus)draftNode("toggle").focus({preventScroll:true});
    return true;
  }
  function draftSame(d){
    return draftAPI?.matches(d,mapContext(),frame,sceneRevision)&&!take&&!renderJob&&!game&&!ghost&&!pbrLive&&!pendingAssets;
  }
  function paintCameraDraft(){
    const d=cameraDraft;if(!d)return;
    if(!draftSame(d)){closeCameraDraft();return;}
    const values=Object.fromEntries(draftFields.map(name=>[name,Number(draftNode(name).value)||0]));
    for(const name of draftFields)draftNode(name+"-value").textContent=String(values[name])+(name==="orbit"?"°":name==="dolly"?"%":" m");
    const proposed=draftAPI.reframe(d.reference,values), changed=Object.values(values).some(x=>x!==0);
    const next=changed&&proposed?draftAPI.commit(cameraMap,d.context,d.base,proposed):null;
    d.cam=proposed??d.reference;
    d.next=next;
    draftNode("apply").disabled=!next;
    draftNode("notice").textContent=changed&&!next?"This framing can’t be saved here. Try a smaller adjustment.":"";
    try{d.pipeline.renderAt(d.context.local);}
    catch{closeCameraDraft("The second preview could not draw on this device. Your scene is unchanged.",true);}
  }
  function resetCameraDraft(){
    for(const name of draftFields)draftNode(name).value=0;
    paintCameraDraft();
  }
  function openCameraDraft(){
    const inform=text=>{draftNode("notice").textContent=text;};
    if(cameraDraft){closeCameraDraft("Draft discarded.",true);return;}
    if(!draw||!current||take||renderJob||pendingAssets||game){inform("Finish the current take, export, or rehearsal before comparing cameras.");return;}
    if(pbrLive||physical||sceneInputs?.model||current.catalogAsset||current.sunTrack){
      inform("Camera comparison is currently available in standard 3D scenes, not glass, physics, animated sunlight, or imported meshes.");
      return;
    }
    setReferencePanel(false);showSceneBuilder(false);closeTimingDraft();stop();leaveGhost(false);toggleMap(false);showPerformance(false);update(frame);
    const context=mapContext();
    if(!context.shot||!lastCam||!mapBase||!draw||!draftAPI){inform("The scene must be visible before comparing cameras.");return;}
    // Mirror the current clip, not the aggregate timeline: both canvases
    // render the same local frame and existing staged objects. Only eye/aim
    // differ. The ordinary renderer continues to own the reference.
    const source=context.clip??captureClip();
    const copyCam=cam=>({...cam,eye:[...cam.eye],target:[...cam.target]});
    const d={context,frame,revision:sceneRevision,base:copyCam(mapBase),reference:copyCam(lastCam),pipeline:null,next:null};
    d.cam=d.reference;cameraDraft=d;
    try{
      const aspect=context.plan.aspect||16/9, width=Math.round(Math.min(640,360*aspect)),height=Math.round(width/aspect);
      d.pipeline=window.motionCastV2MP4Render.setup({...source,glTarget:draftNode("canvas"),width,height,
        fps:context.plan.fps,burnCaptions:false,sampleScene:(p,f,shot,field,hasField,offset)=>{
          const sample=sampleScene(p,f,shot,field,hasField,offset,true,source.rig);
          return {...sample,cam:d.cam};
        }});
      $("player").classList.add("camera-compare");$("surface").inert=true;
      $("camera-reference-label").hidden=false;draftNode("view").hidden=false;draftNode("controls").hidden=false;
      draftNode("toggle").setAttribute("aria-expanded","true");
      draftNode("time").textContent="Paused at "+label(frame);
      const caption=draftNode("caption");caption.textContent=$("caption").textContent;caption.hidden=$("caption").hidden;
      resetCameraDraft();if(cameraDraft===d)draftNode("orbit").focus({preventScroll:true});
    }catch{closeCameraDraft("The second preview is unavailable on this device. Your scene is unchanged.",true);}
  }
  function initCameraDraft(){
    button("camera-draft-toggle",openCameraDraft);
    button("camera-draft-discard",()=>closeCameraDraft("Draft discarded.",true));
    button("camera-draft-reset",resetCameraDraft);
    button("camera-draft-apply",()=>{
      const d=cameraDraft;if(!draftSame(d)||!d.next)return;
      const time=label(d.frame);
      commitMapKey(d.context,d.next);
      closeCameraDraft("Camera key saved at "+time+".",true);update(frame);
    });
    for(const name of draftFields)draftNode(name).addEventListener("input",paintCameraDraft);
    $("player").addEventListener("keydown",e=>{if(cameraDraft&&e.key==="Escape"){e.preventDefault();closeCameraDraft("Draft discarded.",true);}});
  }
  const timingAPI=window.motionCastV2ActorTimingDraft,timingNode=name=>$("actor-timing-"+name);
  let timingDraft=null;
  function timingSame(d){
    return !!d&&d.plan===current&&d.frame===frame&&d.revision===sceneRevision&&!take&&!renderJob&&!game&&!ghost&&!pendingAssets&&!pbrLive&&!sceneStack;
  }
  function closeTimingDraft(message="",focus=false){
    const d=timingDraft;if(!d)return false;
    timingDraft=null;
    try{d.pipeline?.dispose?.();}catch{}
    $("player").classList.remove("camera-compare");$("surface").inert=false;
    $("camera-reference-label").hidden=true;draftNode("view").hidden=true;timingNode("controls").hidden=true;
    $("comparison-draft-label").textContent="Draft camera";
    draftNode("notice").textContent=message;
    if(focus)$("perf-open").focus({preventScroll:true});
    return true;
  }
  function paintTimingDraft(){
    const d=timingDraft;if(!d)return;
    if(!timingSame(d)){closeTimingDraft();return;}
    const value=timingNode("start").value.trim(), seconds=value?Number(value):NaN;
    const at=Number.isFinite(seconds)?Math.round(seconds*d.plan.fps):NaN;
    const proposed=timingAPI.propose(moves,d.plan,d.cue,at,records=>recompileMoves(d.plan,records));
    d.next=proposed.ok&&proposed.changed?proposed:null;
    d.preview=d.next?{...d.plan,compiledMoves:d.next.compiledMoves}:d.plan;
    timingNode("apply").disabled=!d.next;
    const contains=(f,a,b)=>f>=a&&f<b;
    const visible=contains(d.frame,d.cue.startFrame,d.cue.endFrame)||
      (d.next&&contains(d.frame,d.next.startFrame,d.next.endFrame));
    timingNode("status").textContent=!proposed.ok?proposed.reason:(
      "Keeps "+label(d.cue.endFrame-d.cue.startFrame)+" duration · "+(d.next?"New start "+label(d.next.startFrame)+". ":"No change yet. ")+
      (visible?"":"This frame is outside both movement windows. ")+
      (d.next?"Apply saves this start time.":""));
    try{d.pipeline.renderAt(d.frame);}
    catch{closeTimingDraft("The timing comparison could not draw. The scene is unchanged.",true);}
  }
  function openTimingDraft(cue){
    const status=$("perf-status");
    if(!current||!draw||take||renderJob||pendingAssets||game||sceneStack){
      status.textContent="Open a standard individual scene to compare a queued movement.";return;
    }
    if(!timingAPI||pbrLive||physical||sceneInputs?.model||current.catalogAsset||current.sunTrack){
      status.textContent="Timing comparison is available in standard 3D scenes, not glass, physics, sunlight, or imported meshes.";return;
    }
    cue=(current.compiledMoves??[]).find(c=>c.id===cue?.id&&c.source===cue?.source);
    if(!cue){status.textContent="That cue is no longer active on this timeline.";return;}
    setReferencePanel(false);showSceneBuilder(false);closeCameraDraft();closeTimingDraft();stop();leaveGhost(false);toggleMap(false);showPerformance(false);update(frame);
    if(!draw||!lastCam){draftNode("notice").textContent="The scene must be visible before comparing timing.";return;}
    const source=captureClip(), cam={...lastCam,eye:[...lastCam.eye],target:[...lastCam.target]};
    const d={plan:current,preview:current,cue,frame,revision:sceneRevision,pipeline:null,next:null};
    timingDraft=d;
    try{
      const aspect=current.aspect||16/9,width=Math.round(Math.min(640,360*aspect)),height=Math.round(width/aspect);
      d.pipeline=window.motionCastV2MP4Render.setup({...source,glTarget:draftNode("canvas"),width,height,
        fps:current.fps,burnCaptions:false,sampleScene:(p,f,shot,field,hasField,offset)=>{
          const sample=sampleScene(d.preview,f,shot,field,hasField,offset,true,source.rig);
          return {...sample,cam};
        }});
      $("comparison-draft-label").textContent="Timing draft";
      $("player").classList.add("camera-compare");$("surface").inert=true;
      $("camera-reference-label").hidden=false;draftNode("view").hidden=false;timingNode("controls").hidden=false;
      draftNode("notice").textContent="";
      timingNode("title").textContent=actorName(cue.actorId)+" · "+moves.find(cue.presetId).label;
      timingNode("frame").textContent="Paused at "+label(frame);
      const input=timingNode("start");input.value=(cue.startFrame/current.fps).toFixed(2);
      input.max=((current.frames-cue.endFrame+cue.startFrame)/current.fps).toFixed(3);
      const caption=draftNode("caption");caption.textContent=$("caption").textContent;caption.hidden=$("caption").hidden;
      paintTimingDraft();if(timingDraft===d)input.focus({preventScroll:true});
    }catch{closeTimingDraft("The second preview is unavailable. The scene is unchanged.",true);}
  }
  function initTimingDraft(){
    timingNode("start").addEventListener("input",paintTimingDraft);
    button("actor-timing-discard",()=>closeTimingDraft("Timing draft discarded.",true));
    button("actor-timing-apply",()=>{
      const d=timingDraft;if(!timingSame(d)||!d.next)return;
      const {promptMoves,panelMoves,compiledMoves,promptTiming,startFrame}=d.next;
      Object.assign(current,{promptMoves,panelMoves,compiledMoves,promptTiming});
      sceneRevision++;const saved=saveMoves();clearVideo();
      closeTimingDraft(saved?"Movement start saved at "+label(startFrame)+".":
        "Movement start applied at "+label(startFrame)+" for this session. History couldn’t be saved.",true);
      update(frame);updatePerformancePanel();
    });
    $("player").addEventListener("keydown",e=>{if(timingDraft&&e.key==="Escape"){e.preventDefault();closeTimingDraft("Timing draft discarded.",true);}});
  }
  let ghost=null, ghostPose=null, ghostRaf=0, ghostPrevious=0, mapDrag=null, mapPick="eye", mapBase=null;
  const gameAPI=window.motionCastV2GameMode,vehicleAPI=window.motionCastV2VehicleControl,gameKeys=new Set(["KeyW","KeyA","KeyS","KeyD","ArrowUp","ArrowLeft","ArrowDown","ArrowRight","ShiftLeft","ShiftRight","Space","KeyC"]);
  let game=null,gameSnapshot=null,gameRaf=0;
  function playableVehicles(snap=gameSnapshot) {
    if(!draw?.startVehicle||!vehicleAPI||!snap||snap.stack||pbrLive||physical||stageDocs.field)return [];
    const shown=new Set(snap.room.objects.filter(o=>o.type==="shelf-mesh").map(o=>o.shelfId));
    return builderState.flatMap(row=>{
      const asset=builderAssets.get(row.assetId);
      if(!row.controlMode||!asset||!shown.has(row.id))return [];
      return [{...row,vehicleKey:"vehicle:"+row.id,size:asset.size.map(n=>Math.max(.05,n*row.scale))}];
    });
  }
  const relayRun=window.motionCastV2RelayRun, gameQuality=window.motionCastV2GameQuality;
  const relayRunPrompt="Create a 12-second Film Loft scene with Relay only. Wide shot.";
  function paintRelayRun(g,geometry=false){
    const run=g.challenge;
    if(!run)return;
    const mask=run.collected.reduce((bits,taken,i)=>taken?bits|1<<i:bits,0);
    if(geometry&&g.overlayMask!==mask){
      const renderer=g.interactiveDraw??draw, markers=relayRun.objects(run);
      if(!renderer.replaceTransientProps?.(markers)){
        renderer.replaceProps([...g.collisionRoom.objects,...markers].slice(0,200));
      }
      g.overlayMask=mask;
    }
    const count=run.collected.filter(Boolean).length, score=count+"/3", time=Math.ceil(run.remaining)+" s";
    if($("relay-run-score").textContent!==score)$("relay-run-score").textContent=score;
    if($("relay-run-time").textContent!==time)$("relay-run-time").textContent=time;
    const text=run.status==="ready"?"Collect three mint cells, then reach the exit. Start when ready.":
      run.status==="lost"?"Time is up. Restart to try again.":run.status==="won"?"Run complete! All cells recovered.":
      count===3?"Exit is green. Reach the landing pad.":"The exit opens after all three cells.";
    if($("relay-run-state").textContent!==text)$("relay-run-state").textContent=text;
    $("relay-run-start").hidden=run.status!=="ready";
  }
  function restartRelayRun(g){
    const p=g.people.find(a=>a.id==="relay");if(!p)return;
    const spawn=relayRun.course.spawn;
    const first=relayRun.course.cells[0], yaw=Math.atan2(first[0]-spawn.x,first[1]-spawn.z);
    const candidate=gameAPI.create({...p,...spawn,yaw:yaw*180/Math.PI},{camera:{eye:[spawn.x,2,spawn.z],target:[first[0],1,first[1]]},room:g.collisionRoom,
      entries:g.propEntries,asset:g.asset});
    if(!candidate)return;
    g.id=p.id;g.state=candidate;g.challenge=relayRun.create(g.limit);g.followView=null;
    g.keys.clear();g.previous=null;g.jumpQueued=false;g.jumpCount=0;g.landCount=0;g.maxJumpHeight=0;
    gameStatus();paintRelayRun(g,true);paintGame(g);
    $("relay-run-start").focus({preventScroll:true});
  }
  function openRelayRun(){
    if(!relayRun||take||renderJob||pendingAssets||drag||game){
      $("feedback").textContent="Finish the current activity before starting Relay Run.";return;
    }
    if(localModel||references.length){
      $("feedback").textContent="Remove attached references or a local model before starting a fresh Relay Run scene.";return;
    }
    $("scene").value=relayRunPrompt;
    try{preview(relayRunPrompt,true,{revision:{requests:[],blocking:{},cameraEdits:{},movementCues:[],builderPlacements:[]}});enterGame({challenge:true});}
    catch(e){$("feedback").textContent=e.message;}
  }
  function gameReady(){
    const b=$("game-toggle"),ready=!!(draw&&(gameAPI&&gameSnapshot?.people?.length||playableVehicles().length));
    b.hidden=!ready;b.disabled=!ready||!!take||!!renderJob||pendingAssets;
  }
  function vehicleEntry(row,pose=row){
    const [w,h,d]=row.size,yaw=(pose.yaw??0)*Math.PI/180,c=Math.abs(Math.cos(yaw)),si=Math.abs(Math.sin(yaw));
    return {key:row.vehicleKey,vehicleKey:row.vehicleKey,x:pose.x,y:pose.y+h/2,z:pose.z,w:w*c+d*si,h,d:w*si+d*c};
  }
  function vehicleBounds(row,room,people) {
    const objects=room.objects??[];
    const floors=objects.flatMap(o=>{
      if(o.type!=="plane"||!Array.isArray(o.center)||o.center.length<3||!o.center.slice(0,3).every(Number.isFinite)||!Array.isArray(o.size))return [];
      const [x,y,z]=o.center,[w,d]=o.size;
      if(![w,d].every(Number.isFinite)||w<3||d<3||y>row.y+.24||Math.abs(row.x-x)>w/2||Math.abs(row.z-z)>d/2)return [];
      return [{x0:x-w/2,x1:x+w/2,z0:z-d/2,z1:z+d/2,floorY:y,area:w*d}];
    }).sort((a,b)=>b.floorY-a.floorY||b.area-a.area);
    const contact=floors[0]??{x0:row.x-8,x1:row.x+8,z0:row.z-8,z1:row.z+8,floorY:0};
    // Nearly coplanar decorative pads shouldn't be hard vehicle play-area edges.
    const area=floors.filter(f=>contact.floorY-f.floorY<.09).sort((a,b)=>b.area-a.area)[0]??contact;
    const [modelWidth,vehicleHeight,modelLength]=row.size,radius=Math.max(.18,Math.hypot(modelWidth,modelLength)/2);
    const limits={...area,floorY:contact.floorY+.018,ceilingY:contact.floorY+14,radius,vehicleHeight,modelWidth,modelLength};
    const yaw=row.yaw*Math.PI/180,c=Math.abs(Math.cos(yaw)),si=Math.abs(Math.sin(yaw));
    if(radius>8||vehicleHeight>12||limits.x1-limits.x0<=modelWidth*c+modelLength*si||
       limits.z1-limits.z0<=modelWidth*si+modelLength*c)return null;
    const bounds=(x,y,z,w,h,d)=>{
      if(![x,y,z,w,h,d].every(Number.isFinite)||w<=0||h<=0||d<=0)return [];
      return [{x0:x-w/2,x1:x+w/2,y0:y-h/2,y1:y+h/2,z0:z-d/2,z1:z+d/2}];
    };
    const fixtures=objects.flatMap(o=>{
      if(!Array.isArray(o.center))return [];
      const [x,y,z]=o.center;
      if(o.type==="shelf-mesh"&&o.shelfId!==row.id){
        const other=builderState.find(p=>p.id===o.shelfId), asset=builderAssets.get(other?.assetId);
        if(!other||!asset)return [];
        const entry=vehicleEntry({size:asset.size.map(n=>Math.max(.05,n*other.scale))},other);
        return bounds(entry.x,entry.y,entry.z,entry.w,entry.h,entry.d);
      }
      if(o.type==="cylinder")return bounds(x,y,z,o.radius*2,o.height,o.radius*2);
      if(!["box","crag"].includes(o.type)||!Array.isArray(o.size))return [];
      const [w,h,d]=o.size,angle=(o.yaw||0)*Math.PI/180,c=Math.abs(Math.cos(angle)),si=Math.abs(Math.sin(angle));
      return bounds(x,o.type==="crag"?y+h/2:y,z,w*c+d*si,h,w*si+d*c);
    });
    limits.boxes=[...fixtures,...actorBounds(people).flatMap(a=>bounds(a.x,a.y,a.z,a.w,a.h,a.d))];
    return limits;
  }
  function vehicleVisual(g) {
    const v=g.vehicle;if(!v)return null;
    const s=v.state;
    return {x:s.x,y:s.y,z:s.z,yaw:s.yaw};
  }
  function vehicleView(g,dt) {
    const v=g.vehicle, profile=$("game-vehicle-view").value||"chase";
    const [width,height,length]=v.row.size, span=Math.max(width,length);
    const distance=Math.min(24,Math.max(3.4,span*1.35+1.35)*(profile==="wide"?1.58:1)),
      lift=height+Math.max(1,span*.45)+(profile==="high"?span*1.25:0);
    v.camera=vehicleAPI.camera(v.state,v.camera,dt,{distance,height:lift,lookAhead:Math.max(.15,span*.32)});
    return v.camera;
  }
  const gameCamera=g=>g.vehicle?.camera??g.followView?.camera??(g.state?gameAPI.camera(g.state):g.camera);
  const actorBounds=people=>people.map(a=>({key:"actor:"+a.id,id:a.id,x:a.x,y:(a.y||0)+.88*a.scale,z:a.z,w:.77*a.scale,h:1.76*a.scale,d:.56*a.scale}));
  const gamePeople=g=>g.people.map(p=>g.positions.get(p.id)??p).map(p=>p.id===g.id?gameAPI.actor(g.state):p);
  function gameSample(sample,g){
    return g?{...sample,cam:gameCamera(g),people:gamePeople(g)}:sample;
  }
  function paintGame(g){
    if(g.stack)draw.renderAt(g.frame);
    else {
      if(g.vehicle)draw.vehiclePose(vehicleVisual(g));
      const p=gameSample(g,g);
      const size=g.quality&&gameQuality.resolution(g.options,g.quality);
      (g.interactiveDraw??draw)(p.cam,{...g.options,...size,characters:p.people});
    }
  }
  function gameStatus(text){
    const g=game;if(!g)return;
    const vehicle=g.vehicle?.row, label=vehicle?.label??(g.cast?.find(a=>a.id===g.id)?.name||actorName(g.id));
    $("game-actor").textContent=vehicle?(vehicle.controlMode==="fly"?"Flying ":"Driving ")+label:g.id?"Playing as "+label:"Choose what to play";
    $("game-switch").hidden=!g.id||!!g.challenge;$("game-lock").hidden=!g.state||g.locked||typeof g.canvas.requestPointerLock!=="function";
    $("game-vehicle-view").hidden=!vehicle;$("game-pick").value=g.id||"";
    $("game-help").textContent=text||(vehicle?
      (vehicle.controlMode==="fly"?"W/S thrust · A/D turn · Space rise · C descend":"W/S forward and reverse · A/D steer")+
      " · Follow camera · Esc switch":g.id?(g.locked?"WASD · mouse look · Space jump · hold C crouch · Shift faster · Esc switch":"WASD · Space jump · hold C crouch · Shift faster · drag to look"):
      (g.vehicles.length?"Click a playable model or character, or choose one from the list.":"The timeline is paused. Click a character, or choose one from the list."));
  }
  function freeGameMouse(g){if(document.pointerLockElement===g.canvas)document.exitPointerLock?.();g.locked=false;}
  function chooseGame(){
    const g=game;if(!g)return;
    if(g.challenge){leaveGame();return;}
    if(g.state){const p=gameAPI.actor(g.state);g.positions.set(g.id,p);}
    if(g.vehicle){draw.stopVehicle();g.vehicle=null;}
    g.id=null;g.state=null;g.keys.clear();g.pointer=null;g.previous=null;g.jumpQueued=false;g.jumpCount=0;g.landCount=0;g.maxJumpHeight=0;
    freeGameMouse(g);gameStatus();g.canvas.focus({preventScroll:true});
  }
  function leaveGame(redraw=true,keepFullscreen=false){
    const g=game;if(!g)return;
    game=null;cancelAnimationFrame(gameRaf);g.keys.clear();
    if(g.vehicle)try{draw?.stopVehicle?.();}catch{dirtyProps=true;}
    if(g.pointer)try{g.canvas.releasePointerCapture(g.pointer.id);}catch{}
    freeGameMouse(g);
    if(!keepFullscreen&&g.enteredFullscreen&&document.fullscreenElement===$("player"))Promise.resolve(document.exitFullscreen?.()).catch(()=>{});
    $("player").classList.remove("game-active");$("game-hud").hidden=true;$("relay-run-hud").hidden=true;
    if(g.challenge){dirtyProps=true;$("game-pick").hidden=false;}
    if(g.interactiveDraw){
      g.interactiveDraw.dispose();
      g.canvas.hidden=true;picture=g.editorCanvas;picture.hidden=false;
    }

    $("game-toggle").setAttribute("aria-pressed","false");
    if(redraw){update(g.frame,g.lightAt);$("game-toggle").focus({preventScroll:true});}
  }
  function lockGameMouse(){
    const g=game;if(!g?.state||typeof g.canvas.requestPointerLock!=="function")return;
    try{Promise.resolve(g.canvas.requestPointerLock()).catch(()=>{if(game===g)gameStatus("Mouse lock unavailable. Drag the scene to look.");});}
    catch{gameStatus("Mouse lock unavailable. Drag the scene to look.");}
  }
  function selectGameActor(id,lock=false){
    const g=game;if(!g||!id)return;
    if(g.id===id){if(lock)lockGameMouse();return;}
    if(id.startsWith("vehicle:")){selectGameVehicle(id);return;}
    const people=gamePeople(g),p=people.find(a=>a.id===id);if(!p)return;
    try{
      const state=gameAPI.create(p,{camera:gameCamera(g),room:g.collisionRoom,
        entries:[...actorBounds(people),...g.propEntries],asset:g.asset});
      if(!state)throw Error("No clear ground for that character.");
      if(g.state)g.positions.set(g.id,gameAPI.actor(g.state));
      if(g.vehicle){draw.stopVehicle();g.vehicle=null;}
      g.id=id;g.state=state;g.keys.clear();g.previous=null;g.jumpQueued=false;g.jumpCount=0;g.landCount=0;g.maxJumpHeight=0;
      gameStatus();g.canvas.focus({preventScroll:true});
      if(lock)lockGameMouse();
    }catch(error){gameStatus(error.message);}
  }
  function selectGameVehicle(id) {
    const g=game,row=g?.vehicles.find(v=>v.vehicleKey===id);if(!row||!vehicleAPI||g.id===id)return;
    try{
      const bounds=vehicleBounds(row,g.collisionRoom,gamePeople(g));
      if(!bounds)throw Error("This model is too large for the current rehearsal area.");
      const front=builder.heading[row.frontAxis]??0;
      const state=vehicleAPI.create({x:row.x,y:row.y,z:row.z,yaw:row.yaw,headingOffset:front,mode:row.controlMode},bounds);
      if(!state||!draw.startVehicle(row.id))throw Error("Unable to control that model in this preview.");
      if(g.state)g.positions.set(g.id,gameAPI.actor(g.state));
      freeGameMouse(g);g.id=id;g.state=null;g.vehicle={state,row,camera:null};
      g.keys.clear();g.previous=null;g.jumpQueued=false;g.jumpCount=0;g.landCount=0;g.maxJumpHeight=0;
      $("game-vehicle-view").value="chase";vehicleView(g,0);gameStatus();g.canvas.focus({preventScroll:true});
      paintGame(g);
    }catch(error){gameStatus(error.message);}
  }
  function clickGameActor(e){
    const g=game,pt=hitPoint(e);if(!g||!pt)return;
    const cam=gameCamera(g), pose=vehicleVisual(g);
    const vehicles=g.vehicles.map(row=>vehicleEntry(row,row===g.vehicle?.row?pose:row));
    const picked=editMath.pick(cam,pt.aspect,pt.x,pt.y,[...actorBounds(gamePeople(g)),...g.propEntries,...vehicles]);
    if(picked?.vehicleKey)selectGameVehicle(picked.vehicleKey);
    else if(picked?.id&&!g.challenge)selectGameActor(picked.id,true);
    else if(!g.id)gameStatus("Click a playable model or character, or choose from the list.");
  }
  function stepGame(ts){
    const g=game;if(!g)return;
    if(!draw||current!==g.plan){leaveGame(false);return;}
    const elapsed=g.previous==null||document.hidden?0:Math.max(0,(ts-g.previous)/1000);
    const dt=Math.min(.075,elapsed);g.previous=document.hidden?null:ts;
    if(g.quality&&gameQuality.sample(g.quality,elapsed)){
      const size=gameQuality.resolution(g.options,g.quality);
      $("game-fps").textContent=g.quality.fps+" FPS"+(size?" · "+size.height+"p preview":"")+
        (g.quality.lastLong?" · longest "+Math.round(g.quality.lastWorst*1000)+" ms":"");
    }
    const any=(...codes)=>codes.some(c=>g.keys.has(c));
    try {
      let challengeGeometry=false;
      if(g.vehicle){
        const v=g.vehicle, prior=v.state;
        const input={throttle:Number(any("KeyW","ArrowUp"))-Number(any("KeyS","ArrowDown")),
          steer:Number(any("KeyA","ArrowLeft"))-Number(any("KeyD","ArrowRight")),lift:Number(any("Space"))-Number(any("KeyC"))};
        v.state=vehicleAPI.step(prior,input,dt);
        v.blocked=input.throttle&&Math.hypot(v.state.x-prior.x,v.state.z-prior.z)<.002?(v.blocked??0)+dt:0;
        vehicleView(g,dt);
      }else if(g.state&&(!g.challenge||g.challenge.status==="active")){
        const wasGrounded=g.state.grounded;
        const input={forward:Number(any("KeyW","ArrowUp"))-Number(any("KeyS","ArrowDown")),
          strafe:Number(any("KeyD","ArrowRight"))-Number(any("KeyA","ArrowLeft")),run:any("ShiftLeft","ShiftRight"),
          jump:!!g.jumpQueued,crouch:any("KeyC")};
        const slices=gameQuality?gameQuality.physicsSlices(elapsed):[dt];
        for(const slice of slices){
          gameAPI.step(g.state,input,slice);
          if(g.challenge){
            challengeGeometry=relayRun.advance(g.challenge,g.state,slice)||challengeGeometry;
            if(g.challenge.status!=="active")break;
          }
        }
        if(dt>0)g.jumpQueued=false;
        if(wasGrounded&&!g.state.grounded)g.jumpCount=(g.jumpCount||0)+1;
        if(!wasGrounded&&g.state.grounded)g.landCount=(g.landCount||0)+1;
        g.maxJumpHeight=Math.max(g.maxJumpHeight||0,g.state.elevation||0);
      }
      if(g.challenge){
        if(g.state)g.followView=gameAPI.follow(gameAPI.camera(g.state),g.followView?.distance,elapsed);
        if(g.challenge.status==="won"||g.challenge.status==="lost"){g.keys.clear();g.jumpQueued=false;}
        paintRelayRun(g,challengeGeometry);
      }
      paintGame(g);
      const meter=$("game-meters");
      if(g.meterAt===undefined||ts-g.meterAt>=120){
      g.meterAt=ts;
      meter.dataset.jumps=String(g.jumpCount||0);meter.dataset.landings=String(g.landCount||0);meter.dataset.peak=String(g.maxJumpHeight||0);
      const v=g.vehicle;
      meter.textContent=v?Math.abs(v.state.speed??0).toFixed(1)+" m/s"+(v.row.controlMode==="fly"?" · "+Math.max(0,v.state.y-(v.state.bounds?.floorY??0)).toFixed(1)+" m above floor":"")+(v.blocked>.45?" · Path blocked":""):
        g.state?g.state.distance.toFixed(2)+" m walked"+(!g.state.grounded?" · Airborne":g.state.crouch>.45?" · Crouched":""):"";
      }
    } catch(error){leaveGame();$("player-error").textContent="Game Mode stopped: "+error.message;return;}
    if(game===g)gameRaf=requestAnimationFrame(stepGame);
  }
  function enterGame({challenge=false}={}){
    if(game||!draw||take||renderJob||pendingAssets||drag||(!gameSnapshot?.people?.length&&!playableVehicles().length))return;
    setReferencePanel(false);showSceneBuilder(false);closeTimingDraft();closeCameraDraft();stop();leaveGhost(false);toggleMap(false);update(frame);
    const snap=gameSnapshot,vehicles=playableVehicles(snap);if(!draw||(!snap?.people?.length&&!vehicles.length))return;
    const propEntries=(snap.groups??[]).map(g=>({...propEdit.movedEntry(g,sceneOffset(g.key)),indices:g.indices}));
    const collisionRoom=snap.groups?.length?propEdit.offset(snap.room,snap.groups,Object.fromEntries(snap.groups.map(g=>[g.key,sceneOffset(g.key)]))):snap.room;
    const g={...snap,id:null,state:null,vehicle:null,vehicles,positions:new Map(),collisionRoom,propEntries,frame,plan:current,canvas:picture,keys:new Set(),pointer:null,previous:null,locked:false,enteredFullscreen:false};
    if(!snap.stack&&gameQuality)g.quality=gameQuality.create($("game-quality").value);
    $("game-quality").disabled=!g.quality;$("game-fps").textContent="";
    game=g;$("player").classList.add("game-active");$("game-hud").hidden=false;
    $("game-pick").replaceChildren(new Option("Choose what to play",""),...snap.people.map(p=>new Option(snap.cast?.find(a=>a.id===p.id)?.name||actorName(p.id),p.id)),
      ...vehicles.map(v=>new Option((v.controlMode==="fly"?"Fly · ":"Drive · ")+v.label,v.vehicleKey)));
    $("game-toggle").setAttribute("aria-pressed","true");gameStatus();picture.focus({preventScroll:true});
    if(challenge){
      const gameCanvas=$("picture-game");
      if(gameCanvas){
        try{
          g.interactiveDraw=window.createWorldRenderer(gameCanvas,{...g.collisionRoom,materialTextures:false},{interactive:true});
          g.editorCanvas=picture;picture.hidden=true;picture=gameCanvas;
          gameCanvas.hidden=false;g.canvas=gameCanvas;
        }catch{ $("game-fps").textContent="Using the standard preview renderer."; }
      }
      g.limit=$("relay-run-limit").value;g.challenge=relayRun.create(g.limit);
      $("game-pick").hidden=true;$("relay-run-hud").hidden=false;
      try{restartRelayRun(g);if(!g.state)throw Error("Relay could not be placed in the challenge.");}
      catch(error){leaveGame();$("feedback").textContent=error.message;return;}
    }
    if(!challenge&&!document.fullscreenElement&&$("player").requestFullscreen)Promise.resolve($("player").requestFullscreen()).then(()=>{
      if(game===g)g.enteredFullscreen=true;else if(document.fullscreenElement===$("player"))Promise.resolve(document.exitFullscreen?.()).catch(()=>{});
    }).catch(()=>{});
    gameRaf=requestAnimationFrame(stepGame);
  }
  function initGame(){
    button("relay-run-open",openRelayRun);
    button("relay-run-start",()=>{
      if(game?.challenge?.status!=="ready")return;
      game.challenge.status="active";game.previous=null;paintRelayRun(game);game.canvas.focus({preventScroll:true});
    });
    button("relay-run-restart",()=>{if(game?.challenge)restartRelayRun(game);});
    $("game-quality").addEventListener("change",()=>{
      if(!game?.quality)return;
      game.quality=gameQuality.create($("game-quality").value);
      $("game-fps").textContent="Measuring preview…";
      game.canvas.focus({preventScroll:true});
    });
    button("game-toggle",()=>enterGame());button("game-exit",()=>leaveGame());button("game-lock",lockGameMouse);button("game-switch",chooseGame);
    $("game-pick").addEventListener("change",e=>{if(e.target.value)selectGameActor(e.target.value);else chooseGame();});
    $("game-vehicle-view").addEventListener("change",()=>{if(game?.vehicle)game.canvas.focus({preventScroll:true});});
    document.addEventListener("pointerlockerror",()=>{if(game)gameStatus("Mouse lock unavailable. Drag the scene to look.");});
    document.addEventListener("pointerlockchange",()=>{
      const g=game;if(!g)return;
      if(document.pointerLockElement===g.canvas){g.locked=true;gameStatus();}
      else if(g.locked)chooseGame();
    });
    document.addEventListener("fullscreenchange",()=>{if(game?.enteredFullscreen&&document.fullscreenElement!==$("player"))leaveGame(true,true);});
    function key(e){
      if(!game)return;
      if(e.code==="Escape"&&e.type==="keydown"){
        e.preventDefault();e.stopImmediatePropagation();
        if(game.id)chooseGame();else leaveGame();return;
      }
      if(game.challenge&&game.challenge.status!=="active")return;
      if((!game.state&&!game.vehicle)||e.target===$("game-pick")||e.target===$("game-vehicle-view")||!gameKeys.has(e.code)||e.altKey||e.ctrlKey||e.metaKey)return;
      e.preventDefault();e.stopImmediatePropagation();
      if(e.type==="keydown"){game.keys.add(e.code);if(game.state&&e.code==="Space"&&!e.repeat)game.jumpQueued=true;}else game.keys.delete(e.code);
    }
    window.addEventListener("keydown",key,true);window.addEventListener("keyup",key,true);
    function gameBlur(){if(game){game.keys.clear();game.previous=null;game.jumpQueued=false;game.followView=null;}}
    window.addEventListener("blur",gameBlur);document.addEventListener("visibilitychange",()=>{gameBlur();});
    document.addEventListener("mousemove",e=>{if(game?.locked&&game.state)gameAPI.look(game.state,e.movementX,e.movementY);});
    for(const canvas of [classicPicture,pbrPicture,$("picture-game")].filter(Boolean)){
      canvas.addEventListener("pointerdown",e=>{
        if(!game||game.canvas!==canvas)return;
        e.preventDefault();e.stopImmediatePropagation();
        if(e.button!==0||game.locked||game.pointer)return;
        game.pointer={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,dragged:false};
        try{canvas.setPointerCapture(e.pointerId);}catch{}
      },true);
      canvas.addEventListener("pointermove",e=>{
        const p=game?.pointer;if(!p||p.id!==e.pointerId||game.locked)return;
        if(!p.dragged&&Math.hypot(e.clientX-p.startX,e.clientY-p.startY)<6)return;
        p.dragged=true;if(game.state)gameAPI.look(game.state,e.clientX-p.x,e.clientY-p.y);p.x=e.clientX;p.y=e.clientY;
      },true);
      canvas.addEventListener("pointerup",e=>{
        const p=game?.pointer;if(!p||p.id!==e.pointerId)return;
        game.pointer=null;if(!p.dragged)clickGameActor(e);
      },true);
      for(const event of ["pointercancel","lostpointercapture"])canvas.addEventListener(event,e=>{if(game?.pointer?.id===e.pointerId)game.pointer=null;});
    }
  }
  function leaveGhost(redraw=true){
    if(!ghost)return;
    ghost.dispose();ghost=null;ghostPose=null;
    cancelAnimationFrame(ghostRaf);ghostRaf=0;
    $("ghost-toggle").setAttribute("aria-pressed","false");
    $("ghost-toggle").textContent="Ghost Mode";
    $("ghost-help").hidden=true;$("ghost-keys").hidden=true;
    if(redraw){update(frame);$("ghost-toggle").focus({preventScroll:true});}
  }
  function fly(t){
    if(!ghost)return;
    const next=ghost.step(ghostPrevious?Math.min(.06,(t-ghostPrevious)/1000):1/60);
    ghostPrevious=t;
    if(!ghostPose||next.eye.some((v,i)=>Math.abs(v-ghostPose.eye[i])>1e-5)||next.target.some((v,i)=>Math.abs(v-ghostPose.target[i])>1e-5)){
      ghostPose=next;update(frame);
    }
    if(ghost)ghostRaf=requestAnimationFrame(fly);
  }
  function enterGhost(){
    resetMovementCamera();
    if(!draw||!lastCam||renderJob||take||sceneStack)return;
    setReferencePanel(false);closeTimingDraft();closeCameraDraft();stop();toggleMap(false);
    ghost=window.createGhostFlight(picture,lastCam,{onEscape:()=>leaveGhost()});
    ghostPose=ghost.camera();ghostPrevious=0;
    $("ghost-toggle").setAttribute("aria-pressed","true");
    $("ghost-toggle").textContent="Exit Ghost Mode";
    $("ghost-help").hidden=false;$("ghost-keys").hidden=false;
    picture.focus({preventScroll:true});
    ghostRaf=requestAnimationFrame(fly);
  }
  function activeShot(){return current?.shots.find(s=>s.start<=frame&&frame<s.end);}
  let mapView=null,mapViewRoom=null,mapFixtureKey="",mapTrackKey="";
  function mapContext(){
    const clip=sceneStack?.clips.findLast(c=>c.start<=frame), plan=clip?.plan??current, start=clip?.start??0, local=frame-start;
    return {clip,plan,start,local,shot:plan?.shots.find(s=>s.start<=local&&local<s.end)};
  }
  function persistShotCameras(context=mapContext()){
    if(context.clip){
      context.clip.record.cameraEdits=context.plan.cameraEdits;
      const record=history.find(e=>e.prompt===sceneStack?.key);
      if(record){record.sceneClips=sceneStack.clips.map(c=>c.record);persistHistory();}
    }else{
      const record=history.find(e=>e.prompt===promptKey);
      if(record){record.cameraEdits=current.cameraEdits;persistHistory();}
    }
  }
  function toggleMap(open){
    if(open===!$("shot-map").hidden)return;
    if(open){if(!draw||renderJob||take)return;closeTimingDraft();closeCameraDraft();leaveGhost(false);}
    $("shot-map").hidden=!open;
    $("map-toggle").setAttribute("aria-expanded",String(open));
    const canceled=cancelMapDrag(false);
    if(open){mapView=null;mapViewRoom=null;update(frame);$("camera-board").focus({preventScroll:true});}
    else if(canceled)update(frame);
  }
  const svgNode=(type,attr={})=>{
    const el=document.createElementNS("http://www.w3.org/2000/svg",type);
    for(const [key,value] of Object.entries(attr))el.setAttribute(key,value);
    return el;
  };
  const setSVG=(el,dict)=>{for(const [key,value] of Object.entries(dict))el.setAttribute(key,value);};
  const mapSize=o=>o.type==="cylinder"?[o.radius*2,o.radius*2]:o.type==="plane"?[o.size?.[0],o.size?.[1]]:[o.size?.[0],o.size?.[2]];
  function drawMap(cam,people,doc){
    if($("shot-map").hidden||!mapBase)return;
    const c=mapContext();if(!c.shot)return;
    const objects=doc?.objects??[], identity=(c.clip?c.start+":":"single:")+c.shot.start+":"+String(c.shot.location||"base");
    const floors=objects.filter(o=>/floor|deck|stage|platform|ground|asphalt|regolith/i.test(o.name||"")&&o.center?.[1]<.2&&mapSize(o).every(x=>x>=2&&x<=35));
    if(mapViewRoom!==identity||!mapView){
      const points=[cam.eye,cam.target,...people.map(a=>[a.x,0,a.z])];
      for(const o of floors.slice(0,3)){
        const [x,,z]=o.center,[a,b]=mapSize(o);points.push([x-a/2,0,z-b/2],[x+a/2,0,z+b/2]);
      }
      mapView=cameraMap.viewport(points);mapViewRoom=identity;mapFixtureKey="";mapTrackKey="";
    }
    const at=mapView.project,scale=mapView.scale,p=at(cam.eye),q=at(cam.target);
    const [ox,oz]=at([0,0,0]);
    setSVG($("map-grid"),{x:ox%scale,y:oz%scale,width:scale,height:scale});
    $("map-grid-line").setAttribute("d","M"+scale+" 0H0V"+scale);
    setSVG($("map-eye"),{transform:"translate("+p.join(" ")+") rotate("+Math.atan2(q[1]-p[1],q[0]-p[0])*180/Math.PI+")"});
    setSVG($("map-aim"),{transform:"translate("+q.join(" ")+")"});
    setSVG($("map-line"),{x1:p[0],y1:p[1],x2:q[0],y2:q[1]});
    const frustum=cameraMap.framing(cam,c.plan.aspect||16/9);
    $("map-viewcone").setAttribute("d",frustum?"M"+p+" L"+at(frustum.left)+" L"+at(frustum.right)+" Z":"");
    const fmt=(v)=>v.toFixed(2), keyList=c.plan.cameraEdits?.[c.shot.start]??[], here=keyList.some(k=>k.frame===c.local);
    $("shot-map-title").textContent=(c.clip?"Scene "+(sceneStack.clips.indexOf(c.clip)+1)+" · ":"")+"Shot "+(current.shots.indexOf(activeShot())+1)+" · Camera Map";
    $("map-time").textContent=label(frame)+(mapDrag?" · Frame held · Release to save":here?" · Camera key":" · No camera key");
    $("map-readout").textContent="CAM "+fmt(cam.eye[0])+", "+fmt(cam.eye[2])+" m   /   AIM "+fmt(cam.target[0])+", "+fmt(cam.target[2])+" m"+(frustum?"   /   HFOV "+Math.round(frustum.hfov)+"°":"");
    $("map-reset").disabled=!!mapDrag||!keyList.length;$("map-remove-key").disabled=!!mapDrag||!here;
    const list=$("map-keys"), signature=identity+":"+keyList.map(k=>k.frame).join(",");
    if(list.dataset.keys!==signature){
      list.dataset.keys=signature;
      list.replaceChildren(...keyList.map(key=>{
        const t=key.frame+c.start,b=document.createElement("button");b.type="button";b.textContent=label(t);b.title="Jump to camera key at "+label(t);
        b.addEventListener("click",()=>{stop();update(t);});return b;
      }));
    }
    for(const [i,node] of [...list.children].entries())node.setAttribute("aria-current",String(keyList[i]?.frame===c.local));
    const fixtureKeys=identity+"|"+JSON.stringify(objects.slice(0,195).map(o=>[o.type,o.name,o.center,o.yaw]));
    if(fixtureKeys!==mapFixtureKey){
      mapFixtureKey=fixtureKeys;
      const shapes=document.createDocumentFragment(), shown=objects.filter(o=>o.center?.every(Number.isFinite)&&mapSize(o).every(x=>x>=.12&&x<=35)&&
        (/wall|sofa upholstered base|desk top|starting chair.*seat|table top|console|platform|counter|crate|screen|vehicle|planter|floor|deck/i.test(o.name||""))&&
        !/plank|fixture|light|arm|cushion|tread|leg/i.test(o.name||""));
      for(const o of shown.slice(0,52)){
        const [x,y]=at(o.center),[a,b]=mapSize(o), floor=floors.includes(o), wall=/wall/i.test(o.name||"");
        if(o.type==="cylinder")shapes.append(svgNode("circle",{cx:x,cy:y,r:a*scale/2,class:"map-prop"}));
        else shapes.append(svgNode("rect",{x:x-a*scale/2,y:y-b*scale/2,width:a*scale,height:b*scale,rx:floor?0:1.8,class:floor?"map-floor":wall?"map-wall":"map-prop",transform:"rotate("+(-(o.yaw||0))+" "+x+" "+y+")"}));
      }
      $("map-objects").replaceChildren(shapes);
    }
    const kSig=identity+":"+sceneRevision+":"+JSON.stringify(keyList);
    if(kSig!==mapTrackKey){
      mapTrackKey=kSig;
      const offsets=c.clip?(key=>c.clip.blocking[key]??{dx:0,dz:0}):readOffset;
      const hasField=c.clip?!!c.clip.docs.field:!!stageDocs.field;
      const field=c.shot.location==="field"&&hasField;
      const frames=[...new Set([...Array.from({length:17},(_,i)=>Math.round(c.shot.start+(c.shot.end-1-c.shot.start)*i/16)),...keyList.map(k=>k.frame)])].sort((a,b)=>a-b);
      const positions=frames.map(t=>at(sampleScene(c.plan,t,c.shot,field,hasField,offsets,true,c.clip?.rig??rigAsset).cam.eye));
      $("map-track").setAttribute("d",positions.length?"M"+positions.map(p=>p.join(",")).join(" L"):"");
      $("map-keymarks").replaceChildren(...keyList.map(k=>{const [x,y]=positions[frames.indexOf(k.frame)];
        const mark=svgNode("circle",{cx:x,cy:y,r:3.7,class:"map-keymark","data-map-frame":k.frame+c.start});
        const title=svgNode("title");title.textContent="Go to camera key at "+label(k.frame+c.start);mark.append(title);return mark;}));
    }
    const marks=document.createDocumentFragment();
    people.forEach((actor,index)=>{
      const [x,y]=at([actor.x,0,actor.z]),a=(actor.yaw||0)*Math.PI/180;
      const color=actor.tint?`rgb(${actor.tint.map(v=>Math.round(255*v)).join(" ")})`:(index?"#f1b878":"#81dec4");
      const mark=svgNode("g",{transform:"translate("+x+" "+y+")",class:"map-actor"});
      mark.append(svgNode("circle",{r:4.3,fill:color}),svgNode("path",{d:"M0 0 L"+[Math.sin(a)*8,Math.cos(a)*8].join(","),stroke:color}));
      marks.append(mark);
      const left=x<160;
      const name=svgNode("text",{x:x+(left?-7:7),y:y-6,"text-anchor":left?"end":"start",class:"map-label"});name.textContent=c.plan.actors.find(a=>a.id===actor.id)?.name??actor.id;marks.append(name);
    });
    $("map-cast").replaceChildren(marks);
    $("map-ruler").textContent="1 m";
    setSVG($("map-ruler-line"),{x1:12,y1:165,x2:12+scale,y2:165});
  }
  function mapPoint(e,view=mapView){
    const board=$("camera-board"), world=view?.world??cameraMap.world;
    const matrix=board.getScreenCTM?.();
    if(matrix&&typeof DOMPoint==="function"){
      const point=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
      if(Number.isFinite(point.x)&&Number.isFinite(point.y))return world(point.x,point.y);
    }
    const r=board.getBoundingClientRect(), size=Math.min(r.width/320,r.height/180);
    return world((e.clientX-r.left-(r.width-320*size)/2)/size,(e.clientY-r.top-(r.height-180*size)/2)/size);
  }
  function cancelMapDrag(redraw=true){
    if(!mapDrag)return false;
    const id=mapDrag.id;mapDrag=null;
    const board=$("camera-board");
    if(board.hasPointerCapture?.(id))board.releasePointerCapture(id);
    $("map-status").textContent="";
    if(redraw)update(frame);
    return true;
  }
  function commitMapKey(c,next){
    c.plan.cameraEdits=next;sceneRevision++;persistShotCameras(c);clearVideo();
  }
  function mapPoseKey(c,base,eye,target){
    const edit=cameraMap.offset(base,eye,target);if(!edit)return null;
    const next=cameraMap.key(c.plan.cameraEdits,c.shot,c.local,edit);
    if(!next)$("map-status").textContent="This shot already has 64 camera keys.";
    return next;
  }
  function previewMapSample(...args){
    const sample=sampleScene(...args),[plan,local,shot]=args;
    const a=mapDrag;
    if(a?.draft&&a.frame===frame&&a.context.plan===plan&&a.context.local===local&&a.context.shot===shot)
      sample.cam=cameraMap.apply(sample.baseCam,cameraMap.sample(a.draft,shot,local));
    return sample;
  }
  function initCameraTools(){
    button("ghost-toggle",()=>ghost?leaveGhost():enterGhost());
    button("map-toggle",()=>toggleMap($("shot-map").hidden));
    function pick(which){
      mapPick=which;
      $("map-eye-focus").setAttribute("aria-pressed",String(which==="eye"));
      $("map-aim-focus").setAttribute("aria-pressed",String(which==="target"));
      $("camera-board").focus({preventScroll:true});
    }
    if($("map-fit"))button("map-fit",()=>{if(mapDrag)return;mapView=null;mapViewRoom=null;update(frame);});
    button("map-eye-focus",()=>pick("eye"));button("map-aim-focus",()=>pick("target"));
    button("map-reset",()=>{
      const {shot,plan}=mapContext();if(!shot||!plan.cameraEdits||take||renderJob||mapDrag)return;
      stop();
      const changed={...plan.cameraEdits};delete changed[shot.start];plan.cameraEdits=changed;sceneRevision++;persistShotCameras();clearVideo();update(frame);
    });
    button("map-remove-key",()=>{
      const {shot,plan,local}=mapContext();if(!shot||take||renderJob||mapDrag)return;
      stop();
      plan.cameraEdits=cameraMap.unkey(plan.cameraEdits,shot,local);sceneRevision++;persistShotCameras();clearVideo();update(frame);
    });
    const board=$("camera-board");
    board.addEventListener("pointerdown",e=>{
      if(!lastCam||!mapBase||e.button!==0||renderJob||take||mapDrag)return;
      const context=mapContext();if(!context.shot)return;
      stop();e.preventDefault();board.focus({preventScroll:true});
      const [x,z]=mapPoint(e), eye=[...lastCam.eye], target=[...lastCam.target];
      const near=p=>Math.hypot(x-p[0],z-p[2])<8/(mapView?.scale??9);
      const mode=e.target.closest?.("#map-eye")?"eye":e.target.closest?.("#map-aim")?"target":null;
      const jump=e.target.closest?.("[data-map-frame]");
      if(!mode&&jump){update(Number(jump.dataset.mapFrame));return;}
      const handle=mode??(near(eye)?"eye":near(target)?"target":"draw");
      const p=handle==="eye"?eye:target;
      mapDrag={id:e.pointerId,frame,eye,target,mode:handle,context,base:mapBase,view:mapView,
        start:[e.clientX,e.clientY],grab:handle==="draw"?[0,0]:[p[0]-x,p[2]-z],moved:false,draft:null};
      if(handle==="draw"){eye[0]=x;eye[2]=z;}
      $("map-status").textContent="";
      try{board.setPointerCapture(e.pointerId);}catch{}
      update(frame);
    });
    function draftMapPointer(e){
      const a=mapDrag;if(a?.id!==e.pointerId)return;
      if(!a.moved&&Math.hypot(e.clientX-a.start[0],e.clientY-a.start[1])<3)return;
      a.moved=true;
      const [x,z]=mapPoint(e,a.view),p=a.mode==="eye"?a.eye:a.target;
      p[0]=x+a.grab[0];p[2]=z+a.grab[1];
      a.draft=mapPoseKey(a.context,a.base,a.eye,a.target)??a.draft;
    }
    board.addEventListener("pointermove",e=>{
      if(mapDrag?.id!==e.pointerId)return;
      draftMapPointer(e);if(mapDrag.moved)update(frame);
    });
    board.addEventListener("pointerup",e=>{
      if(mapDrag?.id!==e.pointerId)return;
      draftMapPointer(e);
      const a=mapDrag;mapDrag=null;
      if(a.draft){commitMapKey(a.context,a.draft);$("map-status").textContent="Camera key saved at "+label(frame)+".";}
      update(frame);
    });
    for(const name of ["pointercancel","lostpointercapture"])board.addEventListener(name,e=>{
      if(mapDrag?.id===e.pointerId)cancelMapDrag();
    });
    board.addEventListener("keydown",e=>{
      if(e.key==="Escape"){
        e.preventDefault();if(cancelMapDrag())return;
        toggleMap(false);$("map-toggle").focus({preventScroll:true});return;
      }
      const steps={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}, dir=steps[e.key];
      if(!dir||!lastCam||!mapBase||renderJob||take||mapDrag||!mapContext().shot)return;
      e.preventDefault();stop();
      const eye=[...lastCam.eye], target=[...lastCam.target], p=mapPick==="eye"?eye:target;
      const step=e.shiftKey?.5:.15;p[0]+=dir[0]*step;p[2]+=dir[1]*step;
      const c=mapContext(),next=mapPoseKey(c,mapBase,eye,target);
      if(next){commitMapKey(c,next);$("map-status").textContent="Camera key saved at "+label(frame)+".";update(frame);}
    });
    for(const letter of ["w","a","s","d","q","e"]){
      const b=$("ghost-"+letter),code="Key"+letter.toUpperCase();
      b.addEventListener("pointerdown",e=>{if(!ghost)return;e.preventDefault();picture.focus({preventScroll:true});ghost.setKey(code,true);try{b.setPointerCapture(e.pointerId);}catch{}});
      for(const type of ["pointerup","pointercancel","lostpointercapture"])b.addEventListener(type,()=>ghost?.setKey(code,false));
    }
  }
  function recompileMoves(plan,records){
    const base=propEdit.offset(stageDocs.base,groups,blocking.snapshot()), field=stageDocs.field;
    const shotAt=f=>plan.shots.find(s=>s.start<=f&&f<s.end)||plan.shots.at(-1);
    const isField=s=>s?.location==="field"&&!!field;
    return moves.compile(plan,records,f=>{
      const shot=shotAt(f);
      return sampleScene(plan,f,shot,isField(shot),!!field,k=>blocking.get(k),false).people;
    },f=>isField(shotAt(f))?field:base);
  }
  function stagedMoves(plan=current){return [...(plan?.promptMoves??[]),...(plan?.panelMoves??[])];}
  function saveMoves(){
    const record=history.find(e=>e.prompt===promptKey);
    if(!record)return false;
    record.movementCues=current.panelMoves;record.promptTiming=current.promptTiming;
    return persistHistory();
  }
  function updatePerformancePanel(){
    const open=$("perf-open"), count=$("perf-count");
    if(!current||!open)return;
    open.hidden=!current.actors.length;
    const cues=current.compiledMoves??[];
    count.hidden=!cues.length;count.textContent=cues.length+" queued";
    if($("perf-panel").hidden)return;
    const select=$("perf-actor"), ids=current.actors.map(a=>a.id).join("|");
    if(select.dataset.ids!==ids){
      const picked=select.value;
      select.replaceChildren(...current.actors.map(a=>new Option(a.name,a.id)));
      select.value=current.actors.some(a=>a.id===picked)?picked:current.actors[0]?.id??"";
      select.dataset.ids=ids;
    }
    const list=$("perf-list"), sig=JSON.stringify(cues.map(c=>c.id));
    if(list.dataset.sig===sig)return;
    list.dataset.sig=sig;
    list.replaceChildren(...cues.map(c=>{
      const li=document.createElement("li"), go=document.createElement("button");
      go.type="button";go.textContent=label(c.startFrame)+" · "+actorName(c.actorId)+" · "+moves.find(c.presetId).label;
      go.addEventListener("click",()=>{if(!take){stop();update(c.startFrame);}});
      li.append(go);
      const timing=document.createElement("button");timing.type="button";timing.textContent="Timing";
      timing.setAttribute("aria-label","Compare timing for "+moves.find(c.presetId).label+" on "+actorName(c.actorId));
      timing.addEventListener("click",()=>openTimingDraft(c));li.append(timing);
      if(c.source==="panel"){
        const remove=document.createElement("button");remove.type="button";remove.textContent="Remove";
        remove.setAttribute("aria-label","Remove "+moves.find(c.presetId).label+" for "+actorName(c.actorId));
        remove.addEventListener("click",()=>changeMovement(current.panelMoves.filter(a=>moves.key(a)!==c.id),null));li.append(remove);
      }
      return li;
    }));
  }
  function showPerformance(open){
    const panel=$("perf-panel");
    if(open&&(!draw||!current?.actors.length||take||renderJob))return;
    if(open)closeTimingDraft();
    panel.hidden=!open;
    $("perf-open").setAttribute("aria-expanded",String(open));
    if(open){
      updatePerformancePanel();
      if(selected.startsWith("actor:"))$("perf-actor").value=selected.slice(6);
      $("perf-time").textContent=label(frame);
      $("perf-preset").focus({preventScroll:true});
    }
  }
  function changeMovement(panel,candidate){
    if(!current||take||renderJob||pendingAssets)return;
    const check=recompileMoves(current,[...current.promptMoves,...panel]);
    const oldKeys=new Set(current.compiledMoves.map(c=>c.id));
    const failure=check.skipped.find(s=>s.key===candidate||oldKeys.has(s.key));
    if(failure){$("perf-status").textContent=failure.reason;return;}
    current.panelMoves=panel;current.compiledMoves=check.cues;sceneRevision++;saveMoves();clearVideo();
    stop();update(frame);updatePerformancePanel();
    $("perf-status").textContent=candidate?"Move added to this timeline.":"Move removed.";
  }
  function schedulePerformance(stack){
    if(!current||take||renderJob||pendingAssets)return;
    if(stagedMoves().length>=60){$("perf-status").textContent="This scene already has 60 movement cues.";return;}
    const actor=$("perf-actor").value,preset=$("perf-preset").value;
    const last=stack?Math.max(frame,...current.compiledMoves.filter(c=>c.actorId===actor).map(c=>c.endFrame)):frame;
    const cue=moves.request(current,actor,preset,last);
    if(!cue){$("perf-status").textContent="Choose an actor and a movement.";return;}
    changeMovement([...current.panelMoves,{...cue,source:"panel"}],moves.key(cue));
  }
  function initPerformancePanel(){
    const definitions=window.motionCastV2PerformancePresets?.list??[];
    function fill(){
      const cat=$("perf-filter").value,target=$("perf-preset"),last=target.value;
      const hits=definitions.filter(d=>cat?d.category===cat:d.category!=="Fight Choreography");
      target.replaceChildren(...hits.map(d=>new Option(d.label+" · "+d.duration+" s",d.id)));
      if(hits.some(d=>d.id===last))target.value=last;
    }
    for(const category of [...new Set(definitions.map(d=>d.category))])$("perf-filter").add(new Option(category,category));
    $("perf-filter").addEventListener("change",fill);fill();
    button("perf-open",()=>showPerformance($("perf-panel").hidden));button("perf-close",()=>showPerformance(false));
    button("perf-add",()=>schedulePerformance(false));button("perf-stack",()=>schedulePerformance(true));
  }
  function furnitureGroups(doc,world,until){
    const list=world==="loft"?[
      ["Loft sofa",/^(?:Sofa (?:walnut|seat|back)|Cognac sofa|Oat linen accent pillow|Muted green accent pillow)/],
      ["Loft coffee table",/^(?:Round coffee table|Coffee table closed folio)/],
      ["Loft writing desk",/^(?:Walnut writing desk|Writing desk dark leg|Desk modesty apron|Closed slate laptop|Desk lamp)/],
      ["Loft desk chair",/^Desk chair/],
      ["Loft bed",/^(?:Bed (?:walnut|recessed|platform)|Oat mattress|Cream duvet|Sienna (?:folded|throw)|Ivory sleeping pillow)/]
    ]:[];
    const claimed=new Set(),known=list.flatMap(([label,pattern])=>{
      const indices=[];for(let i=0;i<until;i++)if(pattern.test(doc.objects[i].name||""))indices.push(i);
      if(!indices.length)return [];
      const merged=propEdit.groups({...doc,objects:indices.map(i=>({...doc.objects[i],name:label}))},0)[0];
      if(!merged)return [];
      indices.forEach(i=>claimed.add(i));
      return [{...merged,key:"fixture:"+label,label,indices}];
    });
    // Include named base-set furniture in other rooms, not just five Film Loft
    // groups; imported meshes and room architecture remain outside this list.
    const roleNames=/\b(?:armchair|chair|bench|stool|sofa|couch|ottoman|settee|loveseat|table|desk|workbench|cabinet|credenza|dresser|shel(?:f|ves)|bookcase|bed|bunk|nightstand|wardrobe)\b/i;
    const candidates=[];
    for(let i=0;i<until;i++){
      const object=doc.objects[i];
      if(claimed.has(i)||!roleNames.test(object?.name||"")||!textures?.supports(doc,{indices:[i]}))continue;
      candidates.push({object,index:i});
    }
    const additional=propEdit.groups({...doc,objects:candidates.map(c=>c.object)},0).map(group=>({...group,key:"fixture:"+group.key,indices:group.indices.map(i=>candidates[i].index)}));
    return [...known,...additional];
  }
  function readOffset(k){return drag?.key===k&&drag.draft?drag.draft:axisDraft?.key===k?axisDraft.offset:blocking.get(k);}
  function sceneOffset(k){
    const o=readOffset(k);if(physical?.key!==k)return o;
    return {...o,dy:(o.dy||0)+physical.track.sample(frame/current.fps).dy};
  }
  const bound=(v,min,max)=>Math.max(min,Math.min(max,v));
  function paintRect(){
    const r=picture.getBoundingClientRect(), aspect=picture.width/picture.height;
    const w=Math.min(r.width,r.height*aspect),h=w/aspect;
    return {x:r.left+(r.width-w)/2,y:r.top+(r.height-h)/2,w,h,aspect};
  }
  function hitPoint(e,force=false){
    const r=paintRect();if(!(r.w>0&&r.h>0))return null;
    let x=(e.clientX-r.x)/r.w,y=(e.clientY-r.y)/r.h;
    if(!force&&(x<0||x>1||y<0||y>1))return null;
    return {x:bound(x,0,1),y:bound(y,0,1),aspect:r.aspect};
  }
  function saveBlocking(){
    if(!current)return;
    const snap=blocking.snapshot();
    current.blocking=snap;sceneRevision++;
    if(stagedMoves(current).length&&stageDocs.base){
      const after=recompileMoves(current,stagedMoves(current));
      current.compiledMoves=after.cues;
      if(after.skipped.length)$("perf-status").textContent="A move was skipped after the placement changed: "+after.skipped[0].reason;
      updatePerformancePanel();
    }
    current.placementEdits=Object.entries(snap).filter(([id])=>!!activeNames[id]).map(([id,p])=>({id,label:activeNames[id],dx:p.dx,dz:p.dz,...(p.dy?{dy:p.dy}:{}),...(p.yaw?{yaw:p.yaw}:{})}));
    const e=history.find(x=>x.prompt===promptKey);
    if(e){e.blocking=snap;try{localStorage.setItem(key,JSON.stringify(history));}catch{}}
  }
  function selectEntry(k){
    if(selected!==k&&axisDraft){axisDraft=null;dirtyProps=true;repaintSoon();}
    selected=entries.some(e=>e.key===k)?k:"";
    updateEditToolbar();
  }
  function updateEditToolbar(){
    const select=$("edit-target");if(!select)return;
    const optionsKey=entries.map(e=>e.key).join("|");
    if(select.dataset.options!==optionsKey){
      select.replaceChildren(new Option("Select a character or prop",""));
      for(const e of entries)select.add(new Option(e.label,e.key));
      select.dataset.options=optionsKey;
    }
    if(!entries.some(e=>e.key===selected))selected="";
    select.value=selected;
    for(const id of ["edit-left","edit-right","edit-near","edit-far"])$(id).disabled=!selected;
    $("edit-undo").disabled=!blocking.canUndo();
    $("edit-reset").disabled=!Object.keys(blocking.snapshot()).length;
    updateTransformControls();updateTextureControls();
    const marker=$("edit-marker"), entry=entries.find(e=>e.key===selected);
    if(!marker)return;
    const r=paintRect(),outer=$("surface").getBoundingClientRect(),p=entry&&lastCam&&editMath.project(lastCam,r.aspect,[entry.x,entry.y+entry.h*.51,entry.z]);
    marker.hidden=!p||p.x<0||p.x>1||p.y<0||p.y>1;
    if(!marker.hidden){marker.style.left=(r.x-outer.left+p.x*r.w)+"px";marker.style.top=(r.y-outer.top+p.y*r.h)+"px";marker.textContent=entry.label;}
  }
  function repaintSoon(){if(!renderPending)renderPending=requestAnimationFrame(()=>{renderPending=0;update(frame);});}
  function editMessage(text){if($("edit-feedback"))$("edit-feedback").textContent=text;}
  function clampMove(e,dx,dz){
    return {...readOffset(e.key),dx:bound(dx,-8,8),dz:bound(dz,-8,8)};
  }
  function finishMove(entry,offset){
    if(blocking.move(entry.key,offset)){dirtyProps=true;saveBlocking();editMessage(entry.label+" moved.");}
  }
  try {
    const entries=JSON.parse(localStorage.getItem(key)||"[]");
    history=Array.isArray(entries)?entries.filter(e=>typeof e?.prompt==="string"&&typeof e?.title==="string").slice(0,8):[];
  } catch {}
  const button=(id,fn)=>$(id).addEventListener("click",fn);
  const label=t=>(t/current.fps).toFixed(2)+" s";
  function stop(){playing=false;cancelAnimationFrame(raf);referenceVideo?.pause();$("play").textContent=take?.mode==="ready"?"Play take":"Play preview";}
  const motionReview=window.motionCastV2MovementReview;
  let movementScene=null, movementCamera=null;
  const movementNode=id=>$("movement-"+id);
  function resetMovementCamera(){
    movementCamera=null;
    const control=movementNode("camera");
    control.setAttribute("aria-pressed","false");control.textContent="Lock preview camera";
  }
  function paintMovementCues(){
    const parent=movementNode("cues");parent.replaceChildren();
    for(const cue of motionReview.cues(current?.blockingSequence,movementNode("actor").value,current?.frames)){
      const control=document.createElement("button");
      control.type="button";control.dataset.frame=cue.frame;control.textContent=cue.label+" · "+label(cue.frame);
      control.addEventListener("click",()=>{
        if(take||renderJob||game||sceneStack)return;
        stop();leaveGhost(false);closeTimingDraft();closeCameraDraft();update(cue.frame);
        movementNode("status").textContent=cue.label+" at "+label(cue.frame)+". Inspect the pose; the marker is planned timing, not a contact measurement.";
      });
      parent.append(control);
    }
  }
  function syncMovementReview(){
    if(movementScene!==current){
      movementScene=current;resetMovementCamera();
      const actors=current?.blockingSequence?.actors??[];
      const select=movementNode("actor");select.replaceChildren();
      actors.forEach(actor=>{const option=document.createElement("option");option.value=actor.id;option.textContent=actorName(actor.id);select.append(option);});
      select.disabled=!actors.length;
      movementNode("note").textContent=actors.length?"Jump to authored phases and inspect feet and seat contact with a fixed preview. Export still uses the authored camera.":"Load the Film Loft movement demo to inspect its walk and sit.";
      movementNode("status").textContent="";paintMovementCues();
    }
    if(movementCamera&&(take||renderJob||game||sceneStack||ghostPose||cameraDraft||timingDraft))resetMovementCamera();
    movementNode("camera").disabled=!current?.blockingSequence||!draw||!!(take||renderJob||game||sceneStack||cameraDraft||timingDraft);
    for(const control of movementNode("cues").children){
      const active=Number(control.dataset.frame)===frame;
      if(active)control.setAttribute("aria-current","step");else control.removeAttribute("aria-current");
      control.disabled=!!(take||renderJob||game||sceneStack);
    }
  }
  function initMovementReview(){
    button("movement-demo",()=>{
      if(take||renderJob||game||sceneStack){movementNode("status").textContent="Close the current take, rehearsal, export or scene stack before loading the demo.";return;}
      const prompt="Create a 12-second scene in the Film Loft with Relay. Wide shot. Relay rises from the chair, walks to the sofa, and sits on the couch.";
      $("scene").value=prompt;preview(prompt);
    });
    movementNode("actor").addEventListener("change",()=>{paintMovementCues();syncMovementReview();});
    button("movement-camera",()=>{
      if(!lastCam||!current?.blockingSequence||take||renderJob||game||sceneStack||cameraDraft||timingDraft)return;
      stop();
      const next=movementCamera?null:motionReview.cameraPose(lastCam);
      leaveGhost(false);resetMovementCamera();movementCamera=next;
      movementNode("camera").setAttribute("aria-pressed",String(!!next));
      movementNode("camera").textContent=next?"Unlock preview camera":"Lock preview camera";
      movementNode("status").textContent=next?"Preview camera locked. The authored camera and export are unchanged.":"Authored camera restored.";
      update(frame);
    });
  }
  function update(frameIndex,lightFrame=null) {
    if(!current) return;
    if(game)leaveGame(false);gameSnapshot=null;
    const lower=take?.mode==="ready"?take.start:0, upper=take?.mode==="ready"?take.end-1:current.frames-1;
    const oldFrame=frame;
    frame=Math.min(upper,Math.max(lower,Math.floor(Number(frameIndex)||0)));
    if(oldFrame!==frame&&referenceScan){cancelReferenceScan();referenceChrome();}
    syncReference();
    if(mapDrag&&mapDrag.frame!==frame)cancelMapDrag(false);
    if(cameraDraft&&!draftSame(cameraDraft))closeCameraDraft();
    if(timingDraft&&!timingSame(timingDraft))closeTimingDraft();
    $("seek").value=frame;syncMovementReview();
    if(!$("perf-panel").hidden)$("perf-time").textContent=label(frame);
    const canPreviewLight=!!(current.sunTrack&&pbrLive);
    const lightAt=canPreviewLight&&Number.isInteger(lightFrame)?bound(lightFrame,0,current.frames-1):frame;
    $("light-sequence").hidden=!canPreviewLight;
    $("light-cursor").max=current.frames-1;$("light-cursor").value=lightAt;
    $("light-time").textContent=label(lightAt);
    const cue=current.sunTrack?canPreviewLight?current.sunTrack.label+" · Scene-time lighting":"Animated lighting is not active in this preview.":current.lightingDirection?current.lightingDirection.label+" · Fixed across the scene.":"Add a lighting sequence with “the sun sets” or “sunlight moves”.";
    if($("light-help").textContent!==cue)$("light-help").textContent=cue;
    $("time").textContent=label(frame)+" / "+label(current.frames)+" · f"+(frame+1);
    const line=current.dialogue.find(x=>Number.isInteger(x.start)&&Number.isInteger(x.end)&&x.start<=frame&&frame<x.end);
    const clip=sceneStack?.clips.findLast(c=>c.start<=frame);
    const cap=$("caption"),newText=line?(clip?.plan.actors.find(a=>a.id===line.speaker)?.name||actorName(line.speaker))+"\n"+line.text:"";
    if(cap.textContent!==newText)cap.textContent=newText;
    cap.hidden=!line;
    const active=current.shots.findIndex(s=>s.start<=frame&&frame<s.end);
    if($("cuts").dataset.active!==String(active)){
      [...$("cuts").children].forEach((el,i)=>el.setAttribute("aria-current",String(i===active)));
      $("cuts").dataset.active=active;
    }
    if(!draw){gameReady();return;}
    try {
      if(sceneStack){
        const angle=take?.mode==="paused"?take.draft:takeAPI.at(take,frame);
        const sampled=draw.renderAt(frame,angle);
        if(sampled){mapBase=sampled.baseCam;lastCam=sampled.cam;drawMap(sampled.cam,sampled.people,sampled.doc);gameSnapshot={stack:true,people:sampled.people,camera:sampled.cam,room:sampled.doc,cast:clip?.plan.actors,asset:clip?.rig};}
        gameReady();
        return;
      }
      const shot=current.shots[active];
      const inField=shot?.location==="field"&&!!stageDocs.field;
      const roomKey=inField?"field":"base";
      if(viewStage!==roomKey){draw.dispose();draw=window.createWorldRenderer(picture,stageDocs[roomKey]);viewStage=roomKey;geoTick=-1;dirtyProps=true;}
      const room=stageDocs[roomKey];
      const props=inField?[]:groups;
      const broadcast=window.motionCastV2Broadcast;
      const nextTick=Math.floor(frame/2);
      const dynamic=current.world==="broadcast";
      if(dirtyProps||(dynamic&&geoTick!==nextTick)||(physical&&!inField)){
        const offsets=Object.fromEntries(props.map(g=>[g.key,sceneOffset(g.key)]));
        const staged=propEdit.offset(room,props,offsets);
        const motion=dynamic?(inField?broadcast?.slipObjects?.(nextTick*2,current.fps):broadcast?.weatherObjects?.(nextTick*2,current.fps,current)):null;
        draw.replaceProps([...staged.objects,...(motion||[])].slice(0,200));
        const mesh=props.find(g=>g.indices.some(i=>room.objects[i]?.type==="local-mesh"));
        const o=mesh&&sceneOffset(mesh.key);
        if(draw.setLocalTransform)draw.setLocalTransform(o,mesh);else draw.setLocalOffset(o?.dx||0,o?.dz||0);
        geoTick=nextTick;dirtyProps=false;
      }
      const a=current.aspect||16/9;
      const width=Math.round(Math.min(1280,720*a)),height=Math.round(width/a);
      const {cam:authored,people,baseCam}=previewMapSample(current,frame,shot,inField,!!stageDocs.field,readOffset);
      const angle=take?.mode==="paused"?take.draft:takeAPI.at(take,frame);
      const cam=movementCamera??(ghostPose?{...authored,...ghostPose}:takeAPI.camera(authored,angle));
      mapBase=baseCam;
      drawMap(authored,people,$("shot-map").hidden?room:propEdit.offset(room,props,Object.fromEntries(props.map(g=>[g.key,sceneOffset(g.key)]))));
      const options={width,height,time:lightAt/current.fps,characterAsset:rigAsset};
      draw(cam,{...options,characters:people});
      gameSnapshot={people,camera:authored,room,groups:props,asset:rigAsset,cast:current.actors,options,lightAt};gameReady();
      lastCam=cam;
      entries=[...people.map(p=>({key:"actor:"+p.id,label:actorName(p.id),x:p.x,y:(p.y||0)+.88*p.scale,z:p.z,w:.77*p.scale,h:1.76*p.scale,d:.44*p.scale})),...props.map(g=>{const o=sceneOffset(g.key);return propEdit.movedEntry(g,o);})];
      for(const e of entries)activeNames[e.key]=e.label;
      updateEditToolbar();
    }catch(e){stop();leaveGhost(false);draw=null;$("player-error").textContent="The 3D renderer stopped: "+e.message;}
  }
  function sampleScene(plan,f,shot,field,hasField,offsetFor,includeMoves=true,asset=rigAsset){
      const people=stage.actorsAt(plan,f).filter(actor=>!hasField||(field?actor.id==="copper":actor.id==="relay")).map(original=>{
        let actor=original;
        const meta=plan.actors.find(a=>a.id===actor.id);
        if(meta?.style){
          actor.style=meta.style;
          if(Number.isFinite(meta.style.height))actor.scale=Math.max(.65,Math.min(1.5,meta.style.height/1.72));
        }
        const outfit=(meta?.wardrobe||[]).join(" ");
        if(/charcoal.*suit/i.test(outfit))actor.wardrobePreset="suit";
        else if(/navy.*jacket/i.test(outfit))actor.wardrobePreset="reporter";
        if(plan.world==="broadcast"){actor.yaw=actor.id==="relay"?18:-12;if(hasField)actor.x=0;}
        if(plan.blockingSequence)actor=blockingSequence.sample(plan.blockingSequence,actor,f);
        if(plan.dynamicPerformance)actor=dynamicBlocking.sample(plan.dynamicPerformance,actor,f);
        const o=offsetFor("actor:"+actor.id);actor.x+=o.dx;actor.y=(actor.y||0)+(o.dy||0);actor.z+=o.dz;actor.yaw=(actor.yaw||0)+(o.yaw||0);
        return includeMoves?moves.sample(plan.compiledMoves,actor,f,asset):actor;
      });
      let baseCam=field&&shot?.target==="copper"?stage.cameraAt({...plan,actors:plan.actors.filter(a=>a.id==="copper")},f):stage.cameraAt(plan,f);
      if(plan.blockingSequence&&shot?.kind==="wide"){
        const pan=Math.min(1,Math.max(0,(f/plan.fps-1.4)/7)),ease=pan*pan*(3-2*pan);
        baseCam={...baseCam,eye:[baseCam.eye[0]-.55-.55*ease,baseCam.eye[1]+.19,baseCam.eye[2]+.48],
          target:[baseCam.target[0]-.85-1.15*ease,baseCam.target[1],baseCam.target[2]],fov:Math.max(53,baseCam.fov)};
      }
      if(plan.blockingSequence?.observer){
        const relay=people.find(a=>a.id==="relay"), copper=people.find(a=>a.id==="copper");
        if(relay&&copper){
          if(shot?.target==="relay"&&shot.kind==="medium"){
            const u=Math.max(0,Math.min(1,(f-shot.start)/Math.max(1,shot.end-shot.start-1)));
            baseCam={eye:[relay.x-1.66+.10*u,1.55,relay.z+1.68-.13*u],target:[relay.x,1.34,relay.z],fov:39};
          }else if(shot?.kind==="wide"){
            const phase=Math.max(0,Math.min(1,f/(plan.fps*10)));
            const mid=(relay.x+copper.x)*.5;
            baseCam={eye:[.64-1.70*phase,2.15-.22*phase,5.35-1.03*phase],target:[mid,.97,-.62],fov:49};
          }
        }
      }
    return {cam:cameraMap.apply(baseCam,cameraMap.sample(plan.cameraEdits,shot,f)),baseCam,people};
  }
  function tick(t) {
    if(!playing)return;
    const next=Math.floor((t-origin)*current.fps/1000);
    const end=take?.mode==="ready"?take.end:current.frames;
    if(next>=end){stop();if(take?.mode==="recording")takeCommand("finish",end-1);else update(end-1);return;}
    if(next!==frame)update(next);
    if(playing)raf=requestAnimationFrame(tick);
  }
  function takeBusy(){return take?.mode==="recording"||take?.mode==="paused";}
  function takeUI(){
    const mode=take?.mode??"idle", busy=takeBusy(), active=mode==="recording", paused=mode==="paused", ready=mode==="ready";
    $("record-take").hidden=!!take;$("pause-take").hidden=!busy;$("finish-take").hidden=!busy;
    $("close-take").hidden=!ready;$("take-angle-wrap").hidden=!paused;
    if(paused)$("take-angle").value=take.draft;
    $("pause-take").textContent=paused?"Resume take":"Pause take";
    $("record-take").disabled=!draw;
    $("ghost-toggle").disabled=!!take||!!sceneStack;$("map-toggle").disabled=!!take;
    $("edit-tools").inert=!!take;
    $("play").disabled=busy||!draw;
    $("seek").disabled=busy||!draw;$("previous").disabled=busy||!draw;$("next").disabled=busy||!draw;
    if(current){$("seek").min=ready?take.start:0;$("seek").max=ready?take.end-1:current.frames-1;}
    $("take-state").textContent=active?"Recording scene time. Pause to reframe.":paused
      ?"Paused. Preview an angle; Resume cuts to it without adding the pause."
      :ready?"Take ready · "+label(take.end-take.start)+" · "+take.cuts.length+" added cut"+(take.cuts.length===1?"":"s")+". Export under Scene tools or close the take to edit."
      :"Play previews. A take records scene time, not your screen or microphone.";
    $("play").textContent=ready?"Play take":"Play preview";
    $("mp4-start").textContent=ready?"Render take MP4":"Render MP4";
    if(busy)$("mp4-start").disabled=true;
    else if(!renderJob&&!$("pbr-status").textContent.startsWith("Loading"))$("mp4-start").disabled=!draw;
  }
  function startPlayback(start){
    if(referenceScan){cancelReferenceScan();referenceChrome();}
    showSceneBuilder(false);closeTimingDraft();closeCameraDraft();cancelMapDrag(false);$("map-status").textContent="";update(start);playing=true;syncReference();origin=performance.now()-frame/current.fps*1000;raf=requestAnimationFrame(tick);
  }
  function takeCommand(action,forcedEnd){
    if(game||!current||!draw||renderJob||pendingAssets||$("pbr-status").textContent.startsWith("Loading"))return false;
    if(action==="start"&&!take){
      setReferencePanel(false);closeTimingDraft();closeCameraDraft();leaveGhost(false);toggleMap(false);showPerformance(false);stop();clearVideo();
      take=takeAPI.begin(frame,current.frames);
      if(!take)return false;
      sceneRevision++;takeUI();startPlayback(take.start);return true;
    }
    if(action==="pause"&&take?.mode==="recording"){
      stop();take=takeAPI.pause(take,frame);sceneRevision++;takeUI();update(take.at);return true;
    }
    if(action==="resume"&&take?.mode==="paused"){
      const next=takeAPI.resume(take);
      if(!next)return takeCommand("finish");
      take=next;sceneRevision++;takeUI();startPlayback(take.at);return true;
    }
    if(action==="finish"&&takeBusy()){
      stop();take=takeAPI.finish(take,forcedEnd??frame);sceneRevision++;
      takeUI();update(take?.start??frame);return true;
    }
    if(action==="close"&&take?.mode==="ready"){
      stop();take=null;sceneRevision++;takeUI();update(frame);return true;
    }
    return false;
  }
  function setTakeAngle(value){
    const next=takeAPI.angle(take,value);
    if(!next)return false;
    take=next;sceneRevision++;takeUI();update(take.at);return true;
  }
  function actorName(id){return current.actors.find(a=>a.id===id)?.name||id||"Unassigned";}
  function fillHistory(){
    const target=$("saved");target.replaceChildren();
    history.forEach((e,i)=>target.add(new Option(e.title,String(i))));
    $("history-nav").hidden=history.length<1;
  }
  function persistHistory(){try{localStorage.setItem(key,JSON.stringify(history));return true;}catch{return false;}}
  function displayRequests(){
    const panel=$("direction-history"),list=$("direction-entries");
    panel.hidden=!current;$("apply-direction").hidden=!current||!!sceneStack;
    if($("append-scene"))$("append-scene").hidden=!current;
    $("generate-scene").textContent=current?"Generate New Scene":"Generate Scene";
    if(current)$("generate-scene").classList.remove("primary");
    list.replaceChildren();
    if(!current)return;
    if(sceneStack){
      for(const [i,c] of sceneStack.clips.entries()){
        const row=document.createElement("li");
        row.textContent="Scene "+(i+1)+" · "+label(c.start)+" · "+c.plan.title;list.append(row);
      }
      $("direction-history-label").textContent="Stacked scenes ("+sceneStack.clips.length+")";return;
    }
    const initial=document.createElement("li");
    initial.textContent="Original scene: "+promptKey;
    list.append(initial);
    for(const entry of requestLog){
      const row=document.createElement("li");
      row.textContent=(entry.applied?"Applied: ":"Not applied: ")+entry.text+(entry.note?" · "+entry.note:"");
      list.append(row);
    }
    $("direction-history-label").textContent="Request history ("+(requestLog.length+1)+")";
  }
  function saveRequests(){
    const record=history.find(e=>e.prompt===promptKey);
    if(record)record.requests=requestLog;
    persistHistory();displayRequests();
  }
  function followupProps(doc,item,plan){
    return item.family==="procedural"
      ?window.motionCastV2Fabricator.compose(doc,item.text)
      :window.motionCastV2Layout.place(doc,item.text,propCatalog,plan);
  }
  const stackCap=6, physicsPrompt=/\b(?:drop(?:s|ped)?|fall(?:s|ing)?)\b[^.;\n]{0,110}\b(?:met(?:er|re)s?|m)\b/i;
  function captureClip(){
    const placements=blocking.snapshot(), record={prompt:promptKey,blocking:placements,cameraEdits:current.cameraEdits,
      movementCues:current.panelMoves,promptTiming:current.promptTiming,requests:requestLog,textureEdits,builderPlacements:builderState,refs:sceneInputs?.refs??[]};
    return {record,plan:current,docs:stageDocs,groups,blocking:placements,rig:rigAsset};
  }
  function incompatiblePrompt(prompt,requests=[]){
    return window.motionCastV2MaterialCatalog?.match(prompt)||window.motionCastV2SunTrack?.parse(prompt,30)||
      requests.some(e=>e.applied&&window.motionCastV2SunTrack?.parse(e.text,30))||physicsPrompt.test(prompt);
  }
  function savedClip(record){
    return preview(record.prompt,false,{capture:true,revision:{...record,builderPlacements:record.builderPlacements??[],keepDock:true,inputs:{model:null,where:"right",refs:record.refs??[]}}});
  }
  function stackedText(handoff=false){
    const f=handoff?exporter.handoff:exporter.prompt;
    return ["MOTIONCAST SCENE STACK · "+label(current.frames),"Each scene below keeps its own local time. Place the scenes in order at the global times shown. Cut directly at each boundary.",
      ...sceneStack.clips.map((c,i)=>"SCENE "+(i+1)+" · "+label(c.start)+" to "+label(c.start+c.plan.frames)+" on the stacked timeline\n\n"+f(c.plan))].join("\n\n");
  }
  function activateStack(raw,at=0,existing=null,save=true){
    showSceneBuilder(false);closeTimingDraft();closeCameraDraft();leaveGame(false);cancelMapDrag(false);
    let total=0;
    const clips=raw.map(c=>{const item={...c,start:total};total+=c.plan.frames;return item;});
    const first=clips[0].plan;
    const shots=clips.flatMap(c=>c.plan.shots.map(s=>({...s,start:s.start+c.start,end:s.end+c.start})));
    const dialogue=clips.flatMap(c=>c.plan.dialogue.map(d=>({...d,
      start:Number.isInteger(d.start)?d.start+c.start:d.start,end:Number.isInteger(d.end)?d.end+c.start:d.end})));
    const stackKey=existing?.prompt||"Scene stack "+Date.now().toString(36);
    stop();clearVideo();draw?.dispose?.();lastCam=null;mapBase=null;entries=[];
    current={title:first.title+" · Scene stack",fps:first.fps,aspect:first.aspect,frames:total,shots,dialogue,
      actors:[...new Map(clips.flatMap(c=>c.plan.actors.map(a=>[a.id,a]))).values()],compiledMoves:[]};
    removeReferenceVideo();sceneStack={clips,key:stackKey};builderState=[];builderSelection="";sceneRevision++;
    $("surface").style.aspectRatio=String(first.aspect||16/9);
    const {width,height}=window.motionCastV2MP4Render.resolution(first.aspect,720);
    draw=window.motionCastV2MP4Render.setupStack({plan:current,clips,width,height,fps:first.fps,
      glTarget:classicPicture,burnCaptions:false,sampleScene:(...args)=>gameSample(previewMapSample(...args),game)});
    const rail=$("cuts");rail.replaceChildren();rail.dataset.active="";
    shots.forEach((s,i)=>{const b=document.createElement("button");b.type="button";b.textContent=String(i+1);b.style.flex=String(s.end-s.start);
      b.setAttribute("aria-label","Shot "+(i+1)+", "+label(s.start));b.addEventListener("click",()=>{if(!takeBusy()&&!renderJob){stop();update(s.start);}});rail.append(b);});
    $("scene-title").textContent=current.title;
    $("overview").textContent=label(total)+" · "+clips.length+" scenes · "+shots.length+" shots";
    $("edit-tools").hidden=true;$("material-open").hidden=true;$("player-error").textContent="";
    const notes=$("notes");notes.replaceChildren();
    for(const [i,c] of clips.entries()){const p=document.createElement("p");p.textContent="Scene "+(i+1)+" · "+label(c.start)+" to "+label(c.start+c.plan.frames)+" · "+c.plan.title;notes.append(p);}
    const record={prompt:stackKey,title:current.title,sceneClips:clips.map(c=>c.record)};
    takeUI();update(at);
    if(!draw)throw Error("The stacked preview renderer couldn’t start.");
    if(save){history=[record,...history.filter(e=>e.prompt!==stackKey)].slice(0,8);persistHistory();}
    fillHistory();displayRequests();
  }
  function appendScene(){
    const text=$("scene").value.trim(), note=$("direction-status");
    const fail=s=>{note.textContent=s;};
    if(!current||!draw||take||renderJob||pendingAssets)return fail("Open a scene and finish any take or export before appending.");
    if(!text)return fail("Enter the next scene in Scene Direction first.");
    if(!sceneStack&&(pbrLive||current.sunTrack||current.catalogAsset||physical||sceneInputs?.model))return fail("This scene uses textured lighting, physics, or an imported model. Those scenes can’t be stacked yet.");
    if(localModel||incompatiblePrompt(text))return fail("The next scene must use standard lighting and no imported model or physics.");
    const lead=sceneStack?.clips??[captureClip()], oldFrame=frame, oldStack=sceneStack, first=lead[0].plan;
    if(lead.length>=stackCap)return fail("A stack can hold up to six scenes.");
    try{
      const next=savedClip({prompt:text,refs:references.map(({name,role})=>({name,role}))});
      if(!next)throw Error("The new scene couldn’t render.");
      if(next.plan.fps!==first.fps||Math.abs(next.plan.aspect-first.aspect)>.00001)throw Error("Use the same aspect ratio and scene frame rate as your first scene.");
      if(lead.reduce((n,c)=>n+c.plan.frames,0)+next.plan.frames>120*first.fps)throw Error("A stack can run up to 120 seconds.");
      activateStack([...lead,next],oldFrame,oldStack&&{prompt:oldStack.key});
      $("scene").value="";note.textContent="Scene "+(lead.length+1)+" appended at "+label(sceneStack.clips.at(-1).start)+". Your opening scene is unchanged.";
    }catch(e){
      if(oldStack)activateStack(lead,oldFrame,{prompt:oldStack.key},false);
      else preview(lead[0].record.prompt,false,{revision:{...lead[0].record,inputs:{model:null,where:"right",refs:lead[0].record.refs},frame:oldFrame,keepDock:true}});
      fail(e.message+" Nothing was appended.");
    }
  }
  function reopenStack(record){
    if(pendingAssets)return;
    const previous=sceneStack, priorFrame=frame, single=!previous&&current?captureClip():null, inputs=sceneInputs, extras=sceneExtras;
    if(!Array.isArray(record.sceneClips)||record.sceneClips.length<2||record.sceneClips.length>stackCap||
       record.sceneClips.some(r=>typeof r?.prompt!=="string"||r.prompt.length>12000||incompatiblePrompt(r.prompt,Array.isArray(r.requests)?r.requests:[])))return;
    try{
      const clips=record.sceneClips.map(savedClip);
      if(clips.some(c=>!c||c.plan.fps!==clips[0]?.plan.fps||Math.abs(c.plan.aspect-clips[0].plan.aspect)>.00001)||
         clips.reduce((n,c)=>n+c.plan.frames,0)>120*clips[0].plan.fps)throw Error("The saved scenes have incompatible formats.");
      activateStack(clips,0,record);
    }catch(e){
      if(previous)activateStack(previous.clips,priorFrame,{prompt:previous.key},false);
      else if(single){
        preview(single.record.prompt,false,{...extras,revision:{...single.record,inputs,frame:priorFrame,keepDock:true}});
        if(extras?.asset||current.sunTrack)enablePBR(++assetJob,extras?.asset);
      }
      $("feedback").textContent="Couldn’t reopen the scene stack: "+e.message;
    }
  }
  function preview(prompt,save=true,extras={}){
    if(referenceOwner&&referenceOwner!==prompt&&!extras.capture){setReferencePanel(false);removeReferenceVideo();}
    showSceneBuilder(false);closeTimingDraft();closeCameraDraft();leaveGame(false);leaveGhost(false);toggleMap(false);showPerformance(false);sceneRevision++;
    pbrLive=null;sceneStack=null;textureBase=null;textureEdits=Object.create(null);textureControlKey="";
    if(!extras.revision?.keepDock)showTexture(false);
    picture=classicPicture;if(pbrPicture)pbrPicture.hidden=true;classicPicture.hidden=false;
    if($("pbr-status")){$("pbr-status").hidden=true;$("pbr-status").textContent="";}
    if($("mp4-start")&&!renderJob)$("mp4-start").disabled=false;
    const blueprint=window.motionCastV2Blueprint.parse(prompt);
    const prose=blueprint.direction;
    const castPlanner=window.motionCastV2CastPlan;
    const authored=castPlanner.apply(director.plan(castPlanner.rewrite?.(prose)??prose),prose);
    let plan=window.motionCastV2RequestedCast.apply(authored,prose);
    const lighting=window.motionCastV2SceneLighting;
    let lightDirection=lighting?.parse(prose);
    const sun=window.motionCastV2SunTrack?.parse(prose,plan.frames/plan.fps);
    if(sun)plan.sunTrack=sun;
    if(extras.asset)plan.catalogAsset=extras.asset;
    if(extras.issue)plan.warnings.push(extras.issue);
    if(window.motionCastV2MaterialCatalog?.useRaw(prose)&&!extras.asset&&!localModel)plan.warnings.push("No matching textured asset was found in the licensed catalog. The scene uses basic preview materials for unmatched requests.");
    if(lightDirection){
      plan.lightingDirection=lightDirection;
      if(plan.world==="loft"&&/\b(?:dark|dim|darkened|moonlit|candlelit)\s+(?:interior|room|studio|loft)\b/i.test(prose)){
        plan.warnings=plan.warnings.filter(note=>!note.startsWith("No supported location was recognized, so the preview uses Film Loft."));
      }
    }
    const revision=extras.revision;
    builderState=builder.restore(revision?.builderPlacements??history.find(e=>e.prompt===prompt)?.builderPlacements);
    builderSelection="";
    plan.cameraEdits=cameraMap.restore(revision?.cameraEdits,plan.shots);
    const inputs=revision?.inputs??{model:localModel,where:$("model-side").value,refs:references.map(({name,role})=>({name,role}))};
    const model=inputs.model;
    requestLog=(revision?.requests??[]).slice(0,60);
    for(const e of requestLog){
      if(!e.applied)continue;
      const update=followups.apply(plan,e.text);
      if(update.ok)plan=update.plan;
    }
    lightDirection=plan.lightingDirection;
    const sequence=blockingSequence.parse(plan,prose);
    const dynamic=dynamicBlocking.parse(plan,prose,sequence?.actors.map(a=>a.id));
    if(dynamic?.warnings.length)plan.warnings.push(...dynamic.warnings);
    if(dynamic?.cues.length)plan.dynamicPerformance=dynamic;
    if(sequence){
      plan.blockingSequence=sequence;
      if(sequence.wantsFollower&&plan.shots.length===2&&plan.shots[0].kind==="wide"&&plan.shots[1].target==="relay"&&sequence.reactionCut<plan.frames){
        plan.shots=plan.shots.map((s,i)=>i?{...s,start:sequence.reactionCut}:{...s,end:sequence.reactionCut});
        plan.cameraEdits=cameraMap.restore(revision?.cameraEdits,plan.shots);
      }
      if(!/\b(?:rack focus|hold still|crane|handheld|pedestal|pan (?:left|right)|tilt (?:up|down)|run(?:s|ning)?|finger|brow|lip[ -]?sync)\b/i.test(prose))
        plan.warnings=plan.warnings.filter(w=>!w.startsWith("One or more requested motions fall outside this planner"));
    }
    if(dynamic?.cues.some(c=>c.kind==="approach")&&!/\b(?:rack focus|hold still|crane|handheld|pedestal|pan (?:left|right)|tilt (?:up|down)|run(?:s|ning)?|finger|brow|lip[ -]?sync)\b/i.test(prose)&&
      !/\bwalk(?:s|ing)?\b(?!\s+towards?\s+(?:Relay|Copper))/i.test(prose))
        plan.warnings=plan.warnings.filter(w=>!w.startsWith("One or more requested motions fall outside this planner"));
    const parsedMoves=moves.parse(plan,prose);
    plan.promptMoves=timingAPI?.restore(moves,plan,parsedMoves.cues,revision?.promptTiming)??parsedMoves.cues;
    plan.promptTiming=plan.promptMoves.flatMap(c=>c.sourceKey&&moves.key(c)!==c.sourceKey?[{key:c.sourceKey,startFrame:c.startFrame}]:[]);
    plan.panelMoves=(Array.isArray(revision?.movementCues)?revision.movementCues:[]).slice(0,60).flatMap(raw=>{
      const cue=moves.request(plan,raw?.actorId,raw?.presetId,raw?.startFrame);
      return cue?[{...cue,source:"panel"}]:[];
    });
    plan.compiledMoves=[];plan.warnings.push(...parsedMoves.warnings);
    plan.directionHistory=requestLog.filter(e=>e.applied).map(e=>e.text);
    sceneInputs=inputs;
    sceneExtras={asset:extras.asset,model:extras.model,physics:extras.physics,issue:extras.issue};
    plan.references=inputs.refs.map(({name,role})=>({name,role:role==="scene"?"scene":"cast",target:role==="scene"?"environment":role}));
    rigAsset=plan.actors.some(a=>a.wardrobe?.length)&&window.motionCastWardrobe?window.motionCastWardrobe(window.motionCastV2Rig):window.motionCastV2Rig;
    if(plan.actors.some(a=>a.style)){
      const generated=window.motionCastV2CastGeometry.build(rigAsset);
      if(!generated?.castMeshes)plan.warnings.push("This device couldn’t build the stylized cast. The preview shows stand-ins.");
      else rigAsset=generated;
    }
    stop();clearVideo();if($("mp4-status"))$("mp4-status").textContent="";current=plan;physical=null;drag=null;axisDraft=null;selected="";entries=[];groups=[];activeNames={};promptKey=prompt;
    blocking=editState.create(revision?.blocking??history.find(e=>e.prompt===prompt)?.blocking);
    document.body.classList.add("scene-ready");
    if(!revision?.keepDock&&window.matchMedia("(max-width:760px)").matches&&$("direction-dock"))$("direction-dock").open=false;$("feedback").textContent="";$("player-error").textContent="";
    $("result").hidden=false;$("scene-title").textContent=plan.title;
    $("surface").style.aspectRatio=String(plan.aspect||16/9);
    $("overview").textContent=(lightDirection?lightDirection.label+" · ":"")+label(plan.frames)+" · "+plan.shots.length+(plan.shots.length===1?" shot · ":" shots · ")+plan.fps+" fps"+(plan.resolution?.length?" · "+plan.resolution.join("×")+" target":"");
    $("seek").max=plan.frames-1;
    $("copy-status").textContent="3D preview assembled in this browser. No synthesized voice or finished video.";
    const rail=$("cuts");rail.replaceChildren();rail.dataset.active="";
    plan.shots.forEach((s,i)=>{const b=document.createElement("button");b.type="button";b.textContent=String(i+1);b.style.flex=String(s.end-s.start);b.setAttribute("aria-label","Shot "+(i+1)+", "+label(s.start));b.title=label(s.start)+" · "+s.kind;b.addEventListener("click",()=>{if(takeBusy())return;leaveGhost(false);stop();update(s.start);});rail.append(b);});
    try {
      draw?.dispose?.();
      const initialWorld=stage.worldFor(plan);
      const stageDoc=lightDirection?lighting.apply(initialWorld,lightDirection):initialWorld;
      const propProse=sequence?prose.replace(/\b(?:the|their|existing)\s+(?:sofa|couch)\b/gi,"the seating mark"):prose;
      const composed=window.motionCastV2Layout?window.motionCastV2Layout.place(stageDoc,propProse,propCatalog,plan):window.motionCastV2Props.compose(stageDoc,propProse,propCatalog);
      const fabricated=window.motionCastV2Fabricator.compose(composed.doc,prose);
      const detailed=window.motionCastV2Blueprint.compose(fabricated.doc,blueprint.parts);
      stageDocs={base:detailed.doc};
      plan.fabricatedAssets=[...fabricated.assets,...detailed.assets];
      plan.warnings=[...(plan.warnings||[]),...fabricated.warnings,...detailed.warnings];
      plan.generatedAssets=[...(plan.generatedAssets||[]),...composed.assets];
      plan.warnings=[...(plan.warnings||[]),...composed.warnings];
      const blueprintEnd=detailed.doc.objects.length;
      if(sequence){
        const chairs=blockingSequence.furniture(sequence);
        if(stageDocs.base.objects.length+chairs.length<=195){
          stageDocs.base.objects.push(...chairs);
          plan.blockingSequence=blockingSequence.stageFollower(sequence,stageDocs.base);
          if(sequence.wantsFollower&&!plan.blockingSequence.observer)plan.warnings.push("No clear following path to the sofa was found for Relay in this layout.");
        }
        else {delete plan.blockingSequence;plan.warnings.push("The sofa blocking was skipped because the set has no room for the starting chairs.");}
      }
      const stagedMesh=model||extras.model;
      if(stagedMesh){
        const where=model?inputs.where:"on the set", bounds=stagedMesh.bounds;
        const offset=model?(where==="left"?[-2.08,0,-.15]:where==="back"?[0,0,-2.15]:[2.08,0,-.15]):window.motionCastV2MaterialCatalog.tabletop(stageDoc,prose);
        const dimensions=bounds.max.map((v,i)=>v-bounds.min[i]), scale=(model?1.55:.38)/Math.max(...dimensions,1e-5);
        const base=[(bounds.min[0]+bounds.max[0])/2,bounds.min[1],(bounds.min[2]+bounds.max[2])/2];
        const triangles=stagedMesh.triangles.map(t=>({color:t.color,points:t.points.map(v=>v.map((c,i)=>(c-base[i])*scale))}));
        stageDocs.base.objects.push({type:"local-mesh",name:stagedMesh.name,center:offset,triangles});
        plan.generatedAssets.push({name:stagedMesh.name,description:model?"Imported GLB geometry, "+where+" in the primary set; static material colors only.":"Matched licensed CC0 sample (Eric Chadwick and Rico Cilliers). Base-color stage preview; use Review glass materials for textures and transmission."});
        if(model)plan.warnings.push(...model.warnings);
      }
      if(plan.shots.some(s=>s.location==="field")&&window.motionCastV2Broadcast?.worldForField){
        const field=window.motionCastV2Broadcast.worldForField(plan);
        stageDocs.field=lightDirection?lighting.apply(field,lightDirection):field;
      }
      for(const addition of plan.followupProps??[]){
        const placed=followupProps(stageDocs.base,addition,plan);
        stageDocs.base=placed.doc;
        if(addition.family==="procedural")plan.fabricatedAssets.push(...placed.assets);
        else plan.generatedAssets.push(...placed.assets);
        plan.warnings.push(...placed.warnings);
      }
      groups=[...furnitureGroups(stageDocs.base,plan.world,stageDoc.objects.length),
        ...propEdit.groups(stageDocs.base,stageDoc.objects.length,{
          blueprintStart:fabricated.doc.objects.length,blueprintEnd
        })];
      textureBase=stageDocs.base;
      textureEdits=textures?.edits(revision?.textureEdits??history.find(e=>e.prompt===prompt)?.textureEdits,textureBase,groups)??Object.create(null);
      if(textures)stageDocs.base=textures.apply(textureBase,groups,textureEdits);
      plan.textureEdits=textureEdits;
      if(extras.physics){
        const cue=extras.physics.parseDrop(prose,groups);
        if(cue?.unsupported)plan.warnings.push(cue.unsupported);
        else if(cue){
          physical={key:cue.key,track:extras.physics.bakeDrop({entry:cue.entry,height:cue.height,seconds:plan.frames/plan.fps})};
          plan.propPhysics={asset:cue.entry.label,action:"gravity drop to floor",height:cue.height};
        }
      }
      if(stagedMoves(plan).length){
        const next=recompileMoves(plan,stagedMoves(plan));
        plan.compiledMoves=next.cues;
        for(const skip of next.skipped)plan.warnings.push((moves.find(skip.record.presetId)?.label??"Move")+": "+skip.reason);
      }
      const shelf=appendBuilderObjects(stageDocs.base,plan,builderState);
      stageDocs.base=shelf.doc;
      if(shelf.missing.length)plan.warnings.push("Some Scene Builder models aren’t stored in this browser: "+shelf.missing.join(", ")+".");
      if(shelf.overflow)plan.warnings.push("Some Scene Builder placements exceed this set’s geometry budget.");
      activeNames=Object.fromEntries([...plan.actors.map(a=>["actor:"+a.id,a.name]),...groups.map(g=>[g.key,g.label])]);
      draw=window.createWorldRenderer(picture,stageDocs.base);viewStage="base";geoTick=-1;dirtyProps=true;
    } catch(e){draw=null;$("player-error").textContent="3D preview unavailable: "+e.message+" Your scene plan is still ready.";}
    if(extras.capture){
      plan.placementEdits=Object.entries(blocking.snapshot()).filter(([id])=>!!activeNames[id]).map(([id,v])=>({id,label:activeNames[id],...v}));
      return draw?captureClip():null;
    }
    for(const id of ["play","previous","next","seek","full"])$(id).disabled=!draw;
    if($("edit-tools"))$("edit-tools").hidden=!draw;
  if($("material-open"))$("material-open").hidden=!extras.asset;
    const notes=$("notes"),shots=document.createElement("ol"),lines=document.createElement("ol");notes.replaceChildren();
    for(const s of plan.shots){const li=document.createElement("li");li.textContent=label(s.start)+" to "+label(s.end)+" · "+s.kind+" on "+(s.target==="both"?"both actors":actorName(s.target))+" · "+s.motion+(s.location==="field"?" · Field report":"");shots.append(li);}
    for(const l of plan.dialogue){const li=document.createElement("li");li.textContent=(Number.isInteger(l.start)?label(l.start):"Unscheduled")+" · "+actorName(l.speaker)+": "+l.text;lines.append(li);}
    notes.append(shots,lines);
    if(plan.dynamicPerformance){const beats=document.createElement("ol");beats.setAttribute("aria-label","Full-body movement cues");for(const cue of plan.dynamicPerformance.cues){const item=document.createElement("li");item.textContent=cue.start.toFixed(2)+" s · "+actorName(cue.id)+" · "+cue.label;beats.append(item);}notes.append(beats);}
    if(plan.blockingSequence){const p=document.createElement("p");p.textContent=plan.blockingSequence.observer?"Continuity: Relay follows on a separate walking path; Copper has a clear path from the chair to the sofa. The final camera cut stays in this room.":plan.blockingSequence.actors.some(a=>a.interrupt)?"Visible body blocking: lower toward the couch, hesitate without touching the seat, then stand back up.":"Visible body blocking: rise from chairs, take staggered steps, turn at the couch and sit. Film Loft rig, not motion-capture footage.";notes.append(p);}
    if(plan.propPhysics){const p=document.createElement("p");p.textContent=plan.propPhysics.asset+" has a simulated drop to the floor, saved for preview and export.";notes.append(p);}
    const composedCast=plan.actors.filter(a=>a.style);
    if(composedCast.length){const p=document.createElement("p");p.textContent="Stylized cast: "+composedCast.map(a=>a.name+" ("+a.style.species+")").join(", ")+". The models use the shared motion rig, not a scan of a reference.";notes.append(p);}
    if(plan.fabricatedAssets?.length){const p=document.createElement("p");p.textContent="Built from your prompt: "+plan.fabricatedAssets.map(a=>a.name||a.label||a.id||a).join(", ")+". ";notes.append(p);}
    if(plan.generatedAssets?.length){const p=document.createElement("p");p.textContent="Placed assets: "+plan.generatedAssets.map(a=>a.name||a.id||a).join(", ")+". ";notes.append(p);}
    if(plan.references.length){const p=document.createElement("p");p.textContent="References: "+plan.references.map(r=>r.name+" ("+r.target+")").join(", ")+". Attach the original images separately when pasting the copied prompt.";notes.append(p);}
    for(const w of plan.warnings||[]){const p=document.createElement("p");p.textContent=w;notes.append(p);}
    if(save){
      history=[{title:plan.title,prompt,blocking:blocking.snapshot(),requests:requestLog,cameraEdits:plan.cameraEdits,movementCues:plan.panelMoves,promptTiming:plan.promptTiming,textureEdits,builderPlacements:builderState},...history.filter(e=>e.prompt!==prompt)].slice(0,8);
      try{localStorage.setItem(key,JSON.stringify(history));}catch{}
    }
    fillHistory();saveBlocking();displayRequests();takeUI();updatePerformancePanel();update(revision?.frame??0);editMessage("Drag a character or added prop. Walls and floors stay in place.");
  }
  function renderReferences(){
    const row=$("reference-row");row.replaceChildren();row.hidden=!references.length;$("reference-help").hidden=!references.length;
    references.forEach((r,i)=>{
      const tile=document.createElement("figure"),im=document.createElement("img"),name=document.createElement("figcaption"),role=document.createElement("select"),remove=document.createElement("button");
      im.src=r.url;im.alt="";name.textContent=r.name;name.title=r.name;
      [["scene","Scene / set"],["WhaleCharacter","Cast: Whale Character"],["Reporter","Cast: Field Reporter"],["Relay","Cast: Relay"],["Copper","Cast: Copper"],["cast","Cast: other"]].forEach(([id,label])=>role.add(new Option(label,id)));
      role.value=r.role;role.setAttribute("aria-label","Assign "+r.name);
      role.addEventListener("change",()=>{r.role=role.value;$("reference-feedback").textContent="Generate Scene to apply this assignment.";});
      remove.type="button";remove.textContent="Remove";remove.setAttribute("aria-label","Remove "+r.name);
      remove.addEventListener("click",()=>{URL.revokeObjectURL(r.url);references.splice(i,1);renderReferences();$("reference-feedback").textContent="Generate Scene to apply this change.";});
      tile.append(im,name,role,remove);row.append(tile);
    });
  }
  button("add-reference",()=>$("reference-files").click());
  $("reference-files").addEventListener("change",e=>{
    let rejected=false;
    for(const file of e.target.files){
      if(references.length>=4||file.size>8*1024*1024||!/^image\/(png|jpeg|webp)$/.test(file.type)){rejected=true;continue;}
      references.push({name:file.name,role:"scene",url:URL.createObjectURL(file)});
    }
    e.target.value="";renderReferences();
    $("reference-feedback").textContent=rejected?"Up to 4 PNG, JPG, or WebP images, 8 MB each. Some files weren’t added.":"Choose what each image references, then generate.";
  });
  button("add-model",()=>$("model-file").click());
  $("model-file").addEventListener("change",async e=>{
    const file=e.target.files[0];
    e.target.value="";
    if(!file)return;
    const call=++modelRead,feedback=$("model-feedback");
    if(!file.name.toLowerCase().endsWith(".glb")||file.size>40*1024*1024){feedback.textContent="Choose one self-contained .glb file under 40 MB.";return;}
    feedback.textContent="Reading the mesh on this device…";
    try{
      const model=window.motionCastV2GLB.parse(await file.arrayBuffer());
      if(call!==modelRead)return;
      localModel={...model,name:file.name};$("model-row").hidden=false;$("model-name").textContent=file.name;
      feedback.textContent=model.triangles.length.toLocaleString()+" triangles loaded. Generate Scene to place it. Static material colors only; no texture or rig animation. "+model.warnings.join(" ");
    }catch(err){if(call===modelRead)feedback.textContent="This model couldn’t be placed: "+err.message;}
  });
  button("model-remove",()=>{modelRead++;localModel=null;$("model-row").hidden=true;$("model-feedback").textContent="Model removed. Generate Scene to update the preview.";});
  function builderStatus(message){$("builder-status").textContent=message;}
  function appendBuilderObjects(base,plan,placements){
    const built=builder.attach(base,placements,builderAssets);
    const modes=new Map(placements.map(p=>[p.id,p.controlMode]));
    plan.builderPlacements=placements;
    plan.generatedAssets=[...(plan.generatedAssets??[]).filter(e=>!e.shelfInstance),...built.objects.map(o=>({
      name:o.name,shelfInstance:o.shelfId,
      description:"Local GLB prop at X "+o.center[0]+", Y "+o.center[1]+", Z "+o.center[2]+" m; turn "+o.yaw+"°, scale ×"+o.meshScale+"."+(modes.has(o.shelfId)&&modes.get(o.shelfId)?" Assigned Game Mode "+modes.get(o.shelfId)+" controls.":"")+" Supply the original GLB separately."
    }))];
    return built;
  }
  function builderReason(){
    if(!current||!draw||sceneStack)return "Open an individual 3D scene to place models.";
    if(take||renderJob||game||pendingAssets)return "Finish the current take, export, or rehearsal before editing the set.";
    if(pbrLive||physical||current.catalogAsset||current.sunTrack||stageDocs.field)return "Scene Builder works in a standard single-set scene, not glass review, physics, animated sunlight, or a field cut.";
    return "";
  }
  function builderBytes(){
    return [...builderAssets.values()].reduce((total,a)=>total+a.bytes,0);
  }
  function builderTriSum(){
    return [...builderAssets.values()].reduce((total,a)=>total+a.triangles.length,0);
  }
  function paintSceneBuilder(wanted=$("builder-asset").value){
    const shelf=$("builder-asset"), placed=$("builder-instance"), reason=builderReason();
    shelf.replaceChildren(new Option(builderAssets.size?"Choose a model":"Shelf is empty",""),...[...builderAssets.values()].map(a=>new Option(a.name+" · "+a.triangles.length.toLocaleString()+" triangles",a.id)));
    shelf.value=builderAssets.has(wanted)?wanted:"";
    if(!shelf.value&&builderAssets.size)shelf.value=builderAssets.keys().next().value;
    const a=builderAssets.get(shelf.value);
    $("builder-selection-note").textContent=a?.warnings.join(" ")??"";
    placed.replaceChildren(new Option("Choose a placement",""),...builderState.map(p=>new Option(p.label+(builderAssets.has(p.assetId)?"":" · missing file"),p.id)));
    const row=builderState.find(p=>p.id===builderSelection);
    placed.value=row?.id??"";
    $("builder-transform").hidden=!row||!!reason;
    if(row){
      for(const field of builder.fields)$("builder-"+field).value=String(row[field]);
      $("builder-control").value=row.controlMode??"static";
      $("builder-front").value=row.frontAxis??(row.assetId==="sample-red-rover"||row.assetId==="sample-blue-shuttle"?"minus-z":"plus-z");
    }
    updateBuilderVehicleFields();
    $("builder-upload").disabled=builderLoading||builderUploadBusy;
    $("builder-samples").disabled=builderLoading||builderUploadBusy;
    $("builder-place").disabled=!a||!!reason||builderLoading;
    $("builder-duplicate").disabled=!builderAssets.has(row?.assetId)||!!reason;
    $("builder-remove").disabled=!row||!!reason;
  }
  function updateBuilderVehicleFields() {
    const active=$("builder-control").value!=="static";
    $("builder-front-row").hidden=!active;$("builder-vehicle-help").hidden=!active;
  }
  function showSceneBuilder(open){
    const panel=$("builder-panel"),toggle=$("builder-open");
    panel.hidden=!open;toggle.setAttribute("aria-expanded",String(open));
    if(open){
      closeTimingDraft();closeCameraDraft();showPerformance(false);toggleMap(false);leaveGhost(false);stop();
      paintSceneBuilder();builderStatus(builderReason()||(builderLoading?"Opening this browser’s shelf…":""));
    }
  }
  function builderKey(){
    return typeof window.crypto?.randomUUID==="function"?window.crypto.randomUUID():
      Date.now().toString(36)+"-"+(++builderSerial).toString(36)+"-"+Math.random().toString(36).slice(2);
  }
  function restageBuilder(next,selection,message){
    const reason=builderReason();
    if(reason){builderStatus(reason);return false;}
    const old=stageDocs.base, previous=builderState, assets=current.generatedAssets;
    const base={...old,objects:old.objects.filter(o=>o.type!=="shelf-mesh")};
    if(next.length>builder.limits.instances){builderStatus("This scene can hold up to "+builder.limits.instances+" placements.");return false;}
    const built=appendBuilderObjects(base,current,next);
    if(built.overflow){
      current.generatedAssets=assets;current.builderPlacements=previous;
      builderStatus("The placement exceeds this set’s room or 30,000-triangle model budget.");return false;
    }
    closeTimingDraft();closeCameraDraft();stop();
    stageDocs.base=built.doc;builderState=next;
    sceneRevision++;dirtyProps=true;update(frame);
    if(!draw){
      stageDocs.base=old;builderState=previous;current.generatedAssets=assets;current.builderPlacements=previous;
      try{draw=window.createWorldRenderer(picture,old);viewStage="base";dirtyProps=true;update(frame);}catch{}
      if(draw)$("player-error").textContent="";
      builderStatus("The renderer couldn’t apply this placement. Nothing was saved.");return false;
    }
    clearVideo();builderSelection=selection;
    const record=history.find(e=>e.prompt===promptKey);
    if(record)record.builderPlacements=next;
    const saved=!!record&&persistHistory();
    const sessionOnly=next.some(p=>builderAssets.has(p.assetId)&&!builderAssets.get(p.assetId).persisted);
    paintSceneBuilder();builderStatus(message+(saved&&!sessionOnly?" Saved in scene History.":" One or more changes are only available in this tab."));
    return true;
  }
  function newBuilderPlacement(asset,source){
    const count=builderState.filter(p=>p.assetId===asset.id).length;
    let ordinal=count+1;
    const label=asset.name.slice(0,74), step=source?Math.max(1.5,Math.hypot(asset.size[0],asset.size[2])*source.scale+.35):0;
    while(builderState.some(p=>p.label===label+" "+ordinal))ordinal++;
    const marsRehearsal=!source&&count===0&&current?.world==="mars"&&/outdoor|exterior|landing|surface/i.test(current.worldOptions?.mode??"");
    const mark=marsRehearsal?(asset.id==="sample-red-rover"?[0,0,1.1]:asset.id==="sample-blue-shuttle"?[2.9,1.8,-.8]:null):null;
    const at=source?{x:source.x+(source.x+step>40?-step:step),y:source.y,z:source.z,yaw:source.yaw,scale:source.scale}:
      {x:mark?.[0]??[-2.4,2.4,0,-3,3][builderState.length%5],y:mark?.[1]??0,z:mark?.[2]??(builderState.length<2?.4:-1.6),yaw:0,scale:1};
    const auto=asset.id==="sample-red-rover"?builder.control("drive","minus-z"):
      asset.id==="sample-blue-shuttle"?builder.control("fly","minus-z"):{};
    return {id:builderKey(),assetId:asset.id,label:label+" "+ordinal,...builder.transform(at),
      ...(source?builder.control(source.controlMode,source.frontAxis):auto)};
  }
  function setupSceneBuilder(){
    let db=null;try{db=window.indexedDB;}catch{}
    if(db){
      builderLoading=true;
      builderStartup=builder.open(db).then(conn=>{
        builderDb=conn;return builder.read(conn);
      }).then(rows=>{
        for(const row of rows){
          if(builderBytes()+(row?.raw?.byteLength??Infinity)>builder.limits.bytes)continue;
          try{
            const item=builder.makeAsset(row,window.motionCastV2GLB.parse);
            if(item&&builderTriSum()+item.triangles.length<=builder.limits.assetTriangles)builderAssets.set(item.id,{...item,persisted:true});
          }catch{}
        }
      }).catch(()=>{}).finally(()=>{
        builderLoading=false;
        if(!$("builder-panel").hidden){paintSceneBuilder();builderStatus(builderReason());}
      });
    }
    button("builder-open",()=>showSceneBuilder($("builder-panel").hidden));
    button("builder-close",()=>{showSceneBuilder(false);$("builder-open").focus({preventScroll:true});});
    button("builder-upload",()=>$("builder-files").click());
    async function addBuilderFiles(files,samples=false){
      if(!files.length||builderUploadBusy)return;
      builderUploadBusy=true;paintSceneBuilder();builderStatus("Reading GLBs on this device…");
      const done=[],errors=[];let picked="";
      try{
        if(builderLoading)await builderStartup;
        for(const f of files.slice(0,builder.limits.assets)){
          if(builderAssets.size>=builder.limits.assets){errors.push("The Asset shelf already has "+builder.limits.assets+" models.");break;}
          if(typeof f.name!=="string"||!f.name.toLowerCase().endsWith(".glb")||f.size>window.motionCastV2GLB.limits.bytes){
            errors.push("Choose self-contained GLB files up to 40 MiB each.");continue;
          }
          try{
            if(builderBytes()+f.size>builder.limits.bytes)throw Error("The shelf has reached its 80 MiB limit.");
            const record={id:samples?"sample-"+f.name.toLowerCase().replace(/\.glb$/,""):builderKey(),name:f.name.slice(0,80),raw:await f.arrayBuffer()};
            const item=builder.makeAsset(record,window.motionCastV2GLB.parse);
            if(!item||builderTriSum()+item.triangles.length>builder.limits.assetTriangles)throw Error("The shelf has reached its geometry limit.");
            const persisted=await builder.write(builderDb,record);
            builderAssets.set(item.id,{...item,persisted});picked=item.id;
            done.push(item.name+(persisted?"":" (this tab only)"));
          }catch(err){errors.push(String(err?.message??err).slice(0,160));}
        }
        if(files.length>builder.limits.assets)errors.push("Only the first "+builder.limits.assets+" files were checked.");
      }finally{
        builderUploadBusy=false;paintSceneBuilder(picked);
        builderStatus([done.length?"Added to the shelf: "+done.join(", ")+". Choose Place asset to add a copy.":"",...new Set(errors)].filter(Boolean).join(" "));
      }
    }
    $("builder-files").addEventListener("change",e=>{
      const files=[...(e.target.files??[])];e.target.value="";
      return addBuilderFiles(files);
    });
    button("builder-samples",async()=>{
      if(builderUploadBusy)return;
      const names=["Red-rover.glb","Blue-shuttle.glb","Mint-crate.glb"].filter(n=>!builderAssets.has("sample-"+n.toLowerCase().replace(/\.glb$/,"")));
      if(!names.length){builderStatus("The sample rover, shuttle, and crate are already on the shelf.");return;}
      builderUploadBusy=true;paintSceneBuilder();builderStatus("Loading the sample rover, shuttle, and crate…");
      try{
        const files=await Promise.all(names.map(async name=>{
          const response=await fetch("./assets/"+name);
          if(!response.ok)throw Error("Sample model unavailable.");
          const blob=await response.blob();return new File([blob],name,{type:"model/gltf-binary"});
        }));
        builderUploadBusy=false;await addBuilderFiles(files,true);
      }catch{builderUploadBusy=false;paintSceneBuilder();builderStatus("Sample models could not load. You can still upload a GLB.");}
    });
    $("builder-asset").addEventListener("change",e=>paintSceneBuilder(e.target.value));
    $("builder-instance").addEventListener("change",e=>{builderSelection=e.target.value;paintSceneBuilder();});
    button("builder-place",()=>{
      const asset=builderAssets.get($("builder-asset").value);if(!asset)return;
      const p=newBuilderPlacement(asset);
      restageBuilder([...builderState,p],p.id,p.label+" placed.");
    });
    button("builder-duplicate",()=>{
      const row=builderState.find(p=>p.id===builderSelection),asset=builderAssets.get(row?.assetId);if(!asset)return;
      const p=newBuilderPlacement(asset,row);
      restageBuilder([...builderState,p],p.id,p.label+" added as a separate copy.");
    });
    button("builder-remove",()=>{
      const row=builderState.find(p=>p.id===builderSelection);if(!row)return;
      restageBuilder(builderState.filter(p=>p.id!==row.id),"",row.label+" removed from the scene. The model stays on the shelf.");
    });
    $("builder-control").addEventListener("change",updateBuilderVehicleFields);
    $("builder-transform").addEventListener("submit",e=>{
      e.preventDefault();
      const row=builderState.find(p=>p.id===builderSelection);if(!row)return;
      const t=builder.transform(Object.fromEntries(builder.fields.map(k=>{const v=$("builder-"+k).value.trim();return [k,v?Number(v):NaN];})));
      if(!t){builderStatus("Enter valid numbers for the placement.");return;}
      const {controlMode,frontAxis,...original}=row, controls=builder.control($("builder-control").value,$("builder-front").value);
      restageBuilder(builderState.map(p=>p.id===row.id?{...original,...t,...controls}:p),row.id,
        row.label+(controls.controlMode?" can now "+controls.controlMode+" in Game Mode.":" updated."));
    });
  }
  setupSceneBuilder();
  function focusDirection(){
    if($("direction-dock"))$("direction-dock").open=true;
    if(window.matchMedia("(max-width:760px)").matches&&$("scene-tools"))$("scene-tools").open=false;
    $("scene").focus({preventScroll:true});
  }
  function initReleaseDemos(){
    const catalog=window.motionCastV2ReleaseDemos, field=$("scene"), list=$("release-select");
    if(!catalog)return;
    let draft=null,lastLoaded="";
    $("release-version").textContent="V"+catalog.latest.version;
    $("release-latest").setAttribute("aria-label","Try latest update, V"+catalog.latest.version);
    for(const release of catalog.releases.slice(1))list.add(new Option("V"+release.version+" · "+release.title,String(release.version)));
    function prefill(release){
      if(!release)return;
      if(lastLoaded!==field.value&&field.value.trim()){
        draft={value:field.value,start:field.selectionStart,end:field.selectionEnd};
      }
      field.value=release.prompt;lastLoaded=release.prompt;
      $("release-restore").hidden=!draft;
      $("release-guide").hidden=false;
      $("release-message").textContent="V"+release.version+" · "+release.title+". Prompt loaded. Click "+(current?"Generate New Scene":"Generate Scene")+" when ready.";
      $("release-steps").replaceChildren(...release.steps.map((step,index)=>{
        const line=document.createElement("li");
        line.textContent=index===0&&current?step.replace(/^Generate the scene/,"Click Generate New Scene"):step;
        return line;
      }));
      focusDirection();
    }
    button("release-latest",()=>prefill(catalog.latest));
    button("release-load",()=>prefill(catalog.get(list.value)));
    button("release-restore",()=>{
      if(!draft)return;
      field.value=draft.value;
      const {start,end}=draft;
      draft=null;lastLoaded="";
      $("release-restore").hidden=true;$("release-guide").hidden=true;
      focusDirection();if(Number.isInteger(start)&&Number.isInteger(end))field.setSelectionRange?.(start,end);
    });
  }
  initReleaseDemos();
  for(const canvas of [classicPicture,pbrPicture].filter(Boolean)){
  canvas.addEventListener("pointerdown",e=>{
    if(take||ghost||sceneStack||!draw||!lastCam||e.button!==0||drag)return;
    const pt=hitPoint(e);if(!pt)return;
    const entry=editMath.pick(lastCam,pt.aspect,pt.x,pt.y,entries);
    selectEntry(entry?.key||"");
    if(!entry)return;
    stop();e.preventDefault();
    const y=entry.y-entry.h/2;
    const anchor=editMath.plane(lastCam,pt.aspect,pt.x,pt.y,y);
    const depth=editMath.project(lastCam,pt.aspect,[entry.x,entry.y,entry.z])?.depth||3;
    const usable=anchor&&Math.hypot(anchor[0]-entry.x,anchor[2]-entry.z)<Math.max(3,depth*.8);
    const [x,z]=[lastCam.target[0]-lastCam.eye[0],lastCam.target[2]-lastCam.eye[2]];
    const n=Math.hypot(x,z)||1;
    drag={id:e.pointerId,key:entry.key,entry,cam:lastCam,pt,origin:readOffset(entry.key),anchor:usable?anchor:null,y,depth,fx:x/n,fz:z/n,draft:null,moved:false};
    picture.setPointerCapture(e.pointerId);picture.classList.add("dragging");
  });
  canvas.addEventListener("pointermove",e=>{
    const d=drag;if(!d||d.id!==e.pointerId)return;
    const pt=hitPoint(e,true);if(!pt)return;
    if(!d.moved&&Math.hypot(pt.x-d.pt.x,pt.y-d.pt.y)<.004)return;
    let dx,dz;
    if(d.anchor){
      const p=editMath.plane(d.cam,d.pt.aspect,pt.x,pt.y,d.y);if(!p)return;
      dx=p[0]-d.anchor[0];dz=p[2]-d.anchor[2];
    }else{
      const k=2*d.depth*Math.tan((d.cam.fov||50)*Math.PI/360);
      const u=(pt.x-d.pt.x)*k*d.pt.aspect,v=(d.pt.y-pt.y)*k;
      dx=-d.fz*u+d.fx*v;dz=d.fx*u+d.fz*v;
    }
    d.draft=clampMove(d.entry,d.origin.dx+dx,d.origin.dz+dz);
    d.moved=true;if(!d.key.startsWith("actor:"))dirtyProps=true;
    repaintSoon();
  });
  function endDrag(e,commit){
    const d=drag;if(!d||d.id!==e.pointerId)return;
    drag=null;picture.classList.remove("dragging");
    if(commit&&d.moved&&d.draft)finishMove(d.entry,d.draft);
    dirtyProps=true;update(frame);
  }
  canvas.addEventListener("pointerup",e=>endDrag(e,true));
  canvas.addEventListener("pointercancel",e=>endDrag(e,false));
  canvas.addEventListener("lostpointercapture",e=>endDrag(e,false));
  }
  function nudge(dir,step=.15){
    const entry=entries.find(e=>e.key===selected);if(!entry||!lastCam||drag||sceneStack)return;
    stop();
    const x=lastCam.target[0]-lastCam.eye[0],z=lastCam.target[2]-lastCam.eye[2],n=Math.hypot(x,z)||1;
    const [fx,fz]=[x/n,z/n], d=blocking.get(selected);
    const [dx,dz]=dir==="left"?[fz,-fx]:dir==="right"?[-fz,fx]:dir==="near"?[-fx,-fz]:[fx,fz];
    finishMove(entry,clampMove(entry,d.dx+step*dx,d.dz+step*dz));update(frame);
  }
  for(const [id,other] of [["scene-tools","direction-dock"],["direction-dock","scene-tools"]]){
    const a=$(id),b=$(other);
    if(a&&b)a.addEventListener("toggle",()=>{if(a.open&&window.matchMedia("(max-width:760px)").matches)b.open=false;});
  }
  if($("edit-target")){
    $("edit-target").addEventListener("change",e=>{stop();selectEntry(e.target.value);});
    for(const dir of ["left","right","near","far"])button("edit-"+dir,()=>nudge(dir));
    button("edit-undo",()=>{stop();if(blocking.undo()){dirtyProps=true;saveBlocking();update(frame);editMessage("Last move undone.");}});
    button("edit-reset",()=>{stop();if(blocking.reset()){dirtyProps=true;saveBlocking();update(frame);editMessage("Positions reset.");}});
    $("player").addEventListener("keydown",e=>{
      if(ghost||e.defaultPrevented||e.target===$("camera-board")||!selected||e.target.matches("input,select,button,textarea"))return;
      const dir={ArrowLeft:"left",ArrowRight:"right",ArrowUp:"far",ArrowDown:"near"}[e.key];
      if(dir){e.preventDefault();nudge(dir,e.shiftKey?.5:.15);}
    });
    window.addEventListener("resize",updateEditToolbar);
    document.addEventListener("fullscreenchange",()=>requestAnimationFrame(updateEditToolbar));
  }
  function updateTransformControls(){
    const toggle=$("transform-toggle"),box=$("transform-controls");if(!toggle||!box)return;
    toggle.disabled=!selected;
    if(!selected){box.hidden=true;toggle.setAttribute("aria-expanded","false");}
    const o=selected?readOffset(selected):{dx:0,dy:0,dz:0,yaw:0};
    for(const [k,field] of Object.entries(axisNames)){
      const n=$("transform-"+k),r=$("transform-range-"+k);if(!n)continue;
      const value=String(Number((o[field]||0).toFixed(k==="yaw"?1:2)));
      n.disabled=!selected;
      if(document.activeElement!==n)n.value=value;
      if(r){r.disabled=!selected;r.value=value;rotaries[k]?.refresh();}
    }
  }
  function applyAxis(k,raw,draft){
    const e=entries.find(item=>item.key===selected);
    if(!e||raw===""||!Number.isFinite(Number(raw)))return;
    stop();
    const field=axisNames[k],lim=k==="yaw"?180:k==="y"?4:8;
    const offset={...readOffset(e.key),[field]:bound(Number(raw),-lim,lim)};
    dirtyProps=true;
    if(draft){axisDraft={key:e.key,offset};repaintSoon();return;}
    axisDraft=null;finishMove(e,offset);update(frame);
  }
  if($("transform-toggle")){
    button("transform-toggle",()=>{
      if(!selected)return;
      const box=$("transform-controls");box.hidden=!box.hidden;
      $("transform-toggle").setAttribute("aria-expanded",String(!box.hidden));
      if(!box.hidden)updateTransformControls();
    });
    for(const k of Object.keys(axisNames)){
      const num=$("transform-"+k),range=$("transform-range-"+k),dial=$("transform-dial-"+k);
      num?.addEventListener("change",()=>{applyAxis(k,num.value,false);num.value=String(readOffset(selected)[axisNames[k]]||0);});
      if(range&&dial&&window.attachMotionCastDial){
        rotaries[k]=window.attachMotionCastDial(dial,{input:range,mode:"bounded",unitsPerTurn:k==="yaw"?180:k==="y"?4:8,
          format:v=>k==="yaw"?v+"°":v+" m"});
        range.addEventListener("input",()=>applyAxis(k,range.value,true));
        range.addEventListener("change",()=>applyAxis(k,range.value,false));
      }
    }
  }
  function textureTarget(){
    const group=groups.find(g=>g.key===selected);
    if(!textures||!draw||sceneStack)return {reason:"Open an individual 3D scene to edit furniture."};
    if(take||renderJob||pendingAssets)return {reason:"Finish the current recording, export, or scene load before making edits."};
    if(pbrLive||current?.catalogAsset||current?.sunTrack)return {reason:"Furniture textures are not available in advanced glass or animated-lighting scenes."};
    if(draw.supportsFurnitureTextures===false)return {reason:"This preview could not load its furniture texture renderer."};
    if(group?.indices?.some(i=>textureBase?.objects[i]?.type==="local-mesh"))return {reason:"An imported model keeps its own materials. Choose built-in furniture."};
    if(!textures.supports(textureBase,group))return {reason:"Select furniture or a built-in prop in the preview or object list."};
    return {group};
  }
  function textureStatus(message){const status=$("texture-status");if(status)status.textContent=message;}
  function textureFields(value){
    $("texture-material").value=value.material;$("texture-contrast").value=value.contrast;$("texture-scale").value=value.scale;
  }
  function readTexture(){
    const value=id=>{const n=$(id).value.trim();return n?Number(n):NaN;};
    return textures?.settings({material:$("texture-material").value,contrast:value("texture-contrast"),scale:value("texture-scale")});
  }
  function showTexture(open){
    const box=$("texture-controls"),toggle=$("texture-toggle");
    if(!box||!toggle)return;
    box.hidden=!open;toggle.setAttribute("aria-expanded",String(open));textureControlKey="";
    if(open)updateTextureControls();
  }
  function updateTextureControls(){
    const box=$("texture-controls"),toggle=$("texture-toggle");
    if(!box||!toggle)return;
    toggle.disabled=!textures||!draw||!!sceneStack;
    if(box.hidden)return;
    const {group,reason}=textureTarget(),state=JSON.stringify([group?.key,reason,textureEdits[group?.key]]);
    if(textureControlKey===state)return;
    textureControlKey=state;
    for(const id of ["texture-material","texture-contrast","texture-scale","texture-apply","texture-review","texture-preset-name","texture-save","texture-presets"])
      $(id).disabled=!group;
    $("texture-use").disabled=!group||!$("texture-presets").value;
    textureFields(textureEdits[group?.key]??textures?.defaults()??{material:"auto",contrast:1,scale:1});
    textureStatus(reason??"Editing "+group.label+" only.");
  }
  function listTexturePresets(want=""){
    const select=$("texture-presets");if(!select)return;
    select.replaceChildren(new Option("Choose a saved finish",""));
    for(const item of texturePresets)select.add(new Option(item.name+" · "+item.targetRole,item.name));
    select.value=want;$("texture-use").disabled=!textureTarget().group||!select.value;
  }
  function applyTexture(raw){
    const {group,reason}=textureTarget(), value=textures?.settings(raw);
    if(!group||!value){textureStatus(reason||"Choose a supported finish.");return;}
    const previous=textureEdits[group.key]??textures.defaults();
    if(previous.material===value.material&&previous.contrast===value.contrast&&previous.scale===value.scale){
      textureFields(value);textureStatus(group.label+" already uses these settings.");return;
    }
    const oldEdits=textureEdits,oldDoc=stageDocs.base;
    const next=Object.assign(Object.create(null),textureEdits);
    if(textures.isDefault(value))delete next[group.key];else next[group.key]=value;
    textureEdits=next;current.textureEdits=next;
    stageDocs.base=appendBuilderObjects(textures.apply(textureBase,groups,next),current,builderState).doc;
    stop();clearVideo();sceneRevision++;dirtyProps=true;
    textureControlKey="";update(frame);
    if(!draw){
      textureEdits=oldEdits;current.textureEdits=oldEdits;stageDocs.base=oldDoc;
      textureStatus("The renderer stopped; the edit was not saved.");return;
    }
    const record=history.find(e=>e.prompt===promptKey);
    if(record)record.textureEdits=next;
    const saved=!!record&&persistHistory();
    textureStatus(textures.labels[value.material]+" on "+group.label+". "+(saved?"Saved to this scene’s history.":"Applied, but this browser could not save it to History."));
  }
  function initTextureControls(){
    if(!textures||!$("texture-toggle"))return;
    button("texture-toggle",()=>showTexture($("texture-controls").hidden));
    button("texture-apply",()=>applyTexture(readTexture()));
    button("texture-save",()=>{
      const {group,reason}=textureTarget(),name=$("texture-preset-name").value;
      if(!group){textureStatus(reason);return;}
      if(!name.trim()){textureStatus("Name the finish before saving.");$("texture-preset-name").focus({preventScroll:true});return;}
      const item=textures.savePreset(texturePresets,name,group.label,readTexture());
      if(!item){textureStatus("This browser can store up to "+textures.maxPresets+" named texture presets.");return;}
      try{localStorage.setItem(textures.storageKey,JSON.stringify(item.list));}
      catch{textureStatus("The browser could not save that preset.");return;}
      texturePresets=item.list;listTexturePresets(item.preset.name);
      textureStatus("Saved “"+item.preset.name+"” in this browser. Select another piece and apply it.");
    });
    $("texture-presets").addEventListener("change",e=>{$("texture-use").disabled=!textureTarget().group||!e.target.value;});
    button("texture-use",()=>{
      const chosen=texturePresets.find(row=>row.name===$("texture-presets").value);
      if(chosen)applyTexture(chosen.settings);
    });
    listTexturePresets();
  }
  initTextureControls();
  async function catalogModel(asset){
    if(!materialCache.has(asset.id))materialCache.set(asset.id,(async()=>{
      const r=await fetch(asset.url,{mode:"same-origin"});
      if(!r.ok)throw Error("The licensed asset file could not be loaded.");
      const raw=await r.arrayBuffer();
      return {...window.motionCastV2GLB.parse(raw,{rootNames:["Flowers2","GlassTransmission"]}),name:asset.label};
    })());
    try{return await materialCache.get(asset.id);}catch(e){materialCache.delete(asset.id);throw e;}
  }
  function applyDirection(){
    const text=$("scene").value.trim(), feedback=$("direction-status");
    if(take){feedback.textContent="Finish and close the take before editing the scene.";return;}
    if(!current||!text||sceneStack){feedback.textContent="Apply edits in an individual scene before stacking it.";return;}
    if(renderJob){feedback.textContent="Cancel the MP4 export before applying a change.";return;}
    if(!draw){feedback.textContent="The current preview is not ready for a change.";return;}
    if(text.length>500){feedback.textContent="Use up to 500 characters per follow-up.";return;}
    if(requestLog.length>=60){feedback.textContent="This scene’s request history is full (60 requests).";return;}
    const candidate=followups.apply(current,text);
    const added=candidate.plan?.followupProps?.slice(current.followupProps?.length??0)??[];
    let failure=candidate.ok?"":candidate.reason;
    if(!failure&&candidate.intents?.some(e=>e.kind==="sun")&&(current.actors.length||stageDocs.field||sceneInputs?.model||builderState.length))failure="Animated sunlight isn’t available for scenes with cast, field shots, or imported models.";
    if(candidate.ok&&added.length){
      let doc=stageDocs.base;
      for(const item of added){
        const placed=followupProps(doc,item,candidate.plan);
        if(placed.doc.objects.length<=doc.objects.length){failure=placed.warnings[0]||"That prop could not be placed in this scene.";break;}
        doc=placed.doc;
      }
    }
    const log=[...requestLog,{text,applied:!failure,note:failure||candidate.notes?.join(" ")||""}];
    if(failure){requestLog=log;saveRequests();feedback.textContent=failure+" The scene is unchanged.";return;}
    const job=++assetJob, oldFrame=frame, oldSelection=selected;
    preview(promptKey,true,{...sceneExtras,revision:{requests:log,blocking:blocking.snapshot(),cameraEdits:current.cameraEdits,movementCues:current.panelMoves,promptTiming:current.promptTiming,textureEdits,builderPlacements:builderState,inputs:sceneInputs,frame:oldFrame,keepDock:true}});
    if(oldSelection&&entries.some(e=>e.key===oldSelection))selectEntry(oldSelection);
    if(sceneExtras.asset||current.sunTrack)enablePBR(job,sceneExtras.asset);
    $("scene").value="";
    feedback.textContent="Applied to this scene. Your timeline and playhead are unchanged.";
  }
  async function attempt(prompt,record=null) {
    if(take){$("feedback").textContent="Finish and close the take before opening another scene.";return;}
    if(renderJob){$("feedback").textContent="Cancel the MP4 export before changing the scene.";return;}
    const job=++assetJob;pendingAssets=false;
    const saved=record??history.find(e=>e.prompt===prompt);
    if(builderLoading&&(saved?.builderPlacements?.length||saved?.sceneClips?.some(clip=>clip?.builderPlacements?.length))){
      $("feedback").textContent="Restoring models from this browser’s Asset shelf…";
      await builderStartup;
      if(job!==assetJob)return;
    }
    if(record?.sceneClips)return reopenStack(record);
    const revision=record?{requests:Array.isArray(record.requests)?record.requests.filter(e=>typeof e?.text==="string"&&e.text.length<=500&&typeof e.applied==="boolean").map(e=>({text:e.text,applied:e.applied,note:typeof e.note==="string"?e.note.slice(0,400):""})):[],blocking:record.blocking,cameraEdits:record.cameraEdits,movementCues:record.movementCues,promptTiming:record.promptTiming,textureEdits:record.textureEdits,builderPlacements:record.builderPlacements}:null;
    $("direction-status").textContent="";
    const asset=window.motionCastV2MaterialCatalog?.match(prompt);
    const sun=window.motionCastV2SunTrack?.parse(prompt,30)||revision?.requests.some(e=>e.applied&&window.motionCastV2SunTrack?.parse(e.text,30));
    const usePhysics=/\b(?:drop(?:s|ped)?|fall(?:s|ing)?)\b[^.;\n]{0,110}\b(?:met(?:er|re)s?|m)\b/i.test(prompt);
    if(!asset&&!usePhysics&&!sun){try{preview(prompt,true,{revision});}catch(e){$("feedback").textContent=e.message;}return;}
    $("feedback").textContent="Preparing local scene assets…";pendingAssets=true;$("record-take").disabled=true;
    return Promise.allSettled([asset&&!localModel?catalogModel(asset):null,usePhysics?import("./v2-physics.mjs"):null]).then(([model,dynamics])=>{
      if(job!==assetJob)return;
      pendingAssets=false;
      const issue=model.status==="rejected"?"Couldn’t load the listed 3D asset; it was not replaced with a different model.":dynamics.status==="rejected"?"Physics wasn’t available, so the drop was not animated.":"";
      try{preview(prompt,true,{asset,model:model.value,physics:dynamics.value,issue,revision});
        if(asset||current.sunTrack)return enablePBR(job,asset);
      }
      catch(e){$("feedback").textContent=e.message;}
    });
  }
  async function enablePBR(job,asset){
    const plan=current, note=$("pbr-status");
    if(!note||!plan||!stageDocs.base)return;
    note.hidden=false;
    if(plan.actors.length||stageDocs.field||sceneInputs?.model||builderState.length){
      note.textContent=plan.sunTrack?"Animated sunlight isn’t available for this cast or imported-model scene. Standard lighting remains active.":"Textured materials are available in the asset review. This cast or imported-model scene uses the standard renderer.";
      return;
    }
    const plus=asset?stageDocs.base.objects.find(o=>o.type==="local-mesh"&&o.name===asset.label):null;
    if(asset&&!plus&&!plan.sunTrack){note.textContent="The textured object wasn’t available for the scene.";return;}
    note.textContent="Loading physically based room lighting…";
    $("record-take").disabled=true;
    if($("mp4-start"))$("mp4-start").disabled=true;
    const params={assetURL:plus?new URL(asset.url,document.baseURI).href:undefined,noAsset:!plus,
      assetCenter:plus?.center,assetSize:.38,doc:stageDocs.base,lightDirection:plan.lightingDirection,
      sunTrack:plan.sunTrack?seconds=>window.motionCastV2SunTrack.sample(plan.sunTrack,seconds):null};
    try{
      const module=await import("./v2-pbr-adapter.mjs");
      if(job!==assetJob||current!==plan)return;
      const p=await module.createPBRStage(pbrPicture,params);
      if(job!==assetJob||current!==plan){p.dispose();return;}
      leaveGhost(false);stop();draw?.dispose?.();pbrLive={module,params,stage:p};draw=p.draw;
      picture=pbrPicture;classicPicture.hidden=true;picture.hidden=false;
      viewStage="base";geoTick=-1;dirtyProps=true;
      note.textContent=(plan.sunTrack?plan.sunTrack.label+" · ":"")+(plus?"Textured glass in this scene and MP4.":"Physically lit room and moving shadows in this scene and MP4.");
      update(frame);
    }catch(e){if(job===assetJob)note.textContent="Physically lit preview unavailable here: "+e.message+" The standard renderer is still available.";}
    finally{if(job===assetJob&&!renderJob){$("record-take").disabled=!draw;$("mp4-start").disabled=takeBusy()||!draw;}}
  }
  if($("material-open")){
    const dialog=$("material-lab"), orbit=$("material-orbit"), canvas=$("material-canvas");
    const field=id=>$("surface-finish-"+id);
    let mode="",target=null;
    function finishSettings(){
      return textures.settings({material:field("kind").value,contrast:field("contrast").valueAsNumber,scale:field("scale").valueAsNumber});
    }
    function renderMaterial(){
      if(!materialReview||!dialog.open)return;
      if(mode==="finish"){
        const angle=field("light").valueAsNumber,result=materialReview.render(finishSettings(),angle);
        field("angle").textContent=angle+"°";
        if(!result){$("material-status").textContent="The material renderer is unavailable.";return;}
        const status=result.label+(result.hasTile?" · bundled detail texture · CC0.":" · plain color.");
        if($("material-status").textContent!==status)$("material-status").textContent=status;
      }else{
        materialReview.render(orbit.valueAsNumber);
        $("material-orbit-time").textContent=orbit.valueAsNumber.toFixed(2)+" s";
      }
    }
    const sizeWatch=new ResizeObserver(renderMaterial);
    orbit.addEventListener("input",renderMaterial);
    for(const id of ["kind","contrast","scale","light"])field(id).addEventListener("input",renderMaterial);
    function stopMaterial(){
      materialAbort?.abort();materialAbort=null;sizeWatch.disconnect();orbit.disabled=true;
      materialReview?.dispose();materialReview=null;target=null;
    }
    async function openMaterial(view,fromSelection=false){
      const finish=view==="finish",asset=current?.catalogAsset;
      if(!finish&&!asset||dialog.open)return;
      stop();stopMaterial();mode=view;
      const status=$("material-status");
      $("material-title").textContent=finish?"Material Lab":"Textured asset preview";
      canvas.setAttribute("aria-label",finish?"Color and grain compared with a physically lit material swatch":"Three.js physically based asset preview");
      field("options").hidden=field("labels").hidden=!finish;
      $("material-orbit-controls").hidden=$("glass-material-credits").hidden=finish;
      if(finish){
        const group=fromSelection?textureTarget().group:null, chosen=group?readTexture():null;
        target=group?{plan:current,key:group.key}:null;
        field("kind").value=chosen?.material&&chosen.material!=="auto"?chosen.material:"wood";
        field("contrast").value=chosen?.contrast??1;field("scale").value=chosen?.scale??1;
        field("light").value=35;field("apply").hidden=!target;field("apply").disabled=true;
      }
      dialog.showModal();
      const ctrl=new AbortController();materialAbort=ctrl;
      status.textContent=finish?"Loading the surface comparison…":"Loading real glass and texture maps…";
      try {
        const adapter=await import("./v2-pbr-adapter.mjs");
        if(ctrl.signal.aborted||!dialog.open)return;
        const result=finish
          ?adapter.createSurfaceFinishReview(canvas,{atlas:window.motionCastV2TextureMaps})
          :await adapter.createMaterialReview(canvas,{assetURL:new URL(asset.url,document.baseURI).href,aspect:16/9,
            lightDirection:current.lightingDirection,signal:ctrl.signal});
        if(ctrl.signal.aborted||!dialog.open){result.dispose();return;}
        materialReview=result;
        if(finish)field("apply").disabled=false;
        else {
          status.textContent=result.info.asset+" · "+result.info.texturedMaterialCount+" textured materials · CC0.";
          orbit.value="0";orbit.disabled=false;
        }
        sizeWatch.observe(canvas);renderMaterial();
      }catch(e){if(!ctrl.signal.aborted)status.textContent=e.message;}
    }
    button("material-open",()=>openMaterial("glass"));
    button("material-finish-open",()=>openMaterial("finish"));
    button("texture-review",()=>openMaterial("finish",true));
    button("surface-finish-apply",()=>{
      const value=finishSettings();
      if(!target||target.plan!==current||textureTarget().group?.key!==target.key||!value)return;
      dialog.close();applyTexture(value);
    });
    button("material-close",()=>dialog.close());
    dialog.addEventListener("close",stopMaterial);
  }
  if($("spline-engine-open")&&$("spline-engine-dialog")){
    const dialog=$("spline-engine-dialog"),notice=$("spline-engine-status"),turn=$("spline-engine-turn"),canvas=$("spline-engine-canvas");
    const zoomOut=$("spline-engine-zoom-out"),zoomIn=$("spline-engine-zoom-in"),zoomReset=$("spline-engine-zoom-reset"),zoomReadout=$("spline-engine-zoom-value");
    let view=null,work=null,wheelZoom=null;
    function updateZoom(zoom=view?.zoomState()){
      zoomOut.disabled=!zoom||zoom.atMin;zoomIn.disabled=!zoom||zoom.atMax;
      zoomReset.disabled=!zoom||zoom.atDefault;zoomReadout.textContent=zoom?zoom.percent+"%":"100%";
    }
    button("spline-engine-close",()=>dialog.close());
    dialog.addEventListener("close",()=>{work?.abort();work=null;view?.dispose();view=null;wheelZoom=null;turn.disabled=true;updateZoom();});
    button("spline-engine-turn",()=>{if(view)notice.textContent="Spline Engine · "+view.triangles+" triangles · rotation "+Math.round(view.rotate(Math.PI/6)*180/Math.PI)+"°.";});
    button("spline-engine-zoom-out",()=>{if(view){wheelZoom?.reset();updateZoom(view.zoomBy(-1));}});
    button("spline-engine-zoom-in",()=>{if(view){wheelZoom?.reset();updateZoom(view.zoomBy(1));}});
    button("spline-engine-zoom-reset",()=>{if(view){wheelZoom?.reset();updateZoom(view.resetZoom());}});
    canvas.addEventListener("pointerleave",()=>wheelZoom?.reset());
    canvas.addEventListener("wheel",event=>{
      if(!dialog.open||!view||!wheelZoom)return;
      const direction=wheelZoom.step(event,event.deltaMode===2?canvas.clientHeight:undefined);
      if(direction===null)return;
      event.preventDefault();
      event.stopImmediatePropagation(); // Avoid applying the runtime's wheel control as well.
      if(direction)updateZoom(view.zoomBy(direction));
    },{passive:false,capture:true});
    button("spline-engine-open",async()=>{
      if(dialog.open)return;
      stop();
      dialog.showModal();
      turn.disabled=true;updateZoom();
      if(!current||!stageDocs?.base||sceneStack||game||take||physical||pbrLive||stageDocs.field){
        notice.textContent="Open a standard single MotionCast scene to render with Spline Engine.";return;
      }
      const controller=new AbortController();work=controller;
      notice.textContent="Loading the Spline Engine and sending this MotionCast set…";
      let viewLoaded;
      try{
        const doc=stageDocs.base;
        const placed=propEdit.offset(doc,groups,Object.fromEntries(groups.map(g=>[g.key,sceneOffset(g.key)])));
        const data=window.motionCastV2WorldGeometry(placed);
        const adapter=await import("./v2-spline-engine.mjs");
        if(controller.signal.aborted)return;
        viewLoaded=await adapter.createEngine(canvas,data,controller.signal);
        if(controller.signal.aborted||work!==controller){viewLoaded.dispose();return;}
        view=viewLoaded;wheelZoom=adapter.createWheelZoom();
        turn.disabled=false;updateZoom();
        notice.textContent="Spline Engine · "+view.triangles+" MotionCast triangles · "+view.batches+" material groups.";
      }catch(e){if(!controller.signal.aborted)notice.textContent="Spline Engine could not render this set: "+e.message;}
    });
  }
  $("direction").addEventListener("submit",e=>{e.preventDefault();attempt($("scene").value);});
  button("apply-direction",applyDirection);
  if($("append-scene"))button("append-scene",appendScene);
  $("scene").addEventListener("keydown",e=>{
    if((e.ctrlKey||e.metaKey)&&e.key==="Enter"){e.preventDefault();if(sceneStack)$("direction-status").textContent="Use Append Scene to add this draft to your timeline.";else if(current)applyDirection();else attempt(e.target.value);}
  });
  initCameraTools();
  initCameraDraft();
  initTimingDraft();
  initGame();
  initReferenceVideo();
  initMovementReview();
  initPerformancePanel();
  button("record-take",()=>takeCommand("start"));
  button("pause-take",()=>takeCommand(take?.mode==="paused"?"resume":"pause"));
  button("finish-take",()=>takeCommand("finish"));
  button("close-take",()=>takeCommand("close"));
  $("take-angle").addEventListener("change",e=>setTakeAngle(e.target.value));
  button("play",()=>{if(!draw||takeBusy()||renderJob)return;leaveGhost(false);if(playing){stop();return;}const end=take?.end??current.frames;startPlayback(frame>=end-1?(take?.start??0):frame);$("play").textContent=take?"Pause take preview":"Pause preview";});
  button("previous",()=>{closeTimingDraft();closeCameraDraft();leaveGhost(false);stop();update(frame-1);});button("next",()=>{closeTimingDraft();closeCameraDraft();leaveGhost(false);stop();update(frame+1);});
  $("seek").addEventListener("input",e=>{closeTimingDraft();closeCameraDraft();leaveGhost(false);stop();update(e.target.value);});
  $("light-cursor").addEventListener("input",e=>{if(!take&&current?.sunTrack&&pbrLive&&!renderJob){stop();update(frame,Number(e.target.value));}});
  button("light-sync",()=>{if(current&&!renderJob)update(frame);});
  for(const panel of ["lighting-settings","scene-tools"])$(panel).addEventListener("toggle",e=>{if(!e.target.open&&current&&!renderJob)update(frame);});
  button("full",async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await $("player").requestFullscreen();}catch{$("player-error").textContent="Fullscreen isn’t available in this window."; }});
  document.addEventListener("fullscreenchange",()=>{$("full").textContent=document.fullscreenElement?"Exit fullscreen":"Fullscreen";});
  if(!$("player").requestFullscreen)$("full").hidden=true;
  button("sample",()=>{$("scene").value=director.benchmarkPrompt;attempt($("scene").value);});
  button("restore",()=>{const e=history[Number($("saved").value)];if(e){$("scene").value="";attempt(e.prompt,e);}});
  async function copy(value,name){
    try{await navigator.clipboard.writeText(value);$("copy-status").textContent=name+" copied.";}
    catch{const txt=document.createElement("textarea");txt.value=value;txt.setAttribute("aria-label",name);txt.style.width="100%";$("copy-status").replaceChildren(txt);txt.focus();txt.select();}
  }
  button("copy-blueprint",()=>copy(window.motionCastV2Blueprint.guide,"Blueprint guide"));
  button("try-blueprint",()=>{$("scene").value=window.motionCastV2Blueprint.sample;focusDirection();});
  button("copy-prompt",()=>copy(sceneStack?stackedText():exporter.prompt(current),"Video prompt"));
  button("copy-handoff",()=>copy(sceneStack?stackedText(true):exporter.handoff(current),"Scene handoff"));
  button("download",()=>{
    const a=document.createElement("a");
    a.href=URL.createObjectURL(new Blob([JSON.stringify({...current,...(sceneStack?{scenes:sceneStack.clips.map(c=>({start:c.start,plan:c.plan}))}:{}),renderState:"plan-only"},null,2)],{type:"application/json"}));
    a.download="MotionCast-V2-scene-plan.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  });
  function clearVideo(){
    if(mp4URL)URL.revokeObjectURL(mp4URL);mp4URL="";
    if($("mp4-download")){$("mp4-download").hidden=true;$("mp4-download").removeAttribute("href");}
  }
  if($("mp4-start")){
    button("mp4-cancel",()=>{renderJob?.abort();$("mp4-status").textContent="Canceling…";});
    button("mp4-start",async()=>{
      if(game||renderJob||pendingAssets||!current||!draw||takeBusy())return;
      closeTimingDraft();closeCameraDraft();leaveGhost(false);toggleMap(false);stop();update(frame);clearVideo();
      const status=$("mp4-status"), progress=$("mp4-progress"), start=$("mp4-start"), cancel=$("mp4-cancel");
      const fps=Number($("mp4-rate").value), size=Number($("mp4-size").value), plan=current, recorded=take?.mode==="ready"?take:null;
      const ctrl=new AbortController();renderJob=ctrl;
      let pipeline=null, encodedPBR=null;
      start.disabled=true;cancel.hidden=false;progress.hidden=false;progress.value=0;
      status.textContent="Preparing local H.264 export…";
      try {
        const {width,height}=window.motionCastV2MP4Render.resolution(plan.aspect,size);
        let glTarget;
        if(pbrLive){
          glTarget=document.createElement("canvas");glTarget.width=width;glTarget.height=height;
          encodedPBR=await pbrLive.module.createPBRStage(glTarget,{...pbrLive.params,signal:ctrl.signal});
        }
        pipeline=sceneStack?window.motionCastV2MP4Render.setupStack({plan,clips:sceneStack.clips,width,height,fps,burnCaptions:$("mp4-captions").checked,sampleScene,take:recorded}):window.motionCastV2MP4Render.setup({plan,docs:stageDocs,groups,blocking:blocking.snapshot(),rig:rigAsset,glTarget,pbrStage:encodedPBR,
          width,height,fps,burnCaptions:$("mp4-captions").checked,sampleScene,physics:physical,take:recorded});
        status.textContent="Rendering "+width+" × "+height+" at "+fps+" fps. Keep this tab open.";
        const out=await window.motionCastV2MP4Encode.encode({width,height,fps,seconds:(recorded?recorded.end-recorded.start:plan.frames)/plan.fps,canvas:pipeline.canvas,
          renderFrame:pipeline.renderFrame,signal:ctrl.signal,onProgress:({ratio})=>{progress.value=Math.min(100,Math.max(0,ratio*100));}});
        if(ctrl.signal.aborted)throw new DOMException("Export canceled","AbortError");
        mp4URL=URL.createObjectURL(out);const link=$("mp4-download");
        link.href=mp4URL;link.download=(plan.title.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"motioncast-v2")+(recorded?"-take":"")+"-"+fps+"fps.mp4";
        link.hidden=false;progress.value=100;
        status.textContent="MP4 ready. "+width+" × "+height+" · "+fps+" fps · "+(out.size/1e6).toFixed(1)+" MB. No audio.";
      }catch(e){
        status.textContent=ctrl.signal.aborted?"Export canceled. No file was saved.":e.message+" Try 720p at 30 fps if this device can’t encode the selected size.";
      }finally{
        if(pipeline)pipeline.dispose();else encodedPBR?.dispose();renderJob=null;start.disabled=false;cancel.hidden=true;progress.hidden=true;
      }
    });
  }
  button("history-nav",()=>{const panel=$("history");panel.hidden=!panel.hidden;panel.open=!panel.hidden;});
  const examples=[
    ["Laboratory camera rehearsal",director.benchmarkPrompt],
    ["Open Mars set","Create a 10-second scene on the Martian landing zone with Relay. Wide shot."],
    ["Film loft","Create a 12-second scene in the Film Loft. Add an oak lounge chair and a floor lamp."]
  ];
  examples.forEach(([name],i)=>$("world-example").add(new Option(name,String(i))));
  button("example-use",()=>{const example=examples[Number($("world-example").value)];if(example){$("scene").value=example[1];focusDirection();}});
  fillHistory();
  function registerBrowserTools(){
    const registry=document.modelContext;
    if(typeof registry?.registerTool!=="function")return;
    const lifecycle=new AbortController();
    window.addEventListener("pagehide",e=>{if(!e.persisted)lifecycle.abort();},{once:false});
    function state(){
      const shot=activeShot();
      return {protocol:1,revision:sceneRevision,hasScene:!!current,sceneReady:!!draw&&!pendingAssets&&!$("pbr-status").textContent.startsWith("Loading"),
        fps:current?.fps??null,frames:current?.frames??0,frame,seconds:current?frame/current.fps:0,
        shot:shot?{index:current.shots.indexOf(shot)+1,startFrame:shot.start,endFrameExclusive:shot.end}:null,
        previewPlaying:playing&&!takeBusy(),ghostPreview:!!ghost,gamePreview:!!game,exporting:!!renderJob,mp4Ready:!!mp4URL,
        viewCamera:lastCam?{eye:lastCam.eye,target:lastCam.target,fov:lastCam.fov}:null,
        take:take?{state:take.mode,startFrame:take.start,nextFrame:take.mode==="paused"?take.at:null,endFrameExclusive:take.end??null,
          committedAngle:take.angle,previewAngle:take.draft,cuts:take.cuts.map(x=>({...x}))}:{state:"idle"}};
    }
    function register(name,description,properties,required,fn,readOnly=false){
      const tool={name,description,annotations:{readOnlyHint:readOnly},
        inputSchema:{type:"object",properties,required,additionalProperties:false},
        async execute(input){
          const args=input??{};
          function out(payload){return {content:[{type:"text",text:JSON.stringify(payload)}]};}
          try{
            if(!args||typeof args!=="object"||Array.isArray(args)||Object.keys(args).some(k=>!Object.hasOwn(properties,k))||required.some(k=>!Object.hasOwn(args,k)))throw Error("Invalid tool arguments.");
            if(!readOnly&&game)throw Error("Exit Game Mode before changing the scene.");
            if(!readOnly&&(!Number.isInteger(args.revision)||args.revision!==sceneRevision))throw Error("State changed. Read motioncast_state before editing.");
            const result=await fn(args);
            return out({ok:true,...result,state:state()});
          }catch(e){return out({ok:false,message:e.message,state:state()});}
        }};
      try{Promise.resolve(registry.registerTool(tool,{signal:lifecycle.signal})).catch(()=>{});}catch{}
    }
    const revision={type:"integer",minimum:0}, at={type:"integer",minimum:0},
      point={type:"array",items:{type:"number",minimum:-40,maximum:40},minItems:2,maxItems:2};
    if($("visual-guide-text"))register("motioncast_visual_guide","Read the MotionCast visual direction guide and public source links.",{},[],()=>({guide:$("visual-guide-text").textContent,unrealGameBible:$("unreal-bible-text")?.textContent??"",nativeRendererConnected:false}),true);
    register("motioncast_state","Read scene, playhead, visible camera, take state and local export readiness. No edits.",{},[],()=>({}),true);
    register("motioncast_seek","Move to an exact scene frame while no take is recording or paused.",
      {revision,frame:at},["revision","frame"],({frame:f})=>{
        const min=take?.start??0,max=take?.end??current?.frames??0;
        if(!draw||takeBusy()||renderJob||!Number.isInteger(f)||f<min||f>=max)throw Error("Frame unavailable during this take or outside the scene.");
        leaveGhost(false);stop();update(f);sceneRevision++;return {};
      });
    register("motioncast_scene","Generate a new scene or apply a supported lighting or prop direction to the open scene. Check motioncast_state for renderer readiness.",
      {revision,action:{type:"string",enum:["generate","apply"]},direction:{type:"string",maxLength:12000,minLength:1}},
      ["revision","action","direction"],async({action,direction})=>{
        if(take||renderJob||pendingAssets||!["generate","apply"].includes(action)||typeof direction!=="string"||!direction.trim()||direction.length>(action==="apply"?500:12000))throw Error("Use valid scene direction outside a take or export.");
        if(action==="generate"){sceneRevision++;$("scene").value=direction;await attempt(direction);return {message:$("feedback").textContent||"Scene generation requested."};}
        $("scene").value=direction;applyDirection();return {message:$("direction-status").textContent,applied:requestLog.at(-1)?.text===direction.trim()&&!!requestLog.at(-1)?.applied};
      });
    register("motioncast_camera_key","Place camera and aim X/Z in meters at the exact current playhead. Heights and lens are preserved. Not a take cut.",
      {revision,frame:at,cameraXZ:point,aimXZ:point},["revision","frame","cameraXZ","aimXZ"],({frame:f,cameraXZ,aimXZ})=>{
        const good=p=>Array.isArray(p)&&p.length===2&&p.every(k=>Number.isFinite(k)&&Math.abs(k)<=40);
        if(take||ghost||renderJob||playing||!draw||!mapBase||f!==frame||!good(cameraXZ)||!good(aimXZ))throw Error("Pause the scene at the specified frame and give two valid X/Z points.");
        const before=sceneRevision;
        applyMapPose([cameraXZ[0],mapBase.eye[1],cameraXZ[1]],[aimXZ[0],mapBase.target[1],aimXZ[1]]);
        if(before===sceneRevision)throw Error("Camera and aim are too close, or the key limit was reached.");
        persistShotCameras();return {};
      });
    register("motioncast_take","Record, pause, choose a preview angle, resume on a hard cut, finish, or close the current take. Takes stay in this tab.",
      {revision,action:{type:"string",enum:["start","pause","preview_angle","resume","finish","close"]},
        angle:{type:"string",enum:["original","left","right","high"]}},["revision","action"],({action,angle})=>{
        const ok=action==="preview_angle"?setTakeAngle(angle):takeCommand(action);
        if(!ok)throw Error("That action is not available in the current take state.");
        return {};
      });
    register("motioncast_render_mp4","Start a local MP4 render of the ready take, or the full scene when no take is open. Poll motioncast_state for readiness; use the visible download link.",
      {revision},["revision"],()=>{
        if(!draw||takeBusy()||renderJob||$("mp4-start").disabled)throw Error("MP4 export is unavailable right now.");
        $("mp4-start").click();return {message:"Started local render; not yet downloaded."};
      });
  }
  registerBrowserTools();
})();
