/* Uses the documented Spline engine API, not an iframe or the built-in renderer. */
const runtime="https://cdn.jsdelivr.net/npm/@splinetool/runtime@2.0.258/build/runtime.standalone.webgl.js";
const seedUrl="https://prod.spline.design/6Wq1Q7YGyM-iab9i/scene.splinecode";
const maxVertices=18000, maxColors=32;
export function packGeometry(input){
  if(!(input instanceof Float32Array)||!input.length||input.length%18||input.length/6>maxVertices)
    throw new Error("Spline Engine preview supports up to 6,000 static triangles.");
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<input.length;i+=6)for(let j=0;j<3;j++){
    const v=input[i+j];if(!Number.isFinite(v))throw Error("The scene has invalid geometry.");
    min[j]=Math.min(min[j],v);max[j]=Math.max(max[j],v);
  }
  const dim=max.map((v,i)=>v-min[i]), size=Math.max(...dim);
  if(!Number.isFinite(size)||size<1e-6)throw Error("The scene has no visible geometry.");
  const mid=min.map((v,i)=>(v+max[i])*.5),unit=205/size;
  const groups=new Map();
  for(let i=0;i<input.length;i+=18){
    const channels=[0,1,2].map(j=>Math.floor(Math.max(0,Math.min(1,input[i+3+j]||0))*5)*51);
    let color="#"+channels.map(x=>x.toString(16).padStart(2,"0")).join("");
    if(!groups.has(color)&&groups.size>=maxColors){
      color=[...groups.keys()].sort((a,b)=>dist(a,channels)-dist(b,channels))[0];
    }
    if(!groups.has(color))groups.set(color,[]);
    const g=groups.get(color);
    for(let j=0;j<3;j++)for(let k=0;k<3;k++)g.push((input[i+j*6+k]-mid[k])*unit);
  }
  return Array.from(groups,([color,vertices])=>({color,vertices:new Float32Array(vertices)}));
}
function dist(color,channels){
  return channels.reduce((n,c,i)=>n+(c-parseInt(color.slice(1+i*2,3+i*2),16))**2,0);
}
export async function createEngine(canvas,data,signal,{loadRuntime=()=>import(runtime)}={}){
  const check=()=>{if(signal?.aborted)throw new DOMException("Closed","AbortError");};
  const geometry=packGeometry(data);
  const {Application}=await loadRuntime();
  check();
  const app=new Application(canvas,{renderer:"webgl",renderMode:"continuous",htmlContentMode:"none"});
  let disposed=false;
  try{
    await app.load(seedUrl,undefined,{credentials:"omit",referrerPolicy:"no-referrer",signal});
    check();
    const seed=app.findObjectByName("Cube");
    if(!seed)throw Error("Could not find the expected starter object.");
    const position=["x","y","z"].map(k=>Number.isFinite(seed.position[k])?seed.position[k]:0);
    seed.visible=false;
    app.setGlobalEvents(false);
    app.setBackgroundColor("#192426");
    const root=await app.createObject("Group",{name:"MotionCast scene",position});
    check();
    if(!root)throw Error("Spline did not create the MotionCast group.");
    let count=0;
    for(const {color,vertices} of geometry){
      check();
      const mesh=await app.createObject("CustomMesh",{name:"MotionCast material "+(++count),parent:root,vertices,material:{color,roughness:.69,metalness:0}});
      if(!mesh)throw Error("Spline did not create a MotionCast mesh.");
    }
    check();
    root.rotation.y=Math.PI/6;
    app.requestRender();
    return {batches:count,triangles:data.length/18,rotate(delta){if(disposed)return;root.rotation.y+=delta;app.requestRender();return root.rotation.y;},
      dispose(){if(!disposed){disposed=true;app.dispose();}}};
  }catch(e){app.dispose();throw e;}
}
