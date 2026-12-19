/* Local frame-by-frame input to WebCodecs AVC. No upload or recording device. */
(function (root) {
  "use strict";
  const MAX_DIMENSION = 1920;
  const MAX_PIXELS = 1920 * 1080;
  const MAX_SECONDS = 120;
  const MAX_BYTES = 220 * 1024 * 1024;
  const QUEUE_LIMIT = 5;
  const TIMEOUT = 30000;
  const ACCELERATIONS = ["prefer-hardware", "no-preference", "prefer-software"];
  const UNSUPPORTED = "This browser or device does not support H.264 MP4 export at those settings. Try a recent Chrome or Edge on desktop, or use a lower resolution or frame rate.";
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  const stamp = (frame, fps) => Math.round(frame * 1e6 / fps);
  const aborted = () => new DOMException("MP4 export canceled.", "AbortError");

  function dimensions(width, height, fps) {
    if ((fps !== 30 && fps !== 60) || ![width,height].every(v => Number.isInteger(v) && v >= 96 && v <= MAX_DIMENSION && !(v % 2)) || width * height > MAX_PIXELS)
      throw new Error("Choose 30 or 60 fps and an even-sized resolution up to 1080p.");
    return {width, height, fps};
  }
  function codecConfig({width, height, fps}) {
    const mb = Math.ceil(width / 16) * Math.ceil(height / 16);
    const load = mb * fps;
    // Baseline AVC excludes B slices. The preferred minimum H.264 levels
    // cover both max macroblocks/frame and macroblocks/sec for 720p/1080p.
    const level = mb <= 3600 && load <= 108000 ? "1f" :
      mb <= 5120 && load <= 216000 ? "20" :
      mb <= 8192 && load <= 245760 ? "28" : "2a";
    const codecs = [...new Set([
      "avc1.42E0" + level, "avc1.4200" + level,
      "avc1.42E02A", "avc1.42002A",
      "avc1.4D00" + level, "avc1.6400" + level
    ])];
    const bitrate = Math.round(Math.max(1500000, Math.min(12000000, width * height * fps * .105)));
    return {codecs, base:{width,height,bitrate,framerate:fps,latencyMode:"quality",avc:{format:"avc"}}};
  }
  function usable() {
    return typeof root.VideoEncoder === "function" && typeof root.VideoEncoder.isConfigSupported === "function" && typeof root.VideoFrame === "function";
  }
  function check(signal) { if (signal?.aborted) throw aborted(); }
  async function nextConfig(base, codecs, hardwareAcceleration, signal) {
    for (const codec of codecs) {
      check(signal);
      const config = {...base,codec,hardwareAcceleration};
      let info;
      try { info = await root.VideoEncoder.isConfigSupported(config); }
      catch (_) { continue; }
      check(signal);
      if (info?.supported) return config;
    }
    return null;
  }
  async function supported({width, height, fps} = {}) {
    if (!usable()) return false;
    let cfg;
    try { cfg = codecConfig(dimensions(width,height,fps)); }
    catch (_) { return false; }
    for (const hint of ACCELERATIONS) if (await nextConfig(cfg.base,cfg.codecs,hint)) return true;
    return false;
  }
  function fromBuffer(src) {
    if (ArrayBuffer.isView(src)) return new Uint8Array(src.buffer, src.byteOffset, src.byteLength).slice();
    return new Uint8Array(src).slice();
  }
  function errText(error) { return error?.message || String(error || "Unknown encoder error"); }
  function codecError(message) { return Object.assign(new Error(message),{encoderFailure:true}); }

  function flushWithAbort(encoder, signal) {
    let timer,listener;
    const ended = new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(codecError("The H.264 encoder stopped responding.")),TIMEOUT);
      listener=()=>reject(aborted());
      if(signal?.aborted) listener();
      else signal?.addEventListener?.("abort",listener,{once:true});
    });
    return Promise.race([Promise.resolve().then(()=>encoder.flush()),ended]).finally(()=>{
      clearTimeout(timer);
      signal?.removeEventListener?.("abort",listener);
    });
  }

  async function encodeAttempt(config, job) {
    const {width,height,fps,canvas,renderFrame,onProgress,signal,total} = job;
    const samples = [];
    let avcC = null, fail = null, bytes = 0, encoder;
    const raise = message => { fail ||= codecError(message); };
    const assertHealthy = () => { check(signal); if (fail) throw fail; };
    try {
      try {
        encoder = new root.VideoEncoder({
          output(chunk, meta) {
            if (fail || signal?.aborted) return;
            try {
              const desc = meta?.decoderConfig?.description;
              if (desc) {
                const candidate = fromBuffer(desc);
                if (candidate.length < 7 || candidate[0] !== 1 || candidate.length > 65535) return raise("The encoder did not provide a valid MP4 AVC configuration.");
                if (avcC && (avcC.length !== candidate.length || avcC.some((x,i)=>x !== candidate[i]))) return raise("The H.264 decoder configuration changed mid-export.");
                avcC ||= candidate;
              }
              if (samples.length >= total || chunk.timestamp !== stamp(samples.length,fps)) return raise("The encoder dropped or reordered a frame; MP4 export was stopped.");
              if (!Number.isSafeInteger(chunk.byteLength) || chunk.byteLength <= 0) return raise("The encoder returned an empty video frame.");
              if (bytes + chunk.byteLength > MAX_BYTES) {
                fail = new Error("This export exceeds the in-browser size limit. Use a shorter scene or lower resolution.");
                return;
              }
              const copy = new Uint8Array(chunk.byteLength);
              chunk.copyTo(copy);
              samples.push({ bytes:copy, key:chunk.type === "key" });
              bytes += copy.length;
            } catch (err) { raise("Could not read a video frame from the H.264 encoder: "+errText(err)); }
          },
          error(error) { raise("H.264 encoding failed: "+errText(error)); }
        });
        encoder.configure(config);
      } catch (err) { throw codecError("H.264 could not start: "+errText(err)); }
      for (let i=0;i<total;i++) {
        assertHealthy();
        if (encoder.encodeQueueSize >= QUEUE_LIMIT) {
          const queueStart = Date.now();
          while (encoder.encodeQueueSize >= QUEUE_LIMIT) {
            assertHealthy();
            if (Date.now()-queueStart > TIMEOUT) throw codecError("The H.264 encoder stopped accepting frames.");
            await delay(8);
          }
        }
        assertHealthy();
        // Fail renderer errors directly rather than trying another video codec.
        await renderFrame(i/fps,i);
        assertHealthy();
        if (+canvas.width !== width || +canvas.height !== height)
          throw new Error("The render canvas did not match the requested MP4 dimensions.");
        const timestamp = stamp(i,fps);
        let frame;
        try {
          frame = new root.VideoFrame(canvas,{timestamp,duration:stamp(i+1,fps)-timestamp,alpha:"discard"});
        } catch (err) {
          throw new Error("Could not capture the rendered frame from this device: "+errText(err));
        }
        try { encoder.encode(frame,{keyFrame:i%(fps*2)===0}); }
        catch (err) { throw codecError("Could not encode an H.264 frame: "+errText(err)); }
        finally { frame.close(); }
        const current = i+1;
        if (current===1 || current%4===0 || current===total) {
          onProgress?.({frame:current,total,ratio:current/total,phase:"encoding"});
          if (current < total) await delay(0);
        }
      }
      assertHealthy();
      try { await flushWithAbort(encoder,signal); }
      catch (error) { assertHealthy(); throw codecError("H.264 did not finish encoding: "+errText(error)); }
      assertHealthy();
      if (!avcC || samples.length !== total || !samples[0]?.key)
        throw codecError("The H.264 encoder did not supply every frame, an initial keyframe, and MP4 decoder setup.");
      return {samples,avcC};
    } finally {
      if (encoder && encoder.state!=="closed") {
        try { encoder.close(); } catch (_) { /* Error callback may already have closed it. */ }
      }
    }
  }

  async function encode({width,height,fps,seconds,canvas,renderFrame,onProgress,signal}={}) {
    check(signal);
    dimensions(width,height,fps);
    if (!Number.isFinite(seconds) || seconds <= 0 || seconds > MAX_SECONDS)
      throw new Error("The local MP4 exporter accepts scenes up to 120 seconds.");
    if (!canvas || typeof renderFrame !== "function") throw new Error("Generate a scene before exporting MP4.");
    const mux = root.motionCastV2MP4Mux?.make;
    if (typeof mux !== "function") throw new Error("The MP4 writer is unavailable. Refresh the page and try again.");
    if (!usable()) throw new Error(UNSUPPORTED);
    const total = Math.max(1, Math.ceil(seconds * fps - 1e-8));
    const {base,codecs} = codecConfig({width,height,fps});
    onProgress?.({frame:0,total,ratio:0,phase:"preparing"});
    let lastFailure = null;
    for (const hint of ACCELERATIONS) {
      const config = await nextConfig(base,codecs,hint,signal);
      if (!config) continue;
      if (lastFailure) onProgress?.({frame:0,total,ratio:0,phase:"retrying"});
      let result;
      try {
        result = await encodeAttempt(config,{width,height,fps,canvas,renderFrame,onProgress,signal,total});
      } catch (error) {
        check(signal);
        if (!error?.encoderFailure) throw error;
        lastFailure = error;
        continue;
      }
      check(signal);
      onProgress?.({frame:total,total,ratio:1,phase:"muxing"});
      const blob = await mux({width,height,fps,...result});
      check(signal);
      if (!(blob?.size > 0) || blob.type !== "video/mp4") throw new Error("MP4 could not be assembled.");
      onProgress?.({frame:total,total,ratio:1,phase:"done"});
      return blob;
    }
    if (lastFailure) throw new Error(errText(lastFailure)+" Try 30 fps or a lower resolution.");
    throw new Error(UNSUPPORTED);
  }
  const api = Object.freeze({encode,supported});
  root.motionCastV2MP4Encode = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof window === "object" ? window : globalThis);
