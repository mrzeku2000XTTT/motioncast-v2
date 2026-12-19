/* MotionCast V2: small, dependency-free MP4 muxer for a single H.264 video track.
 * Encoded samples must be AVCC access units in decode/presentation order (no B-frames).
 * Timeline is constant frame rate; no audio is generated here.
 */
(function(root){
  "use strict";
  const TIMESCALE=90000, U32=0xffffffff, MIB=1024*1024;
  const MATRIX=[65536,0,0,0,65536,0,0,0,0x40000000];
  const isBytes=x=>ArrayBuffer.isView(x)&&Object.prototype.toString.call(x)==="[object Uint8Array]";
  const zero=n=>new Uint8Array(n);
  const bytes=(...a)=>Uint8Array.of(...a);
  const ascii=s=>Uint8Array.from(s,c=>c.charCodeAt(0));
  const u16=n=>bytes(n>>>8,n);
  const u32=n=>bytes(n>>>24,n>>>16,n>>>8,n);
  function words(numbers){
    const a=new Uint8Array(numbers.length*4),v=new DataView(a.buffer);
    numbers.forEach((n,i)=>v.setUint32(i*4,n));
    return a;
  }
  function concat(parts){
    const b=new Uint8Array(parts.reduce((n,a)=>n+a.length,0));let at=0;
    for(const a of parts){b.set(a,at);at+=a.length;}
    return b;
  }
  function box(type,...parts){
    const size=8+parts.reduce((n,a)=>n+a.length,0);
    return concat([u32(size),ascii(type),...parts]);
  }
  const full=(type,flags,...parts)=>box(type,u32(flags),...parts);
  function track(width,height,count,delta,sizes,keyframes,avcC,offset){
    const dur=count*delta;
    const mvhd=full("mvhd",0,words([0,0,TIMESCALE,dur,65536]),u16(256),
      zero(10),words(MATRIX),zero(24),u32(2));
    const tkhd=full("tkhd",7,words([0,0,1,0,dur]),zero(16),words(MATRIX),
      words([width*65536,height*65536]));
    const mdhd=full("mdhd",0,words([0,0,TIMESCALE,dur]),u16(0x55c4),u16(0));
    const hdlr=full("hdlr",0,u32(0),ascii("vide"),zero(12),ascii("VideoHandler\0"));
    const vmhd=full("vmhd",1,zero(8));
    const dinf=box("dinf",full("dref",0,u32(1),full("url ",1)));
    const name=ascii("MotionCast H.264");
    const avc1=box("avc1",zero(6),u16(1),zero(16),u16(width),u16(height),
      words([0x00480000,0x00480000,0]),u16(1),bytes(name.length),name,
      zero(31-name.length),u16(0x0018),u16(0xffff),box("avcC",avcC));
    const stsd=full("stsd",0,u32(1),avc1);
    const stts=full("stts",0,words([1,count,delta]));
    const stsc=full("stsc",0,words([1,1,count,1]));
    const stsz=full("stsz",0,words([0,count]),words(sizes));
    const stco=full("stco",0,words([1,offset]));
    const stss=full("stss",0,u32(keyframes.length),words(keyframes));
    const stbl=box("stbl",stsd,stts,stsc,stsz,stco,stss);
    return box("moov",mvhd,box("trak",tkhd,box("mdia",mdhd,hdlr,box("minf",vmhd,dinf,stbl))));
  }
  function validateConfig(avcC){
    if(!isBytes(avcC)||avcC.length<9||avcC.length>65535||avcC[0]!==1)
      throw new Error("H.264 encoder did not provide an AVC decoder configuration.");
    let cursor=6;
    function parameterSets(count,type){
      if(!count)throw new Error("H.264 decoder configuration is missing parameter sets.");
      for(let i=0;i<count;i++){
        if(cursor+2>avcC.length)throw new Error("H.264 decoder configuration is incomplete.");
        const length=(avcC[cursor++]<<8)|avcC[cursor++];
        if(!length||cursor+length>avcC.length||(avcC[cursor]&31)!==type)
          throw new Error("H.264 decoder configuration has invalid parameter sets.");
        cursor+=length;
      }
    }
    parameterSets(avcC[5]&31,7);
    if(cursor>=avcC.length)throw new Error("H.264 decoder configuration is missing picture parameters.");
    parameterSets(avcC[cursor++],8);
    // AVC video samples use 1, 2, or 4-byte NAL lengths, not Annex B start codes.
    const nalBytes=(avcC[4]&3)+1;
    if(nalBytes===3)throw new Error("Unsupported H.264 NAL length field.");
    return nalBytes;
  }
  function make({width,height,fps,samples,avcC}={}){
    if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||
      width>8192||height>8192)throw new Error("Invalid MP4 dimensions.");
    const delta=TIMESCALE/fps;
    if(!Number.isInteger(fps)||fps<1||fps>120||!Number.isInteger(delta))
      throw new Error("Unsupported MP4 frame rate.");
    if(!Array.isArray(samples)||!samples.length||samples.length>144000||!samples[0]?.key||
      samples.length*delta>U32)throw new Error("The video must start on a keyframe and have a supported duration.");
    const nalBytes=validateConfig(avcC);
    const sizes=[],keyframes=[],media=[];
    let total=0;
    for(let i=0;i<samples.length;i++){
      const s=samples[i],data=s?.bytes;
      if(!isBytes(data)||data.length<=nalBytes)throw new Error("An encoded video frame is missing or invalid.");
      let firstNAL=0;
      for(let j=0;j<nalBytes;j++)firstNAL=firstNAL*256+data[j];
      if(firstNAL<1||firstNAL>data.length-nalBytes)
        throw new Error("Expected AVC length-prefixed H.264 frames.");
      total+=data.length;
      // Protect tab memory and the 32-bit sample offsets.
      if(total>1024*MIB)throw new Error("This export exceeds the local MP4 size limit.");
      if(s.key)keyframes.push(i+1);
      sizes.push(data.length);media.push(data);
    }
    const ftyp=box("ftyp",ascii("isom"),u32(512),ascii("isomiso2avc1mp41"));
    let moov=track(width,height,samples.length,delta,sizes,keyframes,avcC,0);
    moov=track(width,height,samples.length,delta,sizes,keyframes,avcC,ftyp.length+moov.length+8);
    const mdat=concat([u32(total+8),ascii("mdat")]);
    return new Blob([ftyp,moov,mdat,...media],{type:"video/mp4"});
  }
  const api=Object.freeze({make});
  root.motionCastV2MP4Mux=api;
  if(typeof module==="object"&&module.exports)module.exports=api;
})(typeof window==="object"?window:globalThis);

