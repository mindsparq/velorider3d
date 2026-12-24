# 01 — Game Design Spec: Road Riot Evolution (VeloRider3D v1.1.0)

**Status:** Implemented & verified on the existing **Vite + TypeScript + Three.js (+ Tauri v2 optional wrapper)** stack.
**Why not Unity:** the brief suggested Unity as an option; Unity is not installed on the target machine and the shipping project is already a tested Three.js/Tauri game. Re-platforming would have discarded working traffic AI, physics, procedural audio, i18n and tests. All requested features were delivered natively on the existing stack.
**Companion docs:** `docs/00_REFERENCE_ANALYSIS/*` (why each visual/UX decision was made), `docs/09-VERIFICATION-BENCHMARK-REPORT.md` (measured evidence).

---

## 1. Vision & Pillars

> *"A clean-room 3D action motorcycle ride: thread real traffic, protect pedestrians, collect the road, blast fictional Riot Drones, and chain stunts at 200 km/h."*

| Pillar | Meaning in play |
| :--- | :--- |
| **Ride first** | Existing 6-speed bike physics, wheelies, slipstream, close-overtake combos, weather grip and traffic AI remain the core. |
| **Action layer, not genre swap** | Hazards, pickups, ramps, drones and crosswalks live in a deterministic parallel layer; traffic and pedestrians are **never** combat targets. |
| **Instrument-panel clarity** | Every new mechanic reads on the HUD in one glance (vitals bars, numeric values, counters, reticle, callouts, alerts). |
| **Road-safety beat** | Pedestrians are to be avoided; hitting one ends the run; safe near-misses are rewarded. |
| **Budget-PC 60 FPS** | Instanced, pooled, zero post-processing; measured on an Intel UHD iGPU at 1280×720 Low. |

---

## 2. Controls

| Action | Keyboard | Gamepad | Touch |
| :--- | :--- | :--- | :--- |
| Throttle / Brake | `W/↑` · `S/↓` | RT · LT | `GAS` · `BRK` |
| Steer | `A/D` or `←/→` | Left stick X | `◀` · `▶` |
| Wheelie | `Shift` or `E` | A (btn 0) | `WLY` |
| Horn | `H` or `Space` | X (btn 2) | `📢` |
| **Energy blaster** | `F` or `J` | RB (btn 5) | `FIRE` |
| **Nitro boost** | `X`, `N` or Left-Ctrl | B (btn 1) | `N2O` |
| Camera cycle | `C` / HUD `CAM` button / Settings `#set-camera` | — | `CAM` button |
| High beam | `L` | — | — |
| Pause / Restart / Garage | `P`/`Esc` · `R` · `G` | — | Pause button |

---

## 3. Core Loop

```
Ride (traffic + curves)
   ├─ Thread traffic → close overtakes, combos, draft snaps, horn yields
   ├─ Scan road → coins/power-ups, cones/debris/barricades, ramps
   ├─ Watch crosswalks → slow/weave for pedestrians (alert → near-miss or fail)
   ├─ Engage Riot Drones → lock reticle → fire blaster (2 hits) or dodge zaps
   ├─ Burn nitro on straights / ramps → boost speed & air time
   └─ Finish mission / timer / score → results + Action Rewards cash + stars
```

Run ends on: `completed` (mission goal), `timeup`, `crashed` (traffic collision), `rival_won` (pursuit), **`wrecked`** (hull 0 from drones/hazards), **`pedestrian`** (pedestrian collision).

---

## 4. Action Layer Mechanics (`src/game/action-sim.ts`)

Pure, deterministic `ActionWorld(seed)` + `ActionState` + `ActionEvents`; stepped at the fixed 60 Hz timestep **after** `stepPhysics` and **before** traffic scoring. Pool of 300 entities; events object reused and cleared each step.

### 4.1 Rider Vitals

| Resource | Range | Start | Rules |
| :--- | :---: | :---: | :--- |
| **Hull (health)** | 0–100 | 100 | 0 → `wrecked`. Repair pickup +30 (cap 100). |
| **Shield** | 0–100 | 0 | Absorbs **70 %** of obstacle/debris/barricade damage and **100 %** of drone zap damage up to its remaining value. Reaching 0 from >0 fires `shieldBreak`. Shield pickup +45. |
| **Nitro** | 0–100 | 45 | Hold to drain `26/s` while speed > 4 m/s; regen `2.4/s` when idle; coins +3.5; nitro cell +40. Active gives +16 % top speed, +85 % engine acceleration, +2.4 m/s² push. |
| **Blaster energy** | 0–100 | 100 | Each shot costs 10; regen `17/s` after a 0.55 s delay since last shot; empty trigger = dry-fire with 0.3 s lockout. |

### 4.2 Entities & Spawning

