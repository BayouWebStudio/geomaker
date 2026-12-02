// GeoMaker app shell: canvas lifecycle, render loop, state, sharing, export.
//
// UI model: the canvas is the app. A floating dock opens one bottom sheet at a
// time — Patterns (visual previews of every generator), Style (palette cards +
// finish), Tune (seed + the current pattern's controls) — so the artwork stays
// visible and live while you change anything.

import { createRng, randomSeedString } from './core/rng.js';
import { createNoise } from './core/noise.js';
import { PALETTES, getPalette } from './core/palettes.js';
import { adjustSaturation } from './core/util.js';
import { ALGORITHMS, algoById } from './algos/index.js';
import { buildControls } from './ui.js';

const STORAGE_KEY = 'geomaker-state-v1';

// global post-processing controls, applied on top of every algorithm
const LOOK_SCHEMA = [
  { key: 'sat', label: 'Saturation', type: 'range', min: 0, max: 1.5, step: 0.05, value: 1 },
  { key: 'weight', label: 'Line weight', type: 'range', min: 0.3, max: 3, step: 0.05, value: 1 },
  { key: 'grain', label: 'Paper grain', type: 'range', min: 0, max: 0.6, step: 0.02, value: 0 },
  { key: 'vignette', label: 'Vignette', type: 'range', min: 0, max: 0.5, step: 0.02, value: 0 },
  {
    key: 'sym', label: 'Touch symmetry — mirrors your drags like a kaleidoscope', type: 'chips', value: 'off',
    options: [
      { value: 'off', label: 'off' },
      { value: '2', label: '2×' },
      { value: '3', label: '3×' },
      { value: '4', label: '4×' },
      { value: '6', label: '6×' },
      { value: '8', label: '8×' },
      { value: '12', label: '12×' },
    ],
  },
];

const PANES = ['patterns', 'style', 'tune', 'export'];
const CATEGORIES = ['All', 'Touch', 'Japanese', 'Geometric', 'Organic', 'Fractal', 'Saved'];
const GROUP_ORDER = ['Japanese', 'Geometric', 'Organic', 'Fractal'];
const SYM_CYCLE = ['off', '2', '4', '6', '8', '12'];

const canvas = document.getElementById('art');
const ctx = canvas.getContext('2d');
const fxCanvas = document.getElementById('fx');
const fxCtx = fxCanvas.getContext('2d');
const touchCanvas = document.getElementById('touch-fx');
const touchCtx = touchCanvas.getContext('2d');

// Algorithms draw into this offscreen buffer; the visible canvas only ever
// receives finished blits. That way slider scrubs never flash the bare
// background — the old art holds until the new render has content.
const buffer = document.createElement('canvas');
const bctx = buffer.getContext('2d');

function blit() {
  ctx.drawImage(buffer, 0, 0);
}

// Count the real drawing calls made on the buffer. Many generators stay
// "live" forever so they can react to touch, returning true from frame() while
// drawing nothing; counting lets the loop notice an idle piece and sleep
// instead of re-blitting a full-screen canvas 60 times a second.
const drawOps = { n: 0 };
for (const k of ['fill', 'stroke', 'fillRect', 'strokeRect', 'clearRect', 'drawImage', 'putImageData', 'fillText', 'strokeText']) {
  const orig = bctx[k];
  bctx[k] = function () {
    drawOps.n++;
    return orig.apply(this, arguments);
  };
}

const els = {
  showUi: document.getElementById('show-ui'),
  fav: document.getElementById('btn-fav'),
  immerse: document.getElementById('btn-immerse'),
  aboutBtn: document.getElementById('btn-about'),
  sheet: document.getElementById('sheet'),
  sheetGrab: document.getElementById('sheet-grab'),
  sheetScroller: document.getElementById('sheet-scroller'),
  panes: {
    patterns: document.getElementById('pane-patterns'),
    style: document.getElementById('pane-style'),
    tune: document.getElementById('pane-tune'),
    export: document.getElementById('pane-export'),
  },
  tabs: {
    patterns: document.getElementById('tab-patterns'),
    style: document.getElementById('tab-style'),
    tune: document.getElementById('tab-tune'),
    export: document.getElementById('tab-export'),
  },
  patternChips: document.getElementById('pattern-chips'),
  patternGrid: document.getElementById('pattern-grid'),
  favPane: document.getElementById('fav-pane'),
  favGrid: document.getElementById('fav-grid'),
  favEmpty: document.getElementById('fav-empty'),
  paletteGrid: document.getElementById('palette-grid'),
  look: document.getElementById('look-controls'),
  params: document.getElementById('param-controls'),
  tuneName: document.getElementById('tune-name'),
  algoDesc: document.getElementById('algo-desc'),
  algoHint: document.getElementById('algo-hint'),
  seed: document.getElementById('seed-input'),
  dice: document.getElementById('seed-dice'),
  regen: document.getElementById('btn-regen'),
  play: document.getElementById('btn-play'),
  link: document.getElementById('btn-link'),
  shuffle: document.getElementById('btn-shuffle'),
  save: document.getElementById('btn-export'),
  exportControls: document.getElementById('export-controls'),
  exportNote: document.getElementById('export-note'),
  exportVesica: document.getElementById('export-vesica'),
  patternsVesica: document.getElementById('patterns-vesica'),
  aboutGetApp: document.getElementById('about-get-app'),
  toast: document.getElementById('toast'),
  about: document.getElementById('about'),
  aboutClose: document.getElementById('about-close'),
  aboutVesica: document.getElementById('about-vesica'),
  nudge: document.getElementById('nudge'),
  nudgeClose: document.getElementById('nudge-close'),
  nudgeGet: document.getElementById('nudge-get'),
  nudgeLater: document.getElementById('nudge-later'),
  touchBar: document.getElementById('touch-bar'),
  touchHint: document.getElementById('touch-hint'),
  touchSym: document.getElementById('btn-touch-sym'),
  touchReset: document.getElementById('btn-touch-reset'),
};

const FAVS_KEY = 'geomaker-favs-v1';

// Public URL of the hosted web app: share links open the exact piece there
// (same seed, same art), in any browser.
const SHARE_BASE = 'https://vesica.studio/geomaker/app/';
const EXPORT_KEY = 'geomaker-export-v1';

const state = {
  algoId: ALGORITHMS[0].id,
  seed: randomSeedString(),
  paletteName: PALETTES[0].name,
  params: {}, // per-algorithm overrides: { algoId: { key: value } }
  look: { sat: 1, weight: 1, grain: 0, vignette: 0, sym: 'off' },
};

// "Line weight" lever: scale every stroke width the generators set, without
// touching any generator code. Shadows lineWidth on the context instance with
// a scaling accessor — generators read back the value they set, while the
// real (prototype) accessor underneath receives the scaled width.
const nativeLineWidth = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'lineWidth');
function applyLineWeight(context, mul) {
  if (mul === 1) {
    delete context.lineWidth; // fall back to the untouched prototype accessor
    return;
  }
  let logical = nativeLineWidth.get.call(context);
  Object.defineProperty(context, 'lineWidth', {
    configurable: true,
    get: () => logical,
    set(v) {
      logical = v;
      nativeLineWidth.set.call(context, v * mul);
    },
  });
}

function adjustedPalette() {
  const base = getPalette(state.paletteName);
  if (state.look.sat === 1) return base;
  return {
    ...base,
    bg: adjustSaturation(base.bg, state.look.sat),
    colors: base.colors.map((c) => adjustSaturation(c, state.look.sat)),
  };
}

