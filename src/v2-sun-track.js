/* Bounded, authored sun motion. Sampled from scene time, not wall-clock time. */
(function(root){
  "use strict";
  function parse(prose,seconds){
    const text=String(prose||"").replace(/["“][^"”\r\n]{0,1200}["”]/g," ");
    if(/\b(?:no|without|disable)\s+(?:(?:moving|dynamic|animated)\s+)?sunlight\b/i.test(text))return null;
    const sunset=/\b(?:sun\s+(?:sets|setting)|sunset time[ -]?lapse|day(?:light)?\s+(?:fades|turns)\s+(?:to|into)\s+(?:dusk|night)|(?:through|toward)\s+sunset)\b/i.test(text);
    const rise=/\b(?:sun\s+(?:rises|rising)|sunrise time[ -]?lapse|light grows (?:brighter|stronger)|(?:dawn|sunrise)\s+(?:to|into)\s+daylight)\b/i.test(text);
    const moving=/\b(?:sun(?:light)?|daylight|sunbeams?)\b[^.!?;\n]{0,65}\b(?:moves?|crosses|creeps?|sweeps?|shifts?|drifts?|changes?)\b|\b(?:moving|dynamic|animated)\s+sun(?:light)?\b/i.test(text);
    if(!sunset&&!rise&&!moving)return null;
    const mode=sunset?"sunset":rise?"sunrise":"sweep",duration=Math.max(1,Number(seconds)||30);
    return {mode,duration,label:mode==="sunset"?"Sunset lighting":mode==="sunrise"?"Sunrise lighting":"Moving sunlight"};
  }
  function sample(track,seconds) {
    const t=Math.max(0,Math.min(1,seconds/track.duration)), u=t*t*(3-2*t);
    const sunset=track.mode==="sunset",rise=track.mode==="sunrise";
    const e=sunset?.72-.56*u:rise?.16+.56*u:.40+Math.sin(Math.PI*u)*.22;
    const direction=[-1.65+3.30*u,e*3.2,1.38];
    const inv=1/Math.hypot(...direction);
    const warm=sunset?u:rise?1-u:.22;
    return {direction:direction.map(x=>x*inv),color:[1,.96-.39*warm,.88-.52*warm],
      intensityScale:sunset?1-.71*u:rise?.29+.71*u:1};
  }
  root.motionCastV2SunTrack=Object.freeze({parse,sample});
  if(typeof module==="object"&&module.exports)module.exports=root.motionCastV2SunTrack;
})(typeof window==="object"?window:globalThis);