| Kind | Behaviour | Collision / effect | Visual (all procedural, instanced) |
| :--- | :--- | :--- | :--- |
| `coin` | Static; lines/arcs over ramps; reward line after crosswalks | Sweep radius 1.4 m, lateral 1.35 m, height ±1.75 m → +25 pts, +3.5 nitro, +2.5 blaster; streak pitch escalates | Gold octagonal coin (instanced, spinning) |
| `nitro` / `shield` / `repair` | Rare pickups on open lanes (45/35/20 %) | +40 nitro / +45 shield / +30 hull | Coloured ring icons (instanced) |
| `cone` | Offset in-lane hazard | −10 hull (after shield) | Orange cone + white band |
| `debris` | Lane clutter | −18 hull | Grey block cluster |
| `barricade` | Full-lane striped barrier | −26 hull | Chevron barrier |
| `ramp` | Launches when crossed ≥ 12 m/s, not already airborne, 0.9 s cooldown | `vy = 5.0 + min(3.3, 0.045·speed)`; gravity 9.4; air score 120/s | Wedge ramp |
| `drone` | Hostile hover drone; closes at 3.2–5.0 m/s (up to 6.2 in Riot); sine hover; charges 1.0 s inside 24 m then zaps 10 dmg every 1.9 s if within 5 m lateral | 2 blaster hits to destroy; +250 pts | Dark octahedron hull + 4 rotor pods + tinted eye band (lock=cyan, charging=amber, hit=white) |
| `crosswalk` | Zone marker; triggers alert when rider is 16–82 m before it | Visual + alert only | Zebra canvas texture plane + amber/cyan beacons |
| `pedestrian` | Walks curb→curb at 0.95–1.25 m/s across 2–4 peds per crosswalk | Hit (|dx| < 0.68 m, not airborne) → run ends `pedestrian`; near-miss (0.68–1.75 m, ≥ 14 m/s) → +120 pts | Low-poly walking figure with swing animation |

**Damage & immunity:** obstacle hit grants 0.38 s invulnerability; obstacles are ignored while `airY ≥ 0.95 m`; `damageFlash` drives a crimson vignette; `hitMarker` drives reticle flash.

**Fairness invariants (tested):**
- Every 20 m chunk obstructs **≤ 2 of 4 lanes**; hazards never fully wall the road.
- Per-chunk gap ≈ `max(21, 29.5 − 3.1·difficulty) × (riot ? 0.88 : 1)` (+ jitter), crosswalk gap `max(270, 430 − 30·difficulty + jitter) / (riot ? 1.18 : 1)`.
- Drone streams spawn **at most 24 m ahead of the previous wave** and only as `drone` chunks; the action sim never targets vehicles or pedestrians.

### 4.3 Blaster & Lock-On

- `pickLockTarget(entities, playerS, playerX)` accepts **only `kind === 'drone'`** (active, not done) within `4 ≤ ds ≤ 115 m` and `|dx| ≤ 2.9 + 0.012·ds`.
- Lock = nearest valid target; `fireCooldown = 0.2 s`; input is edge-agnostic (holding `F` auto-fires at cooldown rate while energy lasts).
- Missed shots (no lock) spawn a forward bolt to 42 m and still consume energy.
- Counter-zap: when a live drone is within 24 m and 5 m lateral, `chargeTimer` ticks down from 1.0 s; at 0 it deals 10 damage (shield first) and resets to 1.9 s. Leaving range lets the charge decay slowly.

### 4.4 Scoring & Cash (additive to existing scoring)

| Source | Score | Cash at results |
| :--- | ---: | ---: |
| Coin | +25 | +$5 |
| Drone destroyed | +250 | +$40 |
| Air time | +120 / s (rounded on landing) | +$15 / s |
| Pedestrian near-miss | +120 | +$10 |
| Existing: overtakes, high-speed, wrong-way, wheelie, distance, missions | unchanged | unchanged |

`bestRiotScore` is stored for Road Riot runs. Results shows a dedicated **Action Rewards** row listing coins, drones, air time and near-misses.

---

## 5. Modes & Career

### 5.1 Mode Matrix

| Mode | Timer / Goal | Action layer | Notes |
| :--- | :--- | :---: | :--- |
| Endless | None (crash ends) | On | Existing best-score chase |
| **Road Riot** (new) | Target bar = `min(100 %, score / 8000)`; ends on crash/wreck/ped | **Riot density** (more drones, tighter chunks, more crosswalks) | `bestRiotScore` persisted; Modes chip + best-score readout |
| Time Trial | 40 s + 15 s / 1500 m checkpoint; +0.6 s per close overtake | On | Existing |
| Free Ride | None | On | Existing |
| Rival Pursuit | Beat rival to 3.2 km | On | Existing |
| Career (52 missions) | Chapter-specific time limit | On; Riot-seeded for Ch. 5 | Chapters 1–4 unchanged (40 missions) |

