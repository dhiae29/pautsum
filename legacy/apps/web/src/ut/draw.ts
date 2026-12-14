// Canvas drawing for the UT workspace. Pure rendering; all inputs in SI, labels converted by the caller.
import { dacAt, tcgGainDb, outlinePoints, traceRay, type DacPoint, type Reflector, type Profile, type Pt } from '@ultrasim/core';
import { foldPoint } from './model.ts';

export interface Palette { bg: string; pan: string; line: string; ink: string; mut: string; acc: string; red: string; warn: string; blue: string }

export function palette(el: Element): Palette {
  const cs = getComputedStyle(el), v = (n: string): string => cs.getPropertyValue(n).trim();
  return { bg: v('--bg'), pan: v('--pan'), line: v('--line'), ink: v('--ink'), mut: v('--mut'), acc: v('--acc'), red: v('--red'), warn: v('--warn'), blue: v('--blue') || '#6cb6ff' };
}

/** Size the canvas backing store to its CSS box and device pixel ratio; returns a context in CSS pixels. */
export function prepare(cv: HTMLCanvasElement): { ctx: CanvasRenderingContext2D; w: number; h: number } | null {
  const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
  if (cv.width !== w * dpr || cv.height !== h * dpr) { cv.width = w * dpr; cv.height = h * dpr; }
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

/** Empty plot: shown when there is no result, so an old image never passes for the current set-up. */
export function blank(cv: HTMLCanvasElement, P: Palette): void {
  const p = prepare(cv); if (!p) return;
  p.ctx.fillStyle = P.bg; p.ctx.fillRect(0, 0, p.w, p.h);
}

export interface SectionView {
  thickness: number; blockLength: number; indexX: number; beta: number; range: number;
  spread6: number | null; nearField: number; reflectors: Reflector[];
  /** Block outline; when present, beams are ray-traced in it instead of folded in a plate. */
  profile: Profile | null;
  angle: boolean; wedgeAngle: number | null; indexOffset: number; crystalHeight: number;
  /** Converts metres to the label unit string. */
  fmt: (m: number) => string;
  labels: { nearField: string; index: string };
}

export function drawSection(cv: HTMLCanvasElement, v: SectionView, P: Palette): void {
  // Height follows the part's aspect ratio (plus room for the probe), within limits.
  const cw = cv.getBoundingClientRect().width;
  cv.style.height = `${Math.round(Math.min(360, Math.max(150, ((cw - 28) * v.thickness) / v.blockLength + 70)))}px`;
  const p = prepare(cv); if (!p) return;
  const { ctx, w, h } = p, pad = 14, top = 40;
  ctx.fillStyle = P.pan; ctx.fillRect(0, 0, w, h);
  const sc = Math.min((w - 2 * pad) / v.blockLength, (h - top - pad - 16) / v.thickness);
  const X = (x: number): number => pad + x * sc, Z = (z: number): number => top + z * sc;
  // part
  ctx.fillStyle = P.bg; ctx.strokeStyle = P.ink; ctx.lineWidth = 1.5;
  if (v.profile) {
    ctx.beginPath();
    outlinePoints(v.profile, 48).forEach(([x, z], i) => (i === 0 ? ctx.moveTo(X(x), Z(z)) : ctx.lineTo(X(x), Z(z))));
    ctx.closePath(); ctx.fill(); ctx.stroke();
  } else { ctx.fillRect(X(0), Z(0), v.blockLength * sc, v.thickness * sc); ctx.strokeRect(X(0), Z(0), v.blockLength * sc, v.thickness * sc); }
  // beam: −6 dB edges then axis, folded into the plate
  const ray = (phi: number, col: string, width: number, dash: number[]): void => {
    ctx.strokeStyle = col; ctx.lineWidth = width; ctx.setLineDash(dash); ctx.beginPath();
    if (v.profile) { tracedRay(v.profile, phi); ctx.stroke(); ctx.setLineDash([]); return; }
    const n = 400;
    for (let i = 0; i <= n; i++) {
      const q = foldPoint(v.indexX, phi, (v.range * i) / n, v.thickness);
      if (q.x < 0 || q.x > v.blockLength) break;
      if (i === 0) ctx.moveTo(X(q.x), Z(q.z)); else ctx.lineTo(X(q.x), Z(q.z));
    }
    ctx.stroke(); ctx.setLineDash([]);
  };
  // One-way path of length range along a ray traced in the outline.
  const tracedRay = (prof: Profile, phi: number): void => {
    const pts = traceRay(prof, { x0: v.indexX, angle: phi, axis: phi, footprint: 0, maxPath: 2 * v.range, maxBounces: 12, reflection: () => 1 }).path;
    let left = v.range;
    ctx.moveTo(X(pts[0]?.[0] ?? v.indexX), Z(0));
    for (let i = 1; i < pts.length && left > 0; i++) {
      const a = pts[i - 1] as Pt, b = pts[i] as Pt, L = Math.hypot(b[0] - a[0], b[1] - a[1]), f = Math.min(1, left / L);
      ctx.lineTo(X(a[0] + f * (b[0] - a[0])), Z(a[1] + f * (b[1] - a[1]))); left -= L;
    }
  };
  if (v.spread6 !== null) { ray(v.beta - v.spread6, P.warn, 1, [4, 3]); ray(v.beta + v.spread6, P.warn, 1, [4, 3]); }
  ray(v.beta, P.acc, 2, []);
  // near field mark on the axis
  if (v.nearField > 0 && v.nearField < v.range && !v.profile) {
    const q = foldPoint(v.indexX, v.beta, v.nearField, v.thickness);
    ctx.fillStyle = P.warn; ctx.beginPath(); ctx.arc(X(q.x), Z(q.z), 4, 0, 7); ctx.fill();
    ctx.font = '12px system-ui,sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(`${v.labels.nearField} ${v.fmt(v.nearField)}`, X(q.x) + 7, Z(q.z));
  }
  // reflectors
  for (const r of v.reflectors) {
    ctx.strokeStyle = P.red; ctx.fillStyle = P.red; ctx.lineWidth = 1.5;
    if (r.kind === 'sdh') { ctx.beginPath(); ctx.arc(X(r.x), Z(r.z), Math.max(3, (r.d / 2) * sc), 0, 7); ctx.stroke(); }
    else { const hw = Math.max(2, (r.d / 2) * sc); ctx.fillRect(X(r.x) - hw, Z(r.z), 2 * hw, Z(v.thickness) - Z(r.z)); }
  }
  // probe
  const ix = X(v.indexX), sy = Z(0);
  ctx.strokeStyle = P.ink; ctx.fillStyle = P.line; ctx.lineWidth = 1.5;
  if (v.angle && v.wedgeAngle !== null) {
    const hc = Math.min(v.crystalHeight * sc, top - 8), ox = v.indexOffset * (hc / Math.max(1e-9, v.crystalHeight * sc)) * sc;
    const cx = ix - ox, cy = sy - hc, a = v.wedgeAngle, half = 10;
    ctx.beginPath(); ctx.moveTo(cx - 26 - half, sy); ctx.lineTo(ix + 16, sy); ctx.lineTo(ix + 16, cy - 6); ctx.lineTo(cx - 26 - half, cy - 6); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = P.acc; ctx.lineWidth = 3; ctx.beginPath();
    ctx.moveTo(cx - half * Math.cos(a), cy + half * Math.sin(a)); ctx.lineTo(cx + half * Math.cos(a), cy - half * Math.sin(a)); ctx.stroke();
    ctx.strokeStyle = P.acc; ctx.lineWidth = 1; ctx.setLineDash([2, 2]); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ix, sy); ctx.stroke(); ctx.setLineDash([]);
  } else {
    ctx.fillRect(ix - 14, sy - 26, 28, 26); ctx.strokeRect(ix - 14, sy - 26, 28, 26);
  }
  ctx.fillStyle = P.ink; ctx.beginPath(); ctx.moveTo(ix, sy + 1); ctx.lineTo(ix - 5, sy + 9); ctx.lineTo(ix + 5, sy + 9); ctx.closePath(); ctx.fill();
  ctx.fillStyle = P.mut; ctx.font = '12px system-ui,sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'top';
  ctx.fillText(`T ${v.fmt(v.thickness)}`, X(v.blockLength) - 4, Z(v.thickness) + 2);
}

