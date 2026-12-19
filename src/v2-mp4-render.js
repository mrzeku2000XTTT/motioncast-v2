/* Deterministic, separate WebGL renderer for local video export. */
(function(root){
  "use strict";
  function resolution(aspect,size) {
    const a=Number(aspect), short=Number(size);
    if(!Number.isFinite(a)||a<.35||a>3||![720,1080].includes(short))throw Error("Choose a supported output size.");
    const longer=short*16/9;
    let w=a>=1?Math.min(longer,short*a):short,h=a>=1?w/a:Math.min(longer,short/a);
    if(a<1)w=h*a;
    const even=x=>Math.max(2,Math.round(x/2)*2);
    return {width:even(w),height:even(h)};
  }
  function captions(ctx,w,h,line,name){
    if(!line)return;
    const text=name+": "+line.text, max=w*.86;
    let size=Math.floor(h*.042),rows=[];
    const words=text.split(/\s+/);
    do {
      ctx.font="600 "+(size--)+"px system-ui";
      rows=[];let row="";
      for(const word of words){
        const test=row?row+" "+word:word;
        if(row&&ctx.measureText(test).width>max){rows.push(row);row=word;}else row=test;
      }
      if(row)rows.push(row);
    }while(rows.length>4&&size>Math.floor(h*.018));
    const space=Math.max(16,Math.floor((size+1)*1.25)), bottom=h*.91;
    const bw=Math.min(w*.96,Math.max(...rows.map(r=>ctx.measureText(r).width))+space);
    ctx.fillStyle="rgba(0,0,0,.76)";ctx.fillRect((w-bw)/2,bottom-space*(rows.length+.45),bw,space*(rows.length+.6));
    ctx.fillStyle="#fff";ctx.textAlign="center";ctx.textBaseline="alphabetic";
    rows.forEach((row,i)=>ctx.fillText(row,w/2,bottom-(rows.length-1-i)*space,max));
  }
  function setup({plan,docs,groups,blocking,rig,width,height,fps,burnCaptions,sampleScene,physics,glTarget,pbrStage,take}) {
    const glCanvas=glTarget||document.createElement("canvas"),output=burnCaptions?document.createElement("canvas"):glCanvas;
    glCanvas.width=output.width=width;glCanvas.height=output.height=height;
    const ctx=burnCaptions?output.getContext("2d",{alpha:false}):null;
    if(burnCaptions&&!ctx)throw Error("This device couldn’t prepare the captions canvas.");
    const b=root.motionCastV2Broadcast,p=root.motionCastV2EditProps;
    const primary=p.offset(docs.base,groups,blocking);
    let worldKey="",draw=null,lastMotion=-1,original=null;
    function renderFrame(_,i){
      const takeAPI=root.motionCastV2Take;
      const f=take?takeAPI.sourceFrame(i,plan.fps,fps,take.start,take.end):Math.min(i*plan.fps/fps,plan.frames-1e-7);
      renderAt(f,take?takeAPI.at(take,f):null);
    }
    function renderAt(f,angle){
      const shot=plan.shots.find(s=>s.start<=f&&f<s.end)||plan.shots.at(-1);
      const field=shot?.location==="field"&&!!docs.field;
      const room=field?"field":"base";
      if(worldKey!==room){
        draw?.dispose?.();
        original=field?docs.field:primary;
        if(pbrStage&&!field){draw=pbrStage.draw;draw.replaceProps(original.objects);}
        else draw=root.createWorldRenderer(glCanvas,original);
        worldKey=room;lastMotion=-1;
      }
      if(physics&&!field){
        const g=groups.find(g=>g.key===physics.key);
        if(g){
          const dy=physics.track.sample(f/plan.fps).dy, moved=p.offset(original,[g],{[g.key]:{dx:0,dy,dz:0}});
          const tick=Math.floor(f/2);
          const flow=plan.world==="broadcast"?b?.weatherObjects?.(tick*2,plan.fps,plan):null;
          draw.replaceProps([...moved.objects,...(flow||[])].slice(0,200));
          if(g.indices.some(j=>original.objects[j]?.type==="local-mesh"))draw.setLocalTransform?.({dy},g);
        }
      }else if(plan.world==="broadcast"){
        const tick=Math.floor(f/2);
        if(tick!==lastMotion){
          const dynamic=field?b?.slipObjects?.(tick*2,plan.fps):b?.weatherObjects?.(tick*2,plan.fps,plan);
          if(dynamic?.length)draw.replaceProps([...original.objects,...dynamic].slice(0,200));
          lastMotion=tick;
        }
      }
      const {cam,people,baseCam}=sampleScene(plan,f,shot,field,!!docs.field,key=>blocking[key]||{dx:0,dz:0});
      const rendered=angle?root.motionCastV2Take.camera(cam,angle):cam;
      draw(rendered,{width,height,time:f/plan.fps,characterAsset:rig,characters:people});
      if(ctx){
        ctx.drawImage(glCanvas,0,0);
        const line=plan.dialogue.find(x=>Number.isInteger(x.start)&&Number.isInteger(x.end)&&x.start<=f&&f<x.end);
        captions(ctx,width,height,line,line&&(plan.actors.find(a=>a.id===line.speaker)?.name||line.speaker));
      }
      return {cam:rendered,people,baseCam,field,doc:original};
    }
    return {canvas:output,renderFrame,renderAt,dispose(){draw?.dispose?.();draw=null;}};
  }
  function setupStack({plan,clips,width,height,fps,burnCaptions,sampleScene,glTarget,take}){
    const target=glTarget||document.createElement("canvas"), output=burnCaptions?document.createElement("canvas"):target;
    output.width=target.width=width;output.height=target.height=height;
    const ctx=burnCaptions?output.getContext("2d",{alpha:false}):null;
    if(burnCaptions&&!ctx)throw Error("This device couldn’t prepare the captions canvas.");
    let current=null,pipeline=null;
    function renderAt(globalFrame,angle){
      const f=Math.min(Math.max(0,globalFrame),plan.frames-1e-7);
      const clip=clips.findLast(c=>c.start<=f);
      if(clip!==current){
        pipeline?.dispose();current=clip;
        pipeline=setup({...clip,width,height,fps,burnCaptions,glTarget:target,
          sampleScene:(p,t,s,field,hasField,offset)=>sampleScene(p,t,s,field,hasField,offset,true,clip.rig)});
      }
      const info=pipeline.renderAt(f-clip.start,angle);
      if(ctx)ctx.drawImage(pipeline.canvas,0,0);
      return info;
    }
    return {canvas:output,renderAt,renderFrame(_,i){
      const api=root.motionCastV2Take;
      const f=take?api.sourceFrame(i,plan.fps,fps,take.start,take.end):i*plan.fps/fps;
      renderAt(f,take?api.at(take,f):null);
    },dispose(){pipeline?.dispose();pipeline=null;current=null;}};
  }
  root.motionCastV2MP4Render=Object.freeze({resolution,setup,setupStack});
})(typeof window==="object"?window:globalThis);
