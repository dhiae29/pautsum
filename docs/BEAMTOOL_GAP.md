# BeamTool gap list (2026-12-19)

Source: the vendor product page (eclipsescientific.com/beamtool.html), read on 2026-12-19. Vendor marketing copy, not checked independently. Our status comes from `docs/SPEC.md` and the code.

| # | BeamTool feature | UltraSim NDT | Plan |
|---|---|---|---|
| 1 | Calibration block designer (curved pieces, notches, SDHs) | Missing | Later phase. Needs a new library/geometry step |
| 2 | Technique comparison (FMC, linear, sectorial, spread side by side) | Missing | Candidate. Reuses coverage and focal metrics |
| 3 | Warnings tab: probe values differ from catalogue | Partly (library warnings) | Extend checks |
| 4 | Instrument data import (MX2.odat and others) | Missing | Not planned: formats under licence |
| 5 | Focal-law export to instrument law file | Missing | Not planned: formats under licence. CSV export exists |
| 6 | Zonal weld solver (ZONAL add-on) | Missing | Paid add-on at vendor. Later |
| 7 | High temperature add-on (beam deflection, gradient) | Missing | Later |
| 8 | Lap joint and nozzle piece templates | Nozzle yes; lap joint missing | Candidate: lap joint template |
| 9 | Dissimilar weld material, clad layers, double-J, square caps | Dissimilar and double-J yes; clad and square caps: check | Check, then add missing ones |
| 10 | Report: copy to Word, custom templates, drawing sets | Partly (PNG, CSV, print to PDF) | Later |
| 11 | Dual phased-array probe support | Check | Check |
| 12 | Pitch-catch on phased array | Pitch-catch yes (SPEC E) | Done |
| 13 | Educational sound propagation views | Partly (full-wave animation, lessons) | Done in part |

Next: take item 8 (lap joint template) and item 9 (clad, square caps) first. Both are small and fit the current model. Items 1, 6, 7 are larger and need their own plan.
