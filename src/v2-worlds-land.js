/* MotionCast V2: native procedural jungle, coastal and neon street sets. */
(function(root){
  "use strict";
  const worldParts=root.motionCastV2WorldParts ||= {};
  const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
  const palette={teal:[.12,.71,.64],mint:[.36,.90,.68],amber:[.95,.59,.20],orange:[1,.46,.17],
    rose:[.95,.26,.55],pink:[.97,.33,.64],magenta:[.94,.20,.66],cyan:[.18,.81,.94],violet:[.58,.37,.95],
    purple:[.61,.39,.88],blue:[.21,.52,.93],green:[.30,.71,.36],red:[.94,.28,.34],yellow:[.96,.80,.29]};
  function accent(raw, fallback){
    if(Array.isArray(raw)&&raw.length===3&&raw.every(Number.isFinite))return raw.map(n=>clamp(n,0,1));
    const str=String(raw??"").trim().toLowerCase();
    if(palette[str])return palette[str];
    if(/^#[0-9a-f]{6}$/.test(str))return [1,3,5].map(i=>parseInt(str.slice(i,i+2),16)/255);
    return palette[fallback];
  }
  function kit(plan,key,defaultCount,maximum,defaultAccent){
    const opts=plan?.worldOptions||{}, scale=clamp(Number(opts.scale)||1,.75,1.50);
    const count=Number.isFinite(Number(opts.count))&&opts.count!=null?clamp(Math.round(+opts.count),1,maximum):defaultCount;
    const lamp=accent(opts.accent,defaultAccent), objects=[];
    let state=2166136261;
    for(const chr of key+":"+String(opts.seed??plan?.title??"default").slice(0,200))
      state=Math.imul(state^chr.codePointAt(0),16777619);
    const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
    const add=(o)=>{if(objects.length<195)objects.push(o);};
    const plane=(name,center,size,color,yaw=0)=>add({type:"plane",name,center,size,color,yaw});
    const box=(name,center,size,color,yaw=0)=>add({type:"box",name,center,size,color,yaw});
    const cyl=(name,center,radius,height,color,segments=8)=>add({type:"cylinder",name,center,radius,height,color,segments});
    const crag=(name,center,size,color,yaw=0)=>add({type:"crag",name,center,size,color,yaw,seed:Math.round(rand()*90)});
    return {objects,scale,count,lamp,rand,plane,box,cyl,crag};
  }
  const blend=(a,b,t)=>a.map((n,i)=>n+(b[i]-n)*t);
  worldParts.jungle=function(plan){
    const {objects,scale:s,count,lamp,rand,plane,box,cyl,crag}=kit(plan,"jungle",13,23,"mint");
    const moss=[.22,.38,.19], stone=[.31,.36,.29], dark=[.18,.24,.17], bark=[.20,.15,.11],
      leaf=[.16,.37,.24], far=[.14,.27,.22];
    plane("Moss floor",[0,-.045,-7],[45,52],[.22,.31,.18]);
    plane("Dry actor clearing",[0,-.03,.8],[6.4,9.3],[.30,.28,.20]);
    for(let i=0;i<11;i++){
      const z=-1.7-i*.53*s;
      box("Ancient stepped path "+(i+1),[(rand()-.5)*.11,-.04,z],[3.09,.085,.50*s],blend(stone,moss,rand()*.72),(rand()-.5)*4);
    }
    const z=-8.6*s-1;
    for(let i=0;i<5;i++)box("Terrace stone course "+(i+1),[0,.28+i*.40,z-i*.27*s],[(8.9-i*.92)*s,.54,(3.0-i*.32)*s],blend(stone,moss,rand()*.6));
    for(const side of [-1,1]){
      const x=side*2.15*s;
      box("Weathered gate foundation",[x,.49,z+.73*s],[1.10*s,.98,1.23*s],dark);
      box("Gate upright",[x,2.04,z+.18*s],[1.05*s,2.63,1.32*s],stone);
      box("Gate cap",[x,3.38,z+.12*s],[1.31*s,.37,1.55*s],dark);
      box("Weather-worn colored carving",[x,2.38,z+.85*s],[.42,.93,.06],blend(lamp,moss,.54));
      for(let i=0;i<4;i++){
        const offset=(rand()-.5)*.82;
        box("Trailing vine from lintel",[x+offset,2.83-rand()*.35,z+.89*s],[.052,.65+rand()*.94,.061],moss);
      }
      for(let i=0;i<3;i++){
        const ledge=side*(2.72+i*.63)*s;
        crag("Collapsed terrace rubble",[ledge,-.02,z+1.7+i*.24],[1.12,.72+rand()*.48,.75],blend(stone,moss,rand()),side*(10+i*18));
      }
    }
    box("Stone lintel",[0,3.65,z+.03*s],[5.92*s,.43,1.47*s],stone);
    box("Moss-covered crown",[0,3.92,z-.08*s],[5.15*s,.28,1.23*s],moss);
    for(let i=0;i<count;i++){
      const side=i%2===0?-1:1, rank=(i>>1), x=side*(4.4+rand()*2.6+rank*.085)*s,z=-2.6-rank*1.17*s+(rand()-.5)*1.2;
      const height=(3.0+rand()*3.5)*s, hue=blend(leaf,far,rand());
      cyl("Forest trunk "+(i+1),[x,height*.5-.05,z],.14+rand()*.18,height,bark,7);
      crag("Canopy crown "+(i+1),[x,height*.68,z],[2.8+rand()*1.3,2.1+rand()*1.8,2.5+rand()*1.3],hue,rand()*90);
      for(const side2 of [-1,1]){
        const x2=x+side2*(.48+rand()*.48);
        crag("Fern understory",[x2,-.045,z+.38+rand()*.34],[.86+rand()*.6,.78+rand()*.5,.71],blend(hue,lamp,.10),side2*(25+rand()*120));
      }
    }
    return {title:"Overgrown Jungle Temple",objects,lighting:{sun_direction:[-.45,.71,.36],sun_color:[1,.94,.78],ambient_color:[.77,.91,.83],ambient:.64,key:.69,double_sided:true,sky_top:[.17,.34,.30],sky_bottom:[.44,.56,.38],fog_color:[.25,.38,.28],fog_near:7,fog_far:34,fog_strength:.67}};
  };
  worldParts.coast=function(plan){
    const {objects,scale:s,count,lamp,rand,plane,box,cyl,crag}=kit(plan,"coast",5,12,"amber");
    const deck=[.35,.27,.19], end=[.28,.23,.18], pale=[.74,.70,.57], ocean=[.17,.35,.41];
    plane("Coastal bay water",[0,-.34,-13],[92,72],ocean);
    box("Wide wooden harbor pier",[0,-.17,2.2],[7.35,.31,15.5],deck);
    for(let i=0;i<27;i++){
      const z=-5.34+i*.568;
      box("Weathered pier planking "+(i+1),[0,-.024,z],[7.17,.042,.536],blend(deck,[.49,.39,.29],rand()));
    }
    for(const side of [-1,1]){
      for(let k=0;k<5;k++){
        const z=-4.42+k*1.62;
        cyl("Timber piling",[side*3.46,.12,z],.144,1.02,end,9);
        cyl("Pilings metal cap",[side*3.46,.653,z],.160,.062,[.24,.26,.24],9);
      }
      box("Dock lamp post",[side*4.3,1.57,-4.34],[.105,3.4,.12],end);
      box("Amber harbor lamp",[side*4.3,3.16,-4.32],[.29,.30,.31],lamp);
      box("Harbor lamp roof",[side*4.3,3.34,-4.32],[.41,.079,.40],end);
    }
    for(let i=0;i<count;i++){
      const side=i%2===0?-1:1, n=i>>1, x=side*(5.45+n*.61+rand()*.57)*s,z=-6.6-n*1.78*s+rand()*.37;
      const yaw=(rand()-.5)*31, stripe=blend(lamp,pale,.43+rand()*.2), hull=blend([.30,.36,.39],[.54,.57,.53],rand());
      box("Mooring float "+(i+1),[x,-.27,z],[1.58,.15,3.01],end,yaw);
      box("Boat hull "+(i+1),[x,-.14,z],[1.18,.34,2.19],hull,yaw);
      box("Painted gunwale "+(i+1),[x,.036,z],[1.24,.07,2.25],stripe,yaw);
      box("Boat wheelhouse "+(i+1),[x,.24,z+.35],[.62,.39,.60],pale,yaw);
      cyl("Mast "+(i+1),[x,1.08,z-.15],.038,2.32,end,6);
      box("Stowed lateen panel "+(i+1),[x,.98,z-.17],[.08,1.22,.58],blend(pale,[.50,.56,.56],rand()),yaw);
    }
    for(let i=0;i<11;i++){
      const x=(i-5)*3.1*s,z=-18.5*s-(i%3)*1.05;
      crag("Rocky coastal ridge "+(i+1),[x,-.49,z],[5.6,1.3+rand()*2.85,3.1],[.23,.34,.34],rand()*180);
      if(i%2===0){
        box("Harbor storehouse",[x+.4,.48,z+.85],[1.64,1.78,1.62],blend(pale,[.51,.53,.51],rand()),4);
        box("Weathered storehouse roof",[x+.4,1.43,z+.85],[1.85,.18,1.83],end,4);
        box("Lit waterfront window",[x+.4,.83,z+1.73],[.43,.37,.038],lamp,4);
      }
    }
    cyl("End-of-breakwater lighthouse",[6.2*s,1.48,-19.9*s],.51,3.89,pale,10);
    cyl("Lighthouse red band",[6.2*s,1.68,-19.9*s],.54,.51,[.67,.22,.19],10);
    cyl("Lighthouse lamp",[6.2*s,3.69,-19.9*s],.40,.56,lamp,10);
    cyl("Lighthouse cap",[6.2*s,4.02,-19.9*s],.55,.14,end,10);
    return {title:"Coastal Harbor at Blue Hour",objects,lighting:{sun_direction:[.48,.59,.36],sun_color:[1,.87,.72],ambient_color:[.70,.84,1],ambient:.66,key:.64,double_sided:true,sky_top:[.15,.25,.44],sky_bottom:[.60,.55,.50],fog_color:[.36,.45,.55],fog_near:9,fog_far:42,fog_strength:.59}};
  };
  worldParts.neon=function(plan){
    const {objects,scale:s,count,lamp,rand,plane,box,cyl}=kit(plan,"neon",9,14,"magenta");
    const road=[.10,.11,.15], stone=[.21,.23,.28], tower=[.14,.16,.22], haze=[.13,.17,.28], glass=[.25,.37,.47];
    plane("Dark rain-slick asphalt",[0,-.028,-8],[40,52],road);
    for(const side of [-1,1]){
      box("Raised concrete sidewalk",[side*4.54,-.003,-10],[1.84,.32,42],[.21,.22,.27]);
      box("Painted curbstone",[side*3.62,.075,-10],[.15,.18,42],[.31,.31,.37]);
      for(let i=0;i<4;i++){
        const z=-2.2-i*4.7*s;
        box("Nightway lamp mast",[side*4.27,1.47,z],[.075,2.85,.077],tower);
        box("Street lamp cantilever",[side*4.09,2.89,z],[.42,.083,.12],tower);
        box("Rain-lit street practical",[side*3.92,2.84,z],[.32,.039,.16],blend(lamp,[.76,.94,1],.80));
        const offset=(rand()-.5)*.40;
        plane("Wet curb highlight",[side*(3.02+offset),-.011,z+.14],[.53+rand()*.72,.92+rand()*.62],blend(road,lamp,.26),offset*8);
      }
    }
    for(let i=0;i<17;i++){
      const z=1.32-i*1.33;
      plane("Dashed traffic lane mark",[0,-.018,z],[.068,.62],[.45,.44,.39]);
    }
    for(let i=0;i<count;i++){
      const side=i%2===0?-1:1, row=i>>1,z=-2.1-row*3.06*s+(rand()-.5)*.23;
      const x=side*(6.20+(rand()-.5)*.42)*s+side*.52;
      const h=(4.32+rand()*5.24)*s, w=2.62+rand()*.47;
      const lit=i%3===0?lamp:blend([.16,.59,.79],lamp,.25+rand()*.48);
      box("Concrete retail tower "+(i+1),[x,h/2-.03,z],[2.86,h,w],blend(tower,stone,rand()*.6));
      const face=x-side*1.462;
      box("Street-level glass storefront",[face,1.14,z],[.045,2.05,2.43],blend(glass,tower,rand()*.42));
      box("Recessed shop lintel",[face-side*.075,2.27,z],[.24,.17,2.51],stone);
      box("Backlit shop panel "+(i+1),[face-side*.16,2.26,z],[.057,.28,1.88],lit);
      box("Side strip light",[face-side*.047,3.08,z+w*.40],[.047,1.25,.11],blend(lit,[1,1,1],.19));
      for(let j=0;j<3;j++){
        box("Upper-window band",[face,3.38+j*.58,z],[.049,.16,2.05],blend(glass,lit,(rand()*.52)+.15));
      }
      plane("Broken color on wet pavement",[side*(2.33+rand()*.30),-.012,z+.27],[.86,.31+rand()*.64],blend(road,lit,.25),(rand()-.5)*15);
    }
    for(let i=0;i<7;i++){
      const h=6+rand()*11;
      box("Far skyline silhouette",[(i-3)*3.24,h*.5,-31.0-(i%2)*1.20],[2.85,h,2.05],blend(haze,tower,rand()*.65));
    }
    return {title:"Neon Rain Street",objects,lighting:{sun_direction:[-.27,.58,.54],sun_color:[.82,.91,1],ambient_color:[.79,.80,1],ambient:.70,key:.64,double_sided:true,sky_top:[.068,.085,.16],sky_bottom:[.20,.19,.28],fog_color:[.17,.18,.33],fog_near:8,fog_far:40,fog_strength:.63}};
  };
})(typeof window==="object"?window:globalThis);
