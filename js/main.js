import {
  ACESFilmicToneMapping,
  Color,
  HalfFloatType,
  MathUtils,
  PCFSoftShadowMap,
  PerspectiveCamera,
  Raycaster,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { PALETTES, TIME_ORDER, VIEWPOINTS, COPY, BASE_Y } from "./config.js";
import { buildTextures } from "./textures.js";
import { Atmosphere } from "./atmosphere.js";
import { Ocean } from "./ocean.js";
import { createTerrain } from "./terrain.js";
import { Cottage } from "./cottage.js";
import { createNature } from "./nature.js";
import { createDetails } from "./details.js";
import { createCove } from "./coast.js";
import { AmbientAudio } from "./audio.js";
import { mergeStatic } from "./optimize.js";
import { damp, easeInOutCubic } from "./utils.js";

const canvas = document.querySelector("#scene");
const loaderBar = document.querySelector("#loader-bar");
const loaderStatus = document.querySelector("#loader-status");
const timeSwitch = document.querySelector("#time-switch");
const viewSwitch = document.querySelector("#view-switch");
const soundToggle = document.querySelector("#sound-toggle");
const fullscreenToggle = document.querySelector("#fullscreen-toggle");
const toast = document.querySelector("#toast");
const cursorLabel = document.querySelector("#cursor-label");
const hotspotsRoot = document.querySelector("#hotspots");
const hint = document.querySelector("#interaction-hint");
const coordLight = document.querySelector("#coord-light");
const fallback = document.querySelector("#fallback");

const prefersReducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
const coarsePointerQuery = window.matchMedia("(pointer: coarse)");
let prefersReducedMotion = prefersReducedMotionQuery.matches;
let isCoarsePointer = coarsePointerQuery.matches;
const watchMedia = (query, onChange) => {
  if (typeof query.addEventListener === "function") query.addEventListener("change", onChange);
  else if (typeof query.addListener === "function") query.addListener(onChange);
};
watchMedia(prefersReducedMotionQuery, (event) => {
  prefersReducedMotion = event.matches;
});
watchMedia(coarsePointerQuery, (event) => {
  isCoarsePointer = event.matches;
});
const debugEnabled = new URLSearchParams(window.location.search).has("debug");

document.documentElement.dataset.light = "golden";

const state = {
  ready: false,
  currentTime: "golden",
  transition: null,
  grading: null,
  fps: 0,
  drawCalls: 0,
  triangles: 0,
  quality: 1,
  maxPixelRatio: 1,
  bloomScale: 1
};

let renderer;
let composer;
let scene;
let camera;
let controls;
let atmosphere;
let ocean;
let terrain;
let cottage;
let nature;
let details;
let cove;
let bloom;
let audio;
let raycaster;
let projectionScale = 1000;
let elapsed = 0;
let lastFrame = performance.now();
let doorAmount = 0;
let firstFrames = 0;
let toastTimer = null;
let hintTimer = null;
let fpsSamples = [];
let lastAdaptCheck = 0;
let cameraAnim = null;
let currentViewId = "arrival";
let mergeStats = null;
let ambientElapsed = 0;
let lastQualityChange = 0;
let canvasRect = { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
let hotspotDirty = true;
const hotspotCameraMatrix = new Float32Array(16);

const pointer = new Vector2();
const clock = { last: performance.now() };
const interactiveRoots = [];
const tmpWorld = new Vector3();
const tmpProjected = new Vector3();
const tmpScreen = { x: 0, y: 0 };

function nextFrame() {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

function setLoader(value, text) {
  if (loaderBar) loaderBar.style.width = `${Math.round(value * 100)}%`;
  if (loaderStatus && text) loaderStatus.textContent = text;
}

function cloneValue(value) {
  if (value instanceof Color) return value.clone();
  if (Array.isArray(value)) return value.map(cloneValue);
  if (value && typeof value === "object") {
    const out = {};
    for (const key of Object.keys(value)) out[key] = cloneValue(value[key]);
    return out;
  }
  return value;
}

function preparePalette(value) {
  if (typeof value === "string" && value.startsWith("#")) return new Color(value);
  if (Array.isArray(value)) return value.map(preparePalette);
  if (value && typeof value === "object") {
    const out = {};
    for (const key of Object.keys(value)) out[key] = preparePalette(value[key]);
    return out;
  }
  return value;
}

function mixValue(out, a, b, t, key) {
  const value = a[key];
  const next = b[key];
  if (typeof value === "number") {
    out[key] = value + (next - value) * t;
  } else if (value instanceof Color) {
    out[key].copy(value).lerp(next, t);
  } else if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      out[key][i] = typeof value[i] === "number" ? value[i] + (next[i] - value[i]) * t : next[i];
    }
  } else if (value && typeof value === "object") {
    for (const child of Object.keys(value)) mixValue(out[key], value, next, t, child);
  } else {
    out[key] = t >= 0.5 ? next : value;
  }
}

function mixPalette(out, a, b, t) {
  for (const key of Object.keys(a)) mixValue(out, a, b, t, key);
}

const PREPARED = Object.fromEntries(
  Object.entries(PALETTES).map(([name, palette]) => [name, preparePalette(palette)])
);

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uSaturation: { value: 1.22 },
    uContrast: { value: 1.0 },
    uLift: { value: 0.075 },
    uWarmHighlights: { value: 0.026 }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform float uSaturation;
    uniform float uContrast;
    uniform float uLift;
    uniform float uWarmHighlights;
    varying vec2 vUv;

    void main() {
      vec3 color = texture2D(tDiffuse, vUv).rgb;
      float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));

      color = mix(vec3(luma), color, uSaturation);
      color = (color - 0.5) * uContrast + 0.5;

      // Gentle cool lift in the shadows, warm kiss in the highlights.
      float shadowMask = 1.0 - smoothstep(0.02, 0.62, luma);
      color += shadowMask * vec3(0.015, 0.026, 0.037) * uLift * 13.0;
      float highlightMask = smoothstep(0.52, 1.0, luma);
      color += highlightMask * vec3(0.016, 0.007, -0.003) * uWarmHighlights * 10.0;

      // A touch of filmic shoulder so the horizon never clips to white.
      vec3 shoulder = color / (color + vec3(0.1)) * 1.1;
      color = mix(color, shoulder, smoothstep(0.68, 1.0, luma) * 0.5);
      color = max(color, 0.0);
      gl_FragColor = vec4(color, 1.0);
    }
  `
};

function applyGrading(grading) {
  atmosphere.applyPalette(grading);
  ocean.applyPalette(grading);
  cottage.applyMood(grading);
  details.applyMood(grading);
  cove?.applyMood(grading);
  nature.setFireflyAmount(grading.fireflies);
  bloom.strength = grading.bloom.strength * state.bloomScale;
  bloom.radius = grading.bloom.radius;
  bloom.threshold = grading.bloom.threshold;
  if (audio) audio.setNightAmount(grading.stars);
  state.grading = grading;
}

function setTimeOfDay(name, { instant = false } = {}) {
  if (!PREPARED[name]) return;
  if (name === state.currentTime && state.transition === null) return;
  state.currentTime = name;
  document.documentElement.dataset.light = name;
  infoTimeButtons(name);
  coordLight.textContent = PALETTES[name].label;
  if (instant) {
    state.grading = cloneValue(PREPARED[name]);
    state.transition = null;
    applyGrading(state.grading);
    return;
  }
  state.transition = {
    from: cloneValue(state.grading || PREPARED.golden),
    to: PREPARED[name],
    time: 0,
    duration: prefersReducedMotion ? 0.05 : 2.5
  };
  if (audio) audio.setNightAmount(PREPARED[name].stars ?? 0);
}

function infoTimeButtons(name) {
  timeSwitch.querySelectorAll("[data-time]").forEach((button) => {
    const active = button.dataset.time === name;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });
}

function infoViewButtons(name) {
  viewSwitch.querySelectorAll("[data-view]").forEach((button) => {
    const active = button.dataset.view === name;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });
}

function showToast(message, duration = 3400) {
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("is-visible");
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove("is-visible");
  }, duration);
  hideHint();
}

function hideHint() {
  if (!hint) return;
  hint.style.opacity = "0";
  if (hintTimer) clearTimeout(hintTimer);
}

function responsiveFov(baseFov) {
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  if (aspect >= 0.85) return baseFov;
  return Math.min(60, baseFov * (1 + (0.85 - aspect) * 0.8));
}

function updateProjectionScale() {
  const height = renderer ? renderer.domElement.height : 900;
  projectionScale = height / (2 * Math.tan(MathUtils.degToRad(camera.fov * 0.5)));
  cottage?.setProjectionScale(projectionScale);
  details?.setProjectionScale(projectionScale);
  nature?.setProjectionScale(projectionScale);
}

function refreshCanvasRect() {
  if (!renderer) return;
  const rect = renderer.domElement.getBoundingClientRect();
  canvasRect = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
  hotspotDirty = true;
}

function updateCameraTween(now) {
  if (!cameraAnim) return;
  const t = Math.min(1, (now - cameraAnim.start) / cameraAnim.duration);
  const e = easeInOutCubic(t);
  camera.position.lerpVectors(cameraAnim.fromPosition, cameraAnim.toPosition, e);
  camera.fov = MathUtils.lerp(cameraAnim.fromFov, cameraAnim.toFov, e);
  camera.updateProjectionMatrix();
  controls.target.lerpVectors(cameraAnim.fromTarget, cameraAnim.toTarget, e);
  camera.lookAt(controls.target);
  updateProjectionScale();
  if (t >= 1) {
    cameraAnim = null;
    controls.enabled = true;
    controls.update();
  }
}

function setViewpoint(id, { instant = false } = {}) {
  const viewpoint = VIEWPOINTS.find((v) => v.id === id);
  if (!viewpoint) return;
  currentViewId = id;
  infoViewButtons(id);
  const target = new Vector3(...viewpoint.target);
  const position = new Vector3(...viewpoint.position);
  if (instant) {
    camera.position.copy(position);
    controls.target.copy(target);
    camera.fov = responsiveFov(viewpoint.fov);
    camera.updateProjectionMatrix();
    camera.lookAt(target);
    controls.update();
    updateProjectionScale();
    return;
  }
  controls.enabled = false;
  cameraAnim = {
    start: performance.now(),
    duration: prefersReducedMotion ? 0.05 : 1.75,
    fromPosition: camera.position.clone(),
    toPosition: position,
    fromTarget: controls.target.clone(),
    toTarget: target,
    fromFov: camera.fov,
    toFov: responsiveFov(viewpoint.fov)
  };
}

function createHotspot({ id, label, aria, position, onClick }) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "hotspot";
  button.dataset.hotspot = id;
  button.setAttribute("aria-label", aria);
  const span = document.createElement("span");
  span.textContent = label;
  button.appendChild(span);
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    onClick();
  });
  hotspotsRoot.appendChild(button);
  return { button, span, position, label, aria, visible: false, x: 0, y: 0 };
}

let hotspotDoor;
let hotspotFire;

function projectToScreen(worldPosition, out) {
  tmpProjected.copy(worldPosition).project(camera);
  if (tmpProjected.z < -1 || tmpProjected.z > 1) return null;
  out.x = canvasRect.left + (tmpProjected.x * 0.5 + 0.5) * canvasRect.width;
  out.y = canvasRect.top + (-tmpProjected.y * 0.5 + 0.5) * canvasRect.height;
  return out;
}

function cameraMoved() {
  const elements = camera.matrixWorld.elements;
  for (let i = 0; i < 16; i++) {
    if (Math.abs(elements[i] - hotspotCameraMatrix[i]) > 1e-6) return true;
  }
  return false;
}

function placeHotspot(hotspot, world) {
  if (!hotspot) return;
  const screen = projectToScreen(world, tmpScreen);
  const visible =
    Boolean(screen) &&
    screen.x > canvasRect.left + 18 &&
    screen.x < canvasRect.left + canvasRect.width - 18 &&
    screen.y > canvasRect.top + 18 &&
    screen.y < canvasRect.top + canvasRect.height - 18;
  if (visible !== hotspot.visible) {
    hotspot.visible = visible;
    hotspot.button.classList.toggle("is-visible", visible);
  }
  if (!visible) return;
  if (Math.abs(screen.x - hotspot.x) > 0.5 || Math.abs(screen.y - hotspot.y) > 0.5) {
    hotspot.x = screen.x;
    hotspot.y = screen.y;
    hotspot.button.style.translate = `${screen.x.toFixed(1)}px ${screen.y.toFixed(1)}px`;
  }
}

function updateHotspots(force = false) {
  if (!state.ready || !renderer || !cottage || !details) return;
  camera.updateMatrixWorld();
  if (!force && !hotspotDirty && !cameraMoved()) return;
  hotspotCameraMatrix.set(camera.matrixWorld.elements);
  hotspotDirty = false;
  cottage.group.localToWorld(tmpWorld.set(0, 1.45, 2.25));
  placeHotspot(hotspotDoor, tmpWorld);
  details.group.localToWorld(tmpWorld.set(5.15, BASE_Y + 0.75, 4.8));
  placeHotspot(hotspotFire, tmpWorld);
}

function refreshHotspotCopy() {
  if (hotspotDoor) {
    const open = cottage.doorOpen;
    hotspotDoor.span.textContent = open ? "关门 · close" : "开门 · open";
    hotspotDoor.aria = open ? "关上木门" : "打开木门";
    hotspotDoor.button.setAttribute("aria-label", hotspotDoor.aria);
    hotspotDoor.button.dataset.open = String(open);
  }
  if (hotspotFire) {
    const on = details.isFireOn();
    hotspotFire.span.textContent = on ? "添柴 · fire" : "生火 · light";
    hotspotFire.aria = on ? "熄灭炉火" : "点燃炉火";
    hotspotFire.button.setAttribute("aria-label", hotspotFire.aria);
    hotspotFire.button.dataset.open = String(on);
  }
}

function handleDoorAction() {
  const open = cottage.toggleDoor();
  refreshHotspotCopy();
  showToast(open ? COPY.doorOpened : COPY.doorClosed);
}

function handleFireAction() {
  const on = details.toggleFire();
  refreshHotspotCopy();
  showToast(on ? COPY.fireLit : COPY.fireOut);
}

function raycastInteraction(clientX, clientY) {
  if (!renderer || !canvasRect.width || !canvasRect.height) return null;
  pointer.x = ((clientX - canvasRect.left) / canvasRect.width) * 2 - 1;
  pointer.y = -((clientY - canvasRect.top) / canvasRect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(interactiveRoots, true);
  for (const hit of hits) {
    let object = hit.object;
    while (object) {
      if (object.userData?.interaction) return object.userData.interaction;
      object = object.parent;
    }
  }
  return null;
}

function activateInteraction(type) {
  if (type === "door") handleDoorAction();
  if (type === "fire") handleFireAction();
}

function setupPointer() {
  let down = null;
  let dragging = false;
  let hoverQueued = false;
  let lastHover = 0;

  const updateCursor = (interaction, event) => {
    if (!interaction) {
      canvas.classList.remove("is-hovering");
      cursorLabel.classList.remove("is-visible");
      return;
    }
    canvas.classList.add("is-hovering");
    cursorLabel.textContent = interaction.label;
    cursorLabel.style.left = `${event.clientX}px`;
    cursorLabel.style.top = `${event.clientY}px`;
    cursorLabel.classList.add("is-visible");
  };

  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    down = { x: event.clientX, y: event.clientY, time: performance.now() };
    dragging = false;
    canvas.classList.add("is-dragging");
    hideHint();
  });

  canvas.addEventListener("pointermove", (event) => {
    if (down) {
      if (Math.hypot(event.clientX - down.x, event.clientY - down.y) > 5) {
        dragging = true;
        cursorLabel.classList.remove("is-visible");
        canvas.classList.remove("is-hovering");
      }
      return;
    }
    if (isCoarsePointer) return;
    const now = performance.now();
    if (hoverQueued || now - lastHover < 65) return;
    hoverQueued = true;
    requestAnimationFrame(() => {
      hoverQueued = false;
      lastHover = performance.now();
      const interaction = raycastInteraction(event.clientX, event.clientY);
      updateCursor(interaction, event);
    });
  });

  canvas.addEventListener("pointerup", (event) => {
    canvas.classList.remove("is-dragging");
    const wasDragging = dragging;
    const start = down;
    down = null;
    dragging = false;
    if (!start || wasDragging) return;
    if (performance.now() - start.time > 700) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8) return;
    const interaction = raycastInteraction(event.clientX, event.clientY);
    if (interaction) {
      activateInteraction(interaction.type);
      cursorLabel.classList.remove("is-visible");
      canvas.classList.remove("is-hovering");
    }
  });

  canvas.addEventListener("pointerleave", () => {
    down = null;
    dragging = false;
    canvas.classList.remove("is-dragging", "is-hovering");
    cursorLabel.classList.remove("is-visible");
  });
  canvas.addEventListener("pointercancel", () => {
    down = null;
    dragging = false;
    canvas.classList.remove("is-dragging");
  });
}

function setupUI() {
  timeSwitch.addEventListener("click", (event) => {
    const button = event.target.closest("[data-time]");
    if (!button) return;
    setTimeOfDay(button.dataset.time);
    hideHint();
  });

  viewSwitch.addEventListener("click", (event) => {
    const button = event.target.closest("[data-view]");
    if (!button) return;
    setViewpoint(button.dataset.view);
    hideHint();
  });

  soundToggle.addEventListener("click", async () => {
    try {
      if (!audio) audio = new AmbientAudio();
      if (!audio.enabled) {
        const ok = await audio.enable();
        if (!ok) {
          showToast("这个浏览器暂时无法播放环境声。");
          return;
        }
        soundToggle.setAttribute("aria-pressed", "true");
        soundToggle.setAttribute("aria-label", "关闭环境声音");
        soundToggle.querySelector(".button-label").textContent = "Sound on";
        showToast(COPY.soundOn);
      } else {
        audio.disable();
        soundToggle.setAttribute("aria-pressed", "false");
        soundToggle.setAttribute("aria-label", "开启环境声音");
        soundToggle.querySelector(".button-label").textContent = "Sound off";
        showToast(COPY.soundOff);
      }
    } catch (error) {
      console.warn("Ambient audio unavailable:", error);
      showToast("这个浏览器暂时无法播放环境声。");
    }
  });

  fullscreenToggle.addEventListener("click", async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (_) {
      showToast("当前浏览器禁用了全屏。");
    }
  });

  document.addEventListener("fullscreenchange", () => {
    const active = Boolean(document.fullscreenElement);
    fullscreenToggle.setAttribute("aria-pressed", String(active));
    fullscreenToggle.setAttribute("aria-label", active ? "退出全屏" : "进入全屏");
    fullscreenToggle.querySelector(".button-label").textContent = active ? "Exit full" : "Full screen";
    requestAnimationFrame(refreshCanvasRect);
  });

  window.addEventListener("keydown", (event) => {
    if (event.repeat) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.target.matches("input, textarea, select") || event.target.isContentEditable) return;
    if (event.key === "1") setViewpoint("arrival");
    if (event.key === "2") setViewpoint("porch");
    if (event.key === "3") setViewpoint("tideline");
    if (event.key === "4") setViewpoint("cove");
    if (event.key.toLowerCase() === "t") {
      const index = TIME_ORDER.indexOf(state.currentTime);
      setTimeOfDay(TIME_ORDER[(index + 1) % TIME_ORDER.length]);
    }
    if (event.key.toLowerCase() === "m") soundToggle.click();
    if (event.key.toLowerCase() === "f") fullscreenToggle.click();
  });

  hotspotDoor = createHotspot({
    id: "door",
    label: "开门 · open",
    aria: "打开木门",
    position: new Vector3(0, BASE_Y + 1.45, -1.2 + 2.25),
    onClick: handleDoorAction
  });
  hotspotFire = createHotspot({
    id: "fire",
    label: "添柴 · fire",
    aria: "熄灭炉火",
    position: new Vector3(5.15, BASE_Y + 0.75, 4.8),
    onClick: handleFireAction
  });

  hintTimer = setTimeout(hideHint, 15000);
}

function createRenderer() {
  renderer = new WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    powerPreference: "high-performance",
    stencil: false
  });
  renderer.setClearColor(new Color("#0b2023"), 1);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  // The composer issues several render passes per frame; accumulate their
  // counters so the debug readout reflects the whole frame, not the last pass.
  renderer.info.autoReset = false;
}

function createComposer() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const dpr = Math.min(window.devicePixelRatio || 1, 1.65);
  renderer.setPixelRatio(dpr);
  renderer.setSize(width, height, false);

  const size = renderer.getDrawingBufferSize(new Vector2());
  const renderTarget = new WebGLRenderTarget(size.x, size.y, {
    type: HalfFloatType,
    samples: 4,
    stencilBuffer: false
  });
  composer = new EffectComposer(renderer, renderTarget);
  composer.setPixelRatio(dpr);
  composer.setSize(width, height);
  const renderPass = new RenderPass(scene, camera);
  bloom = new UnrealBloomPass(new Vector2(width, height), 0.4, 0.68, 0.8);
  const outputPass = new OutputPass();
  const gradePass = new ShaderPass(GradeShader);
  composer.addPass(renderPass);
  composer.addPass(bloom);
  composer.addPass(outputPass);
  composer.addPass(gradePass);
  state.maxPixelRatio = dpr;
  state.quality = dpr;
}

function resize() {
  if (!renderer || !camera) return;
  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.aspect = width / height;
  if (!cameraAnim && currentViewId) {
    const viewpoint = VIEWPOINTS.find((v) => v.id === currentViewId);
    if (viewpoint) camera.fov = responsiveFov(viewpoint.fov);
  }
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
  composer.setSize(width, height);
  refreshCanvasRect();
  updateProjectionScale();
}

function setupResize() {
  let timeout;
  window.addEventListener("resize", () => {
    clearTimeout(timeout);
    timeout = setTimeout(resize, 120);
  });
  window.addEventListener("orientationchange", () => {
    clearTimeout(timeout);
    timeout = setTimeout(resize, 220);
  });
  window.visualViewport?.addEventListener("resize", refreshCanvasRect);
}

function applyQuality(pixelRatio) {
  if (!renderer || !composer) return;
  renderer.setPixelRatio(pixelRatio);
  composer.setPixelRatio(pixelRatio);
  resize();
  atmosphere?.setPixelRatio(pixelRatio);
  state.quality = pixelRatio;
  if (bloom && state.grading) {
    bloom.strength = state.grading.bloom.strength * state.bloomScale;
  }
}

function adaptQuality(now) {
  if (now - lastAdaptCheck < 2600) return;
  lastAdaptCheck = now;
  if (fpsSamples.length < 24) return;
  const avg = fpsSamples.reduce((a, b) => a + b, 0) / fpsSamples.length;
  fpsSamples = [];
  const current = renderer.getPixelRatio();
  let next = current;
  let changed = false;

  if (avg < 43 && now - lastQualityChange > 6000) {
    if (current > 1.001) {
      next = Math.max(1, current - 0.35);
      changed = true;
    }
    if (avg < 32 && state.bloomScale > 0.6) {
      state.bloomScale = Math.max(0.6, state.bloomScale * 0.85);
      changed = true;
    }
  } else if (avg > 57 && now - lastQualityChange > 15000) {
    if (current < state.maxPixelRatio - 0.01) {
      next = Math.min(state.maxPixelRatio, current + 0.2);
      changed = true;
    }
    if (state.bloomScale < 1) {
      state.bloomScale = Math.min(1, state.bloomScale + 0.12);
      changed = true;
    }
  }

  if (!changed) return;
  lastQualityChange = now;
  if (next !== current) {
    applyQuality(next);
  } else if (bloom && state.grading) {
    bloom.strength = state.grading.bloom.strength * state.bloomScale;
  }
}

function animate(now) {
  requestAnimationFrame(animate);
  if (document.hidden) {
    lastFrame = now;
    return;
  }
  const rawDt = (now - lastFrame) / 1000;
  lastFrame = now;
  const dt = Math.min(rawDt, 0.05);
  elapsed += dt;

  if (!state.ready) {
    controls.update();
    composer.render();
    return;
  }

  if (state.transition) {
    state.transition.time += dt;
    const t = Math.min(1, state.transition.time / state.transition.duration);
    const eased = easeInOutCubic(t);
    mixPalette(state.grading, state.transition.from, state.transition.to, eased);
    applyGrading(state.grading);
    renderer.shadowMap.needsUpdate = true;
    if (t >= 1) {
      state.transition = null;
      state.grading = cloneValue(PREPARED[state.currentTime]);
      applyGrading(state.grading);
    }
  }

  if (cameraAnim) {
    updateCameraTween(now);
  } else {
    controls.update();
  }
  const ambientDt = dt * (prefersReducedMotion ? 0.12 : 1);
  ambientElapsed += ambientDt;
  atmosphere.update(ambientDt, ambientElapsed);
  ocean.update(ambientElapsed);
  terrain.update(ambientDt, ambientElapsed);
  cottage.update(dt, elapsed);
  details.update(ambientDt, ambientElapsed);
  cove?.update(ambientDt, ambientElapsed);
  nature.update(ambientDt, ambientElapsed);

  // Only rebuild the shadow map when something that casts a shadow is moving.
  doorAmount = damp(doorAmount, cottage.doorOpenAmount, 12, dt);
  if (Math.abs(cottage.doorOpenAmount - doorAmount) > 0.002 || firstFrames < 4) {
    renderer.shadowMap.needsUpdate = true;
  }
  firstFrames++;

  updateHotspots();
  renderer.info.reset();
  composer.render();

  const frameMs = rawDt * 1000;
  if (frameMs > 0 && frameMs < 200) {
    fpsSamples.push(1000 / frameMs);
    if (fpsSamples.length > 90) fpsSamples.shift();
    state.fps = fpsSamples.reduce((a, b) => a + b, 0) / fpsSamples.length;
  }
  state.drawCalls = renderer.info.render.calls;
  state.triangles = renderer.info.render.triangles;
  adaptQuality(now);
  updateDebug(now);
}

let debugEl;
let lastDebugUpdate = 0;
function updateDebug(now) {
  if (!debugEnabled) return;
  if (!debugEl) {
    debugEl = document.createElement("div");
    debugEl.className = "debug-panel";
    document.body.appendChild(debugEl);
  }
  if (now - lastDebugUpdate < 500) return;
  lastDebugUpdate = now;
  debugEl.textContent = `${Math.round(state.fps)} fps · ${state.drawCalls} calls · ${Math.round(state.triangles / 1000)}k tris · dpr ${state.quality.toFixed(2)}`;
}

async function boot() {
  try {
    if (!canvas) throw new Error("Canvas not found");
    createRenderer();
    scene = new Scene();
    camera = new PerspectiveCamera(responsiveFov(VIEWPOINTS[0].fov), window.innerWidth / window.innerHeight, 0.1, 1200);
    camera.position.set(...VIEWPOINTS[0].position);
    raycaster = new Raycaster();
    controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...VIEWPOINTS[0].target);
    controls.enableDamping = true;
    controls.dampingFactor = 0.055;
    controls.rotateSpeed = 0.55;
    controls.zoomSpeed = 0.8;
    controls.enablePan = false;
    controls.minDistance = 7.2;
    controls.maxDistance = 46;
    controls.minPolarAngle = 0.16;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.update();
    createComposer();
    setupResize();
    setupUI();
    setupPointer();
    refreshCanvasRect();

    setLoader(0.08, "LISTENING TO THE TIDE");
    await nextFrame();

    const textures = buildTextures(renderer);
    setLoader(0.26, "MIXING LIME AND SALT");
    await nextFrame();

    atmosphere = new Atmosphere(scene, renderer, textures, camera);
    atmosphere.setPixelRatio(renderer.getPixelRatio());
    ocean = new Ocean(scene, PREPARED.golden);
    setLoader(0.43, "RAISING THE HORIZON");
    await nextFrame();

    terrain = createTerrain(scene, textures);
    setLoader(0.6, "CARVING THE CLIFF");
    await nextFrame();

    cottage = new Cottage(scene, textures);
    setLoader(0.76, "FITTING THE WINDOWS");
    await nextFrame();

cove = createCove(scene, textures);
  setLoader(0.68, "CUTTING THE COVE STEPS");
  await nextFrame();
  nature = createNature(scene, textures);
  details = createDetails(scene, textures);
  interactiveRoots.push(...cottage.interactables, ...details.interactables);

    // Bake every static cluster by material. Animated parts (door, cat,
    // weathervane, lanterns, flames, gulls, boats) stay separate.
    scene.updateMatrixWorld(true);
    const cottageExclusions = [
      cottage.doorPivot,
      cottage.cat,
      cottage.weatherVane,
      ...cottage.lanterns.map((lantern) => lantern.group)
    ];
    mergeStats = {
      terrain: mergeStatic(terrain.group, [], "terrain-static"),
      cottage: mergeStatic(cottage.group, cottageExclusions, "cottage-static"),
      details: mergeStatic(details.group, details.dynamicRoots, "shore-static"),
      cove: mergeStatic(cove.group, cove.dynamicRoots, "cove-static"),
      nature: mergeStatic(nature.group, [nature.tree.canopy, nature.foam], "nature-static")
    };
    for (const boat of details.mergeExtras) {
      mergeStats[boat.name || "boat"] = mergeStatic(boat, [], "boat-static");
    }
    mergeStats.foam = mergeStatic(nature.foam, [], "foam-static");
    mergeStats.canopy = mergeStatic(nature.tree.canopy, [], "tree-canopy");

    setLoader(0.9, "LIGHTING THE LANTERNS");
    await nextFrame();

    state.grading = cloneValue(PREPARED.golden);
    applyGrading(state.grading);
    if (details.interactables[0]) details.interactables[0].userData.interaction = { type: "fire", label: "生火 / 熄火 炉火" };
    for (const obj of cottage.interactables) {
      if (obj.userData.interaction) obj.userData.interaction.label = "开门 / 关门";
    }
    updateProjectionScale();
    setViewpoint("arrival", { instant: true });
    refreshHotspotCopy();
    setLoader(0.94, "COMPILING THE LIGHT");
    try {
      if (
        typeof renderer.compileAsync === "function" &&
        renderer.extensions.has("KHR_parallel_shader_compile")
      ) {
        await renderer.compileAsync(scene, camera);
      } else {
        renderer.compile(scene, camera);
      }
    } catch (error) {
      console.warn("Async shader compile unavailable, falling back:", error);
      renderer.compile(scene, camera);
    }
    setLoader(1, "WELCOME TO WREN'S REST");
    composer.render();
    await nextFrame();

    state.ready = true;
    firstFrames = 0;
    document.body.classList.add("is-ready");
    window.setTimeout(() => {
      updateHotspots(true);
    }, 800);
    updateProjectionScale();
    updateHotspots(true);
    requestAnimationFrame(animate);
    updateDebug(performance.now());
  } catch (error) {
    console.error("Salt & Cedar failed to start:", error);
    if (fallback) {
      fallback.hidden = false;
      const detail = fallback.querySelector("#fallback-detail") || fallback.querySelector("p:not(.eyebrow)");
      if (detail) detail.textContent = `场景初始化失败：${error.message}`;
    }
    if (loaderStatus) loaderStatus.textContent = "THE SHORE COULD NOT BE BUILT";
  }
}

window.addEventListener("error", (event) => {
  console.error("Runtime error:", event.error || event.message);
});

document.addEventListener("visibilitychange", () => {
  lastFrame = performance.now();
  fpsSamples = [];
});

if (canvas) {
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    showToast("图形上下文丢失，正在等待恢复…", 6000);
  });
  canvas.addEventListener("webglcontextrestored", () => {
    window.location.reload();
  });
}

// Debug / QA surface, also useful for the project self-check.
window.__SALT_CEDAR__ = {
  get ready() { return state.ready; },
  get state() { return state; },
  get debug() {
    return { renderer, composer, scene, camera, controls, atmosphere, ocean, terrain, cottage, nature, details, cove, bloom, mergeStats };
  },
  measure() {
    if (!renderer || !scene || !camera) return null;
    const previous = renderer.info.autoReset;
    renderer.info.autoReset = false;
    renderer.info.reset();
    renderer.render(scene, camera);
    const info = {
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures
    };
    renderer.info.autoReset = previous;
    return info;
  },
  setTime: (name) => setTimeOfDay(name, { instant: false }),
  setTimeInstant: (name) => setTimeOfDay(name, { instant: true }),
  setView: (id) => setViewpoint(id),
  openDoor: () => handleDoorAction(),
  toggleFire: () => handleFireAction(),
  getSnapshot: () => ({
    ready: state.ready,
    time: state.currentTime,
    fps: state.fps,
    calls: state.drawCalls,
    triangles: state.triangles,
    quality: state.quality,
    doorOpen: cottage?.doorOpen ?? null,
    fireOn: details?.isFireOn() ?? null,
    camera: camera ? camera.position.toArray() : null,
    target: controls ? controls.target.toArray() : null
  })
};

boot();
