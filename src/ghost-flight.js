/* MotionCast Ghost flight. The caller owns requestAnimationFrame (dt is seconds). */
(function (root) {
  "use strict";
  const KEYS = new Set([
    "KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE", "Space", "ControlLeft", "ControlRight",
    "ShiftLeft", "ShiftRight", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"
  ]);
  const MAX_PITCH = Math.PI / 2 - 0.0001;
  const FULL_TURN = 2 * Math.PI;
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const validVector = v => Array.isArray(v) && v.length === 3 &&
    Number.isFinite(v[0]) && Number.isFinite(v[1]) && Number.isFinite(v[2]);

  root.createGhostFlight = function createGhostFlight(canvas, initialCam, {onEscape,onTap} = {}) {
    if (!canvas || !canvas.ownerDocument || !canvas.style || typeof canvas.addEventListener !== "function") {
      throw new Error("Ghost flight requires a focusable canvas");
    }
    if (!initialCam || !validVector(initialCam.eye) || !validVector(initialCam.target) ||
        !Number.isFinite(initialCam.fov) || initialCam.fov <= 0 || initialCam.fov >= 180) {
      throw new Error("Ghost flight requires a valid eye, target, and FOV");
    }
    const doc = canvas.ownerDocument, win = doc.defaultView || root;
    const eye = initialCam.eye.slice();
    let fov = initialCam.fov;
    const dx = initialCam.target[0] - eye[0], dy = initialCam.target[1] - eye[1], dz = initialCam.target[2] - eye[2];
    let distance = Math.hypot(dx, dy, dz);
    if (!Number.isFinite(distance) || distance <= 1e-9) {
      throw new Error("Ghost flight requires distinct, finite camera eye and target positions");
    }
    let yaw = Math.atan2(dx, -dz), pitch = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -MAX_PITCH, MAX_PITCH);
    let desiredYaw = yaw, desiredPitch = pitch;
    const velocity = [0, 0, 0], keys = new Set(), virtualKeys = new Set();
    const has = code => keys.has(code) || virtualKeys.has(code);
    let pointer = null, shifted = false, disposed = false;
    const oldTouchAction = canvas.style.touchAction, oldTabIndex = canvas.getAttribute("tabindex");
    const addedTabIndex = canvas.tabIndex < 0;
    if (addedTabIndex) canvas.tabIndex = 0;
    canvas.style.touchAction = "none";

    function camera() {
      const cosPitch = Math.cos(pitch);
      return {
        eye: eye.slice(),
        target: [
          eye[0] + Math.sin(yaw) * cosPitch * distance,
          eye[1] + Math.sin(pitch) * distance,
          eye[2] - Math.cos(yaw) * cosPitch * distance
        ],
        fov
      };
    }

    function endDrag(event) {
      if (!pointer || (event && event.pointerId !== pointer.id)) return;
      const id = pointer.id;
      pointer = null;
      if (canvas.hasPointerCapture?.(id)) {
        try { canvas.releasePointerCapture(id); } catch (_) { /* pointer already ended */ }
      }
    }

    function clear() {
      keys.clear();
      virtualKeys.clear();
      shifted = false;
      velocity.fill(0);
      desiredYaw = yaw;
      desiredPitch = pitch;
      endDrag();
    }

    function keyDown(event) {
      const crouch = event.code === "ControlLeft" || event.code === "ControlRight";
      // Bind Ctrl itself without swallowing browser modifier shortcuts.
      if (event.target !== canvas || event.defaultPrevented || (event.ctrlKey && !crouch) || event.metaKey || event.altKey) return;
      if (event.key === "Escape" && typeof onEscape === "function") {
        event.preventDefault();
        if (!event.repeat) {
          clear();
          onEscape();
        }
      } else if (KEYS.has(event.code)) {
        if (event.code !== "ShiftLeft" && event.code !== "ShiftRight") event.preventDefault();
        shifted = event.shiftKey;
        keys.add(event.code);
      }
    }

    function keyUp(event) {
      if (event.target !== canvas || !KEYS.has(event.code)) return;
      shifted = event.shiftKey;
      keys.delete(event.code);
    }

    function pointerDown(event) {
      if (event.defaultPrevented || event.target !== canvas || event.isPrimary === false || pointer || event.button !== 0) return;
      event.preventDefault();
      canvas.focus({preventScroll: true});
      pointer = {id: event.pointerId, x: event.clientX, y: event.clientY, travel:0, touch: event.pointerType === "touch"};
      try { canvas.setPointerCapture?.(event.pointerId); } catch (_) { /* focus/drag still works over canvas */ }
    }

    function pointerMove(event) {
      if (!pointer || event.pointerId !== pointer.id) return;
      // Compare client coordinates for touch, mouse and pen uniformly.
      const sensitivity = pointer.touch ? 0.008 : 0.005;
      pointer.travel+=Math.hypot(event.clientX-pointer.x,event.clientY-pointer.y);
      if(pointer.travel>(pointer.touch?8:5))pointer.dragged=true;
      desiredYaw += (event.clientX - pointer.x) * sensitivity;
      desiredPitch = clamp(desiredPitch - (event.clientY - pointer.y) * sensitivity, -MAX_PITCH, MAX_PITCH);
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      event.preventDefault();
    }

    function pointerUp(event){
      const tap=pointer&&event.pointerId===pointer.id&&!pointer.dragged&&Math.hypot(event.clientX-pointer.x,event.clientY-pointer.y)<5;
      endDrag(event);
      if(tap&&typeof onTap==="function")onTap(event);
    }
    function setKey(code, active) {
      if (disposed || !KEYS.has(code)) return false;
      if (active) virtualKeys.add(code);
      else virtualKeys.delete(code);
      return true;
    }

    function visibility() { if (doc.hidden) clear(); }
    const canvasEvents = [
      ["keydown", keyDown], ["keyup", keyUp],
      ["pointerdown", pointerDown], ["pointermove", pointerMove],
      ["pointerup", pointerUp], ["pointercancel", endDrag], ["lostpointercapture", endDrag],
      ["blur", clear]
    ];
    for (const [name, handler] of canvasEvents) canvas.addEventListener(name, handler);
    win.addEventListener("blur", clear);
    doc.addEventListener("visibilitychange", visibility);

    function step(dt) {
      if (disposed || !Number.isFinite(dt) || dt <= 0) return camera();
      dt = Math.min(dt, 0.1);
      desiredYaw += (Number(has("ArrowRight")) - Number(has("ArrowLeft"))) * 1.6 * dt;
      desiredPitch = clamp(desiredPitch + (Number(has("ArrowUp")) - Number(has("ArrowDown"))) * 1.6 * dt, -MAX_PITCH, MAX_PITCH);
      const smoothing = -Math.expm1(-18 * dt);
      yaw += (desiredYaw - yaw) * smoothing;
      pitch += (desiredPitch - pitch) * smoothing;
      if (Math.abs(yaw) > FULL_TURN * 10) {
        const wraps = Math.round(yaw / FULL_TURN) * FULL_TURN;
        yaw -= wraps;
        desiredYaw -= wraps;
      }
      const forward = Number(has("KeyW")) - Number(has("KeyS"));
      const right = Number(has("KeyD")) - Number(has("KeyA"));
      const up = Number(has("KeyE") || has("Space")) - Number(has("KeyQ") || has("ControlLeft") || has("ControlRight"));
      const sinYaw = Math.sin(yaw), cosYaw = Math.cos(yaw), cosPitch = Math.cos(pitch);
      const movement = [
        forward * sinYaw * cosPitch + right * cosYaw,
        forward * Math.sin(pitch) + up,
        -forward * cosYaw * cosPitch + right * sinYaw
      ];
      const speed = shifted || has("ShiftLeft") || has("ShiftRight") ? 8 : 3.6;
      const factor = speed / Math.max(1, Math.hypot(...movement));
      // Integrate exponential easing exactly for a constant desired velocity.
      const response = (forward || right || up) ? 8 : 11;
      const decay = -Math.expm1(-response * dt);
      for (let axis = 0; axis < 3; axis++) {
        const goal = movement[axis] * factor, difference = velocity[axis] - goal;
        eye[axis] += goal * dt + difference * decay / response;
        velocity[axis] -= difference * decay;
      }
      return camera();
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      clear();
      for (const [name, handler] of canvasEvents) canvas.removeEventListener(name, handler);
      win.removeEventListener("blur", clear);
      doc.removeEventListener("visibilitychange", visibility);
      canvas.style.touchAction = oldTouchAction;
      if (addedTabIndex) {
        if (oldTabIndex === null) canvas.removeAttribute("tabindex");
        else canvas.setAttribute("tabindex", oldTabIndex);
      }
    }

    function setPose(pose) {
      const [x,y,z]=pose.target.map((v,i)=>v-pose.eye[i]);
      clear();
      for(let i=0;i<3;i++)eye[i]=pose.eye[i];
      fov=pose.fov;distance=Math.hypot(x,y,z);
      desiredYaw=yaw=Math.atan2(x,-z);
      desiredPitch=pitch=clamp(Math.atan2(y,Math.hypot(x,z)),-MAX_PITCH,MAX_PITCH);
      return camera();
    }
    function nudge(delta){for(let i=0;i<3;i++)eye[i]+=delta[i];}
    return {step, dispose, clear, camera, setKey, setPose, nudge};
  };
})(window);
