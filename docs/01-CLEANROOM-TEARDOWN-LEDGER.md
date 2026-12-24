# 01 — Clean-Room Teardown Ledger: *Traffic Rider* (`id951744068`)

**Target:** *Traffic Rider* (Apple App Store: `https://apps.apple.com/us/app/traffic-rider/id951744068`)  
**Developer:** Soner Kara (SKGames)  
**Authorization Basis:** Public App Store listing, public documentation, community gameplay analyses, and user review themes (**100% black-box clean-room observation — zero FairPlay/IPA binary inspection or asset extraction**).  
**Last Reviewed:** 2026-12-23

---

## 1. Product Identity & High-Level Facts

| Field | Value | Evidence Label | Source / Basis |
| :--- | :--- | :--- | :--- |
| App Name / ID | *Traffic Rider* (`id951744068`) | **Observed** | Apple App Store URL supplied by user |
| Developer | Soner Kara (SKGames, creator of *Traffic Racer*) | **Observed** | Public App Store / Play Store metadata |
| Genre / Camera | Arcade first-person motorcycle highway racer | **Observed** | App Store description & gameplay videos |
| Rating | ~4.3–4.5 / 5 stars across stores | **Observed** | Public store summary (varies by region/patch) |
| Energy / Fuel Timers | None — unlimited play sessions | **Observed** | Store description explicitly highlights no fuel/timers |
| Bike Roster Size | ~36+ selectable motorcycles across updates | **Observed** | Public store listings & update notes |
| Career Mission Count | 90+ structured missions | **Observed** | Public Play Store / App Store listing |
| Achievements | 30+ achievements + online leaderboards | **Observed** | Public store listing |
| Engine / Exact Code | Unity / proprietary internals | **Unknown** | Not inspected (clean-room boundary; zero binary ripping) |
| Exact Internal Formulas | Physics constants, traffic spawn weights | **Unknown** | Not inspected; VeloRider3D derives original math in Doc `03` |

---

## 2. Numbered Feature Inventory (`F01`–`F22`)

| ID | Section | Feature Description | Label | Clean-Room Note |
| :--- | :--- | :--- | :--- | :--- |
| F01 | Boot / Main | Direct entry into 3D garage showcase with quick Play button | **Observed** | Keep ultra-fast boot (`< 1.5 s` web) |
| F02 | Garage | 3D rotatable bike showcase with carousel browsing | **Observed** | Add keyboard arrows + mouse drag + stat comparison |
| F03 | Garage Stats | Three upgrade bars: `Power`, `Handling`, `Braking` | **Observed** | Map transparently to real physics units (`km/h`, `deg/s`, `m/s²`) |
| F04 | Customization | Bike paint finishes & rider glove selection (first-person visible) | **Observed** | Expand to free unlockable paint schemes + decals |
| F05 | Mode Select | `Career`, `Endless`, `Time Trial`, `Free Ride` | **Observed** | Add 5th mode: `Rival Pursuit` / Daily Seed |
| F06 | Traffic Toggle | `One-Way` vs `Two-Way` road traffic option | **Observed** | Essential for Wrong-Way risk/reward multiplier |
| F07 | Environments | `Highway`, `Desert`, `City`, `Winter` | **Observed** | Keep all 4 biomes with sweeping curves + weather |
| F08 | Time of Day | `Morning`, `Evening/Sunset`, `Night` variations | **Observed** | Dynamic fog + emissive brake/headlight readability |
| F09 | Career Mode | Progressive timed/objective missions (90+ total) | **Observed** | Ship 40 crisp, varied, zero-paywall missions (expandable) |
| F10 | First-Person View | Handlebars, mirrors, gloves, dashboard gauges visible | **Observed** | Make mirrors **actually work** (toggleable for budget PCs) |
| F11 | Speedometer | Prominent `km/h` display marking the `100 km/h` bonus zone | **Observed** | Add glowing ring at `100 km/h` + `KM/H ↔ MPH` toggle |
| F12 | Controls | Throttle, brake, left/right steer, wheelie, horn, look L/R | **Observed** | Full PC keyboard + mouse/touch + Gamepad API |
| F13 | Horn / Headlight | Honk/flash clears slower vehicles ahead (especially `< 100 km/h`) | **Observed** | `45 m` cone AI telegraph + lane-shift clearance |
| F14 | Close Overtake | Passing closely at `> 100 km/h` yields bonus cash/score/time | **Observed** | Add visual proximity halo + `1x–10x` combo chain |
| F15 | Wrong-Way Bonus | Driving in oncoming lane on 2-way roads earns extra reward | **Observed** | `2.0x` active lane multiplier with high-contrast badge |
| F16 | Wheelie Bonus | Riding on rear wheel builds bonus points & slight accel boost | **Observed** | Skillful pitch-balance meter + anti-flip safety cap |
| F17 | Traffic AI | Multi-class vehicles moving in lanes, signaling lane shifts | **Inferred** | Formalize `1.1 s` blinker telegraph + solvable corridor invariant |
| F18 | Audio | Real-motorcycle-like RPM engine sound & passing SFX | **Observed** | Synthesize 4 distinct cylinder profiles procedurally (0 MB bloat) |
| F19 | Crash / Results | Run ends on crash; shows distance, overtakes, bonuses & cash | **Observed** | Add Glancing Side-Scrape forgiveness + speed sparkline graph |
| F20 | Leaderboards | Online global scoreboards & achievements | **Observed** | Start local-first PB + Ghost + JSON export; optional cloud later |
| F21 | Monetization | IAP currency packs, starter kits, frequent pop-ups | **Observed** | **REMOVE** completely in VeloRider3D (fair skill-based economy) |
| F22 | Accessibility | Basic tilt/button options; limited comfort/unit toggles reported | **Inferred** | Full Lean/FOV/Shake sliders, Colorblind cues, English + Nepali UI |

