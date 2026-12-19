/* Authored low-poly species variants, bound to the shared MotionCast rig.
 * This is parametric geometry, not reconstruction of an image or individual. */
(function(root){
  "use strict";
  const tau=Math.PI*2, cache=new WeakMap();
  const ink=[.021,.026,.044], marine=[.20,.36,.45], pale=[.84,.91,.92],
    cocoa=[.16,.084,.058], black=[.035,.034,.053], lens=[.14,.23,.31];
  const unit=v=>{const m=Math.hypot(...v)||1;return v.map(n=>n/m);};
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  function build(source) {
    if(!source||!Array.isArray(source.faces)||!source.rig?.rest||!source.rig?.vertexJoints) return source;
    if(source.castMeshes) return source;
    if(cache.has(source))return cache.get(source);
    const head=source.rig.joints.findIndex(j=>j.name==="Head");
    if(head<0)return source;
    const handIds=source.rig.joints.map((j,i)=>/^Hand\./.test(j.name)?i:-1).filter(i=>i>=0);
    const baseHead=source.faces.map(f=>f.every(i=>source.rig.vertexJoints[i]===head));
    const baseHands=source.faces.map(f=>f.every(i=>handIds.includes(source.rig.vertexJoints[i])));
    const faces=source.faces.slice(),colors=source.colors.slice(),tintMask=source.tintMask.slice();
    const rest=source.rig.rest.slice(),vertexJoints=source.rig.vertexJoints.slice();
    const layers=[],channels=[], first=faces.length;
    let species,joint=head;
    function vertex(point){rest.push(point);vertexJoints.push(joint);return rest.length-1;}
    function triangle(a,b,c,tone,channel="") {
      faces.push([a,b,c]);colors.push(tone);tintMask.push(0);layers.push(species);channels.push(channel);
    }
    function ellipsoid(c,r,tone,channel="",seg=10,slices=6,roll=0) {
      seg=Math.max(5,Math.round(seg*.79));slices=Math.max(3,Math.round(slices*.80));
      const co=Math.cos(roll),si=Math.sin(roll);
      const xy=(x,y,z)=>[c[0]+x*co-y*si,c[1]+x*si+y*co,c[2]+z];
      const top=vertex(xy(0,r[1],0)), bottom=vertex(xy(0,-r[1],0)), rows=[];
      for(let j=1;j<slices;j++){
        const a=Math.PI*j/slices;
        const aSin=Math.sin(a),aCos=Math.cos(a);
        rows.push(Array.from({length:seg},(_,i)=>{
          const ang=tau*i/seg;
          return vertex(xy(r[0]*aSin*Math.cos(ang),r[1]*aCos,r[2]*aSin*Math.sin(ang)));
        }));
      }
      for(let i=0;i<seg;i++){
        const k=(i+1)%seg;
        triangle(top,rows[0][k],rows[0][i],tone,channel);
        for(let j=1;j<rows.length;j++){
          const a=rows[j-1],b=rows[j];
          triangle(a[i],a[k],b[i],tone,channel);triangle(a[k],b[k],b[i],tone,channel);
        }
        triangle(rows.at(-1)[i],rows.at(-1)[k],bottom,tone,channel);
      }
    }
    function rod(a,b,r1,r2,tone,channel="",seg=7) {
      seg=Math.max(5,Math.round(seg*.8));
      const direction=unit(b.map((n,i)=>n-a[i]));
      const right=unit(cross(direction,Math.abs(direction[1])>.9?[1,0,0]:[0,1,0]));
      const up=unit(cross(direction,right));
      const ring=(c,r)=>Array.from({length:seg},(_,i)=>{
        const ang=i*tau/seg,x=Math.cos(ang),y=Math.sin(ang);
        return vertex(c.map((z,j)=>z+r*(right[j]*x+up[j]*y)));
      });
      const x=ring(a,r1),y=ring(b,r2),first=vertex(a),last=vertex(b);
      for(let i=0;i<seg;i++){
        const k=(i+1)%seg;
        triangle(x[i],x[k],y[i],tone,channel);triangle(x[k],y[k],y[i],tone,channel);
        triangle(first,x[k],x[i],tone,channel);triangle(last,y[i],y[k],tone,channel);
      }
    }
    function plane(a,b,c,d,tone,channel=""){
      const x=vertex(a), y=vertex(b), z=vertex(c), w=vertex(d);
      triangle(x,y,z,tone,channel);triangle(x,z,w,tone,channel);
    }
    species="whale";
    // Head and rostrum have real side/back silhouettes. The lower jaw is lighter.
    ellipsoid([0,1.575,-.023],[.190,.166,.146],[.76,.83,.87],"skin",14,8);
    ellipsoid([0,1.523,.136],[.211,.103,.192],[.84,.88,.92],"skin",14,6);
    ellipsoid([0,1.474,.16],[.176,.055,.161],[.86,.91,.92],"skin",12,5);
    ellipsoid([0,1.483,.187],[.173,.013,.151],marine,"",10,4);
    for(const side of [-1,1]){
      ellipsoid([side*.161,1.581,.165],[.028,.024,.015],pale,"",8,4,-side*.16);
      ellipsoid([side*.171,1.582,.177],[.012,.015,.010],ink,"",7,3);
    }
    // A dark inset sits between two modeled crown lips; no faux nostril on muzzle.
    ellipsoid([0,1.740,-.033],[.041,.011,.029],marine,"",8,4);
    ellipsoid([0,1.747,-.029],[.025,.006,.017],ink,"",8,3);
    species="astronaut";
    ellipsoid([0,1.572,.005],[.197,.206,.177],[.95,.96,.94],"primary",14,8);
    ellipsoid([0,1.571,.153],[.169,.132,.061],ink,"",14,6);
    ellipsoid([0,1.574,.166],[.153,.114,.055],[.26,.39,.54],"",12,6);
    ellipsoid([-.070,1.615,.213],[.071,.020,.010],[.66,.81,.94],"",8,4,.17);
    rod([0,1.376,0],[0,1.431,0],.141,.139,[.85,.89,.90],"primary",12);
    rod([0,1.407,0],[0,1.431,0],.150,.149,ink,"",12);
    for(const u of [-1,1]){
      rod([u*.178,1.57,-.006],[u*.210,1.57,-.006],.047,.045,[.63,.69,.73],"",9);
      ellipsoid([u*.212,1.568,-.006],[.010,.030,.030],lens,"",7,4);
    }
    species="human";
    ellipsoid([0,1.554,.003],[.129,.173,.112],[.95,.91,.89],"skin",14,8);
    ellipsoid([0,1.487,.046],[.111,.108,.100],[.91,.88,.85],"skin",12,6);
    ellipsoid([0,1.646,-.022],[.134,.094,.113],cocoa,"",12,6);
    ellipsoid([-.077,1.655,.060],[.057,.053,.080],cocoa,"",9,5,-.20);
    for(const u of [-1,1]){
      ellipsoid([u*.125,1.542,-.015],[.025,.043,.019],[.83,.76,.74],"skin",8,4);
      ellipsoid([u*.053,1.579,.108],[.032,.016,.017],[.90,.92,.89],"",9,4);
      ellipsoid([u*.050,1.579,.122],[.010,.011,.005],black,"",7,3);
      rod([u*.035,1.607,.111],[u*.079,1.606,.104],.008,.006,cocoa,"",5);
    }
    ellipsoid([0,1.543,.115],[.022,.031,.035],[.94,.87,.83],"skin",8,5);
    ellipsoid([0,1.487,.146],[.039,.010,.008],[.43,.19,.17],"",9,4);
    species="alien";
    ellipsoid([0,1.604,-.013],[.176,.210,.135],[.91,.95,.86],"skin",14,8);
    ellipsoid([0,1.479,.014],[.102,.101,.104],[.80,.88,.73],"skin",12,6);
    for(const side of [-1,1]){
      ellipsoid([side*.080,1.592,.106],[.063,.043,.031],black,"",11,5,side*.34);
      ellipsoid([side*.090,1.608,.132],[.018,.011,.007],[.64,.84,.81],"",8,4,side*.34);
      rod([side*.068,1.770,-.013],[side*.115,1.875,-.022],.019,.010,[.70,.79,.63],"skin");
      rod([side*.115,1.875,-.022],[side*.136,1.903,.009],.010,.008,[.72,.81,.63],"skin");
      ellipsoid([side*.136,1.907,.012],[.023,.022,.023],[.93,.97,.83],"primary",8,4);
    }
    plane([-.029,1.492,.121],[.029,1.492,.121],[.019,1.482,.121],[-.019,1.482,.121],black);
    if(faces.length>4096||rest.length>8192)return source;
    const result={...source,faces,colors,tintMask,clips:{},rig:{...source.rig,rest,vertexJoints},
      castMeshes:{first,layers,channels,baseHead,baseHands}};
    cache.set(source,result);
    return result;
  }
  root.motionCastV2CastGeometry=Object.freeze({build});
  if(typeof module==="object"&&module.exports)module.exports=root.motionCastV2CastGeometry;
})(typeof window==="object"?window:globalThis);