export interface AscanView {
  /** Rectified (or signed when rf) display in fractions of full screen, gain and TCG applied. */
  display: Float32Array;
  rf: boolean;
  dt: number; c: number; range: number;
  gates: Array<{ start: number; width: number; threshold: number; color: 'red' | 'blue'; label: string }>;
  dac: DacPoint[]; tcg: boolean; gainLin: number;
  fmt: (m: number) => string;
  tickStep: number;
}

export function drawAscan(cv: HTMLCanvasElement, v: AscanView, P: Palette): void {
  const p = prepare(cv); if (!p) return;
  const { ctx, w, h } = p, L = 34, R = 10, T = 10, B = 26, pw = w - L - R, ph = h - T - B;
  ctx.fillStyle = P.bg; ctx.fillRect(0, 0, w, h);
  const X = (s: number): number => L + (s / v.range) * pw;
  const Y = (a: number): number => (v.rf ? T + ph / 2 - a * (ph / 2) : T + ph - a * ph);
  ctx.strokeStyle = P.line; ctx.lineWidth = 1;
  for (let i = 0; i <= 10; i++) { const x = L + (pw * i) / 10, y = T + (ph * i) / 10; ctx.beginPath(); ctx.moveTo(x, T); ctx.lineTo(x, T + ph); ctx.moveTo(L, y); ctx.lineTo(L + pw, y); ctx.stroke(); }
  ctx.fillStyle = P.mut; ctx.font = '11px system-ui,sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  for (let i = 0; i <= 10; i += 2) ctx.fillText(v.rf ? `${100 - i * 20}` : `${i * 10}`, L - 4, v.rf ? T + (ph * i) / 10 : Y(i / 10));
  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  for (let s = 0; s <= v.range + 1e-9; s += v.tickStep) ctx.fillText(v.fmt(s), X(s), T + ph + 6);
  // DAC curves (100 %, −6 dB, −12 dB)
  if (v.dac.length) {
    ctx.setLineDash([6, 4]);
    [1, 0.5, 0.25].forEach((k, i) => {
      ctx.strokeStyle = i === 0 ? P.warn : P.mut; ctx.lineWidth = i === 0 ? 1.5 : 1; ctx.beginPath();
      for (let x = 0; x <= pw; x += 2) {
        const s = (x / pw) * v.range, a = dacAt(v.dac, s) * v.gainLin * (v.tcg ? 10 ** (tcgGainDb(v.dac, s) / 20) : 1) * k;
        const y = Y(Math.min(1.05, a));
        if (x === 0) ctx.moveTo(L + x, y); else ctx.lineTo(L + x, y);
      }
      ctx.stroke();
    });
    ctx.setLineDash([]);
  }
  // trace: min/max per pixel column
  ctx.save(); ctx.beginPath(); ctx.rect(L, T, pw, ph); ctx.clip();
  ctx.strokeStyle = P.acc; ctx.lineWidth = 1.25; ctx.beginPath();
  const n = v.display.length, sPer = (v.c * v.dt) / 2;
  for (let x = 0; x < pw; x++) {
    const i0 = Math.floor(((x / pw) * v.range) / sPer), i1 = Math.min(n, Math.max(i0 + 1, Math.floor((((x + 1) / pw) * v.range) / sPer)));
    let mn = Infinity, mx = -Infinity;
    for (let i = i0; i < i1; i++) { const a = v.display[i] as number; if (a < mn) mn = a; if (a > mx) mx = a; }
    if (!Number.isFinite(mn)) continue;
    if (x === 0) ctx.moveTo(L + x, Y(mx)); else ctx.lineTo(L + x, Y(mx));
    if (v.rf) ctx.lineTo(L + x, Y(mn));
  }
  ctx.stroke(); ctx.restore();
  // gates
  for (const g of v.gates) {
    const col = g.color === 'red' ? P.red : P.blue, y = Y(g.threshold);
    ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(X(g.start), y); ctx.lineTo(X(Math.min(v.range, g.start + g.width)), y); ctx.stroke();
    ctx.fillStyle = col; ctx.font = '700 11px system-ui,sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.fillText(g.label, X(g.start) + 2, y - 3);
  }
}
