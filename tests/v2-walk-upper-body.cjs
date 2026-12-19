"use strict";
const {test}=require("node:test"),assert=require("node:assert/strict"),upper=require("../src/v2-walk-upper-body");
function gait(n,first="left"){
  const phase=n-Math.floor(n),f=-Math.cos(n*Math.PI)*(first==="left"?1:-1);
  return {step:Math.floor(n),phase,first,left:{forward:.18*f},right:{forward:-.18*f},pelvis:{lateral:.025*Math.sin(n*Math.PI)}};
}
test("relaxed walk counter-swings mildly and gives elbows and wrists delayed overlap",()=>{
 let peakL=0,peakR=0,peakWrist=0,maxNeck=0,maxHead=0,lastL=null;
 const curves=[[],[],[]];
 for(let n=0;n<=400;n++){
  const p={};upper.apply(p,gait(n/100));
  peakL=Math.max(peakL,Math.abs(p[5][0]));peakR=Math.max(peakR,Math.abs(p[8][0]));
  peakWrist=Math.max(peakWrist,Math.abs(p[7][0]),Math.abs(p[10][0]));
  maxNeck=Math.max(maxNeck,Math.abs(p[3][0]));maxHead=Math.max(maxHead,Math.abs(p[4][0]));
  if(lastL!=null)assert.ok(Math.abs(lastL-p[5][0])<.30,"no limb snap at step boundary");
  lastL=p[5][0];
  curves[0].push(p[5][0]);curves[1].push(p[6][0]);curves[2].push(p[7][0]);
 }
 assert.ok(peakL>6&&peakL<8.3&&peakR>5&&peakR<7.4&&peakL-peakR>.6);
 assert.ok(peakWrist>.8&&peakWrist<=1.600001&&maxNeck<1&&maxHead<1);
 const indexOfMax=a=>a.slice(0,250).indexOf(Math.max(...a.slice(0,250)));
 assert.ok(indexOfMax(curves[0])+9<indexOfMax(curves[1])&&indexOfMax(curves[1])+7<indexOfMax(curves[2]),"arm motion leads elbow which leads wrist");
 const p={};upper.apply(p,gait(.1));assert.ok(p[5][0]*p[8][0]<0);
 const right={};upper.apply(right,gait(.1,"right"));assert.equal(Math.sign(right[5][0]),-Math.sign(p[5][0]));
});
test("relaxed walk maintains intentional or externally solved arms and feet",()=>{
 const p={5:[-36,8,2],6:[-41,0,5],7:[3,9,0],8:[2,0,45],9:[-11,0,0],10:[0,0,-4],1:[-.3,.6,.8],11:[3,9,8],12:[0,2,0],13:[0,0,9],14:[0,2,0],15:[-.2,0,.5],16:[1,0,3]};
 const before=structuredClone(p);upper.apply(p,gait(3.56));
 for(const k of [1,5,6,7,8,9,10,11,12,13,14,15,16])assert.deepEqual(p[k],before[k]);
});
test("relaxed walk gaze removes auto-down but fades into original pose at rest",()=>{
 const p={3:[16,0,0],4:[12,-4,2]},base=structuredClone(p);
 upper.apply(p,gait(.78),{amount:0,autoLookDown:1});assert.deepEqual(p,base);
 upper.apply(p,gait(.78),{amount:1,autoLookDown:1});
 assert.ok(Math.abs(p[3][0]+p[4][0])<2);
 assert.ok(p[4][1]<-3&&p[4][2]>1,"preserve existing directional eyeline");
});