### 5.2 Chapter 5 — "Riot Ops" (12 new missions, M41–M52)

Rewards scale from `$12,500` to `$27,650`; recommended tier 4 for all; biomes/moods/weathers cycle through city, highway, desert, winter. Goal types add `coins`, `drones`, `stunts`.

| ID | Title | Biome · Mood · Weather · Dir | Goal | Limit |
| :--- | :--- | :--- | :--- | ---: |
| M41 | Coin Rush | city · sunset · rain · 1-way | Collect 18 coins | 64 s |
| M42 | Riot Control | highway · morning · dry · 2-way | Destroy 4 Riot Drones | 68 s |
| M43 | Hang Time | desert · night · snow · 1-way | Land 3 s ramp air time | 74 s |
| M44 | Weave Sprint | winter · sunset · snow · 2-way | Pass 17 vehicles closely | 72 s |
| M45 | Iron Talon | city · morning · rain · 1-way | Destroy 6 Riot Drones | 74 s |
| M46 | Combo Hunter | highway · night · snow · 2-way | Score 22,500 pts | 78 s |
| M47 | Loose Change | desert · sunset · rain · 1-way | Collect 30 coins | 76 s |
| M48 | Apex Rival | winter · morning · snow · 2-way | Beat Rival (6.2 km) | 86 s |
| M49 | High Arc | city · night · rain · 1-way | Land 4 s ramp air time | 80 s |
| M50 | Velocity Gate | highway · sunset · rain · 2-way | Hold >220 km/h for 16 s | 76 s |
| M51 | Opposite Dare | desert · morning · dry · 2-way | Wrong-way for 13 s | 70 s |
| M52 | Sky Fork | city · night · dry · 2-way | Wheelie for 8 s | 70 s |

Star rules: 1★ complete; 2★ ≤ 1 scrape; 3★ 0 scrapes, ≥ 8 s remaining and hull ≥ 40. Totals: **52 missions → 156 stars**. Topbar shows `★ N/156`. Saves from v1.0.0 load unchanged (new mission IDs simply start at 0 stars).

---

## 6. HUD, Feedback & Results (`src/ui/app-ui.ts`, `src/ui/tokens.css`)

- **Vitals panel (bottom-left-centre):** Hull, Shield, Nitro, Blaster bars with numeric values; nitro row highlights cyan while active; hull row turns crimson below 35; counters for Coins (`◎`), Drones (`✦`) and conditional `Air x.xs` chip.
- **Damage vignette:** full-screen radial crimson overlay driven by `damageFlash` (DOM, pointer-events none).
- **Reticle:** 54 px ring + dot positioned by projecting the locked drone into screen space (4–96 % clamp); dashed idle ring vs solid/locked; flashes amber on hit; mono label `LOCK · RIOT DRONE`. Hidden when no valid lock.
- **Status pills:** wrong-way, **crosswalk alert** (`⚠ CROSSWALK — AVOID PEDESTRIANS`), combo, wheelie, slipstream.
- **Callouts:** `DRONE DOWN +250`, `SHIELD +45`, `NITRO CELL +40`, `REPAIR +30 HP`, `BARRICADE CRASH!`, `DRONE ZAP! -10`, `SHIELD DOWN!`, `LAUNCH!`, `AIR 1.4s +168`, `PEDESTRIAN NEAR MISS +120`, `CROSSWALK — SLOW DOWN`, plus existing `CLOSE ×n`, `DRAFT SNAP!`, `HIGH SPEED ×n`, `SCRAPE!`.
- **Top-left mission box:** for Road Riot shows `ROAD RIOT (x%)` with the 8,000-point target bar; career shows `M## · Title (x%)`.
- **Touch controls:** adds `FIRE` (amber outline) and `N2O` (cyan outline) to the right cluster.
- **Results:** new titles `Rider Down — Bike Wrecked` and `Crosswalk Incident — Pedestrian Hit`; Action Rewards row; Ride Again resets all action state.

---

## 7. Audio Design (`src/game/audio.ts`)

All sounds are synthesized live in Web Audio — **zero downloaded audio**.

