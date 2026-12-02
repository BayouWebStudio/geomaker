// Silk Flow: particles advected through a layered Perlin angle field.
// Low-alpha strokes accumulate frame over frame into silky ribbons.

import { samplePalette, withAlpha } from '../core/util.js';

const BUCKETS = 32; // strokes are batched into quantized color buckets per frame

export default {
  id: 'flow',
  name: 'Silk Flow',
  interactive: true,
  symmetry: true,
  hint: 'Drag to bend the silk currents · tap to swirl a vortex',
  description: 'Thousands of particles ride a hidden noise field, weaving silky ribbons — drag to bend the flow.',
  params: [
    { key: 'particles', label: 'Particles', type: 'range', min: 700, max: 6000, step: 100, value: 2400 },
    { key: 'noiseScale', label: 'Noise scale', type: 'range', min: 0.0006, max: 0.012, step: 0.0002, value: 0.0024 },
    { key: 'octaves', label: 'Detail (octaves)', type: 'range', min: 1, max: 5, step: 1, value: 2 },
    { key: 'swirl', label: 'Swirl', type: 'range', min: 0.5, max: 6, step: 0.1, value: 2.2 },
    { key: 'speed', label: 'Flow speed', type: 'range', min: 0.8, max: 5, step: 0.1, value: 1.6 },
    { key: 'lineWidth', label: 'Stroke width', type: 'range', min: 0.8, max: 5, step: 0.1, value: 0.9 },
    { key: 'alpha', label: 'Ink opacity', type: 'range', min: 0.09, max: 0.5, step: 0.01, value: 0.09 },
    { key: 'ink', label: 'Ink amount', type: 'range', min: 200, max: 1500, step: 20, value: 420 },
    {
      key: 'colorMode', label: 'Color by', type: 'select', value: 'angle',
      options: [
        { value: 'angle', label: 'flow angle' },
        { value: 'radial', label: 'distance from center' },
        { value: 'horizontal', label: 'horizontal position' },
        { value: 'particle', label: 'per particle' },
      ],
    },
    {
      key: 'edges', label: 'At the edges', type: 'select', value: 'wrap',
      options: [
        { value: 'wrap', label: 'wrap around' },
        { value: 'respawn', label: 'respawn' },
      ],
    },
  ],

  create({ ctx, width, height, rng, noise, palette, params }) {
    const P = params;
    const n = Math.round(P.particles);
    const xs = new Float32Array(n);
    const ys = new Float32Array(n);
    const age = new Float32Array(n);
    const maxAge = new Float32Array(n);
    const colorT = new Float32Array(n);
    const cx = width / 2;
    const cy = height / 2;
    const maxR = Math.hypot(cx, cy);
    const halfAngle = Math.PI * P.swirl;

    const spawn = (i) => {
      xs[i] = rng.random() * width;
      ys[i] = rng.random() * height;
      age[i] = 0;
      maxAge[i] = rng.range(100, 500);
      colorT[i] = rng.random();
    };
    for (let i = 0; i < n; i++) spawn(i);

    const buckets = Array.from({ length: BUCKETS + 1 }, () => []);
    // touch vortices / directional wind impulses — deterministic in touch order
    const forces = []; // { x, y, vx, vy, spin, r2 }
    ctx.lineCap = 'round';
    let frames = 0;
    let budget = P.ink;

    function addForce(x, y, vx, vy, spin) {
      if (forces.length >= 48) forces.shift();
      const rad = Math.max(70, Math.min(width, height) * 0.22);
      forces.push({ x, y, vx, vy, spin, r2: rad * rad });
      // extend ink slightly when sculpting a settled piece so the new swirl weaves in
      if (frames > budget - 90) budget = Math.min(P.ink + 420, frames + 110);
    }

    return {
      frame() {
        if (frames >= budget) return false;
        frames++;
        for (const b of buckets) b.length = 0;

        for (let i = 0; i < n; i++) {
          const x = xs[i];
          const y = ys[i];
          let a = noise.fbm(x * P.noiseScale, y * P.noiseScale, 0, P.octaves) * halfAngle;
          let ux = Math.cos(a);
          let uy = Math.sin(a);
          for (let f = 0; f < forces.length; f++) {
            const fo = forces[f];
            const dx = x - fo.x;
            const dy = y - fo.y;
            const d2 = dx * dx + dy * dy;
            if (d2 > fo.r2 * 4) continue;
            const w = Math.exp(-d2 / fo.r2);
            if (fo.spin) {
              const inv = 1 / (Math.sqrt(d2) + 8);
              ux += (-dy * inv * fo.spin) * w * 2.2;
              uy += (dx * inv * fo.spin) * w * 2.2;
            } else {
              ux += fo.vx * w * 2.4;
              uy += fo.vy * w * 2.4;
            }
          }
          const mag = Math.hypot(ux, uy) || 1;
          ux /= mag;
          uy /= mag;
          a = Math.atan2(uy, ux);
          let nx = x + ux * P.speed;
          let ny = y + uy * P.speed;
          let jump = false;

          if (nx < 0 || nx >= width || ny < 0 || ny >= height) {
            jump = true;
            if (P.edges === 'wrap') {
              nx = (nx + width) % width;
              ny = (ny + height) % height;
            } else {
              xs[i] = nx;
              ys[i] = ny;
              spawn(i);
              continue;
            }
          }
          if (age[i]++ > maxAge[i]) {
            spawn(i);
            continue;
          }

          if (!jump) {
            let t;
            if (P.colorMode === 'angle') t = (a / Math.PI + 1) / 2;
            else if (P.colorMode === 'radial') t = Math.hypot(x - cx, y - cy) / maxR;
            else if (P.colorMode === 'horizontal') t = x / width;
            else t = colorT[i];
            buckets[Math.round(Math.max(0, Math.min(1, t)) * BUCKETS)].push(x, y, nx, ny);
          }
          xs[i] = nx;
          ys[i] = ny;
        }

        ctx.lineWidth = P.lineWidth;
        for (let b = 0; b <= BUCKETS; b++) {
          const segs = buckets[b];
          if (!segs.length) continue;
          ctx.strokeStyle = withAlpha(samplePalette(palette.colors, b / BUCKETS), P.alpha);
          ctx.beginPath();
          for (let s = 0; s < segs.length; s += 4) {
            ctx.moveTo(segs[s], segs[s + 1]);
            ctx.lineTo(segs[s + 2], segs[s + 3]);
          }
          ctx.stroke();
        }
        return true;
      },
      onDown(x, y, k) {
        addForce(x, y, 0, 0, (k % 2 === 0 ? 1 : -1) * 1.15);
      },
      onMove(x, y, dx, dy) {
        const d = Math.hypot(dx, dy);
        if (d < 2) return;
        addForce(x, y, dx / d, dy / d, 0);
      },
    };
  },
};
