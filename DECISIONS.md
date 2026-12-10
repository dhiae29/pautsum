# Decisions

## 2026-12-10: Characterization tests run in the browser for now

- **Decision:** test the prototype by generating a copy of `index.html` that exposes its internal functions, and running the checks inside that page.
- **Reason:** the roadmap requires tests before touching the existing physics, but this machine has no Node.js yet, and the prototype's functions are block-scoped. Generating a copy leaves `index.html` unchanged.
- **Ends when:** Node is installed and the physics is ported to `packages/core`; the same cases then move to Vitest.

## 2026-12-10: Test scenarios fixed, tolerances unchanged

- The first run had two test-setup errors: a wrong element-pair index in the FMC echo-time test, and a grating-lobe case with the target inside the array's near field. Both setups were corrected. No tolerance was changed.
