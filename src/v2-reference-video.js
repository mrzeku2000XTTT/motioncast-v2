/* Browser-local video playback for comparison. No media or URLs are persisted. */
(function(root){
  "use strict";
  const maxBytes=250*1024*1024;
  const clamp=(n,l,h)=>Math.max(l,Math.min(h,n));
  const validFile=f=>!!f&&typeof f.name==="string"&&/\.(mp4|webm)$/i.test(f.name)&&
    Number.isInteger(f.size)&&f.size>0&&f.size<=maxBytes;
  const offsetValue=n=>Number.isFinite(n)?clamp(n,-120,120):null;
  function position(sceneTime,offset,duration) {
    if(!Number.isFinite(sceneTime)||!Number.isFinite(duration)||duration<=0)return null;
    const raw=sceneTime+(offsetValue(offset)??0);
    const range=raw<0?"before":raw>=duration?"after":"inside";
    return {time:clamp(raw,0,Math.max(0,duration-.001)),range};
  }
  function create(video,{urls=root.URL,status=()=>{}}={}) {
    let source=null,duration=0,offset=0,visible=false,wanted=false,playingPending=false,blocked=false,current=null;
    video.muted=true;video.defaultMuted=true;video.playsInline=true;
    function pause(){
      wanted=false;blocked=false;
      try{if(!video.paused||playingPending)video.pause();}catch{}
    }
    function clear(){
      pause();
      if(!source)return;
      const old=source;source=null;duration=0;offset=0;visible=false;current=null;playingPending=false;
      try{video.removeAttribute("src");video.load();}finally{urls.revokeObjectURL(old.url);}
    }
    function attach(file){
      if(!validFile(file))throw Error("Choose a nonempty .mp4 or .webm file, up to 250 MiB.");
      const url=urls.createObjectURL(file);
      clear();source={url,name:file.name.replace(/[\u0000-\u001f\u007f]/g," ").slice(0,110)};visible=true;
      video.src=url;
      try{video.load();}catch{clear();throw Error("This browser could not open the file.");}
      return source.name;
    }
    const matching=()=>source&&(!video.currentSrc||video.currentSrc===source.url);
    function metadata(){
      if(!matching())return false;
      const n=video.duration;
      if(!Number.isFinite(n)||n<=0||!(video.videoWidth>0)){
        clear();status("Couldn’t read a finite video track. Re-export as a regular MP4 or WebM.");return false;
      }
      duration=n;return true;
    }
    function show(on){
      visible=!!on&&!!source;
      if(!visible)pause();
    }
    function setOffset(value){
      const n=offsetValue(value);if(n===null)return false;
      offset=n;return true;
    }
    function sync(sceneTime,play=false){
      if(!visible||!source||!duration)return null;
      const p=position(sceneTime,offset,duration);if(!p)return null;
      current=p;
      const run=!!play&&p.range==="inside";let wasWanted=wanted;
      if(!run)pause();
      else wanted=true;
      const drift=Math.abs(video.currentTime-p.time), seekThreshold=(run&&wasWanted)?0.22:0.007;
      if(drift>seekThreshold&&(!video.seeking||!run||!wasWanted)){
        try{video.currentTime=p.time;}catch{}
      }
      if(run&&video.paused&&!playingPending&&!blocked){
        const loading=source;
        playingPending=true;
        try{
          Promise.resolve(video.play()).then(()=>{if(loading===source&&!wanted)video.pause();},()=>{
            if(loading===source&&wanted){
              blocked=true;status("Reference playback was blocked by this browser. Scrubbing still works.");
            }
          }).finally(()=>{if(loading===source)playingPending=false;});
        }catch{playingPending=false;blocked=true;status("Reference playback was blocked. Scrubbing still works.");}
      }
      return {...p,duration,offset,sceneTime};
    }
    const state=()=>({name:source?.name??"",identity:source,duration,offset,visible,current:current?{...current}:null});
    return Object.freeze({attach,clear,metadata,matching,show,setOffset,pause,sync,state});
  }
  const api=Object.freeze({create,validFile,position,offsetValue,maxBytes});
  root.motionCastV2ReferenceVideo=api;
  if(typeof module==="object"&&module.exports)module.exports=api;
})(typeof window==="object"?window:globalThis);
