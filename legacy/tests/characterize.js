// Characterization tests for the prototype physics in index.html.
// They run inside the real page (no file of the prototype is changed): build-characterize.ps1
// copies index.html, exposes its internal functions as window.__t, and appends this file.
// Tolerances are fixed here before running and are not to be loosened to make a test pass.
// Hand-checked reference numbers come from ROADMAP.md section 4 (Phase 1 to 4 gates).
(function () {
  const t = window.__t, R = [], D = Math.PI / 180;
  t.S.play = false;
  const S0 = JSON.parse(JSON.stringify(t.S)), M0 = JSON.parse(JSON.stringify(t.MAT));
  const reset = () => {
    for (const k of Object.keys(S0)) t.S[k] = JSON.parse(JSON.stringify(S0[k]));
    for (const k of Object.keys(M0)) Object.assign(t.MAT[k], M0[k]);
    t.S.play = false;
  };
  const quiet = () => { t.S.flaws = []; for (const k in t.MAT) t.MAT[k].gr = 0; };
  const roadmapSteel = () => { t.MAT.steel.L = 5900; t.MAT.steel.S = 3230; };
  function test(group, name, fn, status) {
    reset();
    if (status === 'missing') { R.push({ group, name, ok: null, detail: 'not implemented in prototype' }); return; }
    try { const r = fn(); R.push({ group, name, ok: r.ok, detail: r.detail }); }
    catch (e) { R.push({ group, name, ok: false, detail: 'threw: ' + e.message }); }
  }
  const near = (a, b, tol) => Math.abs(a - b) <= tol;
  const peak = (v, i0, i1) => { let m = 0, k = -1; for (let i = Math.max(0, i0); i < Math.min(v.length, i1); i++) if (Math.abs(v[i]) > m) { m = Math.abs(v[i]); k = i; } return { k, m }; };

  // ---- Materials as stored ----
  test('materials', 'carbon steel velocities as stored (roadmap seed: 5900 / 3230 m/s)', () => {
    const m = t.MAT.steel; return { ok: m.L === 5900 && m.S === 3230, detail: `stored L ${m.L}, S ${m.S}; no density, no source field` };
  });

  // ---- Refraction (Phase 1 gate) ----
  test('refraction', 'acrylic to steel first critical angle ≈ 27.6°', null, 'missing');
  test('refraction', 'acrylic to steel second critical angle ≈ 57.7°', null, 'missing');
  test('refraction', '36° acrylic wedge gives ≈ 44.1° shear in steel', null, 'missing');

  // ---- Probe ----
  test('probe', 'wavelength, steel L at 5 MHz (5920 m/s stored) = 1.184 mm ± 0.001', () => {
    const l = t.lamOf('L'); return { ok: near(l, 1.184, 0.001), detail: `λ = ${l.toFixed(4)} mm` };
  });
  test('probe', 'near field, Ø10 mm, 5 MHz, 5900 m/s ≈ 21.2 mm (±1 %)', () => {
    roadmapSteel(); t.S.mode = 'UT'; t.S.ut.D = 10; t.S.ut.ang = 0; t.S.f = 5; t.info();
    const m = document.getElementById('stI').textContent.match(/near field ([\d.]+) mm/), N = m ? +m[1] : NaN;
    return { ok: near(N, 21.19, 0.212), detail: `screen shows ${N} mm (exact 21.19 mm)` };
  });
  test('probe', '−6 dB beam spread, Ø10 mm, 5 MHz, 5900 m/s: asin(0.51 λ/D) = 3.45° (±1 %)', () => {
    roadmapSteel(); t.S.mode = 'UT'; t.S.ut.D = 10; t.S.ut.ang = 0; t.info();
    const m = document.getElementById('stI').textContent.match(/beam spread ±([\d.]+)°/), g = m ? +m[1] : NaN;
    const exact = Math.asin(0.51 * 1.18 / 10) / D;
    return { ok: Math.abs(g - exact) / exact <= 0.015, detail: `screen shows ±${g}° (exact ${exact.toFixed(3)}°, shown to 0.1°)` };
  });

  // ---- A-scan time of flight (Phase 1 gate) ----
  test('ascan', '100 mm steel back wall: echo at sound path 100 mm → 33.9 µs (within one sample)', () => {
    roadmapSteel(); quiet(); t.S.T = 100; t.S.ut.range = 150; t.S.ut.ang = 0; t.S.ut.x = 100;
    const a = t.utScan(100), p = peak(a.v, Math.round(90 / a.ds), Math.round(110 / a.ds)), s = p.k * a.ds, us = 2 * s / 5.9;
    return { ok: near(s, 100, a.ds) && near(us, 33.9, 0.05), detail: `peak at ${s.toFixed(3)} mm = ${us.toFixed(2)} µs (sample ${a.ds.toFixed(3)} mm)` };
  });
  test('ascan', 'side-drilled hole at 18 mm depth under a 0° probe: echo at 18 mm', () => {
    quiet(); t.S.flaws = [{ t: 'sdh', x: 100, z: 18, s: 2, y0: 0, y1: 100 }]; t.S.ut.ang = 0; t.S.ut.x = 100;
    const a = t.utScan(100), p = peak(a.v, Math.round(10 / a.ds), Math.round(30 / a.ds)), s = p.k * a.ds;
    return { ok: near(s, 18, a.ds), detail: `peak at ${s.toFixed(3)} mm` };
  });
  test('ascan', '60° shear beam: hole at 20 mm depth, probe 20·tan60 behind → sound path 40 mm', () => {
    quiet(); t.S.flaws = [{ t: 'sdh', x: 100, z: 20, s: 2, y0: 0, y1: 100 }]; t.S.ut.ang = 60; t.S.ut.D = 10; t.S.ut.range = 100;
    const xp = 100 - 20 * Math.tan(60 * D), a = t.utScan(xp), p = peak(a.v, Math.round(30 / a.ds), Math.round(50 / a.ds)), s = p.k * a.ds;
    return { ok: near(s, 40, a.ds), detail: `peak at ${s.toFixed(3)} mm (no wedge: index point placed exactly, no wedge delay)` };
  });

  // ---- TOFD (Phase 2 gate) ----
  test('tofd', '25 mm plate, 60°, beams cross at 2T/3: PCS ≈ 57.7 mm (±0.1)', () => {
    t.S.T = 25; t.S.tofd.ang = 60; const pcs = Math.round(2 * (t.S.T * 2 / 3) * Math.tan(t.S.tofd.ang * D)); // formula copied from the "Optimal PCS" button
    return { ok: near(pcs, 57.7, 0.1), detail: `button sets ${pcs} mm (rounds to whole mm; exact 57.74)` };
  });
  test('tofd', 'lateral wave ≈ 9.8 µs and back wall ≈ 12.9 µs (±0.05 µs)', () => {
    roadmapSteel(); t.S.T = 25; t.S.tofd.pcs = 57.735; const G = t.tofdGeo();
    return { ok: near(G.tl, 9.79, 0.05) && near(G.tb, 12.94, 0.05), detail: `lateral ${G.tl.toFixed(3)} µs, back wall ${G.tb.toFixed(3)} µs (exact 9.787, 12.943)` };
  });
  test('tofd', 'tip at 15 mm depth: arrival time inverts to 15 mm within one sample', () => {
    roadmapSteel(); quiet(); t.S.T = 40; t.S.tofd.pcs = 70; t.S.tofd.xc = 100;
    t.S.flaws = [{ t: 'crack', x: 100, z: 15, s: 6, y0: 0, y1: 100 }];
    const G = t.tofdGeo(), a = t.tofdScan(50, G), te = 2 * Math.hypot(35, 15) / G.cL;
    const p = peak(a.v, Math.round((te - .15 - G.t0) / a.dt), Math.round((te + .15 - G.t0) / a.dt)), tf = G.t0 + p.k * a.dt;
    const d = Math.sqrt((G.cL * tf / 2) ** 2 - 35 ** 2), dd = Math.sqrt((G.cL * (tf + a.dt) / 2) ** 2 - 35 ** 2) - d;
    return { ok: near(tf, te, a.dt) && Math.abs(d - 15) <= dd, detail: `found ${tf.toFixed(3)} µs vs ${te.toFixed(3)} µs → depth ${d.toFixed(2)} mm (one sample = ${dd.toFixed(2)} mm)` };
  });
  test('tofd', 'phase: upper tip opposite to lateral wave, lower tip same as lateral wave', () => {
    roadmapSteel(); quiet(); t.S.T = 40; t.S.tofd.pcs = 70; t.S.tofd.xc = 100;
    t.S.flaws = [{ t: 'crack', x: 100, z: 15, s: 10, y0: 0, y1: 100 }];
    const G = t.tofdGeo(), a = t.tofdScan(50, G), at = tt => a.v[Math.round((tt - G.t0) / a.dt)];
    const lw = at(G.tl), up = at(2 * Math.hypot(35, 15) / G.cL), lo = at(2 * Math.hypot(35, 25) / G.cL);
    return { ok: Math.sign(up) === -Math.sign(lw) && Math.sign(lo) === Math.sign(lw), detail: `centre sample sign: lateral ${Math.sign(lw)}, upper ${Math.sign(up)}, lower ${Math.sign(lo)}` };
  });
  test('tofd', 'wedge delay t0 in depth formula', null, 'missing');
  test('tofd', 'back-wall dead zone display', null, 'missing');

  // ---- PAUT focal laws (Phase 3 gate) ----
  const xs16 = () => t.elemX(16, 0.6, 100), idx16 = [...Array(16).keys()];
  test('focal laws', '0° focused law is symmetric (within 1 ns)', () => {
    const d = t.delays(xs16(), idx16, 100, 0, 20); let e = 0; for (let i = 0; i < 16; i++) e = Math.max(e, Math.abs(d[i] - d[15 - i]));
    const ns = e / 5.92e-3; return { ok: ns < 1, detail: `max asymmetry ${ns.toExponential(2)} ns` };
  });
  test('focal laws', 'steered unfocused law (+20°) increases monotonically', () => {
    const d = t.delays(xs16(), idx16, 100, 20 * D, 0); let ok = true; for (let i = 1; i < 16; i++) if (!(d[i] > d[i - 1])) ok = false;
    return { ok, detail: `step ${(d[1] - d[0]).toFixed(4)} mm = p·sin20°` };
  });
  test('focal laws', 'focused steered law (30°, F 25 mm) matches brute-force travel time (within 1 ns)', () => {
    const xs = xs16(), d = t.delays(xs, idx16, 100, 30 * D, 25), fx = 100 + 25 * Math.sin(30 * D), fz = 25 * Math.cos(30 * D);
    // brute force: arrival = delay + path, sampled along a fine grid search of the element-to-focus distance
    let e = 0; const arr = xs.map((x, i) => { let best = Infinity; for (let s = 0; s <= 1; s += 1e-4) { const px = x + (fx - x) * s, pz = fz * s; best = Math.min(best, Math.hypot(px - x, pz) + Math.hypot(fx - px, fz - pz)); } return d[i] + best; });
    for (const a of arr) e = Math.max(e, Math.abs(a - arr[0]));
    const ns = e / 5.92e-3; return { ok: ns < 1, detail: `arrival spread ${ns.toFixed(4)} ns (contact only: no wedge, so no refraction search)` };
  });
  // Far-field case: aperture 8 × 1.5 = 12 mm, near field A²/4λ ≈ 30 mm, hole at 80 mm depth.
  test('focal laws', 'grating lobe: p 1.5 mm, λ 1.184 mm, hole 80 mm straight below → ghost at asin(λ/p) = 52.1° (±0.5°)', () => {
    quiet(); t.S.T = 100; t.S.pa.scan = 'sector'; t.S.pa.n = 8; t.S.pa.p = 1.5; t.S.pa.x = 100; t.S.pa.amin = -70; t.S.pa.amax = 70; t.S.pa.F = 0;
    t.S.flaws = [{ t: 'sdh', x: 100, z: 80, s: 2, y0: 0, y1: 100 }]; t.paCompute();
    const c = t.C.pa, k0 = Math.round(2 * 76 / c.dp), k1 = Math.round(2 * 84 / c.dp); let best = -1, bm = 0;
    c.angs.forEach((a, i) => { if (a < 30) return; const m = peak(c.beams[i].env, k0, k1).m; if (m > bm) { bm = m; best = a; } });
    const exp = Math.asin(1.184 / 1.5) / D; return { ok: Math.abs(best - exp) <= 0.5, detail: `ghost peak at ${best}° (expected ${exp.toFixed(2)}°; sector steps are 1°)` };
  });
  test('focal laws', 'S-scan: hole at (112, 18) peaks on the 33.7° beam (±1°)', () => {
    quiet(); t.S.pa.scan = 'sector'; t.S.flaws = [{ t: 'sdh', x: 112, z: 18, s: 2, y0: 0, y1: 100 }]; t.paCompute();
    const c = t.C.pa; let best = 0, bm = 0; c.angs.forEach((a, i) => { const m = peak(c.beams[i].env, 5, c.K2).m; if (m > bm) { bm = m; best = a; } });
    return { ok: Math.abs(best - 33.69) <= 1, detail: `peak on ${best}° beam` };
  });

  // ---- FMC / TFM (Phase 4 gate) ----
  test('fmc', 'reciprocity: h(i,j) equals h(j,i) for every pair', () => {
    quiet(); t.S.flaws = [{ t: 'sdh', x: 104, z: 15, s: 2, y0: 0, y1: 100 }];
    const F = t.genFMC(t.elemX(8, 0.8, 100), 0.8, 8, 120); let e = 0;
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const a = (i * F.B + (j - i + 7)) * F.K, b = (j * F.B + (i - j + 7)) * F.K; for (let k = 0; k < F.K; k++) e = Math.max(e, Math.abs(F.re[a + k] - F.re[b + k])); }
    return { ok: e === 0, detail: `max difference ${e}` };
  });
  test('fmc', 'echo time: pair (0,7) peak at path d0 + d7 within one sample', () => {
    quiet(); t.S.flaws = [{ t: 'sdh', x: 104, z: 15, s: 2, y0: 0, y1: 100 }]; t.S.T = 60;
    const xs = t.elemX(8, 0.8, 100), F = t.genFMC(xs, 0.8, 8, 120), q = Math.hypot(104 - xs[0], 15) + Math.hypot(104 - xs[7], 15);
    const o = (0 * F.B + (7 - 0 + 8 - 1)) * F.K, env = Array.from({ length: F.K }, (_, k) => Math.hypot(F.re[o + k], F.im[o + k])), p = peak(env, Math.round((q - 3) / F.dp), Math.round((q + 3) / F.dp));
    return { ok: near(p.k * F.dp, q, F.dp), detail: `envelope peak ${(p.k * F.dp).toFixed(3)} mm vs ${q.toFixed(3)} mm (sample ${F.dp.toFixed(3)} mm)` };
  });
  test('fmc', 'TFM: point scatterer imaged within one pixel', () => {
    quiet(); t.S.flaws = [{ t: 'sdh', x: 103.2, z: 17.7, s: 2, y0: 0, y1: 100 }]; t.tfmCompute();
    const g = t.C.tfm.g, dx = (g.x1 - g.x0) / g.w; let m = 0, bi = 0, bj = 0;
    for (let j = 0; j < g.h; j++) { const z = g.y0 + (j + .5) * dx; if (z > t.S.T - 4) continue; for (let i = 0; i < g.w; i++) if (g.d[j * g.w + i] > m) { m = g.d[j * g.w + i]; bi = i; bj = j; } }
    const x = g.x0 + (bi + .5) * dx, z = g.y0 + (bj + .5) * dx;
    return { ok: Math.abs(x - 103.2) <= dx && Math.abs(z - 17.7) <= dx, detail: `peak at (${x.toFixed(2)}, ${z.toFixed(2)}) mm, pixel ${dx} mm, ${t.C.tfm.ms.toFixed(0)} ms on main thread` };
  });
  test('fmc', 'TFM sample interpolation (nearest sample at λ/6 → up to ±30° phase error)', () => {
    const lam = t.lamOf('L'), dp = lam / 6, phase = 360 * (dp / 2) / lam;
    return { ok: phase <= 10, detail: `nearest-sample rounding: worst phase error ±${phase.toFixed(0)}° (target ≤ 10°: needs interpolation)` };
  });

  // ---- report ----
  reset();
  const tb = document.createElement('section'); tb.id = 'results';
  tb.style.cssText = 'position:fixed;inset:0;overflow:auto;background:#fff;color:#111;font:14px/1.4 system-ui;padding:16px;z-index:9';
  const n = { pass: R.filter(r => r.ok === true).length, fail: R.filter(r => r.ok === false).length, missing: R.filter(r => r.ok === null).length };
  tb.innerHTML = `<h1 style="font-size:20px">Characterization: ${n.pass} pass, ${n.fail} fail, ${n.missing} not implemented</h1><table style="border-collapse:collapse">` +
    R.map(r => `<tr><td style="padding:3px 8px">${r.ok === true ? 'PASS' : r.ok === false ? 'FAIL' : 'MISSING'}</td><td style="padding:3px 8px">${r.group}</td><td style="padding:3px 8px">${r.name}</td><td style="padding:3px 8px;color:#555">${r.detail}</td></tr>`).join('') + '</table>';
  document.body.appendChild(tb);
  window.__results = { summary: n, rows: R };
})();
