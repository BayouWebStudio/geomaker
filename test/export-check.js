// Export regression check, run inside the app page (index.html?test).
// For every generator: render, optionally touch it, pause, then compare the
// large re-rendered export (scaled back down) against what is on screen.
// Usage from a console / CDP:  await import('/test/export-check.js'); then read window.__exp
import { ALGORITHMS } from '../js/algos/index.js';

const T = window.__geomakerTest;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const canvas = document.getElementById('art');

function fire(type, x, y) {
  canvas.dispatchEvent(new PointerEvent(type, { pointerId: 7, clientX: x, clientY: y, bubbles: true, isPrimary: true, pointerType: 'touch' }));
}

async function settle(maxMs) {
  const t0 = performance.now();
  while (performance.now() - t0 < maxMs) {
    const s = T.state();
    if (s.finished || s.idle) return true;
    await sleep(50);
  }
  return false;
}

function diff(a, b) {
  // mean absolute difference and share of clearly different pixels, at 1/4 size
  const w = Math.round(a.width / 4);
  const h = Math.round(a.height / 4);
  const grab = (src) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingQuality = 'high';
    x.drawImage(src, 0, 0, w, h);
    return x.getImageData(0, 0, w, h).data;
  };
  const da = grab(a);
  const db = grab(b);
  let sum = 0;
  let bad = 0;
  for (let i = 0; i < da.length; i += 4) {
    const d = (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2])) / 3;
    sum += d;
    if (d > 48) bad++;
  }
  return { mean: +(sum / (da.length / 4)).toFixed(2), bad: +((bad / (da.length / 4)) * 100).toFixed(2) };
}

export async function run({ touch = false, size = 'large', only = null, runMs = 2500 } = {}) {
  const out = (window.__exp = { done: false, results: [], current: null });
  T.look.grain = 0;
  T.look.vignette = 0;
  T.exportOpts.bg = 'solid';
  T.exportOpts.size = size;
  for (const algo of ALGORITHMS) {
    if (only && !only.includes(algo.id)) continue;
    out.current = algo.id;
    const r = { id: algo.id, touch: false };
    try {
      T.select(algo.id, 'exp-1');
      await settle(runMs);
      if (touch && algo.interactive) {
        const { w, h } = T.state();
        fire('pointerdown', w * 0.3, h * 0.35);
        for (let i = 1; i <= 14; i++) {
          fire('pointermove', w * (0.3 + 0.03 * i), h * (0.35 + 0.02 * i + 0.03 * Math.sin(i)));
          await sleep(24);
        }
        fire('pointerup', w * 0.72, h * 0.63);
        await sleep(120);
        fire('pointerdown', w * 0.6, h * 0.25);
        fire('pointerup', w * 0.6, h * 0.25); // a tap
        r.touch = true;
        await settle(runMs);
      }
      let s = T.state();
      if (s.playing && !s.finished && !s.idle) document.getElementById('btn-play').click(); // pause a running piece
      await sleep(60);
      s = T.state();
      Object.assign(r, { frames: s.frames, events: s.events, settled: s.finished || s.idle });
      const t0 = performance.now();
      const big = await T.buildExport();
      r.ms = Math.round(performance.now() - t0);
      r.dims = `${big.width}x${big.height}`;
      Object.assign(r, diff(T.screen(), big));
    } catch (err) {
      r.error = String(err && err.stack ? err.stack : err).slice(0, 300);
    }
    out.results.push(r);
  }
  out.done = true;
  return out;
}