let instance = null;
let playing = false;
let finished = false;
let idle = false; // live but drawing nothing: the loop sleeps until the next touch
let idleFrames = 0;
const IDLE_AFTER = 20;

// Everything needed to rebuild the piece on screen somewhere else (a bigger
// export canvas, a reopened favorite): the inputs the instance was created
// with, how many frames it has run, and every touch it received, stamped with
// the frame it arrived on. Generators are deterministic in (frames, touches),
// so replaying the log reproduces the art exactly.
let session = null;
const LOG_CAP = 12000;

// `detail` = output pixels per CSS pixel for pixel-field generators: 1 on
// screen (fast enough to drag), the full export scale when saving large.
function makeInstance(targetCtx, s, detail = 1) {
  const rng = createRng(`${s.seed}::${s.algo.id}`);
  const noise = createNoise(rng);
  targetCtx.fillStyle = s.palette.bg;
  targetCtx.fillRect(0, 0, s.w, s.h);
  applyLineWeight(targetCtx, s.weight);
  return s.algo.create({ ctx: targetCtx, width: s.w, height: s.h, rng, noise, palette: s.palette, params: s.params, detail });
}

function stepFrame() {
  session.frames++;
  return instance.frame();
}

// event = [frame, type (0 down, 1 move, 2 up), a, b, c, d, mirror]
function applyEvent(inst, ev) {
  if (ev[1] === 0) inst.onDown?.(ev[2], ev[3], ev[6]);
  else if (ev[1] === 1) inst.onMove?.(ev[2], ev[3], ev[4], ev[5], ev[6]);
  else inst.onUp?.(ev[2], ev[3], ev[4], ev[6]);
}

const r1 = (v) => Math.round(v * 10) / 10;

function sendEvent(type, a, b, c, d, k) {
  const ev = [session.frames, type, r1(a), r1(b), r1(c), r1(d), k];
  applyEvent(instance, ev);
  if (session.log.length < LOG_CAP) session.log.push(ev);
  else session.overflow = true;
}

function wake() {
  idle = false;
  idleFrames = 0;
  playing = true;
  if (finished) {
    // touching a finished piece wakes it: the instance decides whether it
    // still has anything to do (it returns false again if truly done)
    finished = false;
  }
  setPlayButton();
}

function schemaDefaults(algo) {
  const out = {};
  for (const def of algo.params) out[def.key] = def.value;
  return out;
}

function currentParams(algo) {
  return { ...schemaDefaults(algo), ...(state.params[algo.id] || {}) };
}

function screenScale() {
  return Math.min(window.devicePixelRatio || 1, 2);
}

function fitCanvas() {
  const dpr = screenScale();
  const w = window.innerWidth;
  const h = window.innerHeight;
  const pw = Math.round(w * dpr);
  const ph = Math.round(h * dpr);
  for (const c of [canvas, fxCanvas, touchCanvas, buffer]) {
    // setting width clears a canvas — only do it when the size truly changed,
    // so same-size regenerations keep the old art on screen until the blit
    if (c.width !== pw || c.height !== ph) {
      c.width = pw;
      c.height = ph;
    }
    if (c.style) {
      c.style.width = w + 'px';
      c.style.height = h + 'px';
    }
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0); // visible canvas: pixel-exact blits only
  touchCtx.setTransform(dpr, 0, 0, dpr, 0, 0); // crisp CSS-px touch ripples
  bctx.setTransform(dpr, 0, 0, dpr, 0, 0); // algorithms draw in CSS px
  return { w, h, dpr };
}

// Grain + vignette live on the #fx canvas (blend mode: overlay). Neutral gray
// (128) is a no-op under overlay, so grain speckles around 128 and the
// vignette pulls toward black at the edges.
function updateFx() {
  paintFx(fxCtx, fxCanvas.width, fxCanvas.height, 1);
}

