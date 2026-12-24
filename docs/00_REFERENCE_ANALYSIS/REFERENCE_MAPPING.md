# 00 — Reference Mapping (Observation → Decision → Implementation → Evidence)

**Reference source:** `/home/mindsparq/Pictures/Bike/` (71 JPEGs, review sheets in `/tmp/opencode/bike-ref/`) + existing black-box *Traffic Rider* UX ledger (`docs/01-CLEANROOM-TEARDOWN-LEDGER.md`).
**Target:** `VeloRider3D` v1.1.0 "Road Riot Evolution".
**Legend:** **Ref** = reference-derived; **Inf** = inferred UX reasoning; **Orig** = original design (no reference counterpart).

| # | Observation / Need | Source | Principle Adopted | Implementation (files) | Evidence |
| :--- | :--- | :---: | :--- | :--- | :--- |
| M1 | Cockpit-first riding view frames lower 35–40 % with handlebars, gloves, mirrors, dash | Ref (`root_1`, `a_1`, `m_1`) | Physical cockpit as camera frame; live LCD dash | `src/game/cockpit.ts`, `src/game/models.ts`, `src/game/engine.ts` | Real-Chrome screenshots (`docs/screenshots/16–21`), `qa.mjs` SCENARIO states |
| M2 | Mirrors show the real road behind | Ref | Live 30 Hz RenderTarget mirror on Medium+, off on Low with rear-alert LED | `src/game/mirror.ts`, `src/game/cockpit.ts`, `src/core/quality.ts` | `qa.mjs` `MIRROR_SCENARIO`, `visual.mjs` |
| M3 | One biome = one palette + one silhouette; warm/cool mood duality | Ref (`root_1`, `s_1`, `a_1`) | 4 procedural biomes × 3 moods × 3 weathers; layered mesas/trees/skyline; `envCache` | `src/game/biomes.ts`, `src/game/road.ts`, `src/game/visuals.ts`, `src/game/engine.ts` | `qa.mjs` 5 biome scenarios, `visual.mjs` multi-biome shots |
| M4 | Neutral studio showroom lighting sells bike & paint | Ref (`m_1`, `br_1`) | Studio key/rim/fill showroom, orbiting bike, one-click paint swatch, rider gear accent | `src/game/models.ts` (`ShowroomBikeView`), `src/game/engine.ts` | `01-garage-1280.png`, `21-garage-red-paint.png` |
| M5 | Sparse corner HUD with tabular numerals and semantic accents | Ref (`root_1`, `a_1`) | Corner instruments; amber/cyan/crimson/green semantics; vitals + speed cluster; no centre clutter | `src/ui/app-ui.ts`, `src/ui/tokens.css` | `03-riot-launch.png`, `10-crosswalk-alert.png` |
| M6 | Wet roads reflect streaks; night cities glow neon | Ref (`s_1` `s3/s10/s13`) | Weather-driven road finish + neon emissive materials + rain streaks/snow fog | `src/game/road.ts`, `src/game/biomes.ts` | `08-city-night-rain`, `09-highway-sunset-rain`, `13-highway-medium-live-mirror` |
| M7 | Mixed traffic fleet on multi-lane highway; zebra crosswalks with pedestrians in city imagery | Ref (`root_1`, `c_1` `c2.jpeg`) | 7 traffic archetypes (instanced), 4-lane road, marked zebra crosswalks + pedestrians as **avoidance-only** | `src/game/traffic-sim.ts`, `src/game/traffic-render.ts`, `src/game/action-sim.ts`, `src/game/action-render.ts` | `tests/traffic.test.ts` (50k ticks), `tests/action.test.ts` (crosswalk/ped tests), `10-crosswalk-alert.png` |
| M8 | HUD should be instrument-like, not dashboard-like | Inf from M5 | Lock reticle as a thin ring + mono label, only on drones; callouts centered upper third | `src/ui/app-ui.ts`, `src/ui/tokens.css`, `src/game/engine.ts` | `05-drone-lock.png`, `06-blaster-firing.png` |
| M9 | Nothing in reference for action/combat/pickups/jumps | Absence (Observed) | Original Road Riot layer: coins, nitro/shield/repair, cones/debris/barricades, ramps, hostile hover-drones, energy blaster | `src/game/action-sim.ts`, `src/game/action-render.ts` | 11 unit tests in `tests/action.test.ts`; real-Chrome `action-qa.mjs` 22/22 |
| M10 | Existing traffic/missions must stay safe | Existing project | Action logic kept in separate deterministic module; traffic AI untouched; `pickLockTarget` only accepts `kind === 'drone'` | `src/game/action-sim.ts`, `src/game/physics.ts` (optional `airborne`/`boost` params) | `npm test` 19/19; `action-sim.ts` corridor invariant test |
| M11 | New progression should feel like an evolution, not a reset | Existing 40 missions | Append Chapter 5 "Riot Ops" (M41–M52) with `coins`/`drones`/`stunts` goals; totals 52 missions / 156 stars; old saves keep stars | `src/data/missions.ts`, `src/core/types.ts`, `src/ui/app-ui.ts` | `action-qa.mjs` career checks (`5 tabs`, `52 Missions`, `12 cards`) |
| M12 | Procedural, licence-safe audio | Existing project | New synth SFX via reusable `tone`/`noiseHit` helpers; nitro jet layer in `updateRide`; Doppler `playWhoosh` | `src/game/audio.ts` | Code review + live console clean (0 errors) |
| M13 | Need a fifth mode for replayable action | Orig | **Road Riot** mode with denser chunks, extra drones, `ROAD RIOT` target bar, persisted `bestRiotScore` | `src/core/types.ts`, `src/core/save.ts`, `src/game/engine.ts`, `src/ui/app-ui.ts` | `02-modes-riot.png`, `action-qa.mjs` |
| M14 | Results must explain new rewards and failure causes | Orig | Action Rewards row; `wrecked` / `pedestrian` titles; `crashCause` telemetry | `src/ui/app-ui.ts`, `src/game/engine.ts`, `src/core/types.ts`, `src/core/i18n.ts` | `12-results-pedestrian.png` |
| M15 | Bilingual EN/NE + a11y parity | Existing project | All new strings localised EN + नेपाली; vitals also show numeric values + labels; touch `FIRE`/`N2O` controls | `src/core/i18n.ts`, `src/ui/app-ui.ts`, `src/ui/tokens.css` | `qa.mjs` `NEPALI_HC` pass; vitals HUD screenshot |
| M16 | 60 FPS budget on Intel UHD iGPU | Existing project | Instanced action renderer (12 InstancedMeshes, caps), pooled entities, merged geometries, cached env maps, 65 ms HUD emit, `?debug=1` hook gating | `src/game/action-render.ts`, `src/game/engine.ts` | `profile.mjs` results (see `docs/09-VERIFICATION-BENCHMARK-REPORT.md`) |

## Coverage Check

- **Reference-derived:** M1–M7 (principles only — zero assets copied).
- **Inferred:** M8, M11, and the budget rationale in M16.
- **Original:** M9, M12 SFX set, M13, M14, M15 strings; all drone/blaster/pickup/ramp/crosswalk-gameplay mechanics.
- **Unmapped reference content:** brand logos, specific bike designs, rider likenesses, UI screens, paywalls and any third-party trademarks were deliberately **not** mapped (see `DESIGN_DECISIONS.md` §D).
