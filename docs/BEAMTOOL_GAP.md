# BeamTool gap list (2026-12-19)

Source: the vendor product page (eclipsescientific.com/beamtool.html), read on 2026-12-19. Vendor marketing copy, not checked independently. Our status comes from `docs/SPEC.md` and the code.

| # | BeamTool feature | UltraSim NDT | Plan |
|---|---|---|---|
| 1 | Calibration block designer (curved pieces, notches, SDHs) | Partly: data and geometry (decision 103) | Next: screen and drawing |
| 2 | Technique comparison (FMC, linear, sectorial, spread side by side) | Done: "Compare techniques" in View and Ctrl K (decisions 104, 107) | Done |
| 3 | Warnings tab: probe values differ from catalogue | Done (library warnings, and typed-over values, decision 99) | Done |
| 4 | Instrument data import (MX2.odat and others) | Missing | Not planned: formats under licence |
| 5 | Focal-law export to instrument law file | Missing | Not planned: formats under licence. CSV export exists |
| 6 | Zonal weld solver (ZONAL add-on) | Missing | Paid add-on at vendor. Later |
| 7 | High temperature add-on (beam deflection, gradient) | Missing | Later |
| 8 | Lap joint and nozzle piece templates | Nozzle yes; lap joint missing | Next: lap joint template, air gap between the plates (decision 106) |
| 9 | Dissimilar weld material, clad layers, double-J, square caps | Dissimilar, double-J and square caps yes (decision 97); clad missing | Clad needs a physics choice from the owner |
| 10 | Report: copy to Word, custom templates, drawing sets | Partly: PNG, CSV, print to PDF; templates and Word export without a button (decision 105) | Next: button and template screen. Drawing sets later |
| 11 | Dual phased-array probe support | Yes: dual-linear and dual-matrix probe kinds in the library, pitch-catch group | Done |
| 12 | Pitch-catch on phased array | Pitch-catch yes (SPEC E) | Done |
| 13 | Educational sound propagation views | Partly (full-wave animation, lessons) | Done in part |

Open: the clad part of item 9 needs a physics choice from the owner (two materials in one ray path). Items 1, 2, 6, 7, 10 are larger and need their own plan.
