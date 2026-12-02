// Wagara II (和柄): a second family of classical Japanese patterns —
// Bishamon kikkō (the three-hex armor trefoil of Bishamonten), matsukawabishi
// (pine-bark diamonds), tatewaku (rising-steam waves), hanabishi (flower
// diamonds) and raimon (thunder-scroll spirals).

import { TAU, samplePalette, mixHex } from '../core/util.js';

const P_SIZE = { key: 'size', label: 'Scale', type: 'range', min: 14, max: 90, step: 2, value: 42 };
const P_LINE = { key: 'lineWidth', label: 'Line width', type: 'range', min: 1, max: 10, step: 0.5, value: 2.5 };
const P_CONTRAST = { key: 'contrast', label: 'Fill contrast', type: 'range', min: 0, max: 1, step: 0.05, value: 0.5 };
const P_COLOR = {
  key: 'colorMode', label: 'Color by', type: 'select', value: 'twotone',
  options: [
    { value: 'twotone', label: 'two-tone' },
    { value: 'gradient', label: 'gradient' },
    { value: 'ink', label: 'line only' },
  ],
};

function createEngine(style, { ctx, width, height, rng, palette, params }) {
  {
    const P = params;
    const D = Math.hypot(width, height);
    const ink = samplePalette(palette.colors, 0.15);

    function tone(t) {
      if (P.colorMode === 'ink') return null;
      const base = P.colorMode === 'gradient'
        ? samplePalette(palette.colors, t)
        : (t < 0.5 ? samplePalette(palette.colors, 0.75) : samplePalette(palette.colors, 0.95));
      return mixHex(base, palette.bg, 1 - P.contrast);
    }

    // ---- bishamon kikkō: partition the hex grid into 3-hex trefoils ----
    function drawBishamon() {
      const s = P.size / 2.6; // hex vertex radius
      const corner = (cx, cy, k) => {
        const a = (Math.PI / 3) * k - Math.PI / 2; // pointy-top
        return [cx + Math.cos(a) * s, cy + Math.sin(a) * s];
      };
      const center = (q, r) => [s * Math.sqrt(3) * (q + r / 2), s * 1.5 * r];
      const cols = Math.ceil(D / (s * Math.sqrt(3))) + 4;
      const rows = Math.ceil(D / (s * 1.5)) + 4;
      // every trefoil has the same outline: work it out once, relative to its
      // anchor hex (the 18 hex edges minus the 3 inner seams, which appear twice)
      const hexes = [[0, 0], [1, 0], [0, 1]].map(([q, r]) => center(q, r));
      const edges = [];
      for (const [cx, cy] of hexes) {
        for (let k = 0; k < 6; k++) edges.push([corner(cx, cy, k), corner(cx, cy, (k + 1) % 6)]);
      }
      const outline = edges.filter(([[ax, ay], [bx, by]], i) => !edges.some(([[cx2, cy2], [dx, dy]], j) =>
        i !== j && Math.abs((cx2 + dx) / 2 - (ax + bx) / 2) < 0.01 && Math.abs((cy2 + dy) / 2 - (ay + by) / 2) < 0.01));
      // only the part of the lattice that lands on the canvas
      const x0 = (D - width) / 2 - 3 * s;
      const x1 = (D + width) / 2 + 3 * s;
      const y0 = (D - height) / 2 - 3 * s;
      const y1 = (D + height) / 2 + 3 * s;
      const fills = new Map(); // tone -> Path2D
      const lines = new Path2D();
      for (let r = -3; r < rows; r++) {
        for (let q = -3 - Math.ceil(r / 2); q < cols - Math.floor(r / 2); q++) {
          if (((q + 2 * r) % 3 + 3) % 3 !== 0) continue; // trefoil anchors only
          const [ox, oy] = center(q, r);
          if (ox < x0 || ox > x1 || oy < y0 || oy > y1) continue;
          const fill = tone(((q - r) % 5 + 5) % 5 / 5);
          if (fill) {
            let path = fills.get(fill);
            if (!path) fills.set(fill, (path = new Path2D()));
            for (const [hx, hy] of hexes) {
              for (let k = 0; k < 6; k++) {
                const [x, y] = corner(ox + hx, oy + hy, k);
                if (k === 0) path.moveTo(x, y);
                else path.lineTo(x, y);
              }
              path.closePath();
            }
          }
          for (const [[ax, ay], [bx, by]] of outline) {
            lines.moveTo(ox + ax, oy + ay);
            lines.lineTo(ox + bx, oy + by);
          }
        }
      }
      for (const [fill, path] of fills) {
        ctx.fillStyle = fill;
        ctx.fill(path);
      }
      ctx.strokeStyle = ink;
      ctx.lineWidth = P.lineWidth;
      ctx.lineCap = 'round';
      ctx.stroke(lines);
    }

    // ---- matsukawabishi: stepped pine-bark lozenges, two-tone lattice ----
    function drawMatsukawa() {
      const a = P.size / 2;
      const b = a * 0.62;
      const pts = [
        [0, -1.5 * b], [a / 2, -b], [a / 4, -0.75 * b], [a, 0],
        [a / 4, 0.75 * b], [a / 2, b], [0, 1.5 * b],
        [-a / 2, b], [-a / 4, 0.75 * b], [-a, 0],
        [-a / 4, -0.75 * b], [-a / 2, -b],
      ];
      const cols = Math.ceil(D / (2 * a)) + 2;
      const rows = Math.ceil(D / (1.5 * b)) + 3;
      for (let j = -2; j < rows; j++) {
        for (let i = -2; i < cols; i++) {
          const x = i * 2 * a + (j % 2 ? a : 0);
          const y = j * 1.5 * b;
          const fill = tone(((i + j) % 2 + 2) % 2 === 0 ? 0.25 : 0.75);
          ctx.beginPath();
          pts.forEach(([px, py], n) => (n === 0 ? ctx.moveTo(x + px, y + py) : ctx.lineTo(x + px, y + py)));
          ctx.closePath();
          if (fill) {
            ctx.fillStyle = fill;
            ctx.fill();
          }
          ctx.strokeStyle = ink;
          ctx.lineWidth = P.lineWidth;
          ctx.lineJoin = 'miter';
          ctx.stroke();
        }
      }
    }

    // ---- tatewaku: paired undulating verticals, swelling and pinching ----
    function drawTatewaku() {
      const W = P.size;
      const amp = W * 0.28;
      const lam = W * 3.2;
      const cols = Math.ceil(D / W) + 2;
      ctx.lineCap = 'round';
      for (let k = -1; k < cols; k++) {
        const flip = k % 2 === 0 ? 1 : -1;
        ctx.strokeStyle = P.colorMode === 'gradient' ? samplePalette(palette.colors, (k + 1) / cols) : ink;
        ctx.lineWidth = P.lineWidth;
        ctx.beginPath();
        for (let y = -lam; y <= D + lam; y += 6) {
          const x = k * W + Math.sin((y / lam) * TAU) * amp * flip;
          y <= -lam + 6 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }

    // ---- hanabishi: four curved petals in a diamond lattice ----
    function drawHanabishi() {
      const a = P.size / 2;
      const b = a * 0.78;
      const cols = Math.ceil(D / (2 * a)) + 2;
      const rows = Math.ceil(D / b) + 2;
      for (let j = -1; j < rows; j++) {
        for (let i = -1; i < cols; i++) {
          const x = i * 2 * a + (j % 2 ? a : 0);
          const y = j * b;
          const fill = tone(((i * 3 + j) % 4 + 4) % 4 / 4);
          for (let p = 0; p < 4; p++) {
            const ang = (p / 4) * TAU;
            const cos = Math.cos(ang);
            const sin = Math.sin(ang);
            const tipX = x + cos * 0 - sin * -b * 0.82;
            const tipY = y + sin * 0 + cos * -b * 0.82;
            const c1x = x + cos * (a * 0.42) - sin * (-b * 0.4);
            const c1y = y + sin * (a * 0.42) + cos * (-b * 0.4);
            const c2x = x + cos * (-a * 0.42) - sin * (-b * 0.4);
            const c2y = y + sin * (-a * 0.42) + cos * (-b * 0.4);
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.quadraticCurveTo(c1x, c1y, tipX, tipY);
            ctx.quadraticCurveTo(c2x, c2y, x, y);
            ctx.closePath();
            if (fill) {
              ctx.fillStyle = fill;
              ctx.fill();
            }
            ctx.strokeStyle = ink;
            ctx.lineWidth = P.lineWidth * 0.8;
            ctx.stroke();
          }
        }
      }
    }

    // ---- raimon: connected thunder-scroll bands (raimon-tsunagi) — square
    // spirals alternately hanging from the top rail and standing on the
    // bottom rail of each band, chirality alternating, everything joined ----
    function drawRaimon() {
      const s = P.size;
      const pitch = s * 1.18; // band height incl. breathing room between rails
      const rowsN = Math.ceil(D / pitch) + 2;
      const colsN = Math.ceil(D / s) + 2;
      ctx.lineCap = 'square';
      ctx.lineJoin = 'miter';
      for (let j = -1; j < rowsN; j++) {
        const yTop = j * pitch;
        const yBot = yTop + s;
        const rowInk = P.colorMode === 'gradient'
          ? samplePalette(palette.colors, ((j + 2) % rowsN) / rowsN)
          : ink;
        ctx.strokeStyle = rowInk;
        ctx.lineWidth = P.lineWidth;
        // the rails the scrolls attach to
        ctx.beginPath();
        ctx.moveTo(-s, yTop);
        ctx.lineTo(D + s, yTop);
        ctx.moveTo(-s, yBot);
        ctx.lineTo(D + s, yBot);
        ctx.stroke();
        // every scroll in a band is identical and level; whole bands
        // alternate hanging/standing (and twist) for the classical rhythm
        const hang = ((j % 2) + 2) % 2 === 0;
        const vy = hang ? 1 : -1;
        const dir = hang ? 1 : -1;
        for (let i = -1; i < colsN; i++) {
          const cx = i * s + s / 2;
          const cy = (yTop + yBot) / 2;
          const turns = 3;
          const step = (s * 0.82) / (turns * 2);
          ctx.beginPath();
          // start ON the rail, drop/rise into the spiral's outer corner
          let x = cx - (s * 0.41) * dir;
          let y = hang ? yTop : yBot;
          ctx.moveTo(x, y);
          y = cy - s * 0.41 * vy;
          ctx.lineTo(x, y);
          let len = s * 0.82;
          let d = 0; // 0 across, 1 inward, 2 back, 3 outward
          while (len > step * 0.6) {
            const dx = [dir, 0, -dir, 0][d];
            const dy = [0, vy, 0, -vy][d];
            x += dx * len;
            y += dy * len;
            ctx.lineTo(x, y);
            d = (d + 1) % 4;
            if (d === 1 || d === 3) len -= step;
          }
          ctx.stroke();
        }
      }
    }

    let drawn = false;
    return {
      frame() {
        if (drawn) return false;
        drawn = true;
        ctx.fillStyle = palette.bg;
        ctx.fillRect(0, 0, width, height);
        ctx.save();
        ctx.translate((width - D) / 2, (height - D) / 2);
        if (style === 'bishamon') drawBishamon();
        else if (style === 'matsukawa') drawMatsukawa();
        else if (style === 'tatewaku') drawTatewaku();
        else if (style === 'hanabishi') drawHanabishi();
        else drawRaimon();
        ctx.restore();
        return false;
      },
    };
  }
}

const variant = (style, id, name, description, params) => ({
  id,
  name,
  category: 'Geometric',
  description,
  params,
  create(env) {
    return createEngine(style, env);
  },
});

export const WAGARA2_VARIANTS = [
  variant('bishamon', 'bishamon', 'Bishamon Kikkō (毘沙門亀甲)', 'The armor of Bishamonten: three-hexagon trefoils interlocking edge to edge.', [P_SIZE, P_LINE, P_CONTRAST, P_COLOR]),
  variant('matsukawa', 'matsukawa', 'Matsukawabishi (松皮菱)', 'Pine-bark diamonds: stepped lozenges stacked into a two-tone lattice.', [P_SIZE, P_LINE, P_CONTRAST, P_COLOR]),
  variant('tatewaku', 'tatewaku', 'Tatewaku (立涌)', 'Rising steam: paired vertical waves that swell and pinch in alternation.', [P_SIZE, P_LINE, P_COLOR]),
  variant('hanabishi', 'hanabishi', 'Hanabishi (花菱)', 'Flower diamonds: four curved petals blooming in a diamond lattice.', [P_SIZE, P_LINE, P_CONTRAST, P_COLOR]),
  variant('raimon', 'raimon', 'Raimon (雷文)', 'Thunder scrolls: square spiral frets in alternating chirality.', [P_SIZE, P_LINE, P_COLOR]),
];
