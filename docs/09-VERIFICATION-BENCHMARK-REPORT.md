# 09 — Verification & Benchmark Report (VeloRider3D v1.0.0)

**Date:** 2026-12-23 (final live-browser QA pass)  
**Measured Host:** `Intel Core i3-1005G1` (4 threads) · `10.9 GB RAM` · `ANGLE (Intel, Mesa Intel(R) UHD Graphics (ICL GT1), OpenGL ES 3.2)` iGPU · Linux (X11 display `:0`)  
**Browser Used for Visual/Performance QA:** Google Chrome 159 (`159.0.8154.107`) running a real on-screen window (hardware WebGL, not headless SwiftShader), viewport `1280×720` and `720×480`.

---

## 1. Automated Verification Results (PASS)

| Check | Command | Result |
| :--- | :--- | :--- |
| TypeScript Strict Check | `tsc --noEmit` | **PASS** (0 errors) |
| Production Build | `npm run build` (`vite build`) | **PASS** |
| Dependency Audit | `npm install` | **25 packages, 0 vulnerabilities** |
| Pure Physics & Save Tests | `npm test` (`tests/physics.test.ts`) | **6/6 PASS** (T1 vs T4 accel/top speed, rain/snow braking distance, wheelie `>= 60 km/h`, close overtake `>= 100 km/h`, glancing scrape vs fatal crash, JSON save round-trip & sanitization) |
| 50,000-Tick Traffic AI Fuzz Test | `npm test` (`tests/traffic.test.ts`) | **2/2 PASS** (**0 impossible 4-lane walls across 50,000 ticks**, horn blinker yield) |
| Data Integrity Check | `tsx -e ...` | **12 Bikes** (`155–335 km/h`), **10 Paints**, **6 Gloves**, **40 Missions** (`[10, 10, 10, 10]`), Nepali Devanagari i18n verified |
| Final combined test run | `npm test` | **8/8 PASS, 0 fail** |

---

## 2. Production Bundle Size (Budget-PC Friendly)

| Asset | Raw Size | Gzipped Size |
| :--- | ---: | ---: |
| `dist/index.html` | `1.00 kB` | `0.58 kB` |
| `dist/assets/index-*.css` | `10.95 kB` | `2.96 kB` |
| `dist/assets/index-*.js` (game + UI + audio + physics + 12 bikes + 40 missions) | `106.08 kB` | `31.84 kB` |
| `dist/assets/three-*.js` (Three.js engine chunk) | `475.48 kB` | `118.16 kB` |
| **Total Download** | **`593.51 kB`** | **`153.54 kB`** |

*Zero MP3 audio downloads (100% procedural Web Audio synth), zero heavy external textures.*

---

## 3. Live Browser Visual QA (Completed — PASS)

All checks below were executed in Chrome on the real Intel iGPU display, with a fresh save and the final build. Result: **0 console errors, 0 failed network requests, 0 page exceptions** (the earlier favicon `404` was fixed with an inline SVG icon).

