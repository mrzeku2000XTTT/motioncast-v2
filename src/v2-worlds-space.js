/* Procedural Mars and alpine sets for V2's local renderer. */
(function(root) {
  "use strict";
  const defaults={
    mars:{red:[.50,.246,.143], ground:[.35,.18,.113], dune:[.55,.28,.17], contrast:[.63,.34,.19],
      dark:[.082,.096,.12], wall:[.26,.28,.30], metal:[.47,.50,.52], ivory:[.79,.77,.72], orange:[.97,.56,.28], cool:[.27,.75,.82]},
    snow:{white:[.74,.81,.86], bright:[.88,.90,.92], haze:[.62,.70,.78], shadow:[.45,.56,.68],
      stone:[.29,.36,.44], bark:[.28,.22,.20], cabin:[.39,.27,.20], steel:[.24,.34,.40],
      window:[.19,.31,.41], warm:[.91,.61,.26], pins:[.72,.31,.19]}
  };
  function data(plan,key) {
    const o=plan?.worldOptions||{};
    const scale=Math.max(.72,Math.min(1.48,Number(o.scale)||1));
    const count=Math.max(1,Math.min(key==="mars"?4:5,Math.round(Number(o.count)||(key==="mars"?1:2))));
    const rgb=Array.isArray(o.accent)&&o.accent.length===3&&o.accent.every(n=>Number.isFinite(n)&&n>=0&&n<=1);
    const accents={"teal":[.24,.71,.72],"blue":[.24,.51,.92],"purple":[.63,.36,.85],
      "amber":[.99,.63,.29],"red":[.83,.23,.20],"green":[.34,.73,.42],"white":[.82,.90,.95]};
    const accent=rgb?o.accent.slice():accents[String(o.accent||"").toLowerCase()];
    let state=2166136261;
    for(const ch of key+":"+String(o.seed??o.mode??"default")) state=Math.imul(state^ch.charCodeAt(0),16777619)>>>0;
    const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
    const objects=[];
    return {
      scale,count,accent,rand,objects,mode:String(o.mode||"").toLowerCase(),
      box:(name,center,size,color,yaw=0)=>objects.push({type:"box",name,center,size,color,yaw}),
      plane:(name,center,size,color,yaw=0)=>objects.push({type:"plane",name,center,size,color,yaw}),
      cyl:(name,center,radius,height,color,segments=18)=>objects.push({type:"cylinder",name,center,radius,height,color,segments}),
      ring:(name,center,radius,inner,color,yaw=0,segments=24)=>objects.push({type:"ring",name,center,radius,inner,color,yaw,segments}),
      rock:(name,center,size,color,yaw=0)=>objects.push({type:"crag",name,center,size,color,yaw,seed:rand()*18})
    };
  }
  function moonSet(plan={}) {
    const p=defaults.mars,d=data(plan,"mars");
    const {scale,count,accent,rand,objects,box,plane,cyl,ring,rock}=d;
    const cockpit=/cockpit|bridge|command/.test(d.mode),outside=/outdoor|exterior|landing|surface/.test(d.mode);
    const indicator=accent||p.cool;
    plane("Martian red regolith",[0,-.071,-9],[65,81],p.ground);
    for(let i=0;i<9;i++) {
      const x=(i-4)*7.2+(rand()-.5)*5,z=-25-rand()*13;
      rock("Distant Martian mesa "+(i+1),[x,-2.1,z],[8+rand()*9,4+rand()*7,6+rand()*9],i%2?p.red:p.dune,rand()*60);
    }
    for(let i=0;i<11;i++) {
      const side=i%2?-1:1, x=side*(5.1+rand()*9),z=-7-rand()*13;
      rock("Basalt outcrop "+(i+1),[x,-.08,z],[.83+rand()*2.8,.55+rand()*1.65,.8+rand()*2.7],i%2?p.contrast:p.red,rand()*180);
    }
    function craft(x,z,s,label) {
      const P=(u,v,w)=>[x+s*u,.01+s*v,z+s*w], S=(u,v,w)=>[s*u,s*v,s*w];
      const cb=(k,u,v,w,a,b,c,col,yaw=0)=>box(label+" "+k,P(u,v,w),S(a,b,c),col,yaw);
      cb("armored fuselage",0,1.0,0,1.47,.91,3.21,p.ivory);
      cb("pressurized spine",0,1.52,-.37,1.06,.46,1.62,p.metal);
      cb("heavily tinted canopy",0,1.36,1.02,1.11,.41,.96,[.12,.25,.32]);
      cb("forward body wedge",0,.87,1.54,1.09,.61,1.06,p.ivory);
      cb("snub nose tip",0,.82,2.08,.59,.43,.53,p.metal);
      cb("nose light",0,.89,2.362,.31,.093,.035,indicator);
      cb("raised hull stripe",0,1.21,1.89,.46,.031,.47,p.orange);
      cb("vertical stabilizer",0,1.74,-1.34,.16,1.31,.73,p.ivory);
      for(const side of [-1,1]) {
        cb("swept wing",side*1.19,.86,-.26,1.61,.18,1.33,p.ivory,side*18);
        cb("wing endplate",side*1.93,.98,-.44,.118,.42,.73,p.metal,side*14);
        cb("thruster nacelle",side*1.03,.72,-.92,.56,.56,1.49,p.metal);
        cb("thruster outlet",side*1.03,.72,-1.68,.36,.35,.085,p.dark);
        cb("navigation light",side*1.94,1.12,-.08,.09,.09,.15,side===1?indicator:p.orange);
        cb("landing leg",side*.55,.30,.44,.15,.55,.19,p.metal);
        cb("landing foot",side*.55,.069,.44,.36,.13,.46,p.dark);
      }
    }
    if(cockpit) {
      plane("Cockpit interior deck",[0,-.024,.50],[13,13],p.dark);
      box("Far cockpit window sill",[0,1.15,-3.40],[9.85,.21,.39],p.metal);
      box("Cockpit storm shutter housing",[0,3.44,-3.40],[9.79,.35,.47],p.dark);
      for(const x of [-4.70,-2.28,2.28,4.70]){
        box("Pressure-window structural mullion",[x,2.28,-3.43],[.16,2.51,.29],p.wall);
        box("Window frame luminous seam",[x+.082,2.27,-3.235],[.018,2.31,.037],indicator);
      }
      for(const side of [-1,1]) {
        box("Cockpit side console",[side*3.39,.78,-.82],[1.74,1.17,2.70],p.wall,side*12);
        box("Recessed bridge control shelf",[side*3.39,1.38,-.91],[1.82,.09,2.67],p.dark,side*12);
        for(let j=0;j<5;j++)
          box("Bridge instrument status bar",[side*(3.28+.13*j),1.44,-.72-j*.16],[.082,.03,.28],j%2?indicator:p.orange,side*12);
        box("Bridge seat",[side*3.11,.40,.72],[.70,.38,.62],p.dark);
        box("Bridge seat back",[side*3.11,.79,1.03],[.67,.78,.12],p.wall);
      }
    } else if(!outside) {
      plane("Metal hangar deck",[0,-.022,1.24],[13.35,13.8],p.dark);
      box("Pitted hangar threshold",[0,.075,-5.35],[11.7,.18,.42],p.metal);
      box("Airlock loading crossbeam",[0,4.08,-5.39],[11.3,.54,.55],p.wall);
      box("Threshold practical light",[0,3.802,-5.21],[10.7,.058,.14],indicator);
      for(const side of [-1,1]) {
        box("Reinforced hangar opening pier",[side*5.11,2.01,-5.39],[.58,4.12,.60],p.wall);
        box("Hangar exterior side return",[side*6.10,2.01,-4.66],[1.43,4.12,.76],p.metal,side*54);
        box("Service console exterior",[side*4.39,.85,-3.54],[.76,1.54,.48],p.dark);
        box("Service console display",[side*4.39,1.31,-3.285],[.61,.43,.06],indicator);
        box("Hangar utility trunk",[side*4.19,.30,.35],[1.06,.61,.81],p.wall);
        box("Utility trunk lid",[side*4.19,.64,.35],[1.13,.08,.88],p.metal);
        box("Utility trunk paint stripe",[side*4.19,.46,.771],[.64,.07,.022],p.orange);
        for(let i=0;i<6;i++)
          box("Recessed deck guide light",[side*2.58,.004,-4.50+i*1.13],[.046,.016,.20],indicator);
      }
    } else {
      plane("Hardened Martian landing plaza",[0,-.035,-3.9],[14.0,16.3],p.red);
      for(const side of [-1,1])for(let i=0;i<6;i++){
        box("Landing approach light pedestal",[side*3.64,.065,2-i*1.63],[.30,.18,.25],p.wall);
        box("Landing approach practical",[side*3.64,.17,2-i*1.63],[.23,.05,.16],indicator);
      }
    }
    const padZ=outside?-6.9:cockpit?-11.8:-8.25;
    cyl("Landing platform",[0,-.075,padZ],3.12,.13,p.wall,40);
    craft(0,padZ+.06,.90*scale,"Primary Martian spacecraft");
    for(let i=1;i<count;i++) {
      const x=(i%2?-1:1)*(4.49+(i-1)*.42),z=padZ-2.87-(i-1)*1.9;
      craft(x,z,.52*scale,"Auxiliary spacecraft "+i);
    }
    return {
      title:cockpit?"Martian Spaceship Cockpit":outside?"Martian Spaceport Landing Zone":"Martian Spaceship Hangar",
      objects,lighting:{
        sun_direction:[-.33,.74,.59],sun_color:cockpit?[.93,.96,1]:[1,.87,.73],
        ambient_color:cockpit?[.77,.87,1]:[.94,.82,.75],ambient:.66,key:.61,double_sided:true,
        sky_top:[.41,.27,.22],sky_bottom:[.74,.46,.28],fog_color:[.62,.40,.30],fog_near:13,fog_far:44,fog_strength:.62
      },
      environment:{look:"Original local 3D staging: red regolith, distant mesas and modeled spacecraft.",collision:"Prepared stage only; no physicized landing or walkable spacecraft."}
    };
  }

  function alpineSet(plan={}) {
    const p=defaults.snow,d=data(plan,"snow");
    const {scale,count,accent,rand,objects,box,plane,cyl,rock}=d;
    const group=accent||p.warm, atNight=/night|blizzard|storm/.test(d.mode);
    plane("Alpine snowfield",[0,-.055,-4],[68,73],p.white);
    plane("Compacted snow arrival",[0,-.027,-1.04],[4.58,11.0],p.shadow);
    plane("Pale boot-packed path",[0,-.022,-1.03],[3.93,11.0],[.59,.69,.76]);
    for(let i=0;i<13;i++) {
      const x=(i-6)*5.98+(rand()-.5)*2,z=-23-rand()*12,h=4.4+rand()*9;
      rock("Distant alpine stone ridge "+(i+1),[x,-2.0,z],[7.6+rand()*5,h,9],p.stone,-24+i*7);
      rock("Distant snowcap "+(i+1),[x+.7,-2+h*.57,z-.5],[4.2,3.1+rand()*3,5.9],p.white,15+i*9);
    }
    for(let i=0;i<16;i++) {
      const x=(i%2?-1:1)*(3.18+rand()*8.4), z=2.1-rand()*17;
      rock("Raised wind-scoured snowdrift "+(i+1),[x,-.057,z],[3.2+rand()*3,.30+rand()*.70,2+rand()*4],i%2?p.bright:p.white,rand()*160);
    }
    for(let j=0;j<10;j++) {
      const side=j%2?-1:1,x=side*(2.34+(j%3)*.19),z=2.98-Math.floor(j/2)*1.76;
      box("Driveway snow marker",[x,.37,z],[.075,.78,.075],p.steel);
      box("Snow marker reflective cap",[x,.78,z],[.13,.136,.13],group);
    }
    function cabin(x,z,s,label) {
      const P=(u,v,w)=>[x+s*u,.01+s*v,z+s*w], S=(u,v,w)=>[s*u,s*v,s*w];
      const cb=(k,u,v,w,a,b,c,col,yaw=0)=>box(label+" "+k,P(u,v,w),S(a,b,c),col,yaw);
      cb("raised base",0,.14,0,3.17,.27,2.4,p.stone);
      cb("timber shell",0,1.05,0,2.92,1.98,2.24,p.cabin);
      cb("roof eave",0,2.03,0,3.31,.19,2.64,p.steel);
      cb("upper roof deck",0,2.16,0,3.15,.17,2.49,p.white);
      cb("heavy crown snow",0,2.29,0,2.86,.14,2.38,p.bright);
      cb("warm entrance recess",0,.98,1.139,.55,1.39,.049,p.bark);
      cb("entry sill",0,.21,1.29,.91,.15,.44,p.stone);
      cb("entry practical",0,1.74,1.175,.21,.135,.083,group);
      cb("chimney",.84,2.57,-.51,.21,.63,.25,p.stone);
      cb("chimney cap",.84,2.92,-.51,.31,.105,.35,p.white);
      for(const side of [-1,1]) {
        cb("window bezel",side*.99,1.17,1.145,.65,.56,.058,p.bark);
        cb("illuminated interior window",side*.99,1.17,1.186,.53,.43,.031,group);
        cb("window mullion",side*.99,1.17,1.213,.046,.43,.028,p.bark);
      }
    }
    for(let i=0;i<count;i++) {
      const x=i===0?-3.92:i===1?4.31:(i%2?-1:1)*(4.65+(i-1)*.55);
      const z=i<2?-5.31-i*1.28:-7.7-(i-1)*2.13;
      cabin(x,z,(i<2?1:.78)*scale,"Alpine outpost cabin "+(i+1));
    }
    for(const side of [-1,1]) {
      cyl("Snow-packed mast base",[side*3.27,.14,-2.27],.30,.30,p.shadow,12);
      box("Rescue signal mast",[side*3.27,1.09,-2.27],[.073,2.16,.073],p.steel);
      box("Rescue signal mast warm practical",[side*3.27,2.19,-2.27],[.195,.17,.195],group);
    }
    return {title:"Snowbound Alpine Outpost",objects,lighting:{
      sun_direction:[-.30,.86,.42],sun_color:[.98,.97,.94],ambient_color:[.85,.92,1],
      ambient:atNight?.49:.72,key:atNight?.29:.41,double_sided:true,
      sky_top:atNight?[.20,.26,.34]:[.49,.60,.71],sky_bottom:atNight?[.39,.46,.54]:[.74,.80,.85],
      fog_color:atNight?[.49,.56,.65]:[.70,.77,.83],fog_near:atNight?7:14,fog_far:atNight?21:41,fog_strength:atNight?.93:.66
    },environment:{look:"Original local alpine set: layered ridge silhouettes, snow drifts, heated cabins and beacon posts."}};
  }
  const api=root.motionCastV2WorldParts??={};
  api.mars=moonSet;
  api.snow=alpineSet;
  if(typeof module==="object"&&module.exports)module.exports={mars:moonSet,snow:alpineSet};
})(typeof window==="object"?window:globalThis);
