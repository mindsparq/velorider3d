# 08 — Tech Architecture & Budget-PC 60 FPS Engineering Spec

---

## 1. Target Hardware & Engine Decision

**Verified Host PC (`sysprobe.sh`):**
- CPU: `Intel Core i3-1005G1` (4 threads) · RAM: `10.9 GB` · GPU: `Intel Iris Plus Graphics G1` (iGPU) · Free Disk: `95 GB`
- Installed locally: `Node v24`, `npm`, `python3`, `cargo` (Rust), `firefox` *(Godot / Unity not installed)*

| Option | Pros on This PC | Cons | Verdict |
| :--- | :--- | :--- | :--- |
| **Vite + TypeScript + Three.js** (+ optional **Tauri v2** native app) | Zero extra install, builds in `< 1 s`, tiny `< 500 KB` core bundle, full CSS/HTML design-token UI + Devanagari shaping, compiles to Linux/Windows desktop app via installed `cargo` | Procedural assets require disciplined geometry/shader craft | **RECOMMENDED PRIMARY** |
| **Godot 4.x Compatibility (OpenGL 3.3)** | Great visual editor, built-in physics/scene tree, MIT license | Requires ~110 MB download + separate export templates | **Strong Alternative** (if user prefers downloading Godot) |
| **Unity 6 LTS (URP-Low)** | Large Asset Store | Heavy multi-GB install, tight on 10 GB RAM i3 | Not recommended for this PC |

---

## 2. Locked 60 FPS Performance Budgets (`Intel Iris Plus G1`)

| Metric | Low Preset (Auto-Default) | Medium Preset | High Preset |
| :--- | :---: | :---: | :---: |
| Target Frame Time | **<= 16.6 ms (60 FPS)** | <= 16.6 ms (60 FPS) | <= 16.6–25 ms |
| Resolution Scale / DPR | `0.75×` (user `0.5–1.0`) | `1.00×` | `min(dpr, 1.25)` |
| Draw Calls | **`< 65`** | `< 100` | `< 140` |
| Visible Triangles | **`< 90k`** | `< 160k` | `< 260k` |
| Shadow Maps | Blob shadows only (`0 ms`) | 1 directional `1024` | 1 directional `2048` |
| Live Rear-View Mirror | Off (rim alert dot) | `256×128` @ 30 Hz | `384×192` @ 30 Hz |
| Weather Particles | `250–400` streaks | `600` streaks | `900` streaks |
| Post-Processing | ACES ToneMap only (no Bloom) | ToneMap + subtle FXAA | ToneMap + subtle Bloom |

**Adaptive Resolution Guard:** If rolling 1-second FPS drops below `52 FPS`, step internal render scale down by `0.1` (floor `0.60×`) smoothly without stuttering; recover when steady above `59 FPS` for `5 s`.

---

## 3. Zero-Allocation Frame Loop Rules
1. **No React/framework state diffing inside `requestAnimationFrame`** — pure TS game engine updates DOM HUD nodes via dirty checks (`if (speedChanged)`).
2. **Pre-allocated Object Pools:** Road chunks, traffic instances, spark/rain particles, and floating score popups reuse fixed arrays — **0 garbage allocations per tick** inside gameplay.
3. **Single `THREE.Matrix4` / `Vector3` scratch objects** at module scope.
4. **CanvasTexture Dash Optimization:** Redraw 512×256 cockpit gauge canvas only when speed integer, gear, or indicator state changes (max 15–20 Hz).

---

## 4. Planned Project Directory Tree (Ready for Phase 1)

```text
VeloRider3D/
├── README.md
├── design-tokens/
│   └── design-tokens.json
├── docs/                       # 00..08 specs (this suite)
├── index.html                  # (Phase 1)
├── package.json                # (Phase 1)
├── tsconfig.json               # (Phase 1)
├── vite.config.ts              # (Phase 1)
└── src/                        # (Phases 1–8)
    ├── main.ts                 # Bootstrap & screen router
    ├── core/
    │   ├── types.ts            # Shared state, bike, mission, settings types
    │   ├── quality.ts          # Low/Med/High presets + adaptive DPR
    │   ├── save.ts             # localStorage + JSON export/import
    │   └── i18n.ts             # English + Nepali (नेपाली) strings
    ├── game/
    │   ├── engine.ts           # Fixed 60 Hz loop & scene coordinator
    │   ├── physics.ts          # Pure math: gears, lean, wheelie, scrape/crash
    │   ├── road.ts             # Procedural curved/hilly segmented highway
    │   ├── traffic.ts          # InstancedMesh fleet + solvable spawner + horn
    │   ├── cockpit.ts          # First-person bike, animated hands & dash gauge
    │   ├── biomes.ts           # Highway/Desert/City/Winter × Time × Weather
    │   ├── mirror.ts           # Toggleable throttled rear-view render target
    │   ├── audio.ts            # Web Audio multi-cylinder exhaust & Doppler SFX
    │   └── modes.ts            # Career (40 missions), Endless, TT, Free, Pursuit
    ├── data/
    │   ├── bikes.ts            # 12 clean-room bike definitions
    │   └── missions.ts         # 40 career missions across 4 chapters
    └── ui/
        ├── tokens.css          # Generated from design-tokens.json
        ├── hud.ts              # Minimal high-contrast HUD & sparks SVG
        ├── garage.ts           # Showroom carousel, upgrades, paint & gloves
        └── menus.ts            # Title, modes, results telemetry & settings
```

---

## 5. Verification Gates Before Calling Any Phase Done
- `npx tsc --noEmit && npm run build` passes with zero errors.
- Unit tests (`tests/physics.test.ts`, `tests/traffic.test.ts`) verify braking/acceleration curves, scrape vs fatal crash boundaries, and **0 impossible traffic walls over 50,000 ticks**.
- Live browser visual inspection of screenshots at `1280×720` and `720×480` across all biomes/moods/modes.
- Measured real **avg FPS, 1% low, draw calls, triangles, JS heap** recorded honestly.
