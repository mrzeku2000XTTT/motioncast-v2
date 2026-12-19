/* Persistent geometric television studio, independent of the V1 and V2 editors. */
(function(root) {
  "use strict";
  const palette={
    blue:[.15,.29,.51], shadow:[.057,.10,.19], navy:[.08,.14,.29], violet:[.29,.22,.49],
    cobalt:[.26,.42,.68], ice:[.62,.85,.94], screen:[.10,.29,.43], grid:[.19,.47,.58],
    warm:[.94,.59,.22], red:[.91,.29,.27], ivory:[.84,.87,.82], mint:[.35,.85,.69],
    floor:[.21,.22,.31], dark:[.096,.117,.17], grey:[.33,.36,.42], metal:[.48,.53,.60]
  };
  // Raised block lettering: fewer primitives than individual pixels, no font/network dependency.
  const glyph={
    K:["101","101","110","101","101"], A:["010","101","111","101","101"],
    S:["111","100","111","001","111"], "1":["010","110","010","010","111"],
    "0":["111","101","101","101","111"], W:["10001","10001","10101","10101","01010"],
    E:["111","100","110","100","111"], T:["111","010","010","010","010"],
    H:["101","101","111","101","101"], R:["110","101","110","101","101"]
  };
  function words(label, x, y, z, size, depth=.023) {
    const run=Array.from(label,letter=>letter===" "?["00","00","00","00","00"]:glyph[letter]);
    const width=run.reduce((n,g)=>n+g[0].length+1,0)-1;
    let pos=0;
    const result=[];
    for(const g of run) {
      const grid=g.map(row=>Array.from(row,Number));
      for(let j=0;j<5;j++)for(let i=0;i<g[0].length;i++) {
        if(!grid[j][i]) continue;
        let w=1,h=1;
        while(grid[j][i+w]) w++;
        while(j+h<5 && grid[j+h].slice(i,i+w).length===w && grid[j+h].slice(i,i+w).every(Boolean)) h++;
        // Favor long vertical strokes for narrow runs.
        let v=1;
        while(j+v<5 && grid[j+v][i]) v++;
        if(v>w*h){w=1;h=v;}
        for(let dy=0;dy<h;dy++)for(let dx=0;dx<w;dx++)grid[j+dy][i+dx]=0;
        result.push({type:"box",name:label+" lettering",center:[x+(pos+i+(w-width)/2)*size,y+(2.5-j-h*.5)*size,z],size:[w*size,h*size,depth],color:[.92,.95,.91]});
      }
      pos+=g[0].length+1;
    }
    return result;
  }
  const boxObject=(name,center,size,color,yaw=0)=>({type:"box",name,center,size,color,yaw});
  function worldFor(plan={}) {
    const objects=[];
    const rgb=v=>Array.isArray(v)&&v.length===3&&v.every(x=>Number.isFinite(x)&&x>=0&&x<=1);
    const p={...palette};
    if(rgb(plan.palette?.accent)) {
      const [r,g,b]=plan.palette.accent;
      p.mint=[r,g,b];
      p.grid=[r*.42+.12,g*.42+.16,b*.42+.24];
      p.violet=[r*.49+.09,g*.49+.09,b*.49+.16];
    }
    if(rgb(plan.palette?.secondary)) p.warm=[...plan.palette.secondary];
    const box=(name,center,size,color,yaw=0)=>objects.push({type:"box",name,center,size,color,yaw});
    const plane=(name,center,size,color)=>objects.push({type:"plane",name,center,size,color});
    const cyl=(name,center,radius,height,color,segments=28)=>objects.push({type:"cylinder",name,center,radius,height,color,segments});
    const ring=(name,center,radius,inner,color,segments=24)=>objects.push({type:"ring",name,center,radius,inner,color,segments});
    const ids=new Set((Array.isArray(plan.props)?plan.props:[]).map(o=>typeof o==="string"?o:o?.id));
    const optional=(...names)=>names.some(id=>ids.has(id));
    plane("Television studio deck",[0,-.044,-.15],[20,24],p.floor);
    cyl("Circular studio stage",[0,-.046,0],3.92,.08,p.navy,48);
    cyl("Stage trim",[0,-.07,0],4.0,.036,p.cobalt,48);
    for(const [i,x] of [-2.66,-1.33,0,1.33,2.66].entries())
      box("Inlaid floor lane "+(i+1),[x,.002,1.20],[.024,.009,3.54],p.blue);
    for(let i=0;i<7;i++) {
      const x=(i-3)*1.39;
      box("Blue acoustic wall bay "+(i+1),[x,2.19,-4.03],[1.35,4.39,.24],i%2===0?p.blue:p.violet);
      box("Backwall separator "+(i+1),[x-.69,2.18,-3.87],[.075,4.37,.16],p.shadow);
      box("Louver panel "+(i+1),[x,.53,-3.84],[1.19,.76,.17],p.navy);
    }
    box("Upper studio lintel",[0,3.90,-3.67],[9.6,.14,.49],p.shadow);
    box("Neon cyan practical horizon",[0,3.80,-3.43],[9.2,.037,.1],p.ice);
    box("Warm floor backlight",[0,.17,-3.55],[9.08,.036,.10],p.warm);
    for(const s of [-1,1]) {
      box("Scenic angled side return",[s*5.50,2.15,-1.84],[2.72,4.30,.27],p.violet,s*69);
      box("Side return footrail",[s*5.38,.19,-1.85],[2.80,.13,.15],p.dark,s*69);
      box("Side practical fixture",[s*5.1,2.32,-2.27],[.13,2.07,.11],p.shadow);
      box("Side practical lens",[s*5.08,2.32,-2.20],[.07,1.91,.05],p.warm);
      box("Ceiling lighting grid bar",[s*2.27,4.27,-.83],[.14,.14,5.61],p.grey);
      for(const z of [-2.04,.3]) {
        box("Barn-door spotlight housing",[s*2.27,4.05,z],[.52,.29,.50],p.dark);
        box("Spotlight diffusion panel",[s*2.27,3.887,z],[.32,.035,.31],p.ivory);
      }
    }

    // The scenery has actual depth; screen graphic marks are modeled objects, not quotes or feed data.
    const mx=1.90,my=2.02,mz=-3.16;
    box("Map console depth enclosure",[mx,my,mz],[4.13,2.17,.47],p.shadow);
    box("Angled-edge map bezel",[mx,my,mz+.24],[4.03,2.05,.095],p.metal);
    box("Deep-blue weather board",[mx,my,mz+.296],[3.88,1.92,.045],p.screen);
    box("Cyan upper weather-board rule",[mx,2.87,mz+.327],[3.66,.036,.016],p.ice);
    box("Muted lower weather-board rule",[mx,1.16,mz+.329],[3.66,.036,.016],p.grid);
    for(let i=0;i<5;i++)
      box("Weather-board longitude guide "+i,[mx-1.62+.81*i,2.01,mz+.323],[.015,1.55,.009],p.grid);
    for(let i=0;i<3;i++)
      box("Weather-board latitude guide "+i,[mx,1.46+.57*i,mz+.325],[3.62,.015,.009],p.grid);
    const iconZ=mz+.366;
    ring("Sunny outlook pictogram",[.64,2.30,iconZ],.17,.12,p.warm,20);
    for(const [x,y,w,h] of [[.64,2.55,.026,.12],[.64,2.05,.026,.12],[.38,2.30,.12,.026],[.91,2.30,.12,.026]])
      box("Sun ray",[x,y,iconZ],[w,h,.023],p.warm);
    for(const [x,y,w,h] of [[1.73,2.34,.23,.11],[1.96,2.23,.58,.11],[2.12,2.34,.17,.11],[1.92,2.46,.25,.12]])
      box("Cloud outlook pictogram",[x,y,iconZ],[w,h,.023],p.ice);
    for(const [x,y] of [[1.81,2.04],[1.99,1.99],[2.16,2.04]])
      box("Rain outlook pictogram",[x,y,iconZ],[.026,.12,.04],p.ice);
    // The animated market bars fit the same baseline; no market feed or numeric quote.
    if(!plan.channel10) for(const [i,height] of [.19,.35,.27,.49,.57].entries())
      box("Illustrative market bar "+(i+1),[2.53+i*.192,1.29+height*.5,iconZ],[.10,height,.035],i===4?p.warm:p.mint);
    box("Illustrative chart baseline",[2.92,1.29,iconZ],[.98,.026,.031],p.ice);
    ring("Anonymous token mark",[3.15,2.37,iconZ],.185,.142,p.warm);
    box("Token glyph center",[3.15,2.37,iconZ],[.037,.19,.035],p.warm);
    box("Token glyph dot",[3.15,2.49,iconZ],[.046,.045,.035],p.warm);
    if(optional("weather-map","radar","chart")) {
      for(const [i,r] of [.07,.14,.22].entries())
        ring("Weather radar range "+(i+1),[.70,1.59,iconZ],r,r-.018,p.mint);
      box("Radar crosshair vertical",[.70,1.59,iconZ],[.013,.46,.012],p.ice);
      box("Radar crosshair horizontal",[.70,1.59,iconZ],[.46,.013,.012],p.ice);
    }

    // The desk sits below both actors' arms and stays out of the weather-presenter lane on the right.
    box("Walnut-effect anchor-pod apron",[-1.13,.43,.70],[1.81,.81,.47],p.navy);
    box("Rounded-look anchor-pod desktop",[-1.13,.866,.66],[1.96,.085,.64],p.grey);
    box("Cyan anchor-pod front band",[-1.13,.70,.95],[1.83,.049,.03],p.ice);
    box("Recessed anchor-pod front panel",[-1.13,.41,.952],[1.68,.42,.037],p.blue);
    box("On-desk paper rundowns",[-.57,.915,.69],[.34,.012,.22],p.ivory,-7);
    box("Anchor microphone upright",[-1.44,.965,.72],[.034,.17,.032],p.dark);
    box("Anchor microphone capsule",[-1.44,1.048,.71],[.071,.064,.068],p.dark);
    if(optional("desk","anchor-desk","two-desks")) {
      box("Expanded producer pod",[2.61,.40,-.66],[1.02,.72,.53],p.shadow);
      box("Producer pod work surface",[2.61,.79,-.66],[1.12,.07,.63],p.grey);
      box("Producer pod practical",[2.61,.65,-.38],[1.04,.036,.02],p.warm);
    }

    function crt(x,y,z,title,index) {
      box(title+" deep receiver case",[x,y,z],[.64,.51,.37],p.dark);
      box(title+" beveled frame",[x,y,z+.192],[.57,.43,.065],p.grey);
      box(title+" glass display",[x-.048,y,z+.228],[.40,.31,.027],p.screen);
      box(title+" control bank",[x+.191,y,z+.231],[.056,.28,.033],p.navy);
      for(let i=0;i<3;i++)
        box(title+" scan guide "+(i+1),[x-.048,y-.09+i*.09,z+.249],[.32,.012,.01],index%2?p.mint:p.ice);
      box(title+" red power lamp",[x+.191,y-.092,z+.252],[.020,.019,.017],p.red);
    }
    if(!Array.isArray(plan.props) || optional("crt","monitor","monitors")) {
      box("Retro CRT bank chassis",[-3.32,1.67,-2.98],[2.12,2.50,.62],p.shadow);
      box("CRT bank anodised header",[-3.32,2.80,-2.62],[2.11,.119,.08],p.violet);
      for(let i=0;i<4;i++) crt(-3.72+(i%2)*.80,2.19-Math.floor(i/2)*.63,-2.65,"CRT "+(i+1),i);
      if(optional("crt","monitor","monitors")) crt(-.06,1.21,-1.87,"Auxiliary weather monitor",1);
    } else {
      box("Absorber panel",[-3.32,2.38,-3.38],[1.90,2.33,.21],p.shadow);
      for(let i=0;i<6;i++) box("Absorber grille "+i,[-4.05+i*.29,2.38,-3.24],[.062,2.19,.13],p.blue);
    }
    if(optional("lights","studio-lights","practicals")) {
      box("Cyan overhead softbox",[.66,3.66,1.52],[1.07,.13,.65],p.dark);
      box("Cyan softbox diffuser",[.66,3.582,1.52],[.92,.036,.52],p.ice);
    }

    function cameraRig(x,z,yaw,name) {
      const a=yaw*Math.PI/180;
      const unit=(dx,dz)=>[x+dx*Math.cos(a)+dz*Math.sin(a),z-dx*Math.sin(a)+dz*Math.cos(a)];
      const component=(label,dx,y,dz,size,color) => {
        const [px,pz]=unit(dx,dz);
        box(name+" "+label,[px,y,pz],size,color,yaw);
      };
      component("dolly platform",0,.12,0,[.60,.15,.61],p.shadow);
      component("pedestal column",0,.56,0,[.15,.77,.17],p.grey);
      component("mount",0,.99,0,[.24,.14,.21],p.dark);
      component("television camera body",0,1.19,0,[.43,.35,.63],p.shadow);
      component("lens housing",0,1.19,-.36,[.22,.22,.22],p.dark);
      component("front optics",0,1.19,-.482,[.17,.15,.044],p.blue);
      component("finder",.20,1.38,.08,[.24,.085,.31],p.dark);
      component("tally lamp",0,1.38,-.26,[.075,.05,.05],p.red);
    }
    cameraRig(-3.45,1.48,10,"Primary studio camera");
    if(optional("studio-camera","camera","teleprompter")) {
      cameraRig(3.57,1.64,-19,"Weather studio camera");
      if(optional("teleprompter"))
        box("Camera two teleprompter hood",[3.75,1.31,1.21],[.39,.24,.14],p.dark,-19);
    }
    if(plan.channel10) {
      const brand=words("CHANNEL 10",-.31,3.43,-3.426,.115);
      const sub=words("WEATHER",2.69,3.43,-3.426,.086);
      const sign=boxObject("CHANNEL 10 WEATHER sign backing",[.98,3.43,-3.492],[6.30,.71,.085],p.shadow);
      const budget=188-brand.length-sub.length-1;
      if(objects.length>budget) {
        const detail=/Inlaid floor lane|Louver panel|longitude guide|latitude guide|scan guide|Radial grille|Side return footrail|power lamp|Camera two teleprompter/;
        for(let i=objects.length-1;i>=0&&objects.length>budget;i--)if(detail.test(objects[i].name))objects.splice(i,1);
        // Allow a dense custom set without clipping lettering or breaching the draw limit.
        if(objects.length>budget) objects.splice(budget);
      }
      objects.push(sign,...brand,...sub);
    }
    return {
      title:plan.channel10?"CHANNEL 10 Weather Studio":"Retro Crypto Weather Studio",
      objects,
      lighting:{
        sun_direction:[-.34,.76,.51],sun_color:[1,.978,.942],ambient_color:[.91,.96,1],
        ambient:.61,key:.69,double_sided:true,
        sky_top:rgb(plan.palette?.accent)?p.violet.map(v=>v*.49):[.077,.09,.14],
        sky_bottom:[.19,.20,.28],fog_color:rgb(plan.palette?.accent)?p.violet.map(v=>v*.74+.055):[.16,.20,.32],
        fog_near:7.2,fog_far:18,fog_strength:.24
      },
      environment:{
        look:"A layered late-1980s television studio with geometric weather graphics and a real floor plan.",
        graphics:"Illustrative studio artwork only. No current cryptocurrency price or forecast data.",
      }
    };
  }
  function worldForField(plan={}) {
    const objects=[];
    const box=(name,center,size,color,yaw)=>objects.push(boxObject(name,center,size,color,yaw));
    const plane=(name,center,size,color)=>objects.push({type:"plane",name,center,size,color});
    const cyl=(name,center,radius,height,color,segments=16)=>objects.push({type:"cylinder",name,center,radius,height,color,segments});
    const asphalt=[.165,.186,.202], curb=[.47,.48,.457], paint=[.72,.69,.53],
      puddle=[.21,.257,.29], surround=[.24,.28,.285], wall=[.44,.46,.45], metal=[.34,.37,.39],
      glass=[.12,.19,.22], charcoal=[.081,.09,.102], chrome=[.67,.69,.68];
    plane("Rain-darkened asphalt",[0,-.038,-2],[40,36],asphalt);
    for(const [i,[x,z,w,d]] of [[-1.3,1.8,1.6,.43],[2.6,-1.85,2.08,.52],[-4.6,.5,2.13,.73],[.03,-3.67,1.4,.47],[3.7,2.32,1.08,.42],[-3.4,-4.9,.8,.54]].entries()) {
      box("Irregular shallow puddle "+i,[x,-.028,z],[w,.008,d],puddle,i*15-12);
      box("Shallow puddle spill "+i,[x-.31,-.027,z+.17],[w*.61,.009,d*.64],puddle,i*15+6);
      box("Wet asphalt highlight "+i,[x+.14,-.021,z+.05],[w*.54,.006,.025],[.35,.41,.42],i*15-5);
    }
    for(const [i,x] of [-6.3,-4.14,-1.98,.18,2.34,4.50,6.66].entries()){
      box("Worn parking lane "+i,[x,-.023,-3.40],[.066,.006,4.68],paint);
      box("Worn parking end "+i,[x+.77,-.023,-5.89],[1.50,.006,.060],paint);
    }
    for(const x of [-5.1,0,5.1]) {
      box("Concrete storefront curb",[x,.055,-7.40],[5.06,.16,.32],curb);
      box("Storefront sidewalk slab",[x,.051,-8.07],[5.06,.14,1.25],surround);
      box("Suburban commercial block",[x,1.73,-9.83],[5.10,3.45,3.04],wall);
      box("Storefront canopy",[x,2.44,-8.14],[4.94,.16,.58],x===0?[.36,.42,.45]:[.39,.394,.38]);
      box("Shop placard blank",[x,2.83,-8.27],[2.79,.32,.074],x===0?[.50,.55,.52]:[.56,.51,.43]);
      for(const s of [-1,1]) {
        box("Recessed shop window",[x+s*1.29,1.23,-8.29],[1.88,1.65,.084],glass);
        box("Window mullion",[x+s*1.29,1.23,-8.231],[.037,1.66,.029],metal);
        box("Interior blind reflection",[x+s*1.29,1.61,-8.225],[1.80,.028,.024],[.26,.33,.34]);
      }
      box("Glass shop door",[x,1.16,-8.259],[.84,2.07,.105],glass);
      box("Shop door handle",[x+.21,1.08,-8.174],[.036,.26,.055],chrome);
    }
    function car(x,z,yaw,color,label) {
      const a=yaw*Math.PI/180;
      const part=(name,X,Y,Z,size,tone)=>{
        box(label+" "+name,[x+X*Math.cos(a)+Z*Math.sin(a),Y,z-X*Math.sin(a)+Z*Math.cos(a)],size,tone,yaw);
      };
      part("undertray",0,.30,0,[1.50,.35,2.93],charcoal);
      part("body",0,.54,0,[1.67,.54,3.16],color);
      part("front hood",0,.76,.95,[1.49,.16,1.11],color);
      part("rear deck",0,.76,-1.06,[1.49,.18,.91],color);
      part("window belt",0,.88,-.13,[1.39,.32,1.48],glass);
      part("roof",0,1.064,-.17,[1.30,.17,1.08],color);
      part("front bumper",0,.44,1.60,[1.50,.17,.13],charcoal);
      part("rear bumper",0,.45,-1.59,[1.50,.18,.13],charcoal);
      for(const side of [-1,1]) {
        part("wheel front",side*.78,.28,.93,[.25,.52,.53],charcoal);
        part("wheel rear",side*.78,.28,-.94,[.25,.52,.53],charcoal);
        part("reflector",side*.60,.66,-1.592,[.25,.086,.055],[.70,.22,.19]);
        part("headlamp",side*.60,.67,1.597,[.27,.083,.05],[.68,.72,.66]);
      }
    }
    car(-4.43,-3.71,3,[.39,.40,.45],"Parked slate sedan");
    car(4.41,-4.87,-5,[.58,.60,.60],"Parked silver hatchback");
    car(6.46,-4.98,8,[.30,.38,.44],"Parked navy sedan");
    for(const x of [-6.8,6.4]){
      cyl("Parking-lot pole",[x,2.52,-5.7],.067,5.05,metal);
      box("Lamp fixture",[x,5.04,-5.41],[.27,.13,.58],charcoal);
      box("Lamp lens",[x,4.97,-5.35],[.19,.03,.41],chrome);
    }
    box("Left commercial outbuilding",[-9.12,1.31,-13.10],[4.2,2.69,6],[.33,.36,.37]);
    box("Right commercial outbuilding",[8.93,1.51,-13.20],[3.8,3.08,5],[.35,.38,.38]);
    return {title:"CHANNEL 10 Field Report · Rain-Soaked Plaza",objects,
      lighting:{
        sun_direction:[-.05,.99,.07],sun_color:[.93,.96,1],ambient_color:[.85,.91,1],
        ambient:.74,key:.28,double_sided:true,sky_top:[.32,.38,.44],sky_bottom:[.56,.60,.61],
        fog_color:[.53,.58,.61],fog_near:8,fog_far:26,fog_strength:.60
      },
      environment:{
        look:"Suburban commercial parking lot with cool overcast light, parked vehicles, dark asphalt and shallow standing water.",
        effects:"Illustrative wet-ground highlights; no reflection or fluid simulation."
      }};
  }
  function slips(frame, fps=24) {
    const t=Math.max(0,frame)/Math.max(1,fps);
    const out=[];
    for(let i=0;i<19;i++) {
      const phase=(t*(.32+(i%4)*.04)+i*.387)%1, foreground=i>=13, left=i%2===0?-1:1;
      const phaseWave=Math.sin(t*3.2+i*2.5);
      const x=left*(foreground?2.03+(i%3)*.43:1.70+(i%4)*.62)+.29*phaseWave;
      const y=(foreground?.74:3.1)*(1-phase)+.08;
      const z=(foreground?1.31:-2.25)-.24*(i%4)+.31*Math.sin(t*2.8+i);
      const fold=.004+.025*Math.abs(Math.sin(t*8.8+i*1.3));
      const color=i%4===0?[.80,.245,.225]:i%4===1?[.77,.19,.18]:[.59,.105,.13];
      out.push(boxObject("Fluttering red sell slip "+(i+1),[x,y,z],[.17+(i%4)*.022,foreground?.086:.108,fold],color,(t*(82+i)+53*i)%360));
    }
    return out;
  }
  function weather(frame, fps=24) {
    const t=Math.max(0,frame)/Math.max(1,fps),z=-2.784;
    return Array.from({length:5},(_,i)=>{
      const height=.19+i*.082+.052*Math.sin(t*2.4+i*1.3);
      return boxObject("Animated illustrative market bar "+(i+1),[2.53+i*.192,1.29+height*.5,z],[.10,height,.035],i===4?[.94,.59,.22]:[.35,.85,.69]);
    }).concat(Array.from({length:3},(_,i)=>{
      const phase=(t*(.53+i*.11)+i*.37)%1;
      return boxObject("Animated weather rain pictogram "+(i+1),[1.81+i*.167,2.068-phase*.24,z],[.021,.048,.024],[.62,.85,.94]);
    }));
  }
  root.motionCastV2Broadcast=Object.freeze({worldFor,worldForField,slipObjects:slips,weatherObjects:weather});
  if(typeof module==="object"&&module.exports) module.exports=root.motionCastV2Broadcast;
})(typeof window==="object"?window:globalThis);
