# 00 — Master Implementation Plan (Phases 1–8)

Built under **Karpathy Engineering Discipline**: minimal clean architecture, zero speculative bloat, surgical steps, and a **hard verification gate** at the end of every phase (`step -> verify: <check>`).

> **Do not skip ahead.** A phase is complete only when its render/FPS/functional check passes on the target hardware (`Intel i3-1005G1`, `10.9 GB RAM`, `Intel Iris Plus Graphics G1`).

---

## Phase Roadmap Overview

```mermaid
flowchart LR
  P1[P1: Foundation & 60fps Highway] --> P2[P2: 3D Cockpit & Physics]
  P2 --> P3[P3: Curves, Hills & Traffic AI]
  P3 --> P4[P4: Scoring, Near-Miss & Scrape]
  P4 --> P5[P5: Procedural Audio & Feel]
  P5 --> P6[P6: 4 Biomes, Weather & Mirror]
  P6 --> P7[P7: Garage, 12 Bikes & 5 Modes]
  P7 --> P8[P8: Comfort, i18n, Profile & Tauri]
```

---

## Phase 1 — Foundation, Design Tokens & 60 FPS Highway Loop
**Goal:** Runnable Vite + TypeScript + Three.js shell with real `OKLCH` tokens, quality presets (`Low / Med / High` + `50–100%` resolution scale), FPS overlay, and an infinite scrolling flat highway.