// k = how many output pixels one screen pixel covers (exports paint the same
// grain, enlarged, so a 4K save matches what was on screen)
function paintFx(fxCtx, w, h, k) {
  const { grain, vignette } = state.look;
  fxCtx.setTransform(1, 0, 0, 1, 0, 0);
  fxCtx.clearRect(0, 0, w, h);
  if (grain <= 0 && vignette <= 0) return;

  if (grain > 0) {
    const rng = createRng(`${state.seed}::fx`);
    const tile = document.createElement('canvas');
    tile.width = 192;
    tile.height = 192;
    const tctx = tile.getContext('2d');
    const img = tctx.createImageData(192, 192);
    for (let i = 0; i < img.data.length; i += 4) {
      const g = Math.max(0, Math.min(255, 128 + (rng.random() - 0.5) * 255 * grain));
      img.data[i] = img.data[i + 1] = img.data[i + 2] = g;
      img.data[i + 3] = 255;
    }
    tctx.putImageData(img, 0, 0);
    fxCtx.save();
    fxCtx.imageSmoothingEnabled = false;
    fxCtx.scale(k, k);
    fxCtx.fillStyle = fxCtx.createPattern(tile, 'repeat');
    fxCtx.fillRect(0, 0, w / k + 1, h / k + 1);
    fxCtx.restore();
  } else {
    fxCtx.fillStyle = '#808080';
    fxCtx.fillRect(0, 0, w, h);
  }

  if (vignette > 0) {
    const r = Math.hypot(w, h) / 2;
    const grad = fxCtx.createRadialGradient(w / 2, h / 2, r * 0.45, w / 2, h / 2, r * 1.05);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(0,0,0,${vignette * 0.9})`);
    fxCtx.fillStyle = grad;
    fxCtx.fillRect(0, 0, w, h);
  }
}

function setPlayButton() {
  const label = finished || idle ? 'Replay' : playing ? 'Pause' : 'Resume';
  els.play.textContent = label;
  els.play.title = `${label} (P)`;
}

let lastRegen = 0;

// `replay` (optional) = { log, frames } from a saved favorite: the touches are
// re-applied so a piece that was shaped by hand reopens the way it was saved.
function regenerate(replay) {
  const algo = algoById(state.algoId);
  const { w, h, dpr } = fitCanvas();
  // the seed is namespaced per algorithm (see makeInstance) so switching
  // algos gives fresh compositions
  session = {
    algo, w, h, palette: adjustedPalette(), params: currentParams(algo),
    seed: state.seed, weight: state.look.weight, frames: 0, log: [], overflow: false,
  };
  instance = makeInstance(bctx, session);
  finished = false;
  playing = true;
  idle = false;
  idleFrames = 0;
  pointer = null;
  const t0 = performance.now();
  if (replay && replay.w === w && replay.h === h) {
    // same canvas size as when it was saved, so the coordinates still line up
    for (const ev of replay.log) {
      while (session.frames < ev[0] && performance.now() - t0 < 1500) stepFrame();
      applyEvent(instance, ev);
      session.log.push(ev);
    }
    while (session.frames < replay.frames && performance.now() - t0 < 1500) stepFrame();
    stepFrame();
  } else {
    // pump the new render synchronously for up to ~70ms before showing it:
    // one-shot patterns finish outright (live slider scrubbing, no flash) and
    // progressive ones get a visible head start instead of a bare background
    for (let i = 0; i < 240 && performance.now() - t0 < 70; i++) {
      if (stepFrame() === false) {
        finished = true;
        playing = false;
        break;
      }
    }
  }
  blit();
  lastRegen = performance.now();
  canvas.style.cursor = algo.interactive ? 'crosshair' : 'default';
  updateTouchBar();
  setPlayButton();
  updateFx();
  updateHash();
  persist();
}

// ---- floating touch HUD + live touch-ripple & symmetry-guide overlay ----

function updateTouchBar() {
  if (!els.touchBar) return;
  const algo = algoById(state.algoId);
  if (!algo.interactive) {
    els.touchBar.hidden = true;
    return;
  }
  els.touchBar.hidden = false;
  els.touchHint.textContent = algo.hint || 'Touch & drag to shape';
  const showSym = !!algo.symmetry;
  els.touchSym.hidden = !showSym;
  if (showSym) {
    const sym = state.look.sym;
    const on = sym !== 'off';
    els.touchSym.textContent = on ? `${sym}×` : 'Sym';
    els.touchSym.classList.toggle('active', on);
  }
  els.touchReset.hidden = !(session && session.log.length > 0);
}

const touchRipples = []; // { x, y, t0, r0, r1 }
let touchTrail = []; // recent [x, y, t] points for active pointer
let guideAlpha = 0;
let touchFxRunning = false;

function spawnRipple(x, y, r0 = 8, r1 = 44) {
  if (touchRipples.length > 48) touchRipples.shift();
  touchRipples.push({ x, y, t0: performance.now(), r0, r1 });
  kickTouchFx();
}

function kickTouchFx() {
  if (touchFxRunning) return;
  touchFxRunning = true;
  requestAnimationFrame(drawTouchFx);
}

function drawTouchFx(now) {
  const w = window.innerWidth;
  const h = window.innerHeight;
  touchCtx.clearRect(0, 0, w, h);

  const algo = algoById(state.algoId);
  const symN = algo.symmetry ? parseInt(state.look.sym, 10) || 1 : 1;
  const targetGuide = pointer && symN > 1 ? 1 : 0;
  guideAlpha += (targetGuide - guideAlpha) * 0.22;
  if (Math.abs(targetGuide - guideAlpha) < 0.01) guideAlpha = targetGuide;

  // delicate kaleidoscope symmetry spokes while actively dragging in symmetry mode
  if (guideAlpha > 0.01 && symN > 1) {
    const cx = w / 2;
    const cy = h / 2;
    const maxR = Math.hypot(cx, cy);
    touchCtx.save();
    touchCtx.strokeStyle = `rgba(69, 212, 168, ${(0.16 * guideAlpha).toFixed(3)})`;
    touchCtx.lineWidth = 1;
    touchCtx.setLineDash([4, 6]);
    touchCtx.beginPath();
    for (let k = 0; k < symN; k++) {
      const a = (k * 2 * Math.PI) / symN;
      touchCtx.moveTo(cx, cy);
      touchCtx.lineTo(cx + Math.cos(a) * maxR, cy + Math.sin(a) * maxR);
    }
    touchCtx.stroke();
    touchCtx.setLineDash([]);
    touchCtx.beginPath();
    touchCtx.arc(cx, cy, 4, 0, Math.PI * 2);
    touchCtx.fillStyle = `rgba(69, 212, 168, ${(0.45 * guideAlpha).toFixed(3)})`;
    touchCtx.fill();
    touchCtx.restore();
  }

  // expanding ink-touch ripples
  for (let i = touchRipples.length - 1; i >= 0; i--) {
    const rp = touchRipples[i];
    const p = (now - rp.t0) / 340;
    if (p >= 1) {
      touchRipples.splice(i, 1);
      continue;
    }
    const ease = 1 - Math.pow(1 - p, 3);
    const r = rp.r0 + (rp.r1 - rp.r0) * ease;
    const alpha = (1 - p) * 0.55;
    touchCtx.beginPath();
    touchCtx.arc(rp.x, rp.y, r, 0, Math.PI * 2);
    touchCtx.strokeStyle = `rgba(69, 212, 168, ${alpha.toFixed(3)})`;
    touchCtx.lineWidth = 1.5;
    touchCtx.stroke();
  }

  // soft active touch reticle + short directional ribbon (and mirrors)
  touchTrail = touchTrail.filter((pt) => now - pt[2] < 180);
  if (touchTrail.length > 1) {
    const drawRibbon = (pts) => {
      for (let i = 1; i < pts.length; i++) {
        const age = 1 - (now - pts[i][2]) / 180;
        touchCtx.beginPath();
        touchCtx.moveTo(pts[i - 1][0], pts[i - 1][1]);
        touchCtx.lineTo(pts[i][0], pts[i][1]);
        touchCtx.strokeStyle = `rgba(69, 212, 168, ${(age * 0.32).toFixed(3)})`;
        touchCtx.lineWidth = 1.5 + age * 1.5;
        touchCtx.lineCap = 'round';
        touchCtx.stroke();
      }
    };
    if (symN <= 1) {
      drawRibbon(touchTrail);
    } else {
      const cx = w / 2;
      const cy = h / 2;
      for (let k = 0; k < symN; k++) {
        const a = (k * 2 * Math.PI) / symN;
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        const mpts = touchTrail.map(([px, py, t]) => [
          cx + (px - cx) * cos - (py - cy) * sin,
          cy + (px - cx) * sin + (py - cy) * cos,
          t,
        ]);
        drawRibbon(mpts);
      }
    }
  }

  if (pointer) {
    forEachMirror(pointer.lastX, pointer.lastY, 0, 0, (xk, yk, _dx, _dy, k) => {
      touchCtx.beginPath();
      touchCtx.arc(xk, yk, k === 0 ? 15 : 10, 0, Math.PI * 2);
      touchCtx.strokeStyle = k === 0 ? 'rgba(69, 212, 168, 0.72)' : 'rgba(69, 212, 168, 0.36)';
      touchCtx.lineWidth = k === 0 ? 1.5 : 1.1;
      touchCtx.stroke();
      touchCtx.beginPath();
      touchCtx.arc(xk, yk, 2.4, 0, Math.PI * 2);
      touchCtx.fillStyle = k === 0 ? 'rgba(232, 255, 246, 0.9)' : 'rgba(69, 212, 168, 0.55)';
      touchCtx.fill();
    });
  }

  if (pointer || touchRipples.length > 0 || touchTrail.length > 0 || guideAlpha > 0.01) {
    requestAnimationFrame(drawTouchFx);
  } else {
    touchFxRunning = false;
  }
}

// ---- canvas pointer interaction (algorithms opt in via onDown/onMove/onUp) ----

let pointer = null;
function canvasXY(e) {
  const r = canvas.getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top];
}

// kaleidoscope input: replay a pointer event N ways around the canvas centre.
// Only algorithms that declare `symmetry: true` receive mirrored calls; the
// mirror index k lets them keep per-mirror drag state.
function forEachMirror(x, y, dx, dy, fn) {
  const algo = algoById(state.algoId);
  const N = algo.symmetry ? parseInt(state.look.sym, 10) || 1 : 1;
  if (N <= 1) {
    fn(x, y, dx, dy, 0);
    return;
  }
  const cx = window.innerWidth / 2;
  const cy = window.innerHeight / 2;
  for (let k = 0; k < N; k++) {
    const a = (k * 2 * Math.PI) / N;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    fn(
      cx + (x - cx) * cos - (y - cy) * sin,
      cy + (x - cx) * sin + (y - cy) * cos,
      dx * cos - dy * sin,
      dx * sin + dy * cos,
      k
    );
  }
}

canvas.addEventListener('pointerdown', (e) => {
  if (!instance || !(instance.onDown || instance.onMove || instance.onUp)) return;
  const [x, y] = canvasXY(e);
  if (pointer) return; // one finger drives the piece; a second touch is ignored
  pointer = { lastX: x, lastY: y, dist: 0, hapticMark: 0, id: e.pointerId };
  document.body.classList.add('touching');
  canvas.setPointerCapture?.(e.pointerId);
  wake(); // resume the loop so interactive redraws are shown
  haptic('LIGHT'); // tactile feedback for the touch interaction
  touchTrail = [[x, y, performance.now()]];
  forEachMirror(x, y, 0, 0, (xk, yk, _dx, _dy, k) => {
    spawnRipple(xk, yk, 8, k === 0 ? 48 : 32);
    if (instance.onDown) sendEvent(0, xk, yk, 0, 0, k);
  });
  kickTouchFx();
  updateTouchBar();
  e.preventDefault();
});
canvas.addEventListener('pointermove', (e) => {
  if (!pointer || !instance || e.pointerId !== pointer.id) return;
  const [x, y] = canvasXY(e);
  const dx = x - pointer.lastX;
  const dy = y - pointer.lastY;
  if (dx === 0 && dy === 0) return;
  pointer.dist += Math.hypot(dx, dy);
  if (pointer.dist - pointer.hapticMark >= 180) {
    pointer.hapticMark = pointer.dist;
    haptic('LIGHT');
  }
  pointer.lastX = x;
  pointer.lastY = y;
  touchTrail.push([x, y, performance.now()]);
  if (touchTrail.length > 18) touchTrail.shift();
  kickTouchFx();
  idleFrames = 0;
  if (idle) wake();
  if (instance.onMove) forEachMirror(x, y, dx, dy, (xk, yk, dxk, dyk, k) => sendEvent(1, xk, yk, dxk, dyk, k));
});
function endPointer(e) {
  if (!pointer || !instance || e.pointerId !== pointer.id) return;
  const [x, y] = canvasXY(e);
  const dist = pointer.dist;
  pointer = null;
  document.body.classList.remove('touching');
  wake();
  if (instance.onUp) forEachMirror(x, y, 0, 0, (xk, yk, _dx, _dy, k) => sendEvent(2, xk, yk, dist, 0, k));
  updateTouchBar();
  kickTouchFx();
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);

function tick() {
  requestAnimationFrame(tick);
  if (!playing || !instance || finished || idle || exporting) return;
  const before = drawOps.n;
  if (stepFrame() === false) {
    finished = true;
    playing = false;
    setPlayButton();
  }
  if (drawOps.n !== before) {
    idleFrames = 0;
    blit();
  } else if (!pointer && ++idleFrames >= IDLE_AFTER) {
    // nothing drawn for a while and no finger down: sleep until the next touch
    idle = true;
    idleFrames = 0;
    setPlayButton();
  }
}

// ---- state <-> url hash / localStorage ----

function updateHash() {
  const algo = algoById(state.algoId);
  const qs = new URLSearchParams();
  qs.set('a', state.algoId);
  qs.set('s', state.seed);
  qs.set('p', state.paletteName);
  const params = currentParams(algo);
  for (const [k, v] of Object.entries(params)) qs.set('p_' + k, String(v));
  for (const def of LOOK_SCHEMA) qs.set('g_' + def.key, String(state.look[def.key]));
  history.replaceState(null, '', '#' + qs.toString());
}

function coerce(def, raw) {
  if (def.type === 'checkbox') return raw === 'true' || raw === '1';
  if (def.type === 'select' || def.type === 'chips') {
    return def.options.some((o) => String(o.value) === raw) ? raw : def.value;
  }
  const v = parseFloat(raw);
  if (Number.isNaN(v)) return def.value;
  return Math.min(def.max, Math.max(def.min, v));
}

function applySnapshot(snap) {
  if (!snap) return;
  if (snap.algoId && ALGORITHMS.some((a) => a.id === snap.algoId)) state.algoId = snap.algoId;
  if (snap.seed) state.seed = String(snap.seed);
  if (snap.paletteName && PALETTES.some((p) => p.name === snap.paletteName)) {
    state.paletteName = snap.paletteName;
  }
  if (snap.params && typeof snap.params === 'object') {
    for (const algo of ALGORITHMS) {
      const incoming = snap.params[algo.id];
      if (!incoming) continue;
      const clean = {};
      for (const def of algo.params) {
        if (incoming[def.key] !== undefined) clean[def.key] = coerce(def, String(incoming[def.key]));
      }
      state.params[algo.id] = clean;
    }
  }
  if (snap.look && typeof snap.look === 'object') {
    for (const def of LOOK_SCHEMA) {
      if (snap.look[def.key] !== undefined) state.look[def.key] = coerce(def, String(snap.look[def.key]));
    }
  }
}

function loadFromHash() {
  if (!location.hash || location.hash.length < 2) return false;
  const qs = new URLSearchParams(location.hash.slice(1));
  const algoId = qs.get('a');
  if (!algoId || !ALGORITHMS.some((a) => a.id === algoId)) return false;
  const algo = algoById(algoId);
  const params = {};
  for (const def of algo.params) {
    const raw = qs.get('p_' + def.key);
    if (raw !== null) params[def.key] = raw;
  }
  const look = {};
  for (const def of LOOK_SCHEMA) {
    const raw = qs.get('g_' + def.key);
    if (raw !== null) look[def.key] = raw;
  }
  applySnapshot({
    algoId,
    seed: qs.get('s') || state.seed,
    paletteName: qs.get('p') || state.paletteName,
    params: { [algoId]: params },
    look,
  });
  return true;
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* private mode etc. — persistence is optional */
  }
}

function restore() {
  try {
    applySnapshot(JSON.parse(localStorage.getItem(STORAGE_KEY)));
  } catch {
    /* ignore corrupt state */
  }
}

// ---- ui wiring ----

function toast(msg, ms = 1800) {
  els.toast.textContent = msg;
  els.toast.hidden = false;
  els.toast.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => {
    els.toast.classList.remove('show');
    toast.timer = setTimeout(() => (els.toast.hidden = true), 300);
  }, ms);
}

let regenTimer = 0;
function debounceRegen() {
  // scrub-friendly: re-render immediately when enough time has passed since
  // the last one (the buffer pipeline makes swaps flash-free), otherwise
  // trail behind the drag so the final position always lands
  clearTimeout(regenTimer);
  const since = performance.now() - lastRegen;
  if (since > 130) {
    regenerate();
  } else {
    regenTimer = setTimeout(regenerate, 140 - since);
  }
}

function rebuildLookControls() {
  buildControls(els.look, LOOK_SCHEMA, state.look, (key, value) => {
    state.look[key] = value;
    if (key === 'sat') {
      // saturation is baked into the strokes, so re-render the art
      updatePaletteStripes();
      debounceRegen();
    } else if (key === 'weight') {
      // stroke thickness is baked into the drawing, so re-render too
      debounceRegen();
    } else if (key === 'sym') {
      // input-only setting: takes effect on the next touch, nothing to redraw
      updateTouchBar();
      updateHash();
      persist();
    } else {
      updateFx();
      updateHash();
      persist();
    }
  });
}

function rebuildParamControls() {
  const algo = algoById(state.algoId);
  els.tuneName.textContent = algo.name;
  els.algoDesc.textContent = algo.description;
  els.algoHint.textContent = algo.interactive && algo.hint ? `✦ ${algo.hint}` : '';
  els.algoHint.hidden = !(algo.interactive && algo.hint);
  if (!state.params[algo.id]) state.params[algo.id] = {};
  buildControls(els.params, algo.params, currentParams(algo), (key, value) => {
    state.params[algo.id][key] = value;
    debounceRegen();
  });
}

// ---- bottom sheet + dock ----

let activePane = null;

function openSheet(pane) {
  if (activePane === pane) {
    closeSheet();
    return;
  }
  activePane = pane;
  for (const p of PANES) {
    els.panes[p].hidden = p !== pane;
    els.tabs[p].classList.toggle('active', p === pane);
  }
  els.sheetScroller.scrollTop = 0; // each pane starts at its top
  els.sheet.classList.add('open');
  document.body.classList.add('sheet-open');
  if (pane === 'patterns') {
    buildThumbs();
    renderFavs();
    markActiveThumb();
  }
  if (pane === 'export') rebuildExportControls();
}

function closeSheet() {
  activePane = null;
  els.sheet.classList.remove('open');
  document.body.classList.remove('sheet-open');
  for (const p of PANES) els.tabs[p].classList.remove('active');
}

// swipe the grab handle down (or just tap it) to dismiss the sheet
function wireSheetGrab() {
  let drag = null;
  els.sheetGrab.addEventListener('pointerdown', (e) => {
    drag = { y0: e.clientY, moved: 0 };
    els.sheetGrab.setPointerCapture?.(e.pointerId);
    els.sheet.classList.add('dragging');
    e.preventDefault();
  });
  els.sheetGrab.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dy = e.clientY - drag.y0;
    drag.moved = Math.max(drag.moved, Math.abs(dy));
    els.sheet.style.transform = `translateY(${Math.max(0, dy)}px)`;
  });
  const end = (e) => {
    if (!drag) return;
    const dy = e.clientY - drag.y0;
    const tap = drag.moved < 6;
    drag = null;
    els.sheet.classList.remove('dragging');
    els.sheet.style.transform = '';
    if (tap || dy > 64) closeSheet();
  };
  els.sheetGrab.addEventListener('pointerup', end);
  els.sheetGrab.addEventListener('pointercancel', end);
}

// ---- pattern browser (live previews of every generator) ----

let activeCat = 'All';
let gridBuilt = false;
let thumbSignature = ''; // palette+saturation the previews were rendered with
let thumbRun = 0;
const thumbTargets = []; // [algo, canvas] pairs, filled once at DOM build

function renderThumb(algo, cv) {
  const tctx = cv.getContext('2d');
  const w = cv.width;
  const h = cv.height;
  const palette = adjustedPalette();
  // fixed per-algo seed so the previews are stable across opens
  const rng = createRng(`thumb::${algo.id}`);
  const noise = createNoise(rng);
  tctx.setTransform(1, 0, 0, 1, 0, 0);
  tctx.fillStyle = palette.bg;
  tctx.fillRect(0, 0, w, h);
  applyLineWeight(tctx, state.look.weight);
  try {
    const inst = algo.create({ ctx: tctx, width: w, height: h, rng, noise, palette, params: schemaDefaults(algo) });
    for (let i = 0; i < 34; i++) if (inst.frame() === false) break;
  } catch {
    /* a failed preview shouldn't break the browser */
  }
}

function buildPatternDom() {
  if (gridBuilt) return;
  gridBuilt = true;
  const groups = new Map();
  for (const algo of ALGORITHMS) {
    const cat = algo.category || 'Organic';
    if (!groups.has(cat)) groups.set(cat, []);
    groups.get(cat).push(algo);
  }
  const ordered = [...groups].sort((a, b) => GROUP_ORDER.indexOf(a[0]) - GROUP_ORDER.indexOf(b[0]));
  for (const [cat, list] of ordered) {
    const label = document.createElement('div');
    label.className = 'grid-label';
    label.dataset.cat = cat;
    label.textContent = cat;
    els.patternGrid.append(label);
    for (const algo of list) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'thumb';
      card.dataset.algo = algo.id;
      card.dataset.cat = cat;
      if (algo.interactive) card.dataset.touch = '1';
      const cv = document.createElement('canvas');
      cv.width = 258;
      cv.height = 172;
      card.append(cv);
      if (algo.interactive) {
        const badge = document.createElement('span');
        badge.className = 'touch-badge';
        badge.textContent = '✦ touch';
        card.append(badge);
      }
      const name = document.createElement('div');
      name.className = 'thumb-name';
      name.textContent = algo.name;
      card.append(name);
      card.addEventListener('click', () => {
        noteInteraction();
        const fresh = state.algoId !== algo.id;
        state.algoId = algo.id;
        rebuildParamControls();
        markActiveThumb();
        regenerate();
        haptic('LIGHT');
        // browsing stays open — the art redraws live behind the sheet
        if (fresh && algo.interactive && algo.hint) toast(`✦ ${algo.hint}`);
      });
      els.patternGrid.append(card);
      thumbTargets.push([algo, cv]);
    }
  }
  applyCatFilter();
}

function buildThumbs() {
  buildPatternDom();
  const sig = state.paletteName + '|' + state.look.sat + '|' + state.look.weight;
  if (thumbSignature === sig) return;
  thumbSignature = sig;
  // render visible cards first (3 per frame so the active tab fills almost
  // instantly without janking); a new run cancels any previous queue
  const run = ++thumbRun;
  const visible = [];
  const rest = [];
  for (const item of thumbTargets) {
    if (item[1].parentElement && !item[1].parentElement.hidden) visible.push(item);
    else rest.push(item);
  }
  const queue = visible.concat(rest);
  const step = () => {
    if (run !== thumbRun) return;
    const t0 = performance.now();
    let count = 0;
    while (queue.length && count < 3 && performance.now() - t0 < 12) {
      const item = queue.shift();
      renderThumb(item[0], item[1]);
      count++;
    }
    if (queue.length) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function markActiveThumb() {
  if (!gridBuilt) return;
  for (const card of els.patternGrid.querySelectorAll('.thumb')) {
    card.classList.toggle('active', card.dataset.algo === state.algoId);
  }
}

function applyCatFilter() {
  const saved = activeCat === 'Saved';
  els.favPane.hidden = !saved;
  els.patternGrid.hidden = saved;
  if (!saved) {
    for (const node of els.patternGrid.children) {
      if (activeCat === 'Touch') node.hidden = !node.dataset.touch;
      else node.hidden = activeCat !== 'All' && node.dataset.cat !== activeCat;
    }
  }
  for (const chip of els.patternChips.children) {
    chip.classList.toggle('active', chip.dataset.cat === activeCat);
  }
}

function buildCategoryChips() {
  for (const cat of CATEGORIES) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip';
    chip.dataset.cat = cat;
    chip.textContent = cat;
    chip.addEventListener('click', () => {
      activeCat = cat;
      applyCatFilter();
      els.sheetScroller.scrollTop = 0;
      if (cat === 'Saved') renderFavs();
    });
    els.patternChips.append(chip);
  }
  applyCatFilter();
}

function updateFavChip() {
  const chip = els.patternChips.querySelector('[data-cat="Saved"]');
  if (!chip) return;
  const n = loadFavs().length;
  chip.textContent = n ? `Saved · ${n}` : 'Saved';
}

// ---- palette cards ----

const paletteStripes = []; // [{ span, color }] so saturation can retint them live

function buildPaletteGrid() {
  els.paletteGrid.textContent = '';
  paletteStripes.length = 0;
  for (const p of PALETTES) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'pal-card';
    card.dataset.palette = p.name;
    const stripes = document.createElement('div');
    stripes.className = 'pal-stripes';
    for (const c of [p.bg, ...p.colors]) {
      const s = document.createElement('span');
      s.style.background = c;
      stripes.append(s);
      paletteStripes.push({ span: s, color: c });
    }
    const name = document.createElement('span');
    name.className = 'pal-name';
    name.textContent = p.name;
    card.append(stripes, name);
    card.addEventListener('click', () => {
      state.paletteName = p.name;
      markActivePalette();
      haptic('LIGHT');
      regenerate();
    });
    els.paletteGrid.append(card);
  }
  updatePaletteStripes();
  markActivePalette();
}

function markActivePalette() {
  for (const card of els.paletteGrid.querySelectorAll('.pal-card')) {
    card.classList.toggle('active', card.dataset.palette === state.paletteName);
  }
}

function updatePaletteStripes() {
  const sat = state.look.sat;
  for (const { span, color } of paletteStripes) {
    span.style.background = sat === 1 ? color : adjustSaturation(color, sat);
  }
}

// ---- favorites ----

function loadFavs() {
  try {
    return JSON.parse(localStorage.getItem(FAVS_KEY)) || [];
  } catch {
    return [];
  }
}

function saveFavs(favs) {
  try {
    localStorage.setItem(FAVS_KEY, JSON.stringify(favs));
    return true;
  } catch {
    return false; // storage full/unavailable — favorites are best-effort
  }
}

function renderFavs() {
  const favs = loadFavs();
  els.favEmpty.hidden = favs.length > 0;
  els.favGrid.textContent = '';
  favs.forEach((fav, i) => {
    const card = document.createElement('div');
    card.className = 'thumb';
    const img = document.createElement('img');
    img.src = fav.img;
    img.alt = '';
    const name = document.createElement('div');
    name.className = 'thumb-name';
    const algo = algoById(fav.algoId);
    name.textContent = algo.name;
    const sub = document.createElement('small');
    sub.textContent = `${fav.seed} · ${fav.paletteName}`;
    name.append(sub);
    const del = document.createElement('button');
    del.className = 'thumb-del';
    del.textContent = '✕';
    del.title = 'Remove';
    del.addEventListener('click', (e) => {
      e.stopPropagation();
      const cur = loadFavs();
      cur.splice(i, 1);
      saveFavs(cur);
      renderFavs();
    });
    card.append(img, name, del);
    card.addEventListener('click', () => {
      noteInteraction();
      applySnapshot(fav);
      syncUiFromState();
      regenerate(fav.touch);
    });
    els.favGrid.append(card);
  });
  updateFavChip();
}

function addFavorite() {
  const scale = 240 / canvas.width;
  const thumb = document.createElement('canvas');
  thumb.width = 240;
  thumb.height = Math.max(1, Math.round(canvas.height * scale));
  thumb.getContext('2d').drawImage(canvas, 0, 0, thumb.width, thumb.height);
  const favs = loadFavs();
  favs.unshift({
    algoId: state.algoId,
    seed: state.seed,
    paletteName: state.paletteName,
    params: { [state.algoId]: { ...(state.params[state.algoId] || {}) } },
    look: { ...state.look },
    img: thumb.toDataURL('image/jpeg', 0.72),
    t: Date.now(),
    // touches made on the piece, so it reopens as saved (skipped when the
    // history is too long to replay quickly)
    touch: session.log.length && !session.overflow && session.log.length <= 4000 && session.frames <= 900
      ? { w: session.w, h: session.h, frames: session.frames, log: session.log.slice() }
      : undefined,
  });
  if (favs.length > 36) favs.length = 36;
  if (!saveFavs(favs) && favs[0].touch) {
    // storage is full: keep the favorite, drop its touch history
    delete favs[0].touch;
    saveFavs(favs);
  }
  updateFavChip();
  if (activePane === 'patterns') renderFavs();
  haptic('MEDIUM');
  els.fav.classList.remove('pop');
  void els.fav.offsetWidth; // restart the animation
  els.fav.classList.add('pop');
  setTimeout(() => els.fav.classList.remove('pop'), 900);
  toast('Saved — find it under Patterns → Saved');
}

function syncUiFromState() {
  els.seed.value = state.seed;
  markActivePalette();
  updatePaletteStripes();
  markActiveThumb();
  rebuildParamControls();
  rebuildLookControls();
}

function newSeed() {
  state.seed = randomSeedString();
  els.seed.value = state.seed;
  regenerate();
}

function surprise() {
  state.seed = randomSeedString();
  state.paletteName = PALETTES[Math.floor(Math.random() * PALETTES.length)].name;
  els.seed.value = state.seed;
  markActivePalette();
  regenerate();
}

// Capacitor injects window.Capacitor in the native app; undefined in a browser.
const isNative = () => !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());

// ---- Vesica Studio nudge: the whole app is free; once per install,
// after a few minutes of real use (or enough interactions), a small
// card invites the user to the sibling app. Dismiss is forever; the
// About panel keeps a quiet permanent link.

const NUDGE_KEY = 'geomaker-vesica-nudge-v1';
const VESICA_URL = 'https://apps.apple.com/us/app/vesica-studio/id6769260202';
const GEOMAKER_URL = 'https://apps.apple.com/us/app/geomaker-pattern-studio/id6788042136';
// App Store campaign tagging: with the provider id set, every link below shows
// up by name under Sources → Campaigns in App Analytics, so we can see how
// many Vesica downloads GeoMaker sends (measured by Apple; the app itself
// still collects nothing). Empty = plain links.
const APPLE_PROVIDER_ID = '';

function storeLink(base, campaign) {
  if (!APPLE_PROVIDER_ID) return base;
  return `${base}?pt=${APPLE_PROVIDER_ID}&ct=${campaign}&mt=8`;
}

function openVesica(campaign) {
  window.open(storeLink(VESICA_URL, campaign), '_blank');
}
const NUDGE_AFTER_MS = 3 * 60 * 1000;
const NUDGE_AFTER_TAPS = 15;

let nudgeShown = false;
try {
  nudgeShown = localStorage.getItem(NUDGE_KEY) === 'yes';
} catch {
  /* private mode — worst case the card shows again next launch */
}

let interactions = 0;
let nudgeTimerHit = false;

function markNudgeShown() {
  nudgeShown = true;
  try {
    localStorage.setItem(NUDGE_KEY, 'yes');
  } catch {
    /* best effort */
  }
}

function openNudge() {
  els.nudge.dataset.from = 'auto';
  els.nudge.hidden = false;
  markNudgeShown();
}

function closeNudge() {
  els.nudge.hidden = true;
}

// fires at most once, and never interrupts a drag mid-gesture: the timer
// path waits for the next interaction if the pointer is down
function maybeNudge() {
  if (nudgeShown || !els.nudge) return;
  if (interactions >= NUDGE_AFTER_TAPS || nudgeTimerHit) openNudge();
}

function noteInteraction() {
  interactions++;
  maybeNudge();
}

function armNudgeTimer() {
  if (nudgeShown) return;
  setTimeout(() => {
    nudgeTimerHit = true;
    maybeNudge();
  }, NUDGE_AFTER_MS);
}

// subtle native haptic (no-op in a browser); .catch because impact() is async
function haptic(style = 'LIGHT') {
  if (!isNative()) return;
  window.Capacitor.Plugins.Haptics?.impact({ style }).catch(() => {});
}

// ---- export ----

let exporting = false;
const exportOpts = { size: 'screen', bg: 'solid' };
try {
  const saved = JSON.parse(localStorage.getItem(EXPORT_KEY));
  if (saved && ['screen', 'large', 'max'].includes(saved.size)) exportOpts.size = saved.size;
  if (saved && ['solid', 'clear'].includes(saved.bg)) exportOpts.bg = saved.bg;
} catch {
  /* defaults */
}

// iOS caps a canvas at ~16.7 million pixels; stay just under it everywhere
const MAX_AREA = 16_000_000;

function exportScale(size) {
  const base = screenScale();
  if (!session || size === 'screen') return base;
  const long = Math.max(session.w, session.h);
  const areaCap = Math.sqrt(MAX_AREA / (session.w * session.h));
  const want = size === 'large' ? 3840 / long : 8192 / long;
  return Math.max(base, Math.min(want, areaCap));
}

function exportDims(size) {
  const k = exportScale(size);
  return [Math.round(session.w * k), Math.round(session.h * k)];
}

function rebuildExportControls() {
  const schema = [
    {
      key: 'size', label: 'Size', type: 'chips', value: 'screen',
      options: [
        { value: 'screen', label: 'Screen' },
        { value: 'large', label: 'Large' },
        { value: 'max', label: 'Maximum' },
      ],
    },
    {
      key: 'bg', label: 'Background', type: 'chips', value: 'solid',
      options: [
        { value: 'solid', label: 'Solid' },
        { value: 'clear', label: 'Transparent' },
      ],
    },
  ];
  buildControls(els.exportControls, schema, exportOpts, (key, value) => {
    exportOpts[key] = value;
    try {
      localStorage.setItem(EXPORT_KEY, JSON.stringify(exportOpts));
    } catch {
      /* best effort */
    }
    updateExportNote();
  });
  updateExportNote();
}

function updateExportNote() {
  if (!session) return;
  const [w, h] = exportDims(exportOpts.size);
  const bits = [`${w} × ${h} px`, 'PNG'];
  if (exportOpts.bg === 'clear') bits.push('background removed, ready to layer');
  else if (exportOpts.size !== 'screen') bits.push('re-drawn at full detail');
  els.exportNote.textContent = bits.join(' · ');
}

const nextTick = () => new Promise((res) => setTimeout(res, 0));

// Re-run the piece on a canvas `k` times the logical size: same seed, same
// frames, same touches. Throws if it would take too long (the caller then
// falls back to enlarging what is on screen).
async function renderAt(k, onProgress) {
  const s = session;
  const out = document.createElement('canvas');
  out.width = Math.round(s.w * k);
  out.height = Math.round(s.h * k);
  const octx = out.getContext('2d');
  if (!octx) throw new Error('canvas');
  octx.setTransform(out.width / s.w, 0, 0, out.height / s.h, 0, 0);
  const inst = makeInstance(octx, s, out.width / s.w);
  const total = Math.max(1, s.frames);
  const t0 = performance.now();
  let slice = t0;
  let f = 0;
  const breathe = async () => {
    const now = performance.now();
    if (now - slice < 24) return;
    if (now - t0 > 25000) throw new Error('budget');
    onProgress(f / total);
    await nextTick();
    slice = performance.now();
  };
  for (const ev of s.log) {
    while (f < ev[0]) {
      inst.frame();
      f++;
      await breathe();
    }
    applyEvent(inst, ev);
  }
  let more = true;
  while (f < total && more !== false) {
    more = inst.frame();
    f++;
    await breathe();
  }
  return out;
}

// Turn the flat background colour into transparency ("colour to alpha"), so
// line art can sit on top of other artwork: each pixel keeps only as much
// opacity as it needs to still look the same over the old background.
function clearBackground(cv, bgHex) {
  const c = cv.getContext('2d');
  const bg = [parseInt(bgHex.slice(1, 3), 16), parseInt(bgHex.slice(3, 5), 16), parseInt(bgHex.slice(5, 7), 16)];
  const STRIP = 256;
  for (let y = 0; y < cv.height; y += STRIP) {
    const h = Math.min(STRIP, cv.height - y);
    const img = c.getImageData(0, y, cv.width, h);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      let a = 0;
      for (let ch = 0; ch < 3; ch++) {
        const v = d[i + ch];
        const b = bg[ch];
        const need = v > b ? (v - b) / (255 - b) : v < b ? (b - v) / b : 0;
        if (need > a) a = need;
      }
      if (a <= 0.004) {
        d[i + 3] = 0;
        continue;
      }
      for (let ch = 0; ch < 3; ch++) {
        const v = (d[i + ch] - bg[ch]) / a + bg[ch];
        d[i + ch] = v < 0 ? 0 : v > 255 ? 255 : v;
      }
      d[i + 3] = Math.round(a * 255);
    }
    c.putImageData(img, 0, y);
  }
}

async function buildExport(onProgress) {
  const s = session;
  const k = exportScale(exportOpts.size);
  const clear = exportOpts.bg === 'clear';
  let art;
  if (exportOpts.size === 'screen' || s.overflow) {
    art = null;
  } else {
    try {
      art = await renderAt(k, onProgress);
    } catch {
      art = null; // too slow or too big to re-run: enlarge the screen render
    }
  }
  const out = document.createElement('canvas');
  out.width = Math.round(s.w * k);
  out.height = Math.round(s.h * k);
  const octx = out.getContext('2d');
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(art || buffer, 0, 0, out.width, out.height);
  if (clear) {
    clearBackground(out, s.palette.bg);
  } else if (state.look.grain > 0 || state.look.vignette > 0) {
    // bake in grain/vignette, painted at the export's own resolution
    const fx = document.createElement('canvas');
    fx.width = out.width;
    fx.height = out.height;
    paintFx(fx.getContext('2d'), fx.width, fx.height, out.width / fxCanvas.width);
    octx.globalCompositeOperation = 'overlay';
    octx.drawImage(fx, 0, 0);
    octx.globalCompositeOperation = 'source-over';
  }
  return out;
}

async function savePng() {
  if (exporting || !session) return;
  exporting = true;
  const label = els.save.textContent;
  els.save.disabled = true;
  const algo = session.algo;
  const safeSeed = state.seed.replace(/[^a-z0-9_-]+/gi, '-');
  try {
    els.save.textContent = 'Rendering…';
    await nextTick();
    const source = await buildExport((t) => {
      els.save.textContent = `Rendering ${Math.round(t * 100)}%`;
    });
    const filename = `geomaker-${algo.id}-${safeSeed}-${source.width}x${source.height}.png`;
    els.save.textContent = 'Saving…';
    await nextTick();

    if (isNative()) {
      // native iOS: write to the cache, then open the share sheet (Save Image / Files / Messages…)
      const { Filesystem, Share } = window.Capacitor.Plugins;
      const url = source.toDataURL('image/png');
      if (url.length < 64) throw new Error('too large');
      const { uri } = await Filesystem.writeFile({ path: filename, data: url.split(',')[1], directory: 'CACHE' });
      await Share.share({ title: 'GeoMaker', url: uri });
    } else {
      // browser: download the PNG
      const blob = await new Promise((res) => source.toBlob(res, 'image/png'));
      if (!blob) throw new Error('too large');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      toast('PNG saved');
    }
  } catch (err) {
    // the user closing the share sheet is not a failure
    if (!(err && /cancel/i.test(err.message || ''))) {
      toast(exportOpts.size === 'screen' ? 'Export failed' : 'That size is too big for this device — try a smaller one');
    }
  } finally {
    exporting = false;
    els.save.disabled = false;
    els.save.textContent = label;
  }
}

async function copyLink() {
  updateHash();
  const algo = algoById(state.algoId);
  const url = SHARE_BASE + location.hash;
  // a human-readable "recipe" of the current piece
  const recipe = `GeoMaker — ${algo.name} · seed "${state.seed}" · ${state.paletteName}`;

  if (isNative()) {
    // native: the iOS share sheet, with a link that reopens this exact piece
    try {
      await window.Capacitor.Plugins.Share.share({ title: 'GeoMaker', text: recipe, url, dialogTitle: 'Share this pattern' });
    } catch (err) {
      if (!(err && /cancel/i.test(err.message || ''))) toast('Share failed');
    }
    return;
  }

  // browser: copy the reproducible URL to the clipboard
  const here = location.protocol === 'https:' ? location.href : url;
  try {
    await navigator.clipboard.writeText(here);
    toast('Link copied — same seed, same art');
  } catch {
    window.prompt('Copy this link:', here);
  }
}

// immersive mode: hide every piece of chrome so the artwork stands alone
function toggleChrome(show) {
  const showing = show ?? document.body.classList.contains('immersive');
  document.body.classList.toggle('immersive', !showing);
  els.showUi.hidden = showing;
  if (!showing) closeSheet();
}

function init() {
  let firstRun = false;
  try {
    firstRun = !localStorage.getItem(STORAGE_KEY) && location.hash.length < 2;
  } catch {
    /* private mode */
  }
  restore();
  loadFromHash();
  buildCategoryChips();
  buildPaletteGrid();
  els.seed.value = state.seed;
  rebuildLookControls();
  rebuildParamControls();
  updateFavChip();
  els.aboutGetApp.hidden = isNative(); // the web build points at the App Store app

  for (const p of PANES) {
    els.tabs[p].addEventListener('click', () => openSheet(p));
  }
  wireSheetGrab();

  const commitSeed = () => {
    const v = els.seed.value.trim();
    if (v && v !== state.seed) {
      state.seed = v;
      regenerate();
    }
  };
  els.seed.addEventListener('change', commitSeed);
  els.seed.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      commitSeed();
      els.seed.blur();
    }
  });
  els.dice.addEventListener('click', newSeed);
  els.shuffle.addEventListener('click', () => {
    haptic('LIGHT');
    noteInteraction();
    surprise();
  });
  els.regen.addEventListener('click', regenerate);
  els.touchSym.addEventListener('click', () => {
    const idx = SYM_CYCLE.indexOf(String(state.look.sym));
    const next = SYM_CYCLE[(idx + 1) % SYM_CYCLE.length];
    state.look.sym = next;
    rebuildLookControls();
    updateTouchBar();
    updateHash();
    persist();
    haptic('LIGHT');
    toast(next === 'off' ? 'Touch symmetry off' : `${next}× kaleidoscope touch on`, 1400);
  });
  els.touchReset.addEventListener('click', () => {
    haptic('LIGHT');
    regenerate();
    toast('Touches cleared', 1200);
  });
  els.play.addEventListener('click', () => {
    if (finished) {
      regenerate();
    } else {
      playing = !playing;
      setPlayButton();
    }
  });
  els.save.addEventListener('click', () => {
    noteInteraction();
    savePng();
  });
  els.link.addEventListener('click', copyLink);
  els.exportVesica.addEventListener('click', () => openVesica('geomaker-export'));
  els.patternsVesica.addEventListener('click', () => openVesica('geomaker-patterns'));
  els.aboutGetApp.addEventListener('click', () => window.open(storeLink(GEOMAKER_URL, 'geomaker-web'), '_blank'));
  els.fav.addEventListener('click', addFavorite);
  els.immerse.addEventListener('click', () => toggleChrome(false));
  els.showUi.addEventListener('click', () => toggleChrome(true));

  els.nudgeClose.addEventListener('click', closeNudge);
  els.nudgeLater.addEventListener('click', closeNudge);
  els.nudgeGet.addEventListener('click', () => {
    const manual = els.nudge.dataset.from === 'about';
    closeNudge();
    openVesica(manual ? 'geomaker-about' : 'geomaker-card');
  });
  els.nudge.addEventListener('click', (e) => {
    if (e.target === els.nudge) closeNudge();
  });
  els.aboutVesica.addEventListener('click', () => {
    els.about.hidden = true;
    els.nudge.dataset.from = 'about';
    els.nudge.hidden = false; // manual open — no need to burn the one auto-show
  });

  const closeAbout = () => (els.about.hidden = true);
  els.aboutBtn.addEventListener('click', () => (els.about.hidden = false));
  els.aboutClose.addEventListener('click', closeAbout);
  els.about.addEventListener('click', (e) => {
    if (e.target === els.about) {
      closeAbout(); // click the scrim to dismiss
      return;
    }
    // open external http(s) links in the system browser when running natively
    // (mailto: links are left alone so iOS opens Mail)
    const ext = e.target.closest('a.ext-link');
    if (ext && isNative()) {
      e.preventDefault();
      window.open(ext.href, '_blank');
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!els.nudge.hidden) closeNudge();
      else if (!els.about.hidden) closeAbout();
      else closeSheet();
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (!els.about.hidden) return; // ignore shortcuts while the about panel is open
    if (e.key === ' ') {
      e.preventDefault();
      surprise();
    } else if (e.key === 'r') regenerate();
    else if (e.key === 'p') els.play.click();
    else if (e.key === 's') savePng();
    else if (e.key === 'e') openSheet('export');
    else if (e.key === 'c') copyLink();
    else if (e.key === 'h') toggleChrome();
    else if (e.key === 'g') openSheet('patterns');
    else if (e.key === 'f') addFavorite();
  });

  let resizeTimer = 0;
  let lastW = window.innerWidth;
  let lastH = window.innerHeight;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (window.innerWidth !== lastW || window.innerHeight !== lastH) {
        lastW = window.innerWidth;
        lastH = window.innerHeight;
        regenerate();
      }
    }, 250);
  });

  setupNative();
  armNudgeTimer();
  regenerate();
  if (firstRun) setTimeout(() => toast('Drag on the canvas to sculpt · 70 patterns inside Patterns', 4200), 1400);
  requestAnimationFrame(tick);
  window.__geomakerReady = true;
// hooks for test/export.html (only with ?test in the URL)
if (/[?&]test\b/.test(location.search)) {
  window.__geomakerTest = {
    state: () => ({ frames: session.frames, events: session.log.length, finished, idle, playing, w: session.w, h: session.h }),
    screen: () => buffer,
    exportOpts,
    look: state.look,
    buildExport: () => buildExport(() => {}),
    exportDims,
    select: (id, seed) => {
      state.algoId = id;
      state.seed = seed;
      state.params = {};
      syncUiFromState();
      regenerate();
    },
  };
} // boot finished — silence the startup-error overlay
}

// native-only setup (no-ops in a plain browser): light status-bar text over our
// dark UI, and hide the splash once the first frame is ready.
// Note: StatusBar Style 'DARK' = "for dark backgrounds" (light text) — the
// naming is inverted from what you'd guess. setOverlaysWebView is Android-only,
// so it isn't called here; iOS full-bleed comes from viewport-fit=cover +
// contentInset "never". Plugin calls are promises, so failures are .catch()ed
// (a sync try/catch would miss them).
function setupNative() {
  if (!isNative()) return;
  const { StatusBar, SplashScreen } = window.Capacitor.Plugins;
  StatusBar?.setStyle?.({ style: 'DARK' }).catch(() => {});
  SplashScreen?.hide?.().catch(() => {});
  // long-press on the canvas shouldn't pop the iOS callout menu
  document.getElementById('art').addEventListener('contextmenu', (e) => e.preventDefault());
}

init();