---

## 3. Core User Flow Diagrams

### 3.1 Menu → Race → Upgrade Loop
```mermaid
flowchart LR
  Boot[Launch Game] --> Garage[3D Garage & Quick Stats]
  Garage -->|Upgrade / Paint / Gloves| Garage
  Garage --> Mode[Pick Mode + Biome + Time + 1-Way/2-Way]
  Mode --> Ride[First-Person Highway Run]
  Ride --> Crash[Crash / Time Up / Mission Complete]
  Crash --> Results[Telemetry & Cash Breakdown]
  Results -->|Instant Retry <0.3s| Ride
  Results --> Garage
```

### 3.2 In-Race Risk / Reward Core Loop
```mermaid
flowchart TD
  Throttle[Accelerate > 100 km/h] --> Choice{Pick Risk Line}
  Choice -->|Tight Gap <= 0.85m| Overtake[Close Overtake + Combo Chain + Time]
  Choice -->|Opposite Lane 2-Way| WrongWay[Wrong-Way 2.0x Multiplier]
  Choice -->|Rear Wheel Hold| Wheelie[Wheelie Bonus + Speed Surge]
  Choice -->|Behind Vehicle Wake| Draft[Slipstream Draft-Snap (New!)]
  Overtake --> Cash[Score & Fair Cash Reward]
  WrongWay --> Cash
  Wheelie --> Cash
  Draft --> Cash
  Choice -->|Side Clip| Scrape[Glancing Scrape: Sparks + Speed Loss]
  Choice -->|Head-on / Hard Rear| Fatal[Crash -> Instant Results & R-Restart]
```

---

## 4. Clustered Player Pain Points (from Public Reviews)

| Theme | Severity | Evidence Label | Summary of Complaints | VeloRider3D Solution |
| :--- | :---: | :--- | :--- | :--- |
| **Late-game grind & paywall spike** | Critical | **Observed** | High-tier bikes & career gates feel prohibitively expensive, pushing players toward IAP | Transparent anti-grind economy: `15–25 min` skilled play per tier, **zero IAP** |
| **Aggressive monetization pop-ups** | High | **Observed** | Frequent prompts for gold/starter bundles interrupt flow | **Zero pop-ups**, zero forced ads |
| **Straight-road monotony** | High | **Observed** | Repeating straight highways across 90+ missions grows repetitive | Sweeping procedural highway curves, gentle hills & dynamic weather |
| **Non-functional mirrors** | Medium | **Observed** | Cockpit mirrors are static/cosmetic rather than showing rear traffic | Toggleable **real live rear-view mirror** (Off on Low preset) |
| **Camera-tilt motion sickness** | Medium | **Observed** | Dynamic throttle/lean camera can trigger nausea without granular toggles | Dedicated Comfort sliders: `Lean %`, `FOV`, `Shake %`, `Static Horizon` |
| **Missing unit/QoL flexibility** | Low–Med | **Observed** | Players ask for quick `KM/H ↔ MPH` switching & richer audio/music options | Instant unit toggle, 4 procedural engine tones & stereo Doppler SFX |
| **Performance drops / low draw distance** | Medium | **Observed** | Frame stutters on older/budget devices | Budget-PC 60 FPS design: `InstancedMesh`, auto-DPR & quality presets |

---

## 5. Remaining Unknowns (Honest Boundary)
- Exact internal deceleration curves, traffic density ramps per mission, and precise hitbox dimensions in SKGames' proprietary binary remain **Unknown** by design (clean-room). VeloRider3D defines and tunes its own original physics spec in [03-GAMEPLAY-PHYSICS-MECHANICS-SPEC.md](./03-GAMEPLAY-PHYSICS-MECHANICS-SPEC.md).
