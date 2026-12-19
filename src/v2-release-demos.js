/* Neutral public examples. */
(function(root){
"use strict";
const releases=[
  {version:102,title:"Film Loft material study",prompt:"Create a 12-second empty scene in the Film Loft with no characters. Use warm lighting. Wide shot.",steps:["Generate Scene to load the oak, leather, linen, and plaster in the Film Loft.", "Select Loft sofa or Loft desk chair, then open Texture and choose Compare in Material Lab."]},
  {version:101,title:"Compare a local video",prompt:"Create a 10-second empty scene in a laboratory, no characters. Wide shot.",steps:["Generate Scene. Open Reference video and choose a local MP4 or WebM.","Play or scrub. Adjust the reference offset if needed."]},
  {version:100,title:"Drive or fly a sample",prompt:"Create a 10-second empty scene on the Martian landing zone, no characters. Wide shot.",steps:["Open Scene Builder and Load samples; place Red-rover or Blue-shuttle.","In Game Mode select the vehicle, then use W/S and A/D. Space and C change altitude. Exit restores the original scene."]},
  {version:97,title:"Compare camera angles",prompt:"Create a 10-second scene in a laboratory with Relay. Wide shot.",steps:["Generate Scene and click Compare camera. Apply the angle or discard it."]}
].map(e=>Object.freeze({...e,steps:Object.freeze(e.steps)}));
root.motionCastV2ReleaseDemos=Object.freeze({latest:releases[0],releases:Object.freeze(releases),get:n=>releases.find(e=>e.version===Number(n))});
})(typeof window==="object"?window:globalThis);