1. Initialize `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, and minimal `three` dependency -> `verify: npm run build succeeds with zero TS errors`.
2. Convert `design-tokens/design-tokens.json` into `src/ui/tokens.css` (Latin + Devanagari font stacks, Light/Dark/High-Contrast surfaces, `tabular-nums`, `prefers-reduced-motion`) -> `verify: computed CSS variables resolve cleanly in browser`.
3. Create fixed-timestep loop (`60 Hz` accumulator, `dt` clamped to `<= 0.05 s`) + `QualityManager` (`Low/Med/High`, `dpr` `[0.65, 1.25]`, rolling 1 s FPS auto-downscale below `52 FPS`) -> `verify: steady 60 FPS with empty scrolling road, < 25 draw calls`.
4. Render pooled scrolling asphalt segments, dashed lane markings, guardrails, and sky dome -> `verify: visual screenshot reviewed; zero seam popping`.

## Phase 2 — First-Person 3D Bike Cockpit & Physics Core
**Goal:** Authentic rider-seat view with handlebars, triple clamp, glowing LCD/analog speedometer, animated throttle twist & brake lever, responsive steering, banking lean, 6-speed gearbox, and wheelie state.

1. Build modular procedural cockpit (`src/game/cockpit.ts`) supporting paint color & glove color parameters -> `verify: cockpit frames bottom 35% of viewport cleanly without blocking road sightlines`.
2. Implement `src/game/physics.ts` exact formulas from `03-GAMEPLAY-PHYSICS-MECHANICS-SPEC.md` (torque curve, 6 gears, aero drag, braking, speed-damped steering, lean angle $\phi$, wheelie pitch) -> `verify: unit test confirms 0-100 km/h, top speed, braking stop distance, and wheelie clamp match spec within 3%`.
3. Wire Keyboard (`W/↑` throttle, `S/↓` brake, `A/D` or `←/→` steer, `Shift/E` wheelie, `H/Space` horn, `L` high-beam, `Q/Z` glance, `P/Esc` pause, `R` instant restart), Mouse/Touch virtual throttle & brake, and Gamepad API -> `verify: zero stuck keys on blur/pause; responsive input < 16 ms`.
4. Drive live cockpit dashboard (`100 km/h` amber glow ring, RPM bar, gear digit) and throttle hand twist animation -> `verify: screenshot shows crisp readable gauges at 1280×720 and 720×480`.

## Phase 3 — Sweeping Curves, Hills & Solvable Traffic AI
**Goal:** Break straight-road monotony with gentle mathematical curvature/elevation AND spawn dense, fair, readable traffic using `InstancedMesh`.

1. Upgrade road generator (`src/game/road.ts`) to support smooth parametric lateral curve $\kappa(z)$ and gentle rolling elevation $h(z)$ -> `verify: zero floating props or clipping wheels on hills/curves`.
2. Build 7 vehicle archetype low-poly geometries rendered via pooled `InstancedMesh` (Compact, Sedan, Coupe, SUV, Pickup, Box Truck, Coach Bus) with emissive brake/tail lights and turning blinkers -> `verify: 40 simultaneous vehicles cost <= 15 draw calls`.
3. Enforce **Solvable-Corridor Invariant** in `src/game/traffic.ts` (minimum `1.45 m` open lane path guaranteed at every longitudinal window) + `1.1 s` blinker telegraph before lane change + `45 m` Horn clearing cone -> `verify: headless fuzz test across 50,000 ticks reports 0 impossible traffic walls`.

## Phase 4 — Scoring, Near-Miss Halo, Slipstream & Forgiving Collisions
**Goal:** Nail the addictive risk-reward heartbeat of *Traffic Rider* and surpass it with slipstream & glancing scrapes.

1. Implement AABB collision solver separating **Glancing Side-Scrape** (sparks, `-18%` speed, brief rattle, run continues) from **Fatal Frontal Crash** ($\Delta v \ge 28\text{ km/h}$ and lateral overlap `>= 0.18 m`) -> `verify: unit tests cover scrape, clean pass, and fatal crash cases`.
2. Implement **`>100 km/h` Close Overtake Halo** (`<= 0.85 m` lateral gap, `3.0 s` combo chain `1x..10x`, `+0.6 s` Time-Trial bonus), **`>150 km/h` High-Speed**, **Wrong-Way** (`2.0x`), **Wheelie**, and **Slipstream Draft-Snap** -> `verify: floating HUD feedback pops instantaneously with accurate math`.
3. Implement instant `< 0.3 s` restart (`R` key or button) with zero loading screen -> `verify: benchmarked restart resets all pools and timers cleanly with zero leaks`.

## Phase 5 — Procedural Multi-Cylinder Web Audio Engine
**Goal:** Rich, authentic-feeling motorcycle audio with **zero heavy audio file downloads**.

1. Build `src/game/audio.ts` synthesizing exhaust note from oscillators + soft waveshaper + RPM-tracked bandpass filters across 4 engine profiles (Single, Parallel-Twin, V-Twin, Inline-4) -> `verify: smooth pitch sweep across all 6 gears with audible shift blip and zero clipping`.
2. Add wind rush (bandpass noise scaling with $v^2$), stereo-panned Doppler whoosh on `>100 km/h` passes, dual-tone horn, scrape metallic noise, rain ambience, and crash thud -> `verify: audio unlocks cleanly on first user gesture; independent Master/Engine/SFX/Mute sliders work`.

## Phase 6 — 4 Biomes, Lighting Moods, Weather & Live Rear-View Mirror
**Goal:** Rich visual variety and atmosphere while preserving 60 FPS on Intel Iris Plus G1.

1. Implement 4 biome palettes & prop sets: `Interstate Highway`, `Sunbaked Desert`, `Neon Metro City`, `Alpine Winter` -> `verify: screenshots reviewed for all 4 biomes with clear silhouette separation`.
2. Implement 3 time-of-day moods: `Morning Crisp`, `Golden Sunset`, `Neon Night` (dynamic headlight beam + glowing tail-lights + distance fog matching horizon) -> `verify: traffic remains clearly readable at 120 m in Night mode`.
3. Add `Dry`, `Wet Rain` (`0.88x` grip + instanced rain streaks), and `Alpine Fog/Snow` -> `verify: weather toggle updates both visuals and braking distance`.
4. Implement **toggleable Live Rear-View Mirror** (`Off` on Low preset, `256×128` throttled 30 Hz render target on Med/High) -> `verify: toggle cleanly reflects approaching oncoming/trailing vehicles with <= 1.8 ms GPU cost`.

## Phase 7 — 3D Showroom Garage, 12 Bikes, 5 Modes & Ghost Telemetry
**Goal:** Complete game shell matching *Traffic Rider*'s depth with a fair, non-paywall economy.

1. Build 3D Showroom Garage orbiting camera showcasing all **12 Clean-Room Motorcycles** (`07-PROGRESSION-ECONOMY-CAREER-SPEC.md`), animated `Power / Handling / Braking` delta bars, Paint & Rider Glove customization, saved in `localStorage` with JSON export/import -> `verify: buy, upgrade, customize, reload page -> state persists accurately`.
2. Build 5 playable modes: `Career` (**40 missions** across 4 chapters), `Endless 1-Way`, `Endless 2-Way`, `Time Trial`, `Free Ride`, plus **`Rival Pursuit`** / **Daily Seed** -> `verify: every mode boots, scores, finishes, and pays fair rewards`.
3. Build **Post-Run Telemetry & Personal-Best Ghost** (speed-over-time mini SVG sparkline, close-calls count, max combo, earnings breakdown, and translucent PB ghost marker) -> `verify: zero paywall popups; clean instant retry or garage jump`.

## Phase 8 — Accessibility, Nepali i18n, Budget-PC Profiling & Desktop App
**Goal:** Ship a polished, accessible, measurable Better-than-Original release.

1. Full Comfort & Accessibility Settings: Camera Lean %, FOV (`60°–95°`), Screen Shake `0–100%`, `KM/H ↔ MPH`, Colorblind-safe cues (shape + icon + text), High-Contrast mode, and **English + Nepali (`ne`)** UI language toggle -> `verify: Devanagari renders cleanly with proper line-height and zero clipping`.
2. Run 60-second profiling pass across all 4 biomes & Night Rain on target PC (`Intel i3-1005G1`, `Intel Iris Plus G1`) -> `verify: record avg FPS, 1% low, draw calls, tris, JS heap, and bundle size in final proof report`.
3. *(Optional)* Wrap static `dist/` build with **Tauri v2** (using installed Rust `cargo`) to produce a lightweight native Linux AppImage / Windows `.exe` desktop app -> `verify: launches offline with full keyboard + audio + save support`.
