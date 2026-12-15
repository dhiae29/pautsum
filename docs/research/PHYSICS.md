# Physics basis

Research date: 2026-12-14. Scope: UT, PAUT, TOFD, TFM simulation in TypeScript and WebGPU. Planning and training aid only; nothing here supports accept or reject decisions on real parts.

## 0. How to read this file

**Evidence labels on sources** (full list in section 14)

- [read]: we opened the text or the source code and used it.
- [abstract]: we read the published abstract only.
- [record]: the DOI or catalogue record exists and the title and authors match, but we did not open the text.

A formula whose source is [record] was written from memory or from open code. We then checked it with our own script. The check is named next to it. Where no check was possible, the text says **unverified**.

**Numbers.** Every number marked "computed" comes from scripts we wrote for this file, in Node.js double precision. The scripts are scratch work and are not in the repository. Each section gives the formula needed to repeat them.

**Default inputs unless stated**

| Symbol | Value | Meaning |
|---|---|---|
| cL, cS | 5920, 3240 m/s | steel longitudinal and shear speed |
| rho | 7850 kg/m3 | steel density |
| cw | 2337 m/s | Rexolite longitudinal speed |
| Rexolite cS, rho | 1157 m/s, 1050 kg/m3 | assumed inputs, **unverified**; they do not affect angles or delays |
| water | 1480 m/s, 1000 kg/m3 | |
| f | 5 MHz | lambda_L = 1.184 mm, lambda_S = 0.648 mm |

The existing code uses 5900 and 3230 m/s. Each validation case must set its own speeds.

**Symbols.** theta: angle from the surface normal (rad). k = 2 pi f / c: wavenumber (rad/m). omega = 2 pi f (rad/s). L: longitudinal. S or T: shear, here always vertically polarised (SV). p = sin(theta)/c: horizontal slowness (s/m). Time convention exp(-i omega t).

### Recommended model per level

| Level | Model | Why |
|---|---|---|
| 1 Ray | Snell and Fermat rays, exact plane-wave coefficients | Exact timing, very cheap, easy to test |
| 2 Beam field | Sum of sub-element point sources (Rayleigh-Sommerfeld form) carried along Fermat rays, with solid directivity, interface coefficient and ray-tube spreading | One model for single elements and arrays, at any steering angle; suits the GPU |
| 3 Signal | Beam field in, scattering amplitude, beam field out (Thompson-Gray and Auld form), relative to a reference reflector. Scatterers: exact series for SDH, Kirchhoff for FBH and faces, Kirchhoff plus GTD edge correction (PTD) for cracks | Covers both specular and tip echoes; matches known solutions |
| 4 Full wave | 2D P-SV velocity-stress staggered grid, 2nd order in time, 4th order in space, PML edges | Simple stencil, stable for any Poisson ratio, handles fluid and solid |

## 1. Snell's law, mode conversion, critical angles

**Formula.** sin(theta_1)/c_1 = sin(theta_2)/c_2 = p for every reflected and refracted wave, L or S. Critical angle for refracted mode m: theta_c = asin(c_1/c_m), defined only when c_1 < c_m.

**Source.** Textbook law: Krautkramer 1990 [record], Schmerr 2016 [record].

**Computed values**

| Case | First (L) | Second (S) |
|---|---|---|
| Rexolite to steel | 23.251 deg | 46.162 deg |
| Water to steel | 14.478 deg | 27.180 deg |
| S inside steel, reflected L | 33.182 deg | none |

**Limits.** Plane wave on a locally flat interface. Near a critical angle, head waves and beam shift appear; a ray model does not show them.

**Choice.** Carry p, not angles, through the code. Use complex vertical slowness q = sqrt(1/c^2 - p^2) beyond critical angles, with the sign that makes the wave decay.

## 2. Interface coefficients

### 2.1 One general solver

For each wave in medium m with unit displacement: direction d = (p c, +-q c). Displacement u = d for L and u = (d_z, -d_x) for SV. Tractions per unit (i omega):

