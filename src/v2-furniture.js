/* V2 original Film Loft furniture dressing. All coordinates are in stage meters. */
(function(root){
  "use strict";
  const version="film-loft-refined-1", countLimit=150;
  const wood=[.34,.22,.14], seam=[.36,.22,.14], leather=[.53,.34,.23],
    warmMetal=[.37,.28,.19], darkMetal=[.18,.16,.14], cream=[.79,.71,.58], oat=[.62,.56,.47];
  const surface=(object,style,bevel)=>({...object,surfaceTexture:style,...(object.type==="box"?{bevel}:{})});
  function authored(o){
    const n=o.name||"";
    if(/^Sofa (?:seat|back) cushion /i.test(n))return surface(o,"leather",.061);
    if(/^Cognac sofa (?:back|arm)/i.test(n))return surface(o,"leather",.045);
    if(n==="Cognac sofa upholstered base")return surface(o,"leather",.061);
    if(/^Sofa walnut foot|Bed platform foot/.test(n))return surface(o,"wood",.016);
    if(/^(?:Oat linen|Muted green) accent pillow/.test(n))return surface(o,"fabric",.056);
    if(n==="Round coffee table top")return surface(o,"wood");
    if(n==="Round coffee table pedestal"||n==="Round coffee table floor plate")return surface(o,"none");
    if(n==="Coffee table closed folio")return surface(o,"fabric",.006);
    if(n==="Walnut writing desk top")return surface(o,"wood",.021);
    if(n==="Writing desk dark leg")return surface(o,"none",.008);
    if(n==="Desk modesty apron")return surface(o,"wood",.014);
    if(n==="Desk chair seat")return surface(o,"fabric",.029);
    if(n==="Desk chair back")return surface(o,"wood",.016);
    if(n==="Desk chair frame")return surface(o,"wood",.009);
    if(n==="Bed walnut headboard"||n==="Bed recessed frame")return surface(o,"wood",.034);
    if(n==="Oat mattress")return surface(o,"fabric",.055);
    if(n==="Cream duvet")return surface(o,"fabric",.041);
    if(n==="Sienna folded throw"||n==="Sienna throw fold")return surface(o,"fabric",.016);
    if(n==="Ivory sleeping pillow")return surface(o,"fabric",.058);
    return o;
  }
  function refineLoft(doc){
    if(doc?.furnitureDetail===version||!Array.isArray(doc?.objects))return doc;
    const sofa=doc.objects.find(o=>o.name==="Cognac sofa upholstered base");
    const coffee=doc.objects.find(o=>o.name==="Round coffee table top");
    const desk=doc.objects.find(o=>o.name==="Walnut writing desk top");
    const chair=doc.objects.find(o=>o.name==="Desk chair back");
    const bed=doc.objects.find(o=>o.name==="Bed walnut headboard");
    // Exact library fixtures only; don't restage a user-created couch or insert extra furniture.
    if(!sofa||!coffee||!desk||!chair||!bed)return doc;
    const objects=doc.objects.map(authored);
    function box(name,center,size,color,texture,bevel){
      if(objects.length<countLimit)objects.push({type:"box",name,center,size,color,surfaceTexture:texture,bevel});
    }
    function cyl(name,center,radius,height,color,texture){
      if(objects.length<countLimit)objects.push({type:"cylinder",name,center,radius,height,segments:18,color,surfaceTexture:texture});
    }
    const [sx,sy,sz]=sofa.center;
    box("Cognac sofa walnut plinth",[sx,sy-.145,sz+.030],[2.74,.052,.92],wood,"wood",.014);
    box("Cognac sofa lower piping",[sx,sy+.067,sz+.518],[2.71,.014,.018],seam,"leather",.005);
    const seats=doc.objects.filter(o=>/^Sofa seat cushion \d+$/.test(o.name));
    seats.forEach((seat,i)=>{
      const [x,y,z]=seat.center, [w,h,d]=seat.size;
      box("Sofa seat front welt "+i,[x,y+.026,z+d*.503],[w-.079,.013,.014],seam,"leather",.004);
      box("Sofa seat stitched band "+i,[x,y-.029,z+d*.498],[w-.095,.012,.018],leather,"leather",.004);
    });
    const [cx,cy,cz]=coffee.center;
    cyl("Round coffee table walnut undercut",[cx,cy-.047,cz],coffee.radius*.84,.042,wood,"wood");
    cyl("Round coffee table upper collar",[cx,cy-.084,cz],.138,.047,warmMetal,"none");
    cyl("Round coffee table lower collar",[cx,.086,cz],.129,.050,darkMetal,"none");
    const [dx,dy,dz]=desk.center;
    box("Desk modesty apron front rail",[dx,dy-.095,dz+.319],[1.86,.090,.059],wood,"wood",.013);
    for(const a of [-1,1]){
      box("Desk modesty apron drawer "+a,[dx+a*.48,dy-.106,dz+.347],[.83,.073,.058],[.43,.30,.19],"wood",.010);
      box("Desk modesty apron drawer pull "+a,[dx+a*.48,dy-.103,dz+.381],[.165,.018,.016],warmMetal,"none",.005);
      box("Writing desk dark leg side rail "+a,[dx+a*.880,.296,dz-.01],[.047,.041,.60],darkMetal,"none",.007);
    }
    box("Desk modesty apron lower stretcher",[dx,.270,dz-.305],[1.77,.055,.052],darkMetal,"none",.009);
    const [qx,qy,qz]=chair.center;
    box("Desk chair shaped back pad",[qx,qy+.009,qz-.036],[.423,.334,.052],[.32,.33,.28],"fabric",.019);
    box("Desk chair under-seat shell",[qx,.403,qz-.208],[.464,.049,.444],wood,"wood",.015);
    box("Desk chair front stretcher",[qx,.153,qz-.358],[.402,.036,.037],wood,"wood",.008);
    box("Desk chair rear stretcher",[qx,.153,qz-.021],[.402,.031,.039],wood,"wood",.008);
    const [bx,by,bz]=bed.center;
    box("Bed walnut upholstered headboard panel",[bx,by+.261,bz+.068],[1.794,.698,.044],oat,"fabric",.020);
    box("Bed walnut headboard upper welt",[bx,by+.570,bz+.089],[1.66,.013,.013],cream,"fabric",.004);
    for(const side of [-1,1]){
      box("Bed recessed walnut side rail "+side,[bx+side*1.011,.365,-2.633],[.042,.140,2.56],wood,"wood",.011);
      box("Oat mattress side piping "+side,[bx+side*.982,.605,-2.598],[.022,.020,2.408],cream,"fabric",.005);
    }
    box("Oat mattress foot piping",[bx,.604,-1.347],[1.932,.018,.025],cream,"fabric",.004);
    box("Cream duvet cross seam",[bx,.735,-1.997],[1.794,.019,.025],[.69,.58,.45],"fabric",.006);
    for(const t of [0,1,2]){
      box("Sienna throw fold rib "+t,[bx,.785,-1.812+t*.121],[1.80,.014,.049],
        t===1?[.54,.31,.20]:[.58,.35,.23],"fabric",.006);
    }
    return {...doc,objects,furnitureDetail:version};
  }
  const api=Object.freeze({refineLoft});
  root.motionCastV2Furniture=api;
  if(typeof module==="object"&&module.exports)module.exports=api;
})(typeof window==="object"?window:globalThis);
