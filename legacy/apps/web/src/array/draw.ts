// Canvas drawing for the PAUT and TFM pages: a colour image inside a cross-section of the part, with the array above it.
import type { Flaw, Grid } from '@ultrasim/core';
import { prepare, type Palette } from '../ut/draw.ts';

type Theme = 'dark' | 'light';
/** One hue from the page background to its far end: brightness alone carries the value (colour-blind users, print). */
const RAMPS = { dark: ['#0e1217', '#184a86', '#4f9ff0', '#eaf4ff'], light: ['#ffffff', '#9cc8f2', '#1a67b8', '#04203f'] } as const;
const rgb = (h: string): number[] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

/** Level 0…1 to red, green, blue. */
function rampColor(v: number, theme: Theme): number[] {
  const R = RAMPS[theme], q = Math.min(1, Math.max(0, v)) * (R.length - 1), i = Math.min(R.length - 2, Math.floor(q)), a = rgb(R[i] as string), b = rgb(R[i + 1] as string);
  return a.map((p, k) => Math.round(p + (q - i) * ((b[k] as number) - p)));
}

/** Picture of `values` after `level` maps each one to 0…1; negative levels stay transparent. */
export function heatImage(values: Float32Array, g: Grid, level: (v: number) => number, theme: Theme): HTMLCanvasElement {
  const cv = document.createElement('canvas'); cv.width = g.nx; cv.height = g.nz;
  const ctx = cv.getContext('2d'); if (!ctx) return cv;
  const img = ctx.createImageData(g.nx, g.nz), table = Array.from({ length: 256 }, (_, i) => [...rampColor(i / 255, theme), 255]);
  for (let p = 0; p < values.length; p++) {
    const v = level(values[p] as number);
    if (v >= 0) img.data.set(table[Math.min(255, Math.round(v * 255))] as number[], p * 4);
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}

export interface ArrayView {
  image: HTMLCanvasElement | null;
  grid: Grid;
  thickness: number; legs: number;
  xs: Float64Array; hs: Float64Array;
  /** Active elements. */
  first: number; count: number;
  flaws: Flaw[];
  lines: Array<{ x: number; angle: number; length: number; kind: 'beam' | 'lobe' }>;
  /** Focal point or cursor. */
  mark: { x: number; z: number } | null;
  scale: [string, string];
  theme: Theme;
  fmt: (m: number) => string;
  /** Distance between the numbers along the surface (m). */
  tick: number;
  leg2: string;
}

/** Where the image sits on the canvas, for clicks. */
export interface ArrayLayoutPx { X0: number; Z0: number; sc: number }

export function drawArrayView(cv: HTMLCanvasElement, v: ArrayView, P: Palette): ArrayLayoutPx | null {
  const g = v.grid, W = g.nx * g.dx, H = g.nz * g.dx, left = 38, foot = 40, tallest = Math.max(0, ...v.hs), est = (cv.getBoundingClientRect().width - left - 10) / W;
  // The wedge is drawn to scale, unless it is so tall (water path) that it would squeeze the part.
  const top = Math.min(80, tallest * est + 14);
  cv.style.height = `${Math.round(Math.min(520, Math.max(190, H * est + top + foot)))}px`;
  const p = prepare(cv); if (!p) return null;
  const { ctx, w, h } = p, sc = Math.min((w - left - 10) / W, (h - top - foot) / H), X0 = left + (w - left - 10 - W * sc) / 2, T = v.thickness;
  const up = tallest > 0 ? Math.min(sc, (top - 8) / tallest) : sc, X = (x: number): number => X0 + (x - g.x0) * sc, Z = (z: number): number => top + z * sc;
  ctx.fillStyle = P.pan; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = P.bg; ctx.fillRect(X0, Z(0), W * sc, H * sc);
  if (v.image) { ctx.imageSmoothingEnabled = true; ctx.drawImage(v.image, X0, Z(0), W * sc, H * sc); }
  ctx.save(); ctx.beginPath(); ctx.rect(X0, 0, W * sc, Z(H)); ctx.clip();
  // flaws where they are, and mirrored (dashed) where the second leg shows them
  ctx.strokeStyle = P.red; ctx.lineWidth = 1.5;
  for (let leg = 1; leg <= v.legs; leg++) for (const f of v.flaws) {
    const z = (q: number): number => Z(leg === 1 ? q : 2 * T - q);
    ctx.setLineDash(leg === 1 ? [] : [3, 3]); ctx.beginPath();
    if (f.kind === 'crack') { ctx.moveTo(X(f.x), z(f.z)); ctx.lineTo(X(f.x), z(Math.min(T, f.z + f.size))); } else ctx.arc(X(f.x), z(f.z), Math.max(3, (f.size / 2) * sc), 0, 7);
    ctx.stroke();
  }
  for (const l of v.lines) {
    ctx.strokeStyle = l.kind === 'beam' ? P.acc : P.warn; ctx.setLineDash(l.kind === 'beam' ? [] : [5, 4]);
    ctx.beginPath(); ctx.moveTo(X(l.x), Z(0)); ctx.lineTo(X(l.x + l.length * Math.sin(l.angle)), Z(l.length * Math.cos(l.angle))); ctx.stroke();
  }
  ctx.setLineDash([]);
  if (v.mark) {
    const x = X(v.mark.x), z = Z(v.mark.z);
    ctx.strokeStyle = P.warn; ctx.beginPath(); ctx.moveTo(x - 7, z); ctx.lineTo(x + 7, z); ctx.moveTo(x, z - 7); ctx.lineTo(x, z + 7); ctx.stroke();
  }
  // surface, back wall, wedge and elements
  ctx.strokeStyle = P.ink; ctx.beginPath(); ctx.moveTo(X0, Z(0)); ctx.lineTo(X0 + W * sc, Z(0)); ctx.moveTo(X0, Z(T)); ctx.lineTo(X0 + W * sc, Z(T)); ctx.stroke();
  const n = v.xs.length, x = (i: number): number => X(v.xs[i] as number), y = (i: number): number => Z(0) - Math.max(3, (v.hs[i] as number) * up);
  if (tallest > 0) { ctx.fillStyle = P.line; ctx.beginPath(); ctx.moveTo(x(0), Z(0)); ctx.lineTo(x(0), y(0)); ctx.lineTo(x(n - 1), y(n - 1)); ctx.lineTo(x(n - 1), Z(0)); ctx.closePath(); ctx.fill(); }
  ctx.lineWidth = 4;
  for (const [a, b, col] of [[0, n - 1, P.mut], [v.first, v.first + v.count - 1, P.acc]] as const) { ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(x(a) - 1, y(a)); ctx.lineTo(x(b) + 1, y(b)); ctx.stroke(); }
  ctx.restore();
  // axes
  ctx.fillStyle = P.mut; ctx.font = '11px system-ui,sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  for (let leg = 0; leg <= v.legs; leg++) ctx.fillText(v.fmt(leg * T), X0 - 4, Z(leg * T));
  ctx.textBaseline = 'top';
  if (v.legs === 2) { ctx.textAlign = 'left'; ctx.fillText(v.leg2, X0 + 4, Z(T) + 3); }
  ctx.textAlign = 'center';
  for (let k = Math.ceil(g.x0 / v.tick) + 0; k * v.tick <= g.x0 + W; k++) ctx.fillText(v.fmt(k * v.tick), X(k * v.tick), Z(H) + 4);
  // colour scale
  const bw = 120, bx = w - 54 - bw, by = h - 14;
  for (let i = 0; i < bw; i++) { ctx.fillStyle = `rgb(${rampColor(i / (bw - 1), v.theme).join()})`; ctx.fillRect(bx + i, by, 1, 8); }
  ctx.strokeStyle = P.mut; ctx.lineWidth = 1; ctx.strokeRect(bx - 0.5, by - 0.5, bw + 1, 9);
  ctx.fillStyle = P.mut; ctx.textBaseline = 'middle'; ctx.textAlign = 'right'; ctx.fillText(v.scale[0], bx - 5, by + 4); ctx.textAlign = 'left'; ctx.fillText(v.scale[1], bx + bw + 5, by + 4);
  return { X0, Z0: Z(0), sc };
}

/** Clicked place on the grid (m), or null outside the image. */
export function pointAt(e: MouseEvent, cv: HTMLCanvasElement, L: ArrayLayoutPx, g: Grid): { x: number; z: number } | null {
  const r = cv.getBoundingClientRect(), x = g.x0 + (e.clientX - r.left - L.X0) / L.sc, z = (e.clientY - r.top - L.Z0) / L.sc;
  return x < g.x0 || x > g.x0 + g.nx * g.dx || z < 0 || z > g.nz * g.dx ? null : { x, z };
}