| Cue | Synthesis |
| :--- | :--- |
| Engine (existing) | 4-cylinder oscillator profiles, RPM gears, throttle, wind, rain |
| Nitro jet layer | Continuous filtered noise band-passed ~900 Hz + gain follows `nitroActive` (ramped, not stepped) |
| Doppler whoosh | Existing pass-by sweep; timing/frequency scaled by closing speed ratio `0.75–1.6×` |
| Blaster shot | Descending sawtooth 1750→260 Hz + square sub + 3.4 kHz noise snap |
| Dry fire | 180→120 Hz square click |
| Drone hit / explode | Rising triangle ping / 150→34 Hz sine thump + metallic scatter + falling whine, panned with lateral offset |
| Drone proximity ping | Sine blip throttled 0.32 s, pitch rises with proximity; pan = lateral offset |
| Drone counter-zap | Descending sawtooth + square + band noise, pan to threat side |
| Coin / streak | Two-note triangle+sine blip, pitch steps +28 Hz per streak (coalesced 35 ms) |
| Power-ups | Distinct base note per kind (nitro 440 / shield 392 / repair 523 Hz) + sparkle |
| Hurt / shield break / jump / land | Low sawtooth thud / falling square + high-pass noise / rising triangle + noise sweep / sub sine + low-pass thump |
| Crosswalk bell / near-miss | Two-note gentle bell on alert; bright sine chirp + band noise for near-miss |

---

## 8. Data, Persistence & i18n

- **Save key:** `velorider3d.save.v1` (unchanged), `version: 1`; added `bestRiotScore` (sanitized non-negative int) and `settings.cameraMode` (`first|third|cinematic`, default `first`). `sanitizeSave` merges defaults so old saves load cleanly.
- **Types:** `GameMode` + `'riot'`; `MissionGoalType` + `'coins'|'drones'|'stunts'`; `MissionDef.chapter: 1|2|3|4|5`; `RunEndReason` + `'wrecked'|'pedestrian'`; `CrashCause`; `RunTelemetry` adds `coinsCollected`, `dronesDestroyed`, `airTimeSec`, `nearMissPedestrians`, `cashAction`, `crashCause?`.
- **i18n:** new EN + नेपाली strings for Riot mode, Riot Ops, best score, camera names, hull/shield/nitro/blaster/coins/drones/air, crosswalk alert, wrecked/pedestrian titles, Action Rewards, updated controls hint.
- **Camera:** `first` (default cockpit) / `third` (chase) / `cinematic` (low front 3/4 tracking); `C` key, HUD `CAM` button and Settings select all stay in sync and persist. Camera, rig and cockpit lift by `airY` and pitch with `airVy` during jumps.

---

## 9. Architecture & File Map (new/changed)

| File | Role |
| :--- | :--- |
| `src/game/action-sim.ts` (new) | Deterministic action world, state, events, lock-on, spacing, collisions |
| `src/game/action-render.ts` (new) | 12 instanced meshes, procedural textures, FX pools, bolt/pop spawning |
| `src/game/engine.ts` | Wiring: action step, event → score/audio/VFX/callouts, nitro & airborne physics, reticle projection, HUD snapshot, telemetry, `?debug=1` hook |
| `src/game/physics.ts` | Optional `airborne` (skip traffic collisions/overtakes) and `boost` (nitro) parameters |
| `src/game/audio.ts` | Nitro layer, Doppler whoosh factor, 12 new SFX |
| `src/core/types.ts`, `src/core/save.ts` | Mode, goals, chapters, end reasons, telemetry, save fields |
| `src/data/missions.ts` | Goal labels, Chapter 5 loop → 52 missions |
| `src/core/i18n.ts` | EN + NE strings |
| `src/ui/app-ui.ts`, `src/ui/tokens.css` | HUD vitals/reticle/counters/alerts/touch buttons, Ch.5 tab, Riot chip, results rows |
| `src/main.ts` | `bestRiotScore` update, touch types, persistence |
| `tests/action.test.ts` (new) | 11 tests: determinism, corridor, pickups, lock safety, blaster, drone zap, hazards, ramp, pedestrian, crosswalk, missions |

---

## 10. Acceptance Criteria (All Verified)

| Criterion | Verified by |
| :--- | :--- |
| 10+ mission progression | **52 missions**; Chapter 5 = 12 (M41–M52) |
| Pedestrians / traffic never combat targets | `tests/action.test.ts` + `action-qa.mjs` DOM check |
| Blaster, drones, pickups, ramps, crosswalks, hazards functional | `tests/action.test.ts` (11) + real-Chrome `action-qa.mjs` (22/22) |
| Nitro boosts physics & drains/regens | Engine integration + `action-qa.mjs` speed/nitro deltas |
| Richer HUD present & stable | Real-Chrome screenshots (vitals, reticle, alert pill, air chip, results row) |
| Adaptive/spatial/Doppler audio | Code paths + live console clean run |
| EN/NE parity, save compatibility, i18n | `qa.mjs` (`lang=ne`, `data-contrast=high`), `tests/physics.test.ts` save round-trip |
| Existing modes & 40 missions preserved | `npm test` 19/19; `qa.mjs` past scenarios pass |
| Budget-PC performance | `profile.mjs` 5-scenario run (see report) |
| Clean-room originality | Only procedural code, canvas textures, synthesized audio; reference assets not bundled |