- sigma_zz = lambda (p u_x + q' u_z) + 2 mu q' u_z
- sigma_xz = mu (q' u_x + p u_z)

where q' is the signed vertical slowness, mu = rho cS^2 and lambda = rho cL^2 - 2 mu (Pa). The boundary conditions give a small linear system:

| Interface | Conditions | Unknowns |
|---|---|---|
| Solid to vacuum | sigma_zz = 0, sigma_xz = 0 | RL, RS |
| Fluid to solid | sigma_zz and u_z continuous, sigma_xz = 0 in the solid | R, TL, TS |
| Solid to solid, bonded | sigma_zz, sigma_xz, u_x, u_z continuous | RL, RS, TL, TS |
| Solid to solid, liquid couplant (slip) | sigma_zz and u_z continuous, sigma_xz = 0 on both sides | RL, RS, TL, TS |

**Source.** Standard elastodynamics: Aki and Richards 1980 [record], Schmerr 2016 [record].

**Check.** The energy flux fraction of each outgoing wave is E = rho c^2 Re(q) |A|^2 divided by the same quantity for the incident wave. Our solver gives a sum of 1 within 1e-10 for all lossless cases tried, above and below critical angles.

### 2.2 Fluid to solid, closed form (pressure and stress ratios)

With angles alpha (fluid), alpha_L, alpha_S from Snell's law and kappa = cS/cL:

- G = kappa^2 sin(2 alpha_L) sin(2 alpha_S) + cos^2(2 alpha_S)
- H = (rho_f c_f cos alpha_L) / (rho_s cL cos alpha)
- R = (G - H)/(G + H)
- T_L = 2 cos(2 alpha_S)/(G + H)
- T_S = -2 kappa^2 sin(2 alpha_L)/(G + H)

Displacement ratio = stress ratio times rho_f c_f / (rho_s c_mode).

**Source.** Krautkramer 1990, appendix, as coded in arim `model.py` [read]. **Check.** Equal to our independent solver at 10 deg to 6 digits.

### 2.3 Free surface, closed form (displacement amplitude ratios)

With qL, qS the vertical slownesses, b = 1/cS^2 - 2 p^2, D = b^2 + 4 p^2 qL qS:

- R_LL = (4 p^2 qL qS - b^2)/D
- |R_LS| = 4 p qL b (cL/cS)/D
- |R_SS| = |b^2 - 4 p^2 qL qS|/D
- |R_SL| = 4 p qS b (cS/cL)/D

Signs of the converted terms depend on the SV polarity convention. Fix one convention and test it.

**Source.** Aki and Richards 1980 [record], written from memory. **Check.** Equal to our solver to 12 digits at 10, 25, 30 and 60 deg.

**Useful facts (computed).** L at 60 deg reflects as L with amplitude only 0.167; most energy becomes SV. SV at 45 deg reflects fully as SV with no L. SV at 30 deg reflects as SV with only 0.129. This explains weak corner echoes near 30 deg.

**Limits.** Plane waves, smooth flat interface. The spherical-wave error grows within a few degrees of a critical angle.

**Choice.** Use the general linear solver in the CPU core as the reference. Use closed forms in shaders. For a contact wedge use the **slip** condition: couplant liquid does not carry static shear. At 38.657 deg in Rexolite (60 deg S in steel) slip gives |T_S| = 0.1647 and bonded gives 0.1598, so the choice matters little for S, but it changes wedge noise and reflected S a lot.

## 3. Near field and beam spread

### 3.1 Circular piston

- Near field length: N = (D^2 - lambda^2)/(4 lambda), close to D^2 f/(4 c) when D >> lambda. D: diameter (m).
- On axis, fluid piston, uniform velocity v0: |P| = 2 rho c v0 |sin((k/2)(sqrt(z^2 + a^2) - z))|, a = D/2, z: depth (m).
- Far field directivity: 2 J1(x)/x, x = k a sin(theta). J1: Bessel function.

**Source.** Schmerr 2016 [record], Krautkramer 1990 [record]. **Check.** Direct numerical Rayleigh integration gives the same on-axis values to 6 digits.

**Constants (computed from 2 J1(x)/x).** Half-angle: sin(theta) = K lambda/D.

| Drop | K, one-way field | K, pulse-echo |
|---|---|---|
| -6 dB | 0.7051 | 0.5145 |
| First null | 1.2197 | 1.2197 |

The common 0.51 value is the **pulse-echo** -6 dB value (one-way -3 dB). The UI must say which one it shows. For a line source of width W the factors are 0.6034 (one way) and 0.4429 (pulse-echo), with sin(theta) = K lambda/W.

### 3.2 Rectangular aperture

N = k_r L^2 f/(4 c). L: long side (m). k_r depends on the ratio short side/long side. We computed k_r as the last on-axis maximum of the Fresnel integral of a uniform rectangle:

| ratio | 1.0 | 0.9 | 0.8 | 0.7 | 0.6 | 0.5 | 0.4 | 0.3 | 0.2 | 0.1 |
|---|---|---|---|---|---|---|---|---|---|---|
| k_r | 1.367 | 1.246 | 1.153 | 1.086 | 1.041 | 1.014 | 0.998 | 0.991 | 0.988 | 0.988 |

**Independent check.** The table on the [Evident tutorial page](https://ims.evidentscientific.com/en/learn/ndt-tutorials/transducers/characteristics) agrees with ours within 0.006. That page does not show the formula as text. Marini and Rivenez 1974 [record] is the classic paper. Use our computed table, not a copied one.

**Limits.** Continuous wave, paraxial, uniform face velocity. A short pulse smooths the near field. N on an inclined beam needs the projected aperture W cos(theta_refracted)/cos(theta_incident) and the reduced wedge path.

**Choice.** Show N and spread as quick estimates only. Take focal spot and -6 dB contours from the level 2 field.

## 4. Array delay laws

### 4.1 Direct contact

- Steering only: delay step between neighbours dt = p_e sin(theta)/c. p_e: pitch (m).
- Focusing at point F: t_i = |F - x_i|/c. Firing delay_i = max(t) - t_i.
- Grating lobes: sin(theta_g) = sin(theta_s) + m lambda/p_e, m = +-1, +-2. No grating lobe in the visible range when p_e < lambda/(1 + |sin(theta_s)|).

**Source.** Wooh and Shi 1999 [record], Schmerr 2015 [record], Drinkwater and Wilcox 2006 [record]. Geometry only, so it is easy to check.

### 4.2 Through a wedge or curved surface (Fermat)

Travel time through surface point s: T(s) = |E_i - Q(s)|/c1 + |Q(s) - F|/c2. The ray satisfies dT/ds = 0, which is Snell's law at Q. E_i: element centre. Q(s): point on the surface. With more legs (skips) minimise over all surface points together.

**Method.** Flat interface: T is convex, so solve dT/dx = 0 by bracketed Newton or bisection. This cannot fail for a target below the interface. Curved surface: T may have several stationary points. Sample the surface coarsely, refine each bracket, keep all valid arrivals, and use the earliest for focusing.

**Check.** For a 16-element array on a 36 deg Rexolite wedge, the derivative root and a golden-section time search agree within 1e-11 ns. For a cylinder of 50 mm radius in water the Snell residual is below 1e-11. Our solver also reproduces the 12 ray times stored in the arim test file `tests/test_model.py` [read] within 0.005 %. The rest comes from arim's 1000-point wall grid.

**Limits.** Ray theory needs the surface radius and all legs to be several wavelengths. It fails at caustics: concave entry surfaces can focus the beam.

**Choice.** Fermat for all laws. Round delays to the instrument step (an input) and show the rounding error.

## 5. Beam field models

### 5.1 Options

| Model | Formula core | Accuracy | Cost | Right for |
|---|---|---|---|---|
| Rayleigh-Sommerfeld (RS) point sources | p = (-i omega rho v0 / 2 pi) Sum exp(i k r)/r dA | Exact for a baffled piston in a fluid as dA goes to 0. On axis we found errors of 0.35, 0.09 and 0.015 dB at source spacing of 1, 1/2 and 1/4 lambda | Nsource x Npixel | Reference and arrays |
| Ray-carried point sources (pencil form) | RS with r replaced by the Fermat time, amplitude from ray-tube area, interface coefficient and element directivity | High-frequency approximation; good away from critical angles and caustics | Nsource x Npixel x root solve | **Recommended** for wedge and curved entry |
| Multi-Gaussian beam (MGB) | Sum of 10 Gaussian beams: p = rho c v0 Sum A_n/(1 + i B_n z/z_R) exp(...), z_R = k a^2/2 | Good except very close to the probe. Paraxial: fails at large angles, near critical angles and strong curvature | 10 x Npixel | Single circular elements, fast preview |
| FDTD | section 9 | Full physics in 2D | 1e10 updates | Checks, teaching |

**Sources.** Wen and Breazeale 1988 [abstract]: ten terms match a piston, except in the extreme near field below about 0.1 Fresnel distance. Huang, Schmerr and Sedov 2008 [abstract]: ordinary multi-Gaussian models have restrictions for phased arrays, and a special array version is needed. Gengembre and Lhemery 2000 [record]: pencil method. Schmerr 2015 [record].

**Our MGB check.** With the ten published coefficient pairs the on-axis error against the paraxial exact field is below 0.1 dB for z from 0.94 N to 10 N. Near the on-axis nulls the residue is larger: 0.19 at 0.25 N and 0.03 at 0.5 N, on a scale where the maximum is 2. We typed the coefficients from memory. The fit confirms them, but take them from the paper before use.

### 5.2 Recommended field formula

For mode m at point x, from sub-element j of width w:

U(x) = Sum_j A_j D(theta_j) T(theta_j) B_j exp(i omega t_j - alpha s_j)

- A_j: apodisation and delay phase.
- D: sinc(pi w sin(theta)/lambda) in a fluid or wedge. On a free solid surface multiply by the point-force directivity of 5.3.
- T: interface coefficient of section 2, as displacement ratio.
- B_j: ray-tube spreading. For one flat interface in 3D: B = 1/sqrt((r1 + g_in r2)(r1 + g_out r2)), with g_in = c2 cos^2(theta1)/(c1 cos^2(theta2)) in the plane of incidence and g_out = c2/c1 out of plane. r1, r2: leg lengths (m). Derived by us from ray-tube geometry. A numerical ray-tube area check agrees to 2e-6 at 5, 20 and 36 deg in Rexolite. We did not compare it with a text or with a wave solution; do that with an RS fluid-fluid case.
- t_j, s_j: Fermat time (s) and path length (m). alpha: attenuation (Np/m).

**Sub-element size.** Use lambda/2 or smaller in the slowest medium; the error is then about 0.1 dB on axis.

**Cost.** 64 elements x 4 sub-elements x 80 000 pixels = 2e7 rays per frequency. With about 10 Newton steps this is some 1e10 simple operations. That is well under a second on a laptop GPU (our estimate, not measured). One frequency is enough for maps. Use 8 to 16 frequencies for broadband maps.

### 5.3 Directivity of a line force on a free solid

With s = sin(theta), K = cL/cS, F0(x) = (2 x^2 - K^2)^2 - 4 x^2 sqrt(x^2 - 1) sqrt(x^2 - K^2):

- D_L = (K^2 - 2 s^2) cos(theta)/F0(s)
- D_S = K^(5/2) sin(2 theta) sqrt(K^2 s^2 - 1)/F0(K s)

**Source.** Miller and Pursey 1954 [record], as coded in arim `model.py` [read].

**Computed.** D_L falls by 1.34 dB at 30 deg and 5.52 dB at 60 deg, and is 0 at 90 deg. That zero is why the lateral wave is weak. D_S is almost zero at 33.18 deg and peaks at 37.2 deg, at 1.99 times D_L(0).

**Limits.** Normal force only, no couplant load, far field of the element.

**Choice.** Build the ray-carried point-source model only. Do not build MGB first: it adds a second model with its own failure zone, while the GPU already makes the sum fast.

## 6. Flaw scattering

**Convention (2D).** u_s = u0 S sqrt(lambda_s/r) exp(i k_s r). S is dimensionless, lambda_s is the wavelength of the scattered mode, r the distance (m). This is the arim convention [read]. For a long 3D reflector with far-field amplitude A (m) per length l (m): |S| = |A/l|, from the stationary-phase integral along the length.

### 6.1 Side-drilled hole (SDH), exact

Radius a, alpha = kL a, beta = kS a. For LL:

S_LL = sqrt(i) (alpha/pi) Sum_n eps_n A_n cos(n (theta + pi))

A_n = (i/(2 alpha)) [1 + (C2n(alpha) C1n(beta) - D2n(alpha) D1n(beta))/(C1n(alpha) C1n(beta) - D1n(alpha) D1n(beta))]

- C_n(x) = (n^2 + n - beta^2/2) H_n(x) - x H_(n-1)(x)
- D_n(x) = (n^2 + n) H_n(x) - n x H_(n-1)(x)

Indices 1 and 2 mean Hankel functions of the first and second kind. eps_0 = 1, otherwise 2. theta is the angle between incident and scattered directions; theta = 0 is pulse-echo. The LS, SL and SS series have the same shape. Use at least max(10, 4 beta) terms.

**Source.** Lopez-Sanchez et al. 2005 [record], Brind et al. 1984 [record], as coded in arim `scat.py` [read]. **Check.** Our own code reproduces the arim stored test values to about 1e-7.

**Warning.** arim notes that the two papers differ in the sign of the LS term. Keep one convention and test the phase.

### 6.2 Kirchhoff approximation (KA)

The field on the lit face is the incident plus reflected plane waves. The rest of the surface is taken as silent. For a traction-free face with unit normal n, scattered direction e, shear direction t, total face displacement u and kappa = cS/cL:

- F_L = (1 - 2 kappa^2)(u.n) + 2 kappa^2 (n.e)(u.e)
- F_S = (n.e)(u.t) + (n.t)(u.e)
- 2D: S = (F/(2 lambda_s)) Integral exp(i (k_i - k_s).x) dl
- 3D: A = (i k_s/(4 pi)) F Integral exp(i (k_i - k_s).x) dS, up to a phase convention

**Simplification.** In pulse-echo |F| = 2 cos(theta) for both L and SV at any angle. Our script confirms this to 6 digits from 0 to 60 deg. So the pulse-echo KA of a free face has the same form as the scalar case.

Results that follow:

- Flat crack of height H, pulse-echo: |S| = (H/lambda) cos(theta) |sin(X)/X|, X = k H sin(theta). First null: sin(theta) = lambda/(2 H).
- Flat-bottom hole, radius a, on axis: |A| = k a^2/2.
- SDH specular limit: |S| = sqrt(a/(2 lambda)).

**Source.** Schmerr 2016 [record], Chapman 1990 [record], Darmon et al. 2022 [read].

**Validity limits**

- Good near specular. Edge waves are wrong away from specular: KA is 0.8 dB above GTD at 30 deg off specular for normal incidence, and worse in the geometries of section 6.3.
- Misses creeping, surface and head waves. SV beyond 33 deg needs extra care.
- SDH, pulse-echo, computed KA against exact at 5 MHz: L within 0.7 dB for 1 to 3 mm diameter. SV off by +2.7 dB at 1 mm, -1.6 dB at 2 mm and -0.9 dB at 3 mm. The creeping wave causes this. Use the exact series for SDHs.
- Rough faces: for shear waves KA keeps about 1 dB when (correlation length)/(rms height) > 4 and the crack is at least 5 lambda_S long; the shear limit is about half the roughness allowed for L (Haslinger et al. 2019 [read]). Shi et al. 2015 [abstract] use the group rms^2/(correlation length) and find better accuracy below 30 deg incidence.

### 6.3 GTD tip diffraction

Plane wave on the edge of a half-plane crack. beta and theta are the incident and observed directions, both measured **from the crack face**. theta = beta is pulse-echo. With slownesses kp = 1/cL, ks = 1/cS, k0 = 1/cR (cR: Rayleigh speed), LL coefficient in the S convention above:

G_LL = e^(i pi/4) sin(beta/2) { sin(theta/2) (2 kp^2 cos^2 beta - ks^2)(2 kp^2 cos^2 theta - ks^2) + 2 kp^3 cos(beta/2) cos(beta) sin(2 theta) sqrt(ks - kp cos theta) sqrt(ks - kp cos beta) } / { 2 pi (ks^2 - kp^2)(cos theta + cos beta)(k0 - kp cos theta)(k0 - kp cos beta) K(-kp cos theta) K(-kp cos beta) }

K(x) = exp( -(1/pi) Integral from kp to ks of atan[ 4 y^2 sqrt(y^2 - kp^2) sqrt(ks^2 - y^2)/(2 y^2 - ks^2)^2 ] dy/(y + x) )

Use the principal value when -x lies between kp and ks. The LS, SL and SS forms are in the same source.

**Finding in phase 6: the phase of the tip formula.** With K as a complex number (not its principal value alone), the LL tip wave joins the edge wave of a flat face without a jump. The principal value gives the right height but a phase that is about 88 deg off. Case S11 tests height and phase.

**Finding: check the mode-converted tip factors.** In our port of the arim formulas, the LS value is too small by (cL/cS)^1.5 = 2.470 and the SL value too large by the same factor, for the S convention of this section. Three checks agree: the Kirchhoff pole at the converted reflection angle, the reciprocity ratio S_LS/S_SL = (cL/cS)^2 that the exact SDH series obeys, and our FDTD (within 0.3 dB after the correction, about 8 dB off before). We did not run arim itself and did not open the 1983 paper, so this may be a difference of definition and not an error. Multiply LS by (cL/cS)^1.5 and SL by (cL/cS)^-1.5, and keep test S25.

**Source.** Ogilvy and Temple 1983 [record], as coded in arim `crack_tip_2d` [read]; Achenbach and Gautesen 1977 [record].

**Caution.** arim has no regression test for this function (a "TODO" in `tests/test_scat.py`). We therefore checked LL and SS in these ways:

1. Reciprocity: G(beta, theta) = G(theta, beta) to 6 digits for LL and SS.
2. Near specular it tends to the KA edge term: LL within 0.03 dB at 1 deg off; SS within 0.07 dB at 0.5 deg off.
3. LL against our own 2D FDTD of a half-plane crack (section 12.5): within 0.5 dB for the mean of mirrored angles. SS was not run in the FDTD.

**Validity.** Breaks down where cos(theta) + cos(beta) = 0 (specular and shadow directions), near critical angles, and when the tips are closer than about a wavelength.

**TOFD levels (computed).** Vertical crack, LL, probe angle from vertical. In dB relative to a 3 mm SDH seen in the same pitch-catch geometry at 5 MHz:

| Probe angle | abs(G) upper | abs(G) lower | upper, dB | lower, dB |
|---|---|---|---|---|
| 45 | 0.0314 | 0.0214 | -16.7 | -20.0 |
| 50 | 0.0430 | 0.0438 | -16.2 | -16.0 |
| 55 | 0.0592 | 0.0713 | -8.8 | -7.2 |
| 60 | 0.0822 | 0.1053 | -7.8 | -5.7 |
| 65 | 0.1153 | 0.1488 | -6.2 | -4.0 |
| 70 | 0.1651 | 0.2079 | -3.5 | -1.5 |

Upper and lower tips differ in phase by exactly 180 deg. The dB columns jump because the SDH pitch-catch echo itself varies with frequency (specular and creeping waves interfere). Use abs(G) as the test value. Real fatigue cracks can be closed and weaker; this is ideal theory.

Pulse-echo shear tip echoes relative to a 3 mm SDH (computed): upper tip at 45 deg -29.4 dB, at 60 deg -24.5 dB; lower tip at 45 deg -17.7 dB.

### 6.4 Combined models

- **PTD**: u = u_KA + Sum over edges of (D_GTD - D_KA) times the edge field. The poles at specular and shadow directions cancel, so the sum is finite everywhere. Darmon et al. 2016 [record], Zernov et al. 2012 [record], Darmon et al. 2022 [read].
- **UTD**: multiplies GTD by a Fresnel-type transition function. Kamta Djakou et al. 2015 [abstract] show good far-field agreement with the older uniform theory (UAT).

**PTD limits from Darmon et al. 2022 [read].** Ferritic steel, 5900 and 3230 m/s. The half height (k a) should be above roughly 1 to 3 for L and 5 to 10 for S. Agreement with experiment is near 1 dB in many cases. The gap to finite elements reached 8 dB for a small flaw with S waves at 0.5 MHz. Head waves and secondary Rayleigh diffraction are missing.

### 6.5 Other reflectors

| Reflector | Model | Limits |
|---|---|---|
| SDH | Exact series (6.1) | Long hole, plane wave over its diameter |
| FBH | KA disc, abs(A) = k a^2/2 | Use k a above about 2 (**unverified** limit). Hole wall ignored. Lopez-Sanchez et al. 2006 [abstract] test KA for FBH, SDH and spherical voids |
| Single pore | Exact spherical void series (Ying and Truell 1956 [record]); high-frequency limit abs(A) = a/2 | We did not code the series |
| Porosity cloud | Many independent pores, random positions, single scattering | Dilute only: Adler et al. 1986 [abstract] studied below 6 % |
| Loss behind a cloud | alpha = n gamma/2. n: pores per m3, gamma: extinction cross-section (m2). High-frequency limit gamma = 2 pi a^2 gives alpha = 3 phi/(4 a) Np/m, phi: volume fraction | Valid for k a >> 1 and dilute |
| Lack of fusion, notch | KA faces plus edge terms | Notch width below about lambda/4 acts like a crack (**unverified** rule of thumb) |
| Arbitrary small defect | Scattering matrix S(theta_in, theta_out) from our own 2D FDTD, stored as a table | Wilcox and Velichko 2010 [record] give the finite-element route |

**Choice.** Exact SDH series. KA for FBH and faces. PTD for crack-like flaws. Show a "flaw too small for this model" note when k a is below 3 (L) or 10 (S), and offer the full-wave view.

## 7. Measurement model: from scattering to signal

**Form used.** For a small flaw, at each frequency:

V(f) = s(f) W_tx(f) W_rx(f) A(f) M(f)

- s(f): system function (V). Pulser, cables, transducer, receiver. Measured from a reference echo.
- W_tx, W_rx: normalised incident fields at the flaw from transmitter and receiver, by section 5 (reciprocity makes the receiver a virtual transmitter).
- A(f): far-field scattering amplitude (m).
- M(f) = 4 pi rho2 c2/(-i k2 Z_r). rho2, c2, k2: part material. Z_r: transducer radiation impedance, about rho1 c1 S_r, with S_r the probe area.

**Source.** Thompson and Gray 1983 [abstract], Auld 1979 [record], Kino 1978 [record], Schmerr and Song 2007 [record]. The exact prefactor M(f) is from memory: **unverified**. It cancels in a relative model.

**Large flaws.** When the field varies over the flaw, do not use one A(f). Put W_tx W_rx inside the Kirchhoff surface integral (Auld form). Limit of the simple form: the incident wave is close to plane over the flaw.

**Tie to volts.** Do not predict absolute volts. Compute a reference echo (SDH, FBH or back wall) through the same chain, then show dB relative to it, or % screen height at a chosen gain. If a user supplies a measured reference echo in volts, s(f) follows by division with a noise floor (Wiener filter).

**Quick checks (flat part, omnidirectional source in the far field)**

- Back wall at depth T: 1/(2 T).
- FBH to back wall at the same depth z: pi d^2/(2 lambda z). d = 3 mm, z = 100 mm: -18.46 dB. The exact disc integral gives -18.47 dB.
- SDH to back wall at the same depth: sqrt(a/(a + z)), z to the near side of the hole. d = 3 mm, z = 50 mm: -15.36 dB. Derived by us from ray-tube curvature; the result equals the specular S in section 6.2.

**Pulse.** s(t) = exp(-t^2/(2 sigma^2)) cos(2 pi f t + phi), sigma = sqrt(2 ln 2)/(pi B f). B: fractional -6 dB bandwidth. Envelope -6 dB length = 4 ln 2/(pi B f). At 5 MHz and B = 0.6: 0.294 us, 1.47 cycles.

**Choice.** Relative model with a named reference reflector. Work in the frequency domain: about 64 to 128 complex frequencies per trace.

## 8. TOFD

**Geometry.** S = PCS/2 (m), symmetric probes, cL only:

- Lateral: t_LW = 2 S/cL + t0
- Tip at depth d: t = 2 sqrt(S^2 + d^2)/cL + t0, so d = sqrt((cL (t - t0)/2)^2 - S^2)
- Back wall: d = T
- Beam crossing at 2T/3: PCS = (4 T/3) tan(theta)
- Near-surface dead zone for pulse length tp: d = sqrt((cL tp/2)^2 + cL tp S)

t0: wedge and system delay (s). For an off-centre tip the two legs differ. The simple inverse then gives a depth that is too large: 10.136 mm for a 10 mm tip, 5 mm off centre, at PCS 57.735 mm.

**Amplitudes**

- Lateral wave: D_L is zero at 90 deg, so the geometric term vanishes and a weaker head-type wave remains. It decays faster than a bulk wave: about 1/r^2 for a point source on a half-space, against 1/r for the bulk wave. The exponent is a standard half-space result, **unverified** here. Surface curvature and coatings change it.
- Back wall: R_LL at the reflection angle. At 49.1 deg (the 25 mm example) R_LL is only 0.319; most energy converts to S.
- Tip echoes: section 6.3. In the same example, for an omnidirectional point source, the upper tip is 22.1 dB and the lower tip 19.9 dB below the back wall (computed).
- Phase: lateral +, upper tip -, lower tip +, back wall -.

**Source.** Charlesworth and Temple, book [record]; Ogilvy and Temple 1983 [record]; Silk's work is cited there. The CIVA team modelled the 2015 benchmark with GTD tips and a pencil field (Toullelan et al. 2016 [abstract]).

**Finding in phase 6: the lateral wave has a formula.** It is the integral round the branch point p = 1 of Lamb's problem. Far away it falls as 1/(1 - 2/K^2)^2/(k r) against the bulk wave, K = cL/cS, but at 5 to 40 wavelengths the integral itself is needed. Our FDTD agrees within 0.5 dB and 12 deg (W11), so nothing has to be calibrated. This replaces the choice below for the lateral wave.

**Choice.** Ray times plus GTD or PTD amplitudes plus D_L and beam directivity at both ends. Calibrate the lateral wave amplitude once against our own FDTD and state that in the UI. Do not use a fixed "tip dB" constant.

## 9. FMC and TFM

**FMC model.** h_ij(t) for transmitter i and receiver j is a sum over flaws and paths of section 7 terms.

**TFM.** I(x) = | Sum_ij w_ij h_ij(t_i(x) + t_j(x)) |, with h the analytic signal and t_i the Fermat time from element i to pixel x along the chosen path. Reciprocity allows half matrix capture: weight 2 for i not equal to j. Holmes et al. 2005 [record].

**Views (wave sets).** A view is a transmit path plus a receive path. Paths with at most one back-wall skip: L, T, LL, LT, TL, TT. Six paths give 36 pairs, or **21 distinct views** after reciprocity. Bevan et al. 2019 [abstract] state 21 for immersion. Naming "transmit path - receive path", each in propagation order for its own side, as in arim `ut.py` [read]:

- Direct: L-L, L-T, T-T
- Half skip: LL-L, LL-T, LT-L, LT-T, TL-L, TL-T, TT-L, TT-T
- Full skip: LL-LL, LL-LT, LL-TL, LL-TT, LT-LT, LT-TL, LT-TT, TL-LT, TL-TT, TT-TT

**Caution on names.** Instrument vendors often write one string such as "TT-T" or "TTT", and may reverse the receive leg. arim reverses the legs of both paths when it forms the reciprocal view. Store paths as lists of legs. Make names only in the UI, with a drawing.

**Sensitivity map.** For defect type S(theta_in, theta_out) and orientation psi at pixel x:

E(x) = | Sum_ij w_ij W_i(x) W_j(x) S(theta_i - psi, theta_j - psi) |

W contains directivity, transmission, spreading, reflection and attenuation along each path. Show in dB relative to the maximum, or to a reference SDH at a named place. Budyn et al. 2018 [abstract] introduced these images; Budyn et al. 2019 [abstract] check the model against finite elements and experiment. The single-frequency version is several orders of magnitude faster and agrees well.

**Point spread function.** Small-angle lateral width at -6 dB: 0.886 lambda z/A. A: aperture (m). Axial width is set by pulse length: about cL times the pulse length/2. Computed full widths for a point target, 5 MHz L, 60 % bandwidth, uniform weights, no directivity:

| Array | Target | Lateral | Axial | 0.886 lambda z/A |
|---|---|---|---|---|
| 32 x 0.6 mm | x 0, z 30 mm | 1.694 mm | 0.885 mm | 1.639 mm |
| 64 x 0.6 mm | x 5, z 40 mm | 1.173 mm | 0.902 mm | 1.093 mm |

**Limits.** Single scattering. Straight, known geometry: a 1 % speed error moves depth by about 1 %. Artefacts from other paths appear in every view, so show them.

**Choice.** arim-style path and view model. Single-frequency sensitivity maps on the GPU. Full FMC synthesis only for flaws the user places.

## 10. Full-wave model: 2D elastodynamic FDTD

**Equations (plane strain)**

- rho dvx/dt = d(sxx)/dx + d(sxz)/dz
- rho dvz/dt = d(sxz)/dx + d(szz)/dz
- d(sxx)/dt = (lambda + 2 mu) dvx/dx + lambda dvz/dz
- d(szz)/dt = lambda dvx/dx + (lambda + 2 mu) dvz/dz
- d(sxz)/dt = mu (dvx/dz + dvz/dx)

vx, vz: particle velocity (m/s). s: stress (Pa). Grid: vx at (i, j), vz at (i+1/2, j+1/2), sxx and szz at (i+1/2, j), sxz at (i, j+1/2). Virieux 1986 [abstract]: stable for all Poisson ratios and usable for liquids without special treatment.

**Fourth-order derivative.** h f'(x) = (9/8)[f(x+h/2) - f(x-h/2)] - (1/24)[f(x+3h/2) - f(x-3h/2)].

**Stability (square cells of size h, cmax the fastest speed)**

- 2nd order space: dt <= 0.7071 h/cmax
- 4th order space: dt < 0.606 h/cmax. Levander 1988 [read]. Equal to 1/(sqrt(2)(9/8 + 1/24)) = 0.6061.

**Dispersion (computed from the exact scheme relation).** Phase speed error of S waves along a grid axis:

| Points per S wavelength | 2nd order, dt = 0.6 h/cL | 4th order, dt = 0.5 h/cL |
|---|---|---|
| 5 | -5.86 % | -0.58 % |
| 8 | -2.29 % | +0.02 % |
| 10 | -1.47 % | +0.05 % |
| 15 | -0.65 % | +0.04 % |
| 20 | -0.37 % | +0.03 % |

Levander 1988 recommends 5 points at the shortest wavelength for the interior. **Surfaces need more.** Bohlen and Saenger 2006 [abstract]: 15 to 30 points per minimum Rayleigh wavelength for a flat free surface on the grid, and up to 60 for sloping surfaces with a rotated grid.

**Free surface.** Put it on an integer row: szz = 0, sxz odd across the row (image method). In coefficients: double 1/rho for vx on the row and use half of 4 mu (lambda + mu)/(lambda + 2 mu) for sxx. Mittet 2002 [abstract] describes this kind of change; Robertsson 1996 [record] covers topography.

**Cracks and voids.** Set mu = lambda = 0 in a one-cell slot and treat both faces as free surfaces. Use effective (harmonic and arithmetic) averaging at interfaces: Moczo et al. 2002 [record]. Drop to 2nd order next to surfaces and tips. Sloping faces become stairs, so refine the grid there. A rotated grid (Saenger et al. 2000 [record]) is the alternative.

**Absorbing edges.** PML: Collino and Tsogka 2001 [abstract] report about 1 % reflection with only 5 cells. CPML by Komatitsch and Martin 2007 [record] is better at grazing angles. Recommend 10 to 12 CPML cells. A plain sponge needs about 3 wavelengths (**unverified** rule).

**Cost, 100 x 50 mm steel, shear at 5 MHz.** lambda_S = 0.648 mm. Run time 43.6 us (S wave down and back at 45 deg). dt = 0.5 h/cL.

| Points per lambda_S at 5 MHz | h | Cells | Steps | Cell updates | Memory, 8 float32 fields |
|---|---|---|---|---|---|
| 10 | 64.8 um | 1.19 M | 7 975 | 9.5 G | 38 MB |
| 15 | 43.2 um | 2.68 M | 11 963 | 32 G | 86 MB |
| 20 | 32.4 um | 4.76 M | 15 951 | 76 G | 152 MB |

**Speed estimate.** One update moves roughly 80 to 100 bytes. A laptop GPU with 68 GB/s memory therefore has a ceiling near 0.7 to 0.85 G updates/s. At half of that the 15-point case takes about 80 to 90 s and the 10-point case about 25 s. **This is our estimate.** We found no published WebGPU elastic-wave throughput. Gebraad and Fichtner 2022 [read] ran 2D elastic finite differences on Apple M-series GPUs and report close to ten times the 8-core CPU speed in the best case. A browser solver already exists: [SeisWG, Princeton RSE](https://blog.rse.princeton.edu/?p=520), without published timings.

**WebGPU limits.** Defaults in the [W3C specification](https://www.w3.org/TR/webgpu/#limits): 8 storage buffers per shader stage, 128 MiB per storage binding, 256 MiB per buffer. Pack fields into few buffers. Use a small material index map, not full coefficient maps.

**Choice.** 4th order inside, 2nd order at surfaces, 15 points per lambda_S at the centre frequency (about 10 at the upper -6 dB edge), dt = 0.5 h/cmax, CPML 10 cells. On a phone: 10 points and a smaller window, with a "preview" label. f32 is enough.

**2D against 3D.** A 2D run has cylindrical spreading (1/sqrt(r)) and a pulse tail. Never compare its raw amplitude with a 3D signal model. Compare ratios, or scattering amplitudes S.

## 11. Attenuation and grain noise

### 11.1 Regimes

alpha in Np/m; dB/m = 8.686 alpha. d: grain size (m).

| Regime | Condition | Scaling |
|---|---|---|
| Rayleigh | lambda >> 2 pi d | alpha ~ d^3 f^4 |
| Stochastic | lambda near 2 pi d | alpha ~ d f^2 |
| Geometric | lambda << d | alpha ~ 1/d |

**Source.** Stanke and Kino 1984 [record], Weaver 1990 [record], Huang et al. 2022 [read].

### 11.2 Theory for untextured cubic grains

With A = c11 - c12 - 2 c44 (Pa), grain correlation W(r) = exp(-r/l), effective grain volume V = 8 pi l^3. Rayleigh limit:

- alpha_L = (8 pi^3 V f^4 A^2)/(375 rho^2 cL^3) (2/cL^5 + 3/cS^5)
- alpha_S = (6 pi^3 V f^4 A^2)/(375 rho^2 cS^3) (2/cL^5 + 3/cS^5)

Papadakis 1965 [abstract] found good agreement with this kind of theory in fine-grained iron alloys. Higher frequencies, Weaver form:

- alpha_L = (pi^2 omega^4 A^2/(2 rho^2 cL^3)) Integral(-1..1) [ E(q_LL) L/cL^5 + E(q_LS)(M - L)/cS^5 ] dx
- alpha_S = (pi^2 omega^4 A^2/(4 rho^2 cS^3)) Integral(-1..1) [ E(q_SS)(N - 2 M + L)/cS^5 + E(q_LS)(M - L)/cL^5 ] dx
- E(q) = l^3/(pi^2 (1 + l^2 q^2)^2), q_ab^2 = ka^2 + kb^2 - 2 ka kb x
- L = (9 + 6 x^2 + x^4)/525, M = (24 + 12 x^2)/525, N = (63 + 21 x^2)/525

**Check.** These were typed from memory. At low frequency the Weaver form and the classical form agree to 5 digits for both modes, which tests the constants L, M, N and the prefactors. The paper itself was not opened.

**Limits.** Second-order theory. Error grows with crystal anisotropy (Huang et al. 2022). Ferritic steel is moderate: Zener ratio about 2.5. Real ferrite-pearlite, bainite and martensite have sub-grain structure, so a single l is a fitted number, not a metallographic grain size.

### 11.3 Published values

alpha(f) = a1 f + a4 f^4, f in MHz, alpha in dB/m. From Ono 2020a (review and new tests, CC BY 4.0) [read], longitudinal unless noted:

| Steel | Fit or value | At 2.25 MHz | At 5 MHz |
|---|---|---|---|
| 1020 | 7.63 f + 0.00861 f^4 | 17.4 | 43.5 |
| 0.38 % C, grain 56 to 60 um (Klinman et al., cited there) | 16.0 f + 0.03 f^4 | 36.8 | 98.8 |
| 4340 | 9.14 f | 20.6 | 45.7 |
| Low-C plate, annealed, transverse direction | 6.8 f + 0.0016 f^4 | 15.3 | 35.0 |
| Low-C plate, annealed, thickness direction | 22.5 f | 50.6 | 112.5 |
| 52100 (Papadakis, cited there) | | | 5 to 9 |
| 4150, ferrite-pearlite (Papadakis, cited there) | 11.9 at 1.8 MHz | | |
| 17-4PH | 9.0 at 1 MHz | | |
| All ferrous samples | | | 8 to 855 |

The 2.25 and 5 MHz columns are computed by us from the fits. Shear waves, Ono 2020b [read]: the linear term is 16.9 dB/m/MHz for a low-C steel and 5.9 for 1Cr-1Mo-V. Low-alloy structural steels are mostly below 20 dB/m/MHz. The shear to longitudinal ratio averages 1.19 over the steel group, with wide scatter. Ogi et al. 1995 [abstract] measured shear attenuation of low-carbon steel from 0.5 to 20 MHz and fitted a fourth-power grain term.

The spread is more than ten times. **Do not ship one "steel" value as fact.** Very low readings (5 to 9 dB/m) and high ones (40 to 110 dB/m) both exist for "carbon steel".

**Choice.** Use a1 and a4 as inputs per material. Default preset: 1020 fit, labelled with its source. Leave shear as null unless sourced, with the 1.19 ratio offered as an estimate. Apply alpha per frequency so the pulse shifts down in frequency with depth.

### 11.4 Structural noise

**Single-scattering model.** The backscatter coefficient eta (1/(m sr)) is the scattered power per unit volume and solid angle. From the Weaver form (our derivation), LL at 180 deg:

eta = (pi omega^4 A^2/(2 rho^2 cL^8)) E(2 kL) (16/525)

For iron constants (230, 135, 117 GPa, **unverified** inputs), l = 25 um, 5 MHz: eta = 0.0116 1/(m sr).

**Synthesis.** Scatter random points with density n. Give each a random sign and amplitude with mean square |A|^2 = eta/n, then pass them through the section 7 chain. This gives correct beam, depth and gate dependence at no extra model cost. Need at least 5 to 10 points per resolution cell, so that the noise envelope becomes Rayleigh-distributed (speckle). Use a fixed seed.

**Source.** Yalda et al. 1996 [abstract] (Monte Carlo grain noise, tested on measured signals), Margetan et al. 1994 [record], Thompson et al. 2008 [record], Bevan et al. 2019 [abstract] for TFM noise.

**Limits.** No multiple scattering, so not valid for coarse austenitic welds. For those show a warning; the material flag "anisotropic" already exists in the plan.

**Choice.** The eta model, with a user level control in dB relative to the reference reflector. Electronic noise is separate: white Gaussian, before the receiver filter.

## 12. Validation cases

Level: R ray, B beam field, S signal, W full wave. Values are **computed by us** unless the source column says "quoted". Independence grades:

- **A**: external published data or code output.
- **B**: two different methods by us agree (for example closed form and numerical solve).
- **C**: the same formula, hand-checkable only.

### 12.1 Ray (R)

| Id | Model | Inputs | Expected | Tolerance | Source | Independent |
|---|---|---|---|---|---|---|
| R01 | First critical angle | 2337, 5920 | 23.251 deg | 0.001 deg | Sec. 1 | C |
| R02 | Second critical angle | 2337, 3240 | 46.162 deg | 0.001 deg | Sec. 1 | C |
| R03 | S to L critical angle in steel | 3240, 5920 | 33.182 deg | 0.001 deg | Sec. 1 | C |
| R04 | Water to steel critical angles | 1480 | 14.478 and 27.180 deg | 0.001 deg | Sec. 1 | C |
| R05 | Wedge angles for 45, 60, 70 deg S | 2337, 3240 | 30.666, 38.657, 42.672 deg | 0.001 deg | Sec. 1 | C |
| R06 | Water-steel, normal, pressure | defaults | R = 0.93827; round-trip transmission 0.11965 (-18.442 dB) | 1e-5 | Sec. 2.2 | B |
| R07 | Water to steel, 10 deg, displacement | defaults | abs(R) 0.93706, TL 0.06126, TS 0.04713 | 1e-5 | Sec. 2.2 and 2.1 | B, formula also in arim |
| R08 | Rexolite to steel, 38.657 deg, slip and bonded | defaults | TS 0.16471 and 0.15981; energy into S 0.18004 and 0.16950 | 1e-5 | Sec. 2.1 | B (energy sum) |
| R09 | Free surface, L at 30 deg | defaults | R_LL -0.68223, abs(R_LS) 0.93778 | 1e-5 | Sec. 2.3 | B |
| R10 | Free surface, L at 60 deg | defaults | abs(R_LL) 0.16688, abs(R_LS) 1.00431 | 1e-5 | Sec. 2.3 | B |
| R11 | Free surface, SV at 25 deg | defaults | abs(R_SS) 0.29454, abs(R_SL) 0.84435 | 1e-5 | Sec. 2.3 | B |
| R12 | Free surface, SV at 45 deg | defaults | abs(R_SS) 1, R_SL 0 | 1e-9 | Sec. 2.3 | B |
| R13 | Energy balance, all interfaces, 0 to 89 deg | defaults | 1 | 1e-9 | Sec. 2.1 | B |
| R14 | Steering step, 0.6 mm pitch | 45 deg S; 30 deg L | 130.946 ns; 50.676 ns | 0.01 ns | Sec. 4.1 | C |
| R15 | Focus law, 16 x 0.6 mm, 0 deg, 20 mm, L | defaults | 0, 20.83, 38.78, 53.81, 65.89, 74.97, 81.04, 84.08 ns, then mirrored | 0.01 ns | Sec. 4.1 | C |
| R16 | Wedge law, 16 x 0.6 mm, wedge 36 deg, first element height 8 mm, focus on 55 deg S at 25 mm depth | focus x = 47.1402 mm from first element foot | 0, 8.4, 15.8, 22.2, 27.6, 31.9, 35.2, 37.3, 38.3, 38.1, 36.7, 34.0, 30.1, 24.9, 18.4, 10.5 ns | 0.1 ns | Sec. 4.2 | B |
| R17 | Curved entry, steel cylinder R 50 mm in water | source (4, 60), target (-3, 30) mm from axis | time 10.36261 us, entry 3.26634 deg from top, incidence 3.24775 deg, refraction 13.09782 deg | 0.1 ns, 0.001 deg | Sec. 4.2 | B |
| R18 | Immersion ray times, 6 paths, aluminium 6320 and 3130 m/s, water 1480 m/s, 10 mm water, wall 30 mm, point (0, 20) mm | arim test set-up | L 9.92131, T 13.14653, LL 13.08587, LT 14.69848, TL 17.92370, TT 19.53631 us | 0.005 % | quoted, arim `tests/test_model.py` | A |
| R19 | Same, point (50, 20) mm | as R18 | 15.11698, 23.28624, 16.77604, 18.75502, 23.05525, 26.75212 us | 0.005 % | quoted, arim | A |
| R20 | TOFD 25 mm, 60 deg, crossing at 2T/3 | 5920 | PCS 57.735 mm; lateral 9.7525 us; back wall 12.9014 us; tip at 10 mm 10.3211 us | 0.001 mm, 0.1 ns | Sec. 8 | C |
| R21 | TOFD off-centre tip, 10 mm deep, 5 mm off | as R20 | t = 10.33628 us; apparent depth 10.136 mm | 0.001 mm | Sec. 8 | C |
| R22 | TOFD converted back wall (one leg S), and S-S | as R20 | 17.3521 us, 23.5729 us | 0.1 ns | Sec. 4.2 | B |
| R23 | SDH 3 mm, front echo: L at 0 deg, axis 50 mm; S at 45 deg, axis 25 mm | defaults | 16.3851 us; 20.8984 us | 0.1 ns | Geometry | C |
| R24 | Grating lobe, pitch 1 mm, S steered 45 deg | defaults | 3.389 deg | 0.001 deg | Sec. 4.1 | C |

### 12.2 Beam field (B)

| Id | Model | Inputs | Expected | Tolerance | Source | Independent |
|---|---|---|---|---|---|---|
| B01 | Near field, 10 mm disc, L | defaults | 20.819 mm exact form, 21.115 mm short form | 0.001 mm | Sec. 3.1 | C |
| B02 | Last on-axis null | as B01 | 9.965 mm | 0.05 mm on a field map | Sec. 3.1 | C |
| B03 | On-axis field, RS sum, units rho c v0 | z = 20.816, 40, 100 mm | 2.0000, 1.4704, 0.6509 | 0.1 dB at lambda/2 spacing | Sec. 3.1 | B |
| B04 | -6 dB half-angle, 10 mm disc, L | defaults | pulse-echo 3.492 deg, one-way 4.789 deg, null 8.303 deg | 1 % from a far-field map | Sec. 3.1 | B when read from the RS map |
| B05 | Rectangular near field factor | ratios 1, 0.8, 0.6, 0.5 | 1.367, 1.153, 1.041, 1.014 | 0.01 | Sec. 3.2 | A (Evident table) and B |
| B06 | Convergence of source spacing | lambda, lambda/2, lambda/4 | worst on-axis error 0.35, 0.09, 0.015 dB | not more than 1.2 times these | Sec. 5.1 | B |
| B07 | L directivity on free steel | 30, 45, 60 deg | -1.34, -3.06, -5.52 dB relative to 0 deg | 0.01 dB | Sec. 5.3 | C, formula also in arim |
| B08 | S directivity on free steel | 45 deg, and the peak | 1.7464 times D_L(0); peak 1.985 at 37.2 deg | 0.1 % | Sec. 5.3 | C |
| B09 | Element half-angle, 0.5 mm, S, one way | 0.648 mm | 51.44 deg | 0.1 deg | sinc, K = 0.6034 | C |
| B10 | Paraxial piston at N (a^2/lambda) and 10 N | defaults | 2.0000, 0.3129 | 0.1 dB | Sec. 5.1 | B |

### 12.3 Signal (S)

| Id | Model | Inputs | Expected | Tolerance | Source | Independent |
|---|---|---|---|---|---|---|
| S01 | SDH exact, LL, forward and 60 deg | 2 MHz, a 0.5 mm, 6000 and 3000 m/s | -0.206384 + 0.336645 i; 0.085889 + 0.204054 i | 1e-5 relative | quoted, arim `tests/test_scat.py` (Bristol MATLAB values) | A |
| S02 | SDH exact, SS at 12 deg, same hole | as S01 | 0.181910 - 0.257603 i | 1e-5 relative | quoted, arim | A |
| S03 | SDH exact, pulse-echo | 5 MHz, 3 mm, steel | abs(S) LL 0.78475, SS 1.19275 | 1e-4 | Sec. 6.1 | B (code passes S01) |
| S04 | SDH Kirchhoff, pulse-echo LL | as S03 | 0.80493, +0.22 dB on exact | 1e-3 | Sec. 6.2 | B |
| S05 | SDH to back wall, same depth | 3 mm, z = 50 mm | -15.36 dB | 0.5 dB through the full chain | Sec. 7 | B |
| S06 | FBH to back wall, same depth | 3 mm, z = 100 mm, L | -18.46 dB | 0.5 dB through the full chain | Sec. 7 | B |
| S07 | Kirchhoff crack 5 mm, LL pulse-echo: null and -6 dB angle | defaults | 6.800 deg, 4.090 deg | 0.01 deg | Sec. 6.2 | C |
| S08 | Same: first side lobe, and normal level | defaults | -13.39 dB at 9.735 deg; abs(S) = 4.2230 | 0.01 dB | Sec. 6.2 | C |
| S09 | Pulse-echo Kirchhoff factor, L and SV, 0 to 60 deg | defaults | F = 2 cos(theta) | 1e-6 | Sec. 6.2 | B |
| S10 | GTD reciprocity, LL (60, 130) deg | defaults | 0.534188 both ways | 1e-6 | Sec. 6.3 | B |
| S11 | GTD to Kirchhoff edge limit, incidence 30, scatter 31 deg from normal | defaults | 6.1288 against 6.1417, 0.02 dB | 0.1 dB | Sec. 6.3 | B |
| S12 | GTD TOFD tips at 60 deg | defaults | abs(G) upper 0.0822, lower 0.1053 | 0.5 % | Sec. 6.3 | B, and W07 |
| S13 | Tip phase, upper against lower | any TOFD angle | 180 deg | 0.1 deg | Sec. 6.3 | C |
| S14 | Tips to 3 mm SDH, TOFD 60 deg, single frequency 5 MHz | defaults | -7.8 and -5.7 dB | 0.2 dB | Sec. 6.3 | C |
| S15 | Tips to back wall, 25 mm plate, PCS 57.735 mm, tips at 16.67 mm, omnidirectional source | defaults | -22.1 and -19.9 dB | 0.2 dB | Sec. 8 | C |
| S16 | Pulse -6 dB length | 5 MHz, B 0.6 | 0.2942 us | one sample | Sec. 7 | C |
| S17 | Attenuation fit, 1020 steel, 5 MHz | a1 7.63, a4 0.00861 | 43.53 dB/m | 0.01 dB/m | Ono 2020a, fit quoted | A for the fit |
| S18 | Grain attenuation, iron, l = 25 um, 5 MHz | c11, c12, c44 = 230, 135, 117 GPa, rho 7870, Voigt speeds | L 12.68, S 51.18 dB/m | 0.5 % | Sec. 11.2 | B at low frequency |
| S19 | Rayleigh limit, 1 MHz, l = 1 um | as S18 | L 1.4812e-6, S 6.3646e-6 dB/m, both formulas | 1e-4 relative | Sec. 11.2 | B |
| S20 | TFM position | 64 x 0.6 mm, target (5, 40) mm | (5.00, 40.00) mm | half a pixel (0.05 mm grid) | Sec. 9 | B |
| S21 | TFM -6 dB width | 32 x 0.6 mm, z 30; 64 x 0.6 mm, (5, 40) | 1.694 x 0.885 mm; 1.173 x 0.902 mm | 2 % | Sec. 9 | B (paraxial form within 8 %) |
| S22 | Porosity loss, high-frequency limit | phi 1 %, a 0.5 mm | 0.130 dB/mm | 1 % | Sec. 6.5 | C |
| S25 | GTD tip, L in, S out, normal incidence, theta 120, 130, 140 deg from the face | defaults, corrected factor of Sec. 6.3 | 0.2360, 0.2010, 0.1636; S_LS/S_SL = 3.3385 for swapped angles | 0.5 % | Sec. 6.3 | B (Kirchhoff pole, reciprocity, FDTD) |
| S23 | TFM on real data: 1 mm hole, nominal depth 20 mm | Royal Society data set, CC BY 4.0 | hole at 20 mm depth (nominal) | 0.5 mm after speed calibration | quoted from the record title | A, passes: 19.78 mm (`real.test.ts`) |
| S24 | Multi-view TFM on arim example data | notch and SDH in aluminium | same image as arim on the same file | one pixel, 0.5 dB | arim, MIT | A, not yet run |

### 12.4 Full wave (W)

| Id | Model | Inputs | Expected | Tolerance | Source | Independent |
|---|---|---|---|---|---|---|
| W01 | Rayleigh speed, root of (2 - c^2/cS^2)^2 = 4 sqrt(1 - c^2/cL^2) sqrt(1 - c^2/cS^2) | 5920, 3240; also 5900, 3230 | 2997.78 m/s; 2988.44 m/s | 0.01 m/s | Vinh and Ogden 2004 (root formula) | C |
| W02 | FDTD Rayleigh speed | free surface on a grid row | 2997.78 m/s | 0.5 % at 20 points per wavelength | W01 | B, see 12.5 |
| W03 | Stability limit | square cells | 0.7071 (2nd), 0.6061 (4th) times h/cmax; stable just below, unstable just above | 1 % either side | Levander 1988, quoted 0.606 | A |
| W04 | S dispersion, grid axis, 10 points | Sec. 10 settings | 2nd order -1.47 %, 4th order +0.05 % | 0.05 % | Scheme relation | B |
| W05 | Plane wave on a free surface: L 30, L 60, SV 25 deg | R09 to R11 | same as R09 to R11 | 0.01 absolute at 24 points per S wavelength, 2nd order | R09 to R11 | B, see 12.5 |
| W06 | Plane wave, water to steel, 10 deg | R07 | same as R07 | 0.01 absolute | R07 | B, see 12.5 |
| W07 | Tip diffraction of a half-plane crack, normal L incidence, r = 3 lambda_L | 120 to 160 deg and mirrored angles | LL 0.2473, 0.1663, 0.1179, 0.0872, 0.0680; LS 0.2360, 0.2010, 0.1636, 0.1243, 0.0836 | 0.6 dB on the mean of mirrored angles | Sec. 6.3 | B |
| W08 | SDH scattering, 3 mm, 5 MHz | S03 | abs(S) LL 0.78475 | 0.5 dB | Sec. 6.1 | B, not yet run |
| W09 | PML echo, L and S at 0 to 60 deg | 10 cells | below -40 dB | -40 dB | Collino and Tsogka 2001, about 1 % with 5 cells | A for the order of size |
| W10 | Energy in a closed lossless box | any start pulse | constant after the source stops | 0.1 % drift over 10 000 steps | Scheme property | C |

### 12.5 Our trial FDTD results

We wrote a small test solver: 2D P-SV staggered grid, 2nd order in space and time, dt = 0.6 h/cL, free surface on a grid row, crack as a one-cell slot. It is scratch code, not the product solver.

**Rayleigh speed** (exact 2997.8 m/s; phase speed between 14 and 20 wavelengths)

| Points per Rayleigh wavelength | 8 | 10 | 15 | 20 | 30 |
|---|---|---|---|---|---|
| Error | -1.35 % | -0.98 % | -0.51 % | -0.33 % | -0.19 % |

**Plane-wave reflection** (amplitude ratio; n = points per shortest wavelength)

| Case | Wave | Exact | n low | n high |
|---|---|---|---|---|
| Free surface, L 30 deg, n 12 and 24 | R_LL | 0.6822 | 0.6753 | 0.6806 |
| | R_LS | 0.9378 | 0.9577 | 0.9426 |
| Free surface, L 60 deg, n 12 and 24 | R_LL | 0.1669 | 0.1559 | 0.1643 |
| | R_LS | 1.0043 | 1.0208 | 1.0082 |
| Free surface, SV 25 deg, n 12 and 24 | R_SL | 0.8444 | 0.8360 | 0.8424 |
| | R_SS | 0.2945 | 0.2840 | 0.2921 |
| Water to steel, 10 deg, n 10 and 20 | R | 0.9371 | 0.9338 | 0.9363 |
| | T_L | 0.0613 | 0.0612 | 0.0612 |
| | T_S | 0.0471 | 0.0475 | 0.0472 |

The error falls about four times when the grid is halved, as a 2nd-order scheme should.

**Crack tip diffraction**, half-plane crack, normal L incidence, distance 3 lambda_L, 40 cells per lambda_L (22 per lambda_S). Values are abs(G); theta from the crack face. LS uses the corrected factor of section 6.3.

| theta | LL GTD | LL FDTD at theta and 360 - theta | Mean error | LS GTD | LS FDTD at theta and 360 - theta | Mean error |
|---|---|---|---|---|---|---|
| 120 | 0.2473 | 0.2230, 0.2448 | -0.5 dB | 0.2360 | 0.2356, 0.2492 | +0.2 dB |
| 130 | 0.1663 | 0.1519, 0.1725 | -0.2 dB | 0.2010 | 0.1904, 0.2249 | +0.3 dB |
| 140 | 0.1179 | 0.1069, 0.1251 | -0.1 dB | 0.1636 | 0.1425, 0.1962 | +0.3 dB |
| 150 | 0.0872 | 0.0784, 0.0931 | -0.2 dB | 0.1243 | 0.0938, 0.1634 | +0.3 dB |
| 160 | 0.0680 | 0.0613, 0.0716 | -0.2 dB | 0.0836 | 0.0457, 0.1271 | +0.3 dB |

GTD is symmetric about 180 deg for this case; the FDTD is not quite, most likely from the slot thickness and the short distance. Comparing the mean of the mirrored angles removes most of this. A single LS value near 180 deg can be off by several dB.

**Speed.** This unoptimised script ran at roughly 10 million cell updates per second on one CPU thread. The 32 G updates of section 10 would take about an hour. So the GPU, or WASM with a smaller window, is required.

## 13. Open benchmarks: what is really available

| Source | Content | Licence and access |
|---|---|---|
| [WFNDEC benchmark folder (Iowa State Box)](https://iastate.box.com/s/8vq49dpnwr324rhwkwwtcdiw1i63i8zu) | Ultrasound folder, about 236 MB, years 2004 to 2011 and 2013 to 2016. 2004: FBH, SDH and spherical pore signals plus CNDE model solutions. 2006: P-wave and S-wave sets. 2007 and 2008: curved entry and SDH. 2009, 2013, 2015, 2016: A-scans. 2014: problem text. Each year has a problem description and a bibliography | Open listing, no login. **No licence stated.** We listed names and sizes only; we did not download or check the files. Ask Iowa State before shipping any of it |
| Same benchmarks in papers | 2004: Schmerr 2005. 2005: crack in titanium, SDH in aluminium, Schmerr 2006. 2008: Schmerr and Huang 2009. 2014 FMC-TFM: carbon and stainless blocks, 64 elements, 0.5 mm wide, 0.1 mm gap, 5 MHz, notches, calibrated on a 2 mm SDH, Chatillon et al. 2015. 2015 TOFD: Toullelan et al. 2016 | Abstracts open. Full text mostly closed, or on HAL (blocked automated access for us) |
| [arim](https://github.com/ndtatbristol/arim) v0.10 | Ray, coefficient, SDH, crack and tip models, sensitivity maps, 21 views, tests with stored numbers. Example data: contact notch, contact SDH, immersion notch in aluminium (1.2 to 5.8 MB) | MIT licence. Best source of regression values |
| [Royal Society data, Velichko and Croxford 2018](https://doi.org/10.6084/m9.figshare.7178630) | FMC of a 1 mm hole at 20 mm depth, 1.9 MB .mat, plus plane-wave sets of the same hole | CC BY 4.0. Can be shipped with credit |
| [Strathclyde FMC, 3 mm SDH in 304 weld](https://doi.org/10.15129/60b6a5b8-e78e-4742-8414-aaba9399a9c8) | FMC .mat files; also [lack of fusion in 316L](https://doi.org/10.15129/086404bd-eb69-429b-978c-2c35cdbfcf87) | CC BY in the DataCite record. The web page refused our automated request, so files are unchecked. Coarse austenitic: a stress test, not a pass or fail check |
| [Darmon et al. 2022](https://doi.org/10.3390/app12105078) | PTD, finite elements and experiment on embedded cracks in ferritic steel | CC BY 4.0. Results in figures, not tables |
| [MFMC format](https://github.com/ndtatbristol/mfmc) | Open HDF5 layout for FMC data, with example code | Licence not shown by GitHub. Check before copying code |
| Open solvers for cross-checks | [SimNDT](https://github.com/mmolero/SimNDT) (2D, EFIT, OpenCL), [swSim](https://github.com/nasa/swSim) (NASA, CUDA, Apache 2.0), [k-Wave](https://github.com/ucl-bug/k-wave) (LGPL-3.0, has an elastic mode) | Run offline for comparison only |

**Warning.** The old address wfndec.org no longer belongs to the federation. On 2026-12-14 it sent us to a gambling site. Never link to it. The Box link was published on the old site's benchmark page, as kept by the Internet Archive (capture of August 2019).

**First three to use.** arim stored values (S01, S02, R18, R19), then the Royal Society hole (S23), then WFNDEC 2004 SDH and FBH after permission.

## 14. Sources

Checked 2026-12-14 through the Crossref, DataCite, OpenAlex or Open Library record, or by opening the page.

**Books**
- Schmerr, Fundamentals of Ultrasonic Nondestructive Evaluation, 2nd ed., 2016. https://doi.org/10.1007/978-3-319-30463-2 [record]
- Schmerr and Song, Ultrasonic Nondestructive Evaluation Systems, 2007. https://doi.org/10.1007/978-0-387-49063-2 [record]
- Schmerr, Fundamentals of Ultrasonic Phased Arrays, 2015. https://doi.org/10.1007/978-3-319-07272-2 [record]
- Krautkramer and Krautkramer, Ultrasonic Testing of Materials, 4th ed., 1990. https://doi.org/10.1007/978-3-662-10680-8 [record]
- Charlesworth and Temple, Engineering Applications of Ultrasonic Time-of-Flight Diffraction, 1989, later edition 2001. https://openlibrary.org/works/OL4777655W [record]
- Aki and Richards, Quantitative Seismology, 1980. https://openlibrary.org/works/OL5962328W [record]

**Beam fields and arrays**
- Wen and Breazeale, A diffraction beam field expressed as the superposition of Gaussian beams, 1988. https://doi.org/10.1121/1.396508 [abstract]
- Huang, Schmerr and Sedov, Modeling the radiation of ultrasonic phased-array transducers with Gaussian beams, 2008. https://doi.org/10.1109/tuffc.2008.984 [abstract]
- Gengembre and Lhemery, Pencil method in elastodynamics, 2000. https://doi.org/10.1016/s0041-624x(99)00068-2 [record]
- Miller and Pursey, The field and radiation impedance of mechanical radiators on the free surface of a semi-infinite isotropic solid, 1954. https://doi.org/10.1098/rspa.1954.0134 [record]
- Marini and Rivenez, Acoustical fields from rectangular ultrasonic transducers, 1974. https://doi.org/10.1016/0041-624x(74)90132-2 [record]
- Wooh and Shi, Optimum beam steering of linear phased arrays, 1999. https://doi.org/10.1016/s0165-2125(98)00039-0 [record]
- Drinkwater and Wilcox, Ultrasonic arrays for non-destructive evaluation: A review, 2006. https://doi.org/10.1016/j.ndteint.2006.03.006 [record]

**Scattering and measurement**
- Thompson and Gray, A model relating ultrasonic scattering measurements through liquid-solid interfaces to unbounded medium scattering amplitudes, 1983. https://doi.org/10.1121/1.390045 [abstract]. An erratum exists: https://doi.org/10.1121/1.390286
- Auld, General electromechanical reciprocity relations, 1979. https://doi.org/10.1016/0165-2125(79)90020-9 [record]
- Kino, The application of reciprocity theory to scattering of acoustic waves by flaws, 1978. https://doi.org/10.1063/1.325312 [record]
- Lopez-Sanchez, Kim, Schmerr and Sedov, Measurement models and scattering models for side-drilled holes, 2005. https://doi.org/10.1007/s10921-005-7658-4 [record]
- Lopez-Sanchez, Kim, Schmerr and Gray, Modeling the response of ultrasonic reference reflectors, 2006. https://doi.org/10.1080/09349840600689459 [abstract]
- Brind, Achenbach and Gubernatis, High-frequency scattering of elastic waves from cylindrical cavities, 1984. https://doi.org/10.1016/0165-2125(84)90022-2 [record]
- Ying and Truell, Scattering of a plane longitudinal wave by a spherical obstacle, 1956. https://doi.org/10.1063/1.1722545 [record]
- Adler, Rose and Mobley, Ultrasonic method to determine gas porosity in aluminum alloy castings, 1986. https://doi.org/10.1063/1.336689 [abstract]
- Ogilvy and Temple, Diffraction of elastic waves by cracks: application to time-of-flight inspection, 1983. https://doi.org/10.1016/0041-624x(83)90058-6 [record]
- Achenbach and Gautesen, Geometrical theory of diffraction for three-D elastodynamics, 1977. https://doi.org/10.1121/1.381332 [record]
- Chapman, A system model for the ultrasonic inspection of smooth planar cracks, 1990. https://doi.org/10.1007/bf00566394 [record]
- Zernov, Fradkin and Darmon, A refinement of the Kirchhoff approximation to the scattered elastic fields, 2012. https://doi.org/10.1016/j.ultras.2011.09.008 [record]
- Darmon et al., A system model for ultrasonic NDT based on the Physical Theory of Diffraction, 2016. https://doi.org/10.1016/j.ultras.2015.08.006 [record]
- Kamta Djakou et al., The Uniform geometrical Theory of Diffraction for elastodynamics, 2015. https://doi.org/10.1121/1.4935020 [abstract]
- Darmon, Toullelan and Dorval, Comparison of 3D models for ultrasonic testing of cracks, Part I, 2022. https://doi.org/10.3390/app12105078 [read, through an automated reader, not every page]
- Shi et al., The validity of Kirchhoff theory for scattering of elastic waves from rough surfaces, 2015. https://doi.org/10.1098/rspa.2014.0977 [abstract]
- Haslinger et al., Appraising Kirchhoff approximation theory for shear waves and rough defects, 2019. https://doi.org/10.1016/j.jsv.2019.114872, open copy https://livrepository.liverpool.ac.uk/3078602/ [read, validity sections]
- Wilcox and Velichko, Efficient frequency-domain finite element modeling of two-dimensional elastodynamic scattering, 2010. https://doi.org/10.1121/1.3270390 [record]

**TFM**
- Holmes, Drinkwater and Wilcox, Post-processing of the full matrix of ultrasonic transmit-receive array data, 2005. https://doi.org/10.1016/j.ndteint.2005.04.002 [record]
- Zhang, Drinkwater, Wilcox and Hunter, Defect detection using ultrasonic arrays: the multi-mode total focusing method, 2010. https://doi.org/10.1016/j.ndteint.2009.10.001 [record]
- Budyn et al., Sensitivity images for multi-view ultrasonic array inspection, 2018. https://doi.org/10.1063/1.5031558 [abstract]
- Budyn et al., A model for multiview ultrasonic array inspection of small two-dimensional defects, 2019. https://doi.org/10.1109/tuffc.2019.2909988 [abstract]
- Bevan et al., Experimental quantification of noise in linear ultrasonic imaging, 2019. https://doi.org/10.1109/tuffc.2018.2874720 [abstract]
- Velichko and Croxford, Strategies for data acquisition using ultrasonic phased arrays, 2018. https://doi.org/10.1098/rspa.2018.0451 [abstract]
- arim source code, MIT. https://github.com/ndtatbristol/arim [read]

**FDTD**
- Virieux, P-SV wave propagation in heterogeneous media, 1986. https://doi.org/10.1190/1.1442147 [abstract]
- Levander, Fourth-order finite-difference P-SV seismograms, 1988. https://doi.org/10.1190/1.1442422 [read, stability section]
- Bohlen and Saenger, Accuracy of heterogeneous staggered-grid modeling of Rayleigh waves, 2006. https://doi.org/10.1190/1.2213051 [abstract]
- Mittet, Free-surface boundary conditions for elastic staggered-grid modeling schemes, 2002. https://doi.org/10.1190/1.1512752 [abstract]
- Robertsson, A numerical free-surface condition in the presence of topography, 1996. https://doi.org/10.1190/1.1444107 [record]
- Moczo et al., 3D heterogeneous staggered-grid modeling with volume harmonic and arithmetic averaging, 2002. https://doi.org/10.1785/0120010167 [record]
- Saenger, Gold and Shapiro, Modeling elastic waves using a modified finite-difference grid, 2000. https://doi.org/10.1016/s0165-2125(99)00023-2 [record]
- Collino and Tsogka, Application of the perfectly matched absorbing layer model to the linear elastodynamic problem, 2001. https://doi.org/10.1190/1.1444908 [abstract]
- Komatitsch and Martin, An unsplit convolutional perfectly matched layer, 2007. https://doi.org/10.1190/1.2757586 [record]
- Gebraad and Fichtner, Seamless GPU acceleration for C++ based physics with the Metal Shading Language, 2022. https://arxiv.org/abs/2206.01791 [read in part]
- Vinh and Ogden, On formulas for the Rayleigh wave speed, 2004. https://doi.org/10.1016/j.wavemoti.2003.08.004 [record]

**Attenuation and noise**
- Ono, A comprehensive report on ultrasonic attenuation of engineering materials, 2020a. https://doi.org/10.3390/app10072230 [read in part, through an automated reader; check the coefficients against the paper before shipping]
- Ono, Dynamic viscosity and transverse ultrasonic attenuation of engineering materials, 2020b. https://doi.org/10.3390/app10155265 [same]
- Papadakis, Ultrasonic attenuation caused by scattering in polycrystalline metals, 1965. https://doi.org/10.1121/1.1909401 [abstract]
- Ogi, Hirao and Honda, Ultrasonic attenuation and grain-size evaluation using electromagnetic acoustic resonance, 1995. https://doi.org/10.1121/1.413703 [abstract]
- Stanke and Kino, A unified theory for elastic wave propagation in polycrystalline materials, 1984. https://doi.org/10.1121/1.390577 [record]
- Weaver, Diffusivity of ultrasound in polycrystals, 1990. https://doi.org/10.1016/0022-5096(90)90021-u [record]
- Huang, Rokhlin and Lowe, Appraising scattering theories for polycrystals of any symmetry using finite elements, 2022. https://arxiv.org/abs/2202.01895 [read in part]
- Yalda, Margetan and Thompson, Predicting ultrasonic grain noise in polycrystals: a Monte Carlo model, 1996. https://doi.org/10.1121/1.414991 [abstract]
- Margetan, Thompson and Yalda-Mooshabad, Backscattered microstructural noise in ultrasonic toneburst inspections, 1994. https://doi.org/10.1007/bf00728250 [record]
- Thompson et al., Scattering of elastic waves in simple and complex polycrystals, 2008. https://doi.org/10.1016/j.wavemoti.2007.09.008 [record]

**Benchmarks**
- Thompson, Ultrasonic benchmarking: past progress and future goals, 2004. https://doi.org/10.1063/1.1711796 [abstract]
- Schmerr, Simulating the experiments of the 2004 ultrasonic benchmark study, 2005. https://doi.org/10.1063/1.1916899 [abstract]
- Schmerr, Simulating the experiments of the 2005 ultrasonic benchmark study, 2006. https://doi.org/10.1063/1.2184740 [abstract]
- Schmerr and Huang, Modeling the 2008 ultrasonic benchmark problems, 2009. https://doi.org/10.1063/1.3114199 [abstract]
- Chatillon et al., Results of the 2014 UT modeling benchmark, FMC-TFM, CIVA, 2015. https://doi.org/10.1063/1.4914810 [abstract]
- Toullelan et al., Results of the 2015 UT modeling benchmark, TOFD, CIVA, 2016. https://doi.org/10.1063/1.4940642 [abstract]

## 15. What stays unverified

0. The mode-converted tip coefficients (L to S and S to L): our correction in section 6.3 rests on our own checks. Compare with the 1983 paper before release.
1. Prefactor M(f) in the measurement model (section 7). It cancels in relative use.
2. The 3D ray-tube spreading formula through an interface (section 5.2): checked as geometry only, not against a wave solution.
3. The lateral wave decay exponent and level (section 8). Calibrate with FDTD.
4. Rexolite shear speed and density; iron crystal constants. Need a sourced value.
5. Shear attenuation of common carbon steels: only a few open values found. Ono's main tables are images, which we could not read.
6. WebGPU speed for the FDTD kernel: estimated, not measured.
7. Content, format and licence of the WFNDEC files: listed, not opened.
8. The text of every source marked [record]. Formulas from them passed our numerical checks, but page and equation numbers are not given here for that reason.
9. Rules of thumb marked "unverified" in the text: FBH lower limit, notch width, sponge thickness.
