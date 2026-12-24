# 00 — Design Decisions (Reference → VeloRider3D Road Riot Evolution)

**Version:** v1.1.0 "Road Riot Evolution"
**Rule followed:** *Reference → Analyze → Improve → Design → Implement → Test → Verify.* No blind copying; every decision below is tagged **Reference-derived**, **Inferred**, **Original**, or **Planned/Deferred**.
**Stack decision:** Unity was considered per the brief but **is not installed** on this host; the shipping game is Vite + TypeScript + Three.js (+ optional Tauri v2 wrapper). All new systems were therefore implemented on the existing stack, preserving tests, save schema, i18n and the 60 FPS Low-preset budget.

---

## A. Reference-Derived Decisions (abstract principles only)

| # | What the reference showed (Observed) | Decision taken | Tag | Where implemented |
| :--- | :--- | :--- | :--- | :--- |
| A1 | Cockpit-first shots dominate; bike/gloves/dash frame the lower 35–40 % of the frame | Keep **Cockpit** as the default camera; build a merged-geometry cockpit with live `512×256` dash, mirrors and gloves | Reference-derived | `src/game/cockpit.ts`, `src/game/engine.ts` (`cameraMode` default `'first'`) |
| A2 | Real reflected scene in both mirrors | Toggleable 30 Hz RenderTarget live mirror on Medium/High; off on Low (0 GPU cost) with rim alert LED fallback | Reference-derived | `src/game/mirror.ts`, `src/game/cockpit.ts` |
| A3 | One biome = one colour temperature + one skyline silhouette | 4 biomes × 3 moods × 3 weathers sharing a layered procedural scenery system; per-biome palette + grounded mesas/skyline/conifers/palms | Reference-derived | `src/game/biomes.ts`, `src/game/road.ts`, `src/core/quality.ts` + `src/game/engine.ts` `envCache` |
| A4 | Neutral studio showroom lighting sells bike silhouette & paint | Showroom studio with soft key, cool rim, hemisphere fill; one-swap paint swatch recolours fairing; rider suit picks up paint accent | Reference-derived | `src/game/models.ts` (`ShowroomBikeView`), `src/game/engine.ts` garage camera |
| A5 | Sparse corner HUD with tabular numerals and semantic colours | HUD corners: score/distance top-left, cash/FPS/camera top-right, vitals bottom-left, speed bottom-right; amber = score/speed, cyan = focus/tech, crimson = danger, green = hull/cash | Reference-derived | `src/ui/app-ui.ts`, `src/ui/tokens.css` |
| A6 | Wet roads carry streak reflections; night scenes use cyan/magenta accents and red tail-light bloom | Road material roughness/emissive response per weather + mood; neon city lights; wet sheen in rain; snow fog in alpine | Reference-derived | `src/game/road.ts`, `src/game/biomes.ts` |
| A7 | City crosswalk with zebra stripes and pavement pedestrians (`c_1/c2.jpeg`) | **Marked crosswalks** with canvas-drawn zebra texture, beacons, pedestrians walking curb-to-curb and a HUD warning pill | Reference-derived (visual language) + Original (gameplay) | `src/game/action-render.ts`, `src/game/action-sim.ts` |
| A8 | Traffic is a mixed fleet (cars, vans, buses, trucks) on multi-lane roads | Instanced traffic renderer + deterministic `TrafficWorld`; 7 archetypes; 4-lane road with solvable-corridor fuzz test | Reference-derived | `src/game/traffic-render.ts`, `src/game/traffic-sim.ts`, `tests/traffic.test.ts` |

## B. Inferred Decisions (UX reasoning, not directly shown)

| # | Inference | Decision taken | Tag |
| :--- | :--- | :--- | :--- |
| B1 | Players enjoy the fantasy of mastery over a highway; adding **optional-risk action** deepens the loop without changing the traffic core | Separate deterministic action layer (`ActionWorld`) stepped after physics; traffic AI, bike physics and missions remain independent & unit-testable | Inferred |
| B2 | The reference has no combat; an action layer must still feel **instrument-panel** | Reticle is a thin dashed/solid cyan ring with mono label `LOCK · RIOT DRONE`; energy blaster only; no gore, no guns, no realistic violence | Original |
| B3 | Pedestrians must never feel like targets | Pedestrians are **non-combatants**: excluded in code from `pickLockTarget` (which only accepts `kind === 'drone'`); only avoidance/near-miss rewards; hitting one ends the run ("Crosswalk Incident") | Original + safety rule |
| B4 | A 3D action upgrade must not tank the 60 FPS iGPU budget | All new objects are pooled and drawn with **12 `InstancedMesh`es** (counts capped, `frustumCulled=false`, zero count when empty), merged geometries for ped/drone bodies, additive burst pools, no post-processing | Inferred → measured |

## C. Original Road Riot Evolution Decisions (not in reference)

