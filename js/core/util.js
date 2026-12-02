export const TAU = Math.PI * 2;

export const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);
export const lerp = (a, b, t) => a + (b - a) * t;

export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]) {
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

export function mixHex(a, b, t) {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  return rgbToHex([
    Math.round(lerp(ca[0], cb[0], t)),
    Math.round(lerp(ca[1], cb[1], t)),
    Math.round(lerp(ca[2], cb[2], t)),
  ]);
}

// Treat a palette's color list as one continuous gradient, t in [0, 1].
export function samplePalette(colors, t) {
  t = clamp(t, 0, 1);
  if (colors.length === 1) return colors[0];
  const f = t * (colors.length - 1);
  const i = Math.min(Math.floor(f), colors.length - 2);
  return mixHex(colors[i], colors[i + 1], f - i);
}

export function withAlpha(hex, a) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

export function rgbToHsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h / 6, s, l];
}

export function hslToRgb(h, s, l) {
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const hue = (p, q, t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [Math.round(hue(p, q, h + 1 / 3) * 255), Math.round(hue(p, q, h) * 255), Math.round(hue(p, q, h - 1 / 3) * 255)];
}

// factor 0 = grayscale, 1 = unchanged, >1 = boosted
export function adjustSaturation(hex, factor) {
  if (factor === 1) return hex;
  const [h, s, l] = rgbToHsl(...hexToRgb(hex));
  return rgbToHex(hslToRgb(h, clamp(s * factor, 0, 1), l));
}

// Pixel-field generators compute on a grid and scale it up to the canvas. On
// screen that grid is one cell per CSS pixel (detail 1). A large export asks
// for more (detail = output pixels per CSS pixel); this caps the request so
// the grid stays under `maxPx` cells and a save never takes minutes.
export function gridDetail(gw, gh, detail, maxPx = 6e6) {
  return Math.max(1, Math.min(detail || 1, Math.sqrt(maxPx / (gw * gh))));
}