| # | Visual / Interaction Check | Evidence | Result |
| :--- | :--- | :--- | :--- |
| 1 | Clean Garage render at `1280×720` | [01-garage-1280.png](./screenshots/01-garage-1280.png) | **PASS** |
| 2 | Upgrade + paint purchase (`$1,200 → $1,050 → $600`), reload persistence (`Power 1/5`, `signal-red`) | [02-garage-upgraded-red.png](./screenshots/02-garage-upgraded-red.png) | **PASS** |
| 3 | Settings modal readable controls (selects, sliders, checkboxes), Done button visible without clipping | [03-settings.png](./screenshots/03-settings.png) | **PASS** |
| 4 | Nepali (`ने`) UI + High-Contrast mode (`lang="ne"`, `data-contrast="high"`) | [04-garage-nepali-high-contrast.png](./screenshots/04-garage-nepali-high-contrast.png) | **PASS** |
| 5 | Highway · Morning · Dry (1280×720) | [05-highway-morning-dry.png](./screenshots/05-highway-morning-dry.png) | **PASS** |
| 6 | Highway · Sunset · Wet Rain (rain streaks + wet road reflection) | [06-highway-sunset-rain.png](./screenshots/06-highway-sunset-rain.png) | **PASS** |
| 7 | Sunbaked Desert · Morning · Dry | [07-desert-morning-dry.png](./screenshots/07-desert-morning-dry.png) | **PASS** |
| 8 | Neon Metro City · Night · Wet Rain (traffic tail-lights readable) | [08-city-night-rain.png](./screenshots/08-city-night-rain.png) | **PASS** |
| 9 | Alpine Winter · Morning · Snow Fog | [09-winter-morning-snow.png](./screenshots/09-winter-morning-snow.png) | **PASS** |
| 10 | Live Rear-View Mirror on Medium preset — both mirrors reflect approaching road/scene | [10-highway-medium-live-mirror.png](./screenshots/10-highway-medium-live-mirror.png) | **PASS** |
| 11 | `720×480` Garage is scrollable (no clipped unreachable controls) | [11-garage-720x480.png](./screenshots/11-garage-720x480.png) | **PASS** |
| 12 | Post-run Telemetry: sparkline, 100 km/h line, peak label, earnings breakdown, Ride Again / Garage | [12-results-telemetry-1280.png](./screenshots/12-results-telemetry-1280.png) | **PASS** |
| 13 | Career Mission boots with mission progress bar + timer (`M01 · Gap Rush`) | [13-career-mission-race.png](./screenshots/13-career-mission-race.png) | **PASS** |
| 14 | Rival Pursuit boots with progress + live rival gap (`Pursuit (3.2 km) · Rival -71m`) | [14-pursuit-race.png](./screenshots/14-pursuit-race.png) | **PASS** |
| 15 | Time Trial boots with countdown timer + checkpoint scoring | live DOM check (`timerVisible=block`, `37.5s`) | **PASS** |
| 16 | Career screen: 4 chapters, 10 missions per chapter (40 total), Ch.4 Alpine Winter missions | live DOM check | **PASS** |
| 17 | Modes screen: Endless, Time Trial, Free Ride, Rival Pursuit × 4 biomes × 3 moods × 3 weathers × 2 traffic dirs | live DOM check | **PASS** |
| 18 | Pause modal at `720×480` + Resume / Restart / Settings / Garage actions | live check + paused screenshot | **PASS** |
| 19 | Ride Again resets run cleanly (new HUD, distance `0.01 km`, speed reset) | live DOM check | **PASS** |
| 20 | Audio unlock on real user click: `AudioContext` count `1`, state **`running`** | live DOM check | **PASS** |
| 21 | Keyboard controls W/A/S/D, Shift wheelie, Horn, Pause, R restart, G garage | live key-event checks + HUD readouts | **PASS** |

### Defects Found & Fixed During Final QA

1. **Missing favicon** caused two `404` console errors → added inline SVG favicon in `index.html`; browser console is now clean.
2. **Settings `<select>` controls rendered blank/white** (white text on white default control) → added dark-theme `select` / `option` / checkbox styling in `src/ui/tokens.css`; modal compacted so `Done` fits at 720p.
3. **Results sparkline Peak label overlapped the plot** → increased SVG chart height / padded plot area in `src/ui/app-ui.ts`.
4. **Cockpit windscreen polygon visibly blocked the center sightline** in bright biomes → reduced to a low-profile, low-opacity deflector in `src/game/cockpit.ts`.
5. **Headlight cone showed a hard ring at the horizon at night** → softened (wider cone, 24 segments, additive opacity `0.035`) in `src/game/cockpit.ts`.
6. **Night scene readability** in Metro City → lifted night hemisphere/sun light slightly in `src/game/biomes.ts`.
7. **`720×480` Garage clipped its right panel** with no way to scroll → enabled vertical scrolling in the small-screen layout rule.
8. Added `data-fps` / `data-draw-calls` / `data-triangles` telemetry attributes on the HUD counter for reproducible profiling.

---

## 4. Measured Performance — 60-Second Pass per Biome (Completed)

**Method:** Fresh save → default detected Low preset (`resScale 0.75`; internal render `~960×540` at `1280×720`) → Free Ride, continuous full throttle, real Intel UHD iGPU in on-screen Chrome. Frame timestamps captured from the game's `requestAnimationFrame` callbacks (60 s per scenario, after 1.5 s warm-up). JS heap sampled once per second via `performance.memory`.

| Scenario (60 s continuous ride) | Avg FPS | 1% Low FPS | p99 frame | Frames >20 ms | Draw Calls (avg / max) | Triangles (avg) | JS Heap peak | Render scale |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Highway · Morning · Dry | **59.9** | 50.3 | 19.9 ms | 36 / 3621 | 32.4 / 34 | 4,325 | 12.9 MB | 0.75 |
| Desert · Sunset · Dry | **59.9** | 50.3 | 19.9 ms | 33 / 3621 | 35.2 / 37 | 4,682 | 13.6 MB | 0.75 |
| Metro City · Night · Wet Rain | **59.7** | 49.0 | 20.4 ms | 42 / 3611 | 36.4 / 38 | 8,004 | 12.3 MB | 0.75 |
| Alpine Winter · Morning · Snow | **59.9** | 52.6 | 19.0 ms | 26 / 3621 | 35.2 / 37 | 7,707 | 11.9 MB | 0.75 |
| Highway · Night · Wet Rain | **59.9** | 51.5 | 19.4 ms | 22 / 3620 | 36.3 / 38 | 8,044 | 12.3 MB | 0.75 |

