/* Retimes one native movement cue without writing to the scene or changing its duration. */
(function(root){
  "use strict";
  function restore(queue,plan,original,rows){
    if(!Array.isArray(original))return [];
    const edits=new Map();
    for(const row of (Array.isArray(rows)?rows.slice(0,60):[])){
      if(typeof row?.key==="string"&&row.key.length<=160&&Number.isInteger(row.startFrame))edits.set(row.key,row.startFrame);
    }
    return original.map(c=>{
      const sourceKey=queue.key(c), at=edits.get(sourceKey);
      const retimed=queue.request(plan,c.actorId,c.presetId,at);
      const valid=retimed&&retimed.endFrame<=plan.frames?retimed:c;
      return {...c,startFrame:valid.startFrame,endFrame:valid.endFrame,sourceKey};
    });
  }
  function propose(queue,plan,selected,startFrame,compile){
    if(!queue||!plan||!selected||typeof compile!=="function")return {ok:false,reason:"Choose a movement on this timeline."};
    if(!Number.isInteger(startFrame))return {ok:false,reason:"Enter a whole timeline frame."};
    const replacement=queue.request(plan,selected.actorId,selected.presetId,startFrame);
    if(!replacement||replacement.endFrame>plan.frames)return {ok:false,reason:"The movement would start or end outside this scene."};
    const prompt=plan.promptMoves??[], panel=plan.panelMoves??[];
    const original=[...prompt,...panel].find(c=>queue.key(c)===selected.id&&c.source===selected.source);
    if(!original)return {ok:false,reason:"That movement is no longer on the timeline."};
    const swap=c=>c===original?{...c,...replacement}:c;
    const promptMoves=prompt.map(swap), panelMoves=panel.map(swap), nextKey=queue.key(replacement);
    if([...promptMoves,...panelMoves].some(c=>c!==original&&c.source!==selected.source&&queue.key(c)===nextKey))
      return {ok:false,reason:"A movement already starts at that frame."};
    const before=new Set((plan.compiledMoves??[]).map(c=>c.id));
    before.delete(selected.id);
    const compiled=compile([...promptMoves,...panelMoves]);
    const failure=compiled.skipped.find(s=>s.key===nextKey||before.has(s.key));
    if(failure)return {ok:false,reason:failure.reason};
    const expected=new Set([...before,nextKey]);
    const actual=new Set(compiled.cues.map(c=>c.id));
    if(compiled.cues.length!==expected.size||actual.size!==expected.size||[...actual].some(k=>!expected.has(k)))
      return {ok:false,reason:"That move would change whether another movement runs."};
    const timing=promptMoves.flatMap(c=>c.sourceKey&&c.sourceKey!==queue.key(c)?[{key:c.sourceKey,startFrame:c.startFrame}]:[]);
    return {ok:true,changed:startFrame!==selected.startFrame,startFrame,endFrame:replacement.endFrame,
      promptMoves,panelMoves,compiledMoves:compiled.cues,promptTiming:timing};
  }
  const api=Object.freeze({restore,propose});
  root.motionCastV2ActorTimingDraft=api;
  if(typeof module==="object"&&module.exports)module.exports=api;
})(typeof window==="object"?window:globalThis);
