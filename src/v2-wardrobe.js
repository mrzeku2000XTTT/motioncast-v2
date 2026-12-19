/* Low-poly clothing on the existing preview rig, not a mascot reconstruction. */
(function(root){
  "use strict";
  root.motionCastWardrobe=function(source){
    const mesh={...source,faces:[...source.faces],colors:[...source.colors],tintMask:[...source.tintMask],
      rig:{...source.rig,rest:[...source.rig.rest],vertexJoints:[...source.rig.vertexJoints]},clips:{}};
    const layers=[];
    function tri(verts,color,joint,id){
      const first=mesh.rig.rest.length;
      mesh.rig.rest.push(...verts);
      mesh.rig.vertexJoints.push(joint,joint,joint);
      mesh.faces.push([first,first+1,first+2]);
      mesh.colors.push(color);mesh.tintMask.push(0);
      layers.push(id);
    }
    function quad(a,b,c,d,color,joint,id){tri([a,b,c],color,joint,id);tri([a,c,d],color,joint,id);}
    const white=[.94,.93,.90], lapel=[.15,.16,.18], burgundy=[.46,.07,.14], stripe=[.78,.38,.42];
    tri([[-.117,1.308,.156],[.117,1.308,.156],[0,1.09,.177]],white,2,"suit");
    tri([[-.165,1.29,.149],[-.052,1.172,.169],[-.108,1.318,.158]],lapel,2,"suit");
    tri([[.165,1.29,.149],[.052,1.172,.169],[.108,1.318,.158]],lapel,2,"suit");
    quad([-.026,1.29,.170],[.026,1.29,.170],[.036,1.071,.187],[0,1.047,.187],burgundy,2,"suit");
    tri([[-.026,1.29,.170],[-.034,1.073,.187],[0,1.047,.187]],burgundy,2,"suit");
    for(let i=0;i<4;i++){const y=1.25-i*.039,z=.175+i*.003;quad([-.026,y+.014,z],[-.026,y+.022,z],[.028,y+.003,z+.001],[.028,y-.005,z+.001],stripe,2,"suit");}
    const mic=[.13,.13,.14], flag=[.14,.34,.60];
    quad([-.355,.995,.113],[-.315,.995,.113],[-.315,.851,.113],[-.355,.851,.113],mic,10,"reporter");
    quad([-.366,.958,.125],[-.304,.958,.125],[-.304,.916,.125],[-.366,.916,.125],flag,10,"reporter");
    mesh.wardrobeMeshes={first:source.faces.length,layers,category:source.faces.map(face=>{
      const j=source.rig.vertexJoints[face[0]];
      return (j===13||j===16)?"shoe":(j===11||j===12||j===14||j===15)?"leg":(j===1||j===2||j===5||j===6||j===8||j===9)?"body":"";
    })};
    return mesh;
  };
})(window);
