// Canvas drawing for the TOFD workspace. Pure rendering; inputs in SI, labels converted by the caller.
import { depthFromTime, hyperbolaTime, type Flaw, type TofdGeometry, type DeadZones } from '@ultrasim/core';
import { prepare, type Palette } from '../ut/draw.ts';

export interface TofdSectionView {
  thickness: number; G: TofdGeometry; dz: DeadZones; angle: number; wedgeAngle: number | null;
  crystalHeight: number; flaws: Flaw[]; y: number; crossDepth: number;
  fmt: (m: number) => string;
  labels: { lateral: string; backwall: string; deadZone: string };
}

export function drawTofdSection(cv: HTMLCanvasElement, v: TofdSectionView, P: Palette): void {
  // View window: the probe pair with margins, at least four wall thicknesses wide. The plate goes on past both sides.
  const W = Math.max(1.7 * (v.G.xr - v.G.xe), 4 * v.thickness), vx0 = (v.G.xe + v.G.xr - W) / 2, vx1 = vx0 + W;
  const cw = cv.getBoundingClientRect().width;
  cv.style.height = `${Math.round(Math.min(320, Math.max(150, ((cw - 28) * v.thickness) / W + 70)))}px`;
  const p = prepare(cv); if (!p) return;
  const { ctx, w, h } = p, pad = 14, top = 40;
  ctx.fillStyle = P.pan; ctx.fillRect(0, 0, w, h);
  const sc = Math.min((w - 2 * pad) / W, (h - top - pad - 16) / v.thickness);
  const X = (x: number): number => pad + (x - vx0) * sc, Z = (z: number): number => top + z * sc, T = v.thickness, G = v.G;
  ctx.fillStyle = P.bg; ctx.strokeStyle = P.ink; ctx.lineWidth = 1.5;
  ctx.fillRect(X(vx0), Z(0), W * sc, T * sc);
  ctx.beginPath(); ctx.moveTo(X(vx0), Z(0)); ctx.lineTo(X(vx1), Z(0)); ctx.moveTo(X(vx0), Z(T)); ctx.lineTo(X(vx1), Z(T)); ctx.stroke();
  // dead zones between the probes
  ctx.fillStyle = P.warn; ctx.globalAlpha = 0.16;
  ctx.fillRect(X(G.xe), Z(0), (G.xr - G.xe) * sc, v.dz.lateral * sc);
  ctx.fillRect(X(G.xe), Z(T - v.dz.backwall), (G.xr - G.xe) * sc, v.dz.backwall * sc);
  ctx.globalAlpha = 1;
  // lateral wave and back-wall paths
  ctx.strokeStyle = P.mut; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
  ctx.beginPath(); ctx.moveTo(X(G.xe), Z(0) + 2); ctx.lineTo(X(G.xr), Z(0) + 2); ctx.stroke();
  const xc = (G.xe + G.xr) / 2;
  ctx.beginPath(); ctx.moveTo(X(G.xe), Z(0)); ctx.lineTo(X(xc), Z(T)); ctx.lineTo(X(G.xr), Z(0)); ctx.stroke();
  ctx.setLineDash([]);
  // beam axes
  ctx.strokeStyle = P.acc; ctx.lineWidth = 2;
  const L = Math.min(v.crossDepth, T) / Math.cos(v.angle);
  for (const [x0, sx] of [[G.xe, 1], [G.xr, -1]] as const) {
    ctx.beginPath(); ctx.moveTo(X(x0), Z(0)); ctx.lineTo(X(x0 + sx * L * Math.sin(v.angle)), Z(L * Math.cos(v.angle))); ctx.stroke();
  }
  // flaws (current scan position: solid if the flaw spans it); clipped to the view
  ctx.save(); ctx.beginPath(); ctx.rect(X(vx0), 0, W * sc, h); ctx.clip();
  for (const f of v.flaws) {
    const here = v.y >= f.y0 - 1e-9 && v.y <= f.y1 + 1e-9;
    ctx.strokeStyle = P.red; ctx.fillStyle = P.red; ctx.lineWidth = 2; ctx.globalAlpha = here ? 1 : 0.35;
    if (f.kind === 'crack') { ctx.beginPath(); ctx.moveTo(X(f.x), Z(f.z)); ctx.lineTo(X(f.x), Z(Math.min(T, f.z + f.size))); ctx.stroke(); }
    else { ctx.beginPath(); ctx.arc(X(f.x), Z(f.z), Math.max(2.5, (f.size / 2) * sc), 0, 7); ctx.stroke(); }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  // probes on wedges
  for (const [x0, sx] of [[G.xe, 1], [G.xr, -1]] as const) {
    const ix = X(x0), sy = Z(0), hc = Math.min(v.crystalHeight * sc, top - 8);
    ctx.fillStyle = P.line; ctx.strokeStyle = P.ink; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(ix - 20, sy); ctx.lineTo(ix + 20, sy); ctx.lineTo(ix + 20, sy - hc - 6); ctx.lineTo(ix - 20, sy - hc - 6); ctx.closePath(); ctx.fill(); ctx.stroke();
    if (v.wedgeAngle !== null) {
      const a = sx * v.wedgeAngle, cx = ix - sx * hc * Math.tan(v.wedgeAngle), cy = sy - hc;
      ctx.strokeStyle = P.acc; ctx.lineWidth = 3; ctx.beginPath();
      ctx.moveTo(cx - 8 * Math.cos(a), cy + 8 * Math.sin(a)); ctx.lineTo(cx + 8 * Math.cos(a), cy - 8 * Math.sin(a)); ctx.stroke();
    }
    ctx.fillStyle = P.ink; ctx.beginPath(); ctx.moveTo(ix, sy + 1); ctx.lineTo(ix - 5, sy + 9); ctx.lineTo(ix + 5, sy + 9); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = P.mut; ctx.font = '12px system-ui,sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.fillText(`${v.labels.deadZone} ${v.fmt(v.dz.lateral)} / ${v.fmt(v.dz.backwall)}`, X(vx0) + 4, Z(T) + 2);
  ctx.textAlign = 'right'; ctx.fillText(`T ${v.fmt(T)}`, X(vx1) - 4, Z(T) + 2);
}

export interface TofdAscanView {
  data: Float32Array; dt: number; t0: number; gainLin: number;
  /** Instrument-time markers (s) with labels and expected phase sign. */
  marks: Array<{ t: number; label: string; sign: 1 | -1 }>;
  phaseMarks: boolean;
  cursorT: number | null;
  fmtT: (s: number) => string;
}

export function drawTofdAscan(cv: HTMLCanvasElement, v: TofdAscanView, P: Palette): void {
  const p = prepare(cv); if (!p) return;
  const { ctx, w, h } = p, L = 34, R = 10, T = 18, B = 26, pw = w - L - R, ph = h - T - B, n = v.data.length;
  ctx.fillStyle = P.bg; ctx.fillRect(0, 0, w, h);
  const span = n * v.dt, X = (t: number): number => L + ((t - v.t0) / span) * pw, Y = (a: number): number => T + ph / 2 - a * (ph / 2);
  ctx.strokeStyle = P.line; ctx.lineWidth = 1;
  for (let i = 0; i <= 10; i++) { const x = L + (pw * i) / 10, y = T + (ph * i) / 10; ctx.beginPath(); ctx.moveTo(x, T); ctx.lineTo(x, T + ph); ctx.moveTo(L, y); ctx.lineTo(L + pw, y); ctx.stroke(); }
  ctx.fillStyle = P.mut; ctx.font = '11px system-ui,sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  for (let i = 0; i <= 10; i += 5) ctx.fillText(`${100 - i * 20}`, L - 4, T + (ph * i) / 10);
  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  const step = niceTimeStep(span);
  for (let t = Math.ceil(v.t0 / step) * step; t <= v.t0 + span; t += step) ctx.fillText(v.fmtT(t), X(t), T + ph + 6);
  ctx.save(); ctx.beginPath(); ctx.rect(L, T, pw, ph); ctx.clip();
  ctx.strokeStyle = P.acc; ctx.lineWidth = 1.25; ctx.beginPath();
  for (let x = 0; x < pw; x++) {
    const i0 = Math.floor((x / pw) * n), i1 = Math.min(n, Math.max(i0 + 1, Math.floor(((x + 1) / pw) * n)));
    let mn = Infinity, mx = -Infinity;
    for (let i = i0; i < i1; i++) { const a = (v.data[i] as number) * v.gainLin; if (a < mn) mn = a; if (a > mx) mx = a; }
    if (!Number.isFinite(mn)) continue;
    if (x === 0) ctx.moveTo(L + x, Y(mx)); else ctx.lineTo(L + x, Y(mx));
    ctx.lineTo(L + x, Y(mn));
  }
  ctx.stroke(); ctx.restore();
  ctx.font = '700 11px system-ui,sans-serif'; ctx.textBaseline = 'top';
  for (const m of v.marks) {
    if (m.t < v.t0 || m.t > v.t0 + span) continue;
    ctx.strokeStyle = P.mut; ctx.setLineDash([2, 3]); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(X(m.t), T); ctx.lineTo(X(m.t), T + ph); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = P.mut; ctx.textAlign = 'center';
    ctx.fillText(v.phaseMarks ? `${m.label} ${m.sign > 0 ? '+' : '−'}` : m.label, X(m.t), 2);
  }
  if (v.cursorT !== null) { ctx.strokeStyle = P.warn; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(X(v.cursorT), T); ctx.lineTo(X(v.cursorT), T + ph); ctx.stroke(); }
}

export function niceTimeStep(span: number): number {
  const raw = span / 6, p = 10 ** Math.floor(Math.log10(raw)), m = raw / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
}

/** Grey D-scan pixels: one column per scan position, at most 1024 time bins, each showing its largest signed sample. */
export function dscanImage(rows: Float32Array, samples: number, gainLin: number): HTMLCanvasElement {
  const nY = Math.round(rows.length / samples), nT = Math.min(1024, samples), cv = document.createElement('canvas');
  cv.width = nY; cv.height = nT;
  const ctx = cv.getContext('2d'); if (!ctx) return cv;
  const img = ctx.createImageData(nY, nT);
  for (let j = 0; j < nY; j++) for (let b = 0; b < nT; b++) {
    let v = 0;
    for (let i = Math.floor((b * samples) / nT), e = Math.floor(((b + 1) * samples) / nT); i < e; i++) { const a = rows[j * samples + i] as number; if (Math.abs(a) > Math.abs(v)) v = a; }
    const k = (b * nY + j) * 4;
    img.data[k] = img.data[k + 1] = img.data[k + 2] = Math.max(0, Math.min(255, Math.round(128 + 127 * v * gainLin))); img.data[k + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}

export interface DscanView {
  /** From dscanImage. */
  image: HTMLCanvasElement;
  /** Time window (s) and scan length (m). */
  span: number; t0: number; yMax: number;
  y: number; cursor: { y: number; t: number } | null;
  /** For the hyperbola cursor and depth labels. */
  S: number; c: number; wedgeT0: number; thickness: number;
  fmtY: (m: number) => string; fmtT: (s: number) => string; fmtD: (m: number) => string;
}

export interface DscanLayout { L: number; T: number; pw: number; ph: number; span: number; yMax: number }

/** Grey-scale D-scan: scan position across, time down. Returns the plot layout for click mapping. */
export function drawDscan(cv: HTMLCanvasElement, v: DscanView, P: Palette): DscanLayout | null {
  const p = prepare(cv); if (!p) return null;
  const { ctx, w, h } = p, L = 44, R = 46, T = 8, B = 24, pw = w - L - R, ph = h - T - B;
  const { span, yMax } = v;
  ctx.fillStyle = P.bg; ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = true; ctx.drawImage(v.image, L, T, pw, ph);
  const X = (y: number): number => L + (y / (yMax || 1)) * pw, Yt = (t: number): number => T + ((t - v.t0) / span) * ph;
  ctx.strokeStyle = P.line; ctx.strokeRect(L, T, pw, ph);
  ctx.fillStyle = P.mut; ctx.font = '11px system-ui,sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  const ys = niceTimeStep(yMax);
  for (let y = 0; y <= yMax + 1e-9; y += ys) ctx.fillText(v.fmtY(y), X(y), T + ph + 6);
  ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  const ts = niceTimeStep(span);
  for (let t = Math.ceil(v.t0 / ts) * ts; t <= v.t0 + span; t += ts) ctx.fillText(v.fmtT(t), L - 4, Yt(t));
  // depth scale on the right (depth from time)
  ctx.textAlign = 'left';
  const dStep = niceTimeStep(v.thickness);
  for (let d = 0; d <= v.thickness + 1e-9; d += dStep) {
    const t = hyperbolaTime(d, v.S, 0, v.c, v.wedgeT0);
    if (t < v.t0 || t > v.t0 + span) continue;
    ctx.fillText(v.fmtD(d), L + pw + 4, Yt(t));
  }
  // scan position
  ctx.strokeStyle = P.acc; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
  ctx.beginPath(); ctx.moveTo(X(v.y), T); ctx.lineTo(X(v.y), T + ph); ctx.stroke(); ctx.setLineDash([]);
  // hyperbola cursor: the arc a point diffractor at the cursor depth would draw
  if (v.cursor) {
    const d = depthFromTime(v.cursor.t, v.S, v.c, v.wedgeT0);
    ctx.strokeStyle = P.warn; ctx.lineWidth = 1.5;
    if (Number.isFinite(d)) {
      ctx.save(); ctx.beginPath(); ctx.rect(L, T, pw, ph); ctx.clip();
      ctx.beginPath();
      for (let x = 0; x <= pw; x += 2) {
        const y = (x / pw) * yMax, t = hyperbolaTime(d, v.S, y - v.cursor.y, v.c, v.wedgeT0);
        if (x === 0) ctx.moveTo(L + x, Yt(t)); else ctx.lineTo(L + x, Yt(t));
      }
      ctx.stroke(); ctx.restore();
    }
    ctx.beginPath(); ctx.arc(X(v.cursor.y), Yt(v.cursor.t), 4, 0, 7); ctx.stroke();
  }
  return { L, T, pw, ph, span, yMax };
}
