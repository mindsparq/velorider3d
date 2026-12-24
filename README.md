# VeloRider3D — Clean-Room First-Person Motorcycle Game Plan & Spec

**VeloRider3D** is a clean-room reverse-engineering study and **"Better-than-Original" 3D first-person motorcycle highway game**, inspired by the publicly observable gameplay loop and UX of *Traffic Rider* (Apple App Store `id951744068`, Soner Kara / SKGames).

> **Legal & Clean-Room Boundary:** This project uses **100% black-box public UX & game-feel analysis**. Zero FairPlay DRM circumvention, zero `.ipa` binary extraction, and zero ripped code, 3D models, textures, recorded engine audio, or *Traffic Rider* / SKGames trademarks. All code, procedural meshes, shaders, design tokens, and audio synthesis will be authored fresh.

---

## Project Status

- **Current Stage:** **v1.0.0 Complete — Implemented, Built & Verified** (Phases 1–7 + live browser QA & 60-second iGPU benchmark complete; optional Tauri v2 desktop wrapper included)
- **Live Verification Report:** [09-VERIFICATION-BENCHMARK-REPORT.md](./docs/09-VERIFICATION-BENCHMARK-REPORT.md) — **8/8 automated tests pass**, **21/21 live browser checks pass**, **59.7–59.9 avg FPS** at `1280×720` Low on the real Intel UHD iGPU
- **Desktop Path:** `/home/mindsparq/Desktop/VeloRider3D`
- **Target Hardware (Verified via `sysprobe.sh`):**
  - CPU: `Intel Core i3-1005G1` (4 threads)
  - RAM: `10.9 GB`
  - GPU: `Intel Iris Plus Graphics G1` / `Intel UHD Graphics (ICL GT1)` (integrated GPU)
  - Installed toolchains: `Node v24`, `npm`, `python3`, `cargo` (Rust), `firefox` *(Godot / Unity not currently installed)*
  - **Measured Performance:** **59.7–59.9 avg FPS** (49–53 FPS 1% low), 32–38 draw calls, 4.3k–8.0k triangles, 12–14 MB JS heap, 153.5 kB gzipped total download
- **Stack:** **Vite + TypeScript + Three.js** (zero framework overhead in the 60 Hz frame loop; pure CSS/HTML token HUD; optional **Tauri v2** native Linux desktop wrapper)
- **Quick start:** `./play.sh` (serves `dist/` at `http://localhost:4173`) or `npm run dev`; see [README below](#run-locally)

---

## Run Locally

```bash
npm install
npm test          # 8/8 tests (physics, traffic AI fuzz, save round-trip)
npm run build     # strict TypeScript + Vite production build -> dist/
./play.sh         # serves dist/ at http://localhost:4173
```

- **Controls:** `W/↑` throttle · `S/↓` brake · `A/D` or `←/→` steer · `Shift` wheelie · `H` horn · `P/Esc` pause · `R` restart · `G` garage.
- **Native desktop app (optional Tauri v2 wrapper):** `release/velorider3d` or install `release/VeloRider3D_1.0.0_amd64.deb`; rebuild with `npm run tauri build`.
- **Screenshots:** visual QA captures are in [docs/screenshots/](./docs/screenshots/).

---

## Complete Documentation Index

| # | Document | Purpose |
| :--- | :--- | :--- |
| 00 | [00-MASTER-IMPLEMENTATION-PLAN.md](./docs/00-MASTER-IMPLEMENTATION-PLAN.md) | 8-Phase step-by-step build roadmap with verifiable checks (`step -> verify`) |
| 01 | [01-CLEANROOM-TEARDOWN-LEDGER.md](./docs/01-CLEANROOM-TEARDOWN-LEDGER.md) | Full *Traffic Rider* (`id951744068`) feature inventory (`F01`–`F22`), flows & review pain points (`Observed / Inferred / Unknown`) |
| 02 | [02-GAP-MATRIX-BETTER-THAN-ORIGINAL.md](./docs/02-GAP-MATRIX-BETTER-THAN-ORIGINAL.md) | 8-Axis Gap Matrix & 12-item ranked "Better-than-Original" upgrade backlog |
| 03 | [03-GAMEPLAY-PHYSICS-MECHANICS-SPEC.md](./docs/03-GAMEPLAY-PHYSICS-MECHANICS-SPEC.md) | Exact physics equations, 6-speed gearbox, wheelie balance, `>100 km/h` near-miss halo, slipstream, crash rules & solvable traffic AI |
| 04 | [04-3D-VISUALS-COCKPIT-ENVIRONMENTS.md](./docs/04-3D-VISUALS-COCKPIT-ENVIRONMENTS.md) | First-person cockpit hierarchy, instanced traffic fleet, 4 biomes × 3 lighting moods × weather & live mirror |
| 05 | [05-UI-UX-TYPOGRAPHY-DESIGN-SYSTEM.md](./docs/05-UI-UX-TYPOGRAPHY-DESIGN-SYSTEM.md) | Screen wireframes, motorsport UI aesthetic, WCAG 2.2 AA, Latin + Nepali Devanagari typography & copy rules |
| 06 | [06-AUDIO-HAPTICS-GAME-FEEL-SPEC.md](./docs/06-AUDIO-HAPTICS-GAME-FEEL-SPEC.md) | Procedural Web Audio engine synth (4 cylinder profiles), wind, Doppler whoosh, horn, sparks & comfort camera feel |
| 07 | [07-PROGRESSION-ECONOMY-CAREER-SPEC.md](./docs/07-PROGRESSION-ECONOMY-CAREER-SPEC.md) | 12 clean-room bikes, anti-grind economy formulas, 5 game modes & 40 career missions |
| 08 | [08-TECH-ARCHITECTURE-BUDGET-PC-60FPS.md](./docs/08-TECH-ARCHITECTURE-BUDGET-PC-60FPS.md) | Stack decision, 60 FPS budgets, object pooling, adaptive DPR, folder tree & verification gates |
| Tokens | [design-tokens.json](./design-tokens/design-tokens.json) | W3C DTCG 3-layer OKLCH color, spacing, radius, motion & Latin/Devanagari typography tokens |

---

## Project Structure

| Path | Purpose |
| :--- | :--- |
| `src/main.ts` | Composition root: UI, engine, persistence, quality |
| `src/core/` | Quality presets/adaptive DPR, save, i18n (`EN`/`NE`), types |
| `src/game/` | Fixed-step physics, traffic AI, 3D biomes/props, cockpit, engine loop |
| `src/ui/` | Garage, modes, career, HUD, results telemetry, settings modal |
| `src/data/` | 12 bikes, paints, gloves, 40 career missions, biomes |
| `src/audio/` | Procedural Web Audio synth (engine profiles, wind, horn, SFX) |
| `tests/` | Physics/save unit tests + 50,000-tick traffic AI fuzz test |
| `docs/` | Full specification suite, verification report & QA screenshots |

*IDE rules for ReForge Studio (`AGENTS.md`, `CLAUDE.md`, `.cursor/rules/`, `.agents/skills/`) are pre-installed in this project.*
