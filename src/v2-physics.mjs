/* The bounded floor-drop pilot uses local Cannon-es at fixed 120 Hz. */
import {Body,Box,Plane,Vec3,World} from "./pbr-vendor/physics/cannon-es.mjs";
const hz=120,normalize=v=>String(v??"").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
const usable=e=>e&&typeof e.key==="string"&&[e.w,e.h,e.d].every(n=>Number.isFinite(n)&&n>0&&n<=100);
export function parseDrop(prose,groups){
  const clauses=String(prose??"").replace(/["“][^"”\r\n]{0,1200}["”]/g," ").split(/(?:[!?;\n]|\.(?!\d))+/)
    .filter(s=>!/\b(?:no|not|never|cannot|don't|don’t|can't|can’t)\b[^.!?;]{0,28}\bdrop\b/i.test(s)).join("\n");
  const intent=/\b(?:let\s+[^.!?;\n]{1,80}?\s+drop\b|drop\s+(?:the\s+)?[\p{L}\p{N}][^.!?;\n]{0,79}?\s+from\b)/iu;
  if(!intent.test(clauses))return null;
  const hits=[...clauses.matchAll(/\b(?:let\s+(?:the\s+)?([^.!?;\n]{1,80}?)\s+drop|drop\s+(?:the\s+)?([^.!?;\n]{1,80}?))\s+from\s+(\d+(?:\.\d+)?|\.\d+)\s*(?:meters?|metres?|m)\b/giu)];
  if(hits.length!==1||intent.test(clauses.replace(hits[0][0],"")))return {unsupported:"Only one prop floor drop is supported. Try ‘drop the crate from 2 meters’."};
  const [,a,b,n]=hits[0],target=normalize(a||b),height=Number(n);
  if(!target||!(height>0&&height<=10))return {unsupported:"Name one prop and choose a drop height above zero up to 10 meters."};
  const all=(groups||[]).filter(usable);
  const exact=all.filter(g=>normalize(g.label)===target);
  const found=exact.length?exact:all.filter(g=>(" "+normalize(g.label)+" ").includes(" "+target+" "));
  if(found.length!==1)return {unsupported:found.length?"More than one prop matched the drop. Use its full name from the Move picker.":"No movable prop matched the drop. Add it first or use its name from the Move picker."};
  return {entry:found[0],key:found[0].key,height};
}
export function bakeDrop({entry,height,seconds}={}){
  if(!usable(entry)||!Number.isFinite(height)||height<=0||height>10||!Number.isFinite(seconds)||seconds<=0)throw Error("Invalid prop bounds or floor-drop duration.");
  const count=Math.ceil(Math.min(seconds,12)*hz),path=new Float64Array(count+1),half=entry.h/2;
  const world=new World({gravity:new Vec3(0,-9.81,0),allowSleep:false});
  world.defaultContactMaterial.friction=.45;world.defaultContactMaterial.restitution=.12;world.solver.iterations=15;
  const floor=new Body({mass:0,shape:new Plane()});floor.quaternion.setFromAxisAngle(new Vec3(1,0,0),-Math.PI/2);world.addBody(floor);
  const prop=new Body({mass:1,shape:new Box(new Vec3(entry.w/2,half,entry.d/2)),position:new Vec3(0,half+height,0),
    fixedRotation:true,linearFactor:new Vec3(0,1,0),linearDamping:.005});
  world.addBody(prop);path[0]=height;let settled=0;
  for(let i=1;i<=count;i++){
    world.step(1/hz);const y=prop.position.y-half;path[i]=Math.max(0,y);
    settled=y<.0015&&Math.abs(prop.velocity.y)<.035?settled+1:0;
    if(settled>=12){path[i]=0;break;}
  }
  return {sample(time){
    const t=Math.min(count,Math.max(0,(Number.isFinite(time)?time:0)*hz)),i=Math.floor(t),j=Math.min(count,i+1);
    return {dx:0,dy:path[i]+(path[j]-path[i])*(t-i),dz:0,yaw:0};
  }};
}