**Reading:** average frame rate is locked to **59.7–59.9 FPS** across all four biomes and Night Rain, with **32–38 draw calls** and **4.3k–8.0k triangles** (far below the `<65 dc` / `<90k tris` budget). 1% low sits at **49–53 FPS** from a small number of intermittent >20 ms frames while desktop/IDE processes were also running; the adaptive resolution guard did not need to trigger (rolling HUD FPS minimum `52`). JS heap stayed at `~7–14 MB` with no leak across the 60 s runs (end-of-run heaps returned near start values).

*Note: These are real measurements on the host GPU (`Mesa Intel UHD Graphics ICL GT1`), which is the same Ice Lake GT1 integrated GPU family listed in the spec as "Intel Iris Plus Graphics G1". Earlier 52–57 FPS readings were taken while an orphaned headless SwiftShader Chrome process was consuming ~280% CPU; stopping it produced the clean figures above.*

---

## 5. Original (*Traffic Rider*) vs VeloRider3D Comparison

| Feature / Axis | *Traffic Rider* (`id951744068`) | VeloRider3D v1.0.0 | Status |
| :--- | :--- | :--- | :--- |
| Clean-Room Architecture | Proprietary closed source | Original TS + Three.js + Web Audio | **Verified** |
| First-Person Cockpit | Handlebars, dash, mirrors, gloves | Animated throttle/brake, `512×256` live LCD (`100+` amber glow), gloves, paint | **Verified in browser** |
| Live Rear-View Mirror | Cosmetic/static | Toggleable 30 Hz `256×128` RenderTarget (Off on Low + rim alert dot) | **Verified in browser** |
| Road Geometry | Mostly straight highways | Parametric sweeping curves & gentle elevation hills (`±14 m / ±3.5 m`) | **Verified in browser** |
| Traffic Fairness | Inferred | **0 impossible 4-lane walls in 50,000 simulated ticks** + `1.1 s` blinkers + Horn yield | **Verified (fuzz test)** |
| Glancing Side-Scrape | Crash/end | Sparks + `-18%` speed + lateral push-out, run continues | **Verified (unit test)** |
| Slipstream Draft-Snap | Not prominent | `+12%` wake boost + `Draft Snap!` bonus | **Verified (code/build)** |
| Weather Grip Physics | Visual | Dry (`1.0×`), Rain (`0.88×`), Snow (`0.82×`) lengthening braking distance | **Verified (unit test)** |
| Monetization / Pop-Ups | IAP & frequent prompts | **0 IAP, 0 pop-ups, fair anti-grind economy** | **Verified** |
| Accessibility & i18n | Limited comfort/unit toggles | Lean/FOV/Shake sliders, `KM/H ↔ MPH`, High-Contrast, **English + नेपाली (`EN/NE`)** | **Verified in browser** |
| Save Export/Import | Cloud-only | `localStorage` + JSON export/import/reset | **Verified (unit test)** |
| Native Desktop Wrapper | Proprietary closed app | Optional **Tauri v2** Linux binary + `.deb` (`1.64 MiB`) serving the same static build | **Verified (native window)** |
| Live Visual Browser Screenshot & iGPU FPS | — | 21/21 browser checks PASS; 59.7–59.9 avg FPS at 1280×720 Low on Intel iGPU | **Verified (this report)** |

---

## 6. How to Run & Verify on Your PC

```bash
cd /home/mindsparq/Desktop/VeloRider3D    # or the project working copy
./play.sh                                  # serves the prebuilt dist/ at http://localhost:4173
```

- Automated gates: `npm test` (8/8) and `npm run build` (strict TS + Vite build).
- Open **`http://localhost:4173`** in Firefox or Chrome. The top-right HUD displays real-time **`FPS · dc` (draw calls)**.

### Optional Native Desktop Wrapper (Tauri v2 — Built & Verified)

```bash
npm run tauri build          # rebuilds dist/, compiles Rust binary, bundles .deb
./release/velorider3d        # or: sudo dpkg -i release/VeloRider3D_1.0.0_amd64.deb
```

- **Verified window:** launched on X11 `DISPLAY=:0` as a real `1280×720` native window titled `VeloRider3D`; Garage screen rendered correctly (see [15-tauri-native-app.png](./screenshots/15-tauri-native-app.png)).
- **Artifacts:** standalone binary `3.6 MB`; Debian package `VeloRider3D_1.0.0_amd64.deb` (`1.64 MiB`), stored in `release/`.
- The wrapper is a thin Rust shell (`src-tauri/`) that embeds the prebuilt static `dist/`; gameplay, physics, audio, and save logic are unchanged from the verified web build.
