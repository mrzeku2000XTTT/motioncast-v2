/* MotionCast rotary controller; a real range input remains the accessible control. */
(function (root) {
  "use strict";
  const DEG = 180 / Math.PI;
  const clamp = (v,min,max) => Math.max(min,Math.min(max,v));
  const signedDelta = v => ((v + 540) % 360) - 180;
  const parse = (value,fallback) => value !== "" && value != null && Number.isFinite(Number(value)) ? Number(value) : fallback;
  const precision = step => {
    const [base,exponent] = String(step).toLowerCase().split("e");
    return Math.min(9,Math.max(0,(base.split(".")[1]?.length || 0)-Number(exponent||0)));
  };

  root.attachMotionCastDial = function attachMotionCastDial(control, {input, format, mode = 'angle', unitsPerTurn} = {}) {
    if (!control || typeof control.getBoundingClientRect !== "function" || !input || input.type !== "range") {
      throw new Error("A dial requires a control element and a native range input.");
    }
    const bounded = mode === 'bounded';
    const readout = control.querySelector("[data-dial-value]");
    const needle = control.querySelector("[data-dial-needle]");
    const EventType = input.ownerDocument?.defaultView?.Event || root.Event;
    const oldTouch = control.style.touchAction;
    let active = null, disposed = false;
    control.style.touchAction = "none";

    function limits() {
      const min = parse(input.min,0), max = Math.max(min,parse(input.max,100));
      const step = input.step === "any" ? .01 : parse(input.step,1);
      return {min,max,step:step>0 ? step : 1,wrap:!bounded && max-min===360};
    }

    function degreesToUnits(min,max) {
      if (Number.isFinite(unitsPerTurn) && unitsPerTurn>0) return unitsPerTurn/360;
      return (max-min)/(bounded ? 300 : 360);
    }

    function syncAngle(value, min, max) {
      // A zero-centered 360° control reads 0° at twelve o’clock.
      return max > min ? ((value-min)/(max-min)-.5)*(bounded ? 300 : 360) : 0;
    }

    function refresh() {
      if (disposed) return;
      const {min,max,step} = limits();
      const value = clamp(parse(input.value,min),min,max);
      const rounded = Number(value.toFixed(Math.max(precision(step),precision(min))));
      const formatted = String(rounded);
      const custom = typeof format === "function" ? format(rounded) : null;
      if (readout) readout.textContent = custom ?? (bounded ? formatted : formatted+"°");
      if (needle) needle.style.rotate = syncAngle(value,min,max)+"deg";
      control.setAttribute("aria-disabled",String(input.disabled));
      input.setAttribute("aria-valuetext",custom ?? (bounded ? formatted : formatted+(Math.abs(value)===1 ? " degree" : " degrees")));
    }

    function fire(name) {
      input.dispatchEvent(new EventType(name,{bubbles:true}));
    }

    function changeValue(raw,{cyclic=false,commit=false} = {}) {
      if (input.disabled || !Number.isFinite(raw)) return false;
      const {min,max,step,wrap} = limits(), span = max-min;
      let value=raw;
      if (cyclic && wrap && (value<min || value>max)) {
        value = min + (((value-min)%span)+span)%span;
      }
      value = clamp(Math.round((value-min)/step)*step+min,min,max);
      value = Number(value.toFixed(Math.max(precision(step),precision(min))));
      const before = input.value;
      input.value = String(value);
      refresh();
      if (input.value===before) return false;
      fire("input");
      if (commit) fire("change");
      return true;
    }

    function angle(clientX,clientY) {
      const rect=control.getBoundingClientRect();
      const dx=clientX-rect.left-rect.width*.5, dy=clientY-rect.top-rect.height*.5;
      if (Math.hypot(dx,dy) < Math.max(4,Math.min(rect.width,rect.height)*.095)) return null;
      return Math.atan2(dx,-dy)*DEG;
    }

    function down(event) {
      if (disposed || input.disabled || active || event.isPrimary===false ||
          event.defaultPrevented || event.button!==0 || event.target===input) return;
      if (!Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return;
      input.focus({preventScroll:true});
      const firstAngle=angle(event.clientX,event.clientY);
      active = {
        id:event.pointerId,startX:event.clientX,startY:event.clientY,
        lastAngle:firstAngle,vertical:firstAngle===null,
        raw:parse(input.value,0),moved:false,changed:false,threshold:event.pointerType==="touch"?6:4
      };
      try { control.setPointerCapture?.(event.pointerId); } catch (_) { /* handle in bounds without capture */ }
      event.preventDefault();
    }

    function move(event) {
      if (!active || active.id!==event.pointerId || input.disabled ||
          !Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return;
      const current=active;
      if (!current.moved && Math.hypot(event.clientX-current.startX,event.clientY-current.startY)<current.threshold) return;
      current.moved = true;
      const {min,max,wrap} = limits();
      const scale = degreesToUnits(min,max);
      if (current.vertical) {
        // A grab of the exact axis cannot express angle; dragging up from
        // the center still offers fine relative control.
        const delta = (current.startY-event.clientY)*(bounded ? scale : Math.max(.25,scale));
        current.raw += delta;
        current.startY = event.clientY;
      } else {
        const now=angle(event.clientX,event.clientY);
        if (now===null) {current.lastAngle=null;return;}
        if (current.lastAngle!==null) current.raw += signedDelta(now-current.lastAngle)*scale;
        current.lastAngle=now;
      }
      if (!wrap) current.raw=clamp(current.raw,min,max);
      event.preventDefault();
      if (changeValue(current.raw,{cyclic:true})) current.changed=true;
    }

    function finish(event, commit=true) {
      if (!active || (event && event.pointerId!==active.id)) return;
      const current=active;
      active=null;
      if (control.hasPointerCapture?.(current.id)) {
        try {control.releasePointerCapture(current.id);} catch (_) { /* already ended */ }
      }
      if (commit && current.changed) fire("change");
    }

    function up(event) {
      move(event);
      finish(event);
    }

    function cancel(event) { finish(event); }
    function leave(event) { if (!control.hasPointerCapture?.(event.pointerId)) finish(event); }
    function doubleClick(event) {
      if (input.disabled || event.target===input) return;
      event.preventDefault();
      changeValue(0,{commit:true});
    }

    function wheel(event) {
      if (input.disabled || (!event.altKey && input.ownerDocument?.activeElement!==input) ||
          event.ctrlKey || event.metaKey || !event.deltaY) return;
      const increment=bounded ? limits().step : 1;
      if (changeValue(parse(input.value,0)+(event.deltaY<0?1:-1)*(event.shiftKey?10:1)*increment,{cyclic:true,commit:true})) {
        event.preventDefault();
      }
    }

    function keys(event) {
      if (input.disabled || event.ctrlKey || event.altKey || event.metaKey || event.defaultPrevented) return;
      const direction = event.key==="ArrowRight" || event.key==="ArrowUp" ? 1 :
                        event.key==="ArrowLeft" || event.key==="ArrowDown" ? -1 : 0;
      if (!direction) return;  // Home/End and PageUp/PageDown remain native.
      event.preventDefault();
      const increment=bounded ? limits().step : 1;
      changeValue(parse(input.value,0)+direction*(event.shiftKey?10:1)*increment,{commit:true});
    }

    const controlEvents=[
      ["pointerdown",down],["pointermove",move],["pointerup",up],
      ["pointercancel",cancel],["lostpointercapture",cancel],["pointerleave",leave],
      ["dblclick",doubleClick],["wheel",wheel,{passive:false}]
    ];
    for (const [name,listener,options] of controlEvents) control.addEventListener(name,listener,options);
    input.addEventListener("keydown",keys);
    input.addEventListener("input",refresh);
    input.addEventListener("change",refresh);
    refresh();

    return {
      refresh,
      disable(disabled=true) {
        if (disposed) return;
        input.disabled=Boolean(disabled);
        if (input.disabled) finish(null,false);
        refresh();
      },
      dispose() {
        if (disposed) return;
        disposed=true;
        finish(null,false);
        for (const [name,listener,options] of controlEvents) control.removeEventListener(name,listener,options);
        input.removeEventListener("keydown",keys);
        input.removeEventListener("input",refresh);
        input.removeEventListener("change",refresh);
        control.style.touchAction=oldTouch;
      }
    };
  };
})(window);