| # | System | Design | Rationale | Tag |
| :--- | :--- | :--- | :--- | :--- |
| C1 | **Rider vitals** | Hull 100 HP, Shield 0–100 (absorbs 70 % of obstacle damage, 100 % of drone zaps), Nitro 0–100, Blaster energy 0–100 (10/shot, +17/s after 0.55 s delay) | Gives readable stakes; shield/nitro/repair pickups create route choices | Original |
| C2 | **Energy blaster** | Auto-lock on nearest valid drone in `4–115 m` corridor; 2 hits per drone at 0.2 s fire cooldown; dry-fire at 0 energy; misses allowed when no lock | Simple, readable, non-gory; keyboard `F`/`J`, gamepad B, touch `FIRE` | Original |
| C3 | **Hostile Riot Drones** | Floating rotor drones with closing speed ~`-3.2…-6.2 m/s`, zig-zag hover, 1 s charge telegraph then 10-damage zap every 1.9 s inside 24 m; +250 score and `$40` equivalent on kill | Clearly fictional, unambiguously hostile targets | Original |
| C4 | **Road hazards** | Cones (10), debris (18), barricades (26) with pooled instancing; 0.38 s invulnerability window after a hit; obstacles ignored while airborne above 0.95 m | Route-reading skill separate from traffic | Original |
| C5 | **Ramps & air time** | 6 ramp instances; launch at ≥ 12 m/s (12 m/s → 5.54 m/s vertical impulse, ~1.2 s air), reduced lanes, bonus `120 pts/s` air time; `stunts` mission goal | Adds stunt fantasy; physics collision/overtakes disabled while clear of road | Original |
| C6 | **Pickups** | Coins (25 pts, +3.5 nitro, +2.5 blaster, streak callout up to 12), Nitro cell (+40), Shield (+45), Repair (+30 HP) | Reward lane choice; tie to economy | Original |
| C7 | **Nitro boost** | Hold `X`/`N`/Left-Ctrl, gamepad A, touch `N2O`: drains 26/s, +16 % top speed, +85 % engine accel, +2.4 m/s² push, audio jet layer; regen 2.4/s when idle | High-skill overtaking & jump distance | Original |
| C8 | **Crosswalk safety beat** | Every ~270–430 m (more often in Riot) a marked crosswalk spawns 2–4 pedestrians at ±1 m/s from sidewalks + a reward coin line on an open lane. Approaching inside `82 m` triggers amber alert pill + callout + bell; passing within `0.68–1.75 m` at ≥ 14 m/s gives `+120` near-miss; hitting a pedestrian ends the run as `pedestrian` | Road-safety counterpoint; explicit "avoid" messaging | Original |
| C9 | **Road Riot mode** | 5th selectable mode: denser chunks (`×0.88` gap), more crosswalks (`×1.18` frequency), extra drones (up to 3 per wave), progress bar toward an 8,000-point "ROAD RIOT TARGET", `bestRiotScore` persisted | Replayable arcade score chase | Original |
| C10 | **Chapter 5 — Riot Ops** | 12 new career missions (M41–M52) with goal types `coins`, `drones`, `stunts` plus existing mixes across city/highway/desert/winter; total **52 missions / 156 stars**; existing 40 missions unchanged | Progression continuity without breaking saves | Original |
| C11 | **Action scoring & cash** | Drone `+250` score; coins `+25` each; air `+120/s`; near-miss `+120`; cash `$5/coin + $40/drone + $15/air-s + $10/near-miss`; results screen adds an **Action Rewards** row | Transparent reward breakdown | Original |
| C12 | **Crash causes** | `traffic` (existing), `wrecked` (hull 0 / drones / hazards), `pedestrian` (crosswalk incident); new results titles + i18n EN/NE | Clear failure feedback | Original |
| C13 | **Accessibility & i18n** | All new HUD labels, controls hint, alerts, results headings added to **English + नेपाली** dictionaries; semantic colour + text labels (not colour alone); touch controls for `FIRE`/`N2O`; pause hint lists new keys | Keeps EN/NE parity & WCAG AA | Original |

## D. Deliberate Non-Goals / Deferred

| Item | Status | Reason |
| :--- | :--- | :--- |
| Copying any reference bike model, livery, brand or rider likeness | **Rejected** | Clean-room boundary |
| Adding realistic firearms / blood / pedestrian harm as reward | **Rejected** | Tone + safety; pedestrians are avoidance-only |
| Adding combat targets among traffic vehicles | **Rejected** | Requirement: normal traffic & pedestrians are never combat targets |
| Unity port | **Not done** | Unity not installed; existing TS/Three.js stack preserved |
| Multiplayer / leaderboards / monetisation | **Deferred** | Out of scope; no IAP/pop-ups policy kept |
| Multithreading / WebGPU renderer | **Deferred** | Not needed for budget; risks compatibility |

## E. Performance Decisions (Budget-PC first)

| Decision | Effect |
| :--- | :--- |
| Separate instanced action renderer with caps (96 coins, 16 power-ups, 48 cones, 24 barricades, 32 debris, 6 ramps, 2 crosswalks, 6 beacons, 16 peds, 24 drones/eyes, 56 FX) | Bounded +~5 draw calls when active, 0 when unused |
| `InstancedMesh.count` set from live counts each frame; `frustumCulled = false` to avoid per-frame bounds recompute | No wasted instances, no culling pop |
| Pooled entities (300) + reused event object arrays | Zero per-frame GC churn in steady state |
| Reticle projection reuses `tmpProj` / `tmpActionRoad`; HUD emit throttled to 65 ms | No DOM thrash per frame |
| `envCache` per `biome:mood` (max 12) | Prevents PMREM texture leak/churn between runs |
| Debug hook only exposed with `?debug=1` | No inspection surface in normal play |
