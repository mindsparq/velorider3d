# 02 — 8-Axis Gap Matrix & "Better-than-Original" Upgrade Backlog

Goal: Don't make a copy of *Traffic Rider* — build a faster, fairer, sharper, more comfortable, and richer first-person motorcycle game that runs at a locked **60 FPS on a budget PC**.

---

## 1. 8-Axis Gap Matrix (Score 0–5)

| Axis | *Traffic Rider* (Original, Observed/Inferred) | VeloRider3D (Target) | How We Measure Improvement |
| :--- | :---: | :---: | :--- |
| **Speed** | 3.5 | **5.0** | Cold boot `< 1.5 s`, instant `< 0.3 s` restart (`R` key), zero ad/popup waits |
| **Clarity** | 3.5 | **4.8** | Crisp `100 km/h` amber cockpit ring, readable blinker telegraphs, plain telemetry bars |
| **Craft** | 4.0 | **4.7** | Sweeping curves + hills, live mirrors, wet rain reflections, cohesive OKLCH HUD |
| **Accessibility** | 2.5 | **4.8** | Motion-sickness sliders, `KM/H ↔ MPH`, WCAG 2.2 AA, colorblind cues, English + Nepali UI |
| **Power** | 3.0 | **4.7** | Keyboard + Touch + Gamepad, Ghost replay, speed sparkline, JSON save export/import |
| **Trust** | 2.0 | **5.0** | Zero IAP paywalls, zero pop-ups, zero tracking, offline-first local storage |
| **Reach (Budget PC)** | 3.5 | **5.0** | Locked 60 FPS on `Intel i3 / Iris Plus G1 / 8–10 GB RAM`, `< 15 MB` web build, optional Tauri app |
| **Delight** | 4.2 | **4.9** | Slipstream draft-snap, glancing scrape forgiveness, dynamic weather, Rival Pursuit mode |

**Average Score:** Original `3.28 / 5.0` → VeloRider3D Target **`4.86 / 5.0`**.

---

## 2. Ranked "Better-than-Original" Backlog

Ranked by **`Score = (User Pain × Frequency) ÷ Effort`** (each factor 1–5; higher ships first):

| Rank | Feature / Upgrade | Gap Axis | Pain | Freq | Effort | Score | Phase |
| :---: | :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| 1 | **Zero-Paywall, Skill-Rewarded Economy** (no pop-ups, `15–25 min`/tier) | Trust | 5 | 5 | 1 | **25.0** | P7 |
| 2 | **Instant `< 0.3 s` `R`-Key Restart + Zero-Lag HUD** | Speed | 4 | 5 | 1 | **20.0** | P4 |
| 3 | **Motion-Comfort Sliders (`Lean %`, `FOV`, `Shake %`) + `KM/H ↔ MPH`** | Accessibility | 4 | 4 | 1 | **16.0** | P8 |
| 4 | **Glancing Side-Scrape Forgiveness** (sparks + speed drop instead of unfair pixel crash) | Delight | 4 | 5 | 2 | **10.0** | P4 |
| 5 | **Sweeping Curves & Gentle Rolling Hills** (ends straight-road monotony) | Craft | 4 | 5 | 2 | **10.0** | P3 |
| 6 | **Budget-PC Auto-Scaling (`Low/Med/High` + `50–100%` Res Scale)** | Reach | 4 | 5 | 2 | **10.0** | P1 |
| 7 | **Slipstream Draft-Snap Boost** (tuck behind cars -> surge -> overtake combo) | Delight | 3 | 5 | 2 | **7.5** | P4 |
| 8 | **Solvable-Corridor Traffic AI + `1.1 s` Blinker Telegraphs** | Clarity | 4 | 5 | 3 | **6.7** | P3 |
| 9 | **Post-Run Telemetry Sparkline + Personal-Best Ghost Marker** | Power | 3 | 4 | 2 | **6.0** | P7 |
| 10 | **English + Nepali (`नेपाली`) Bilingual UI (Devanagari shaped)** | Accessibility | 3 | 4 | 2 | **6.0** | P8 |
| 11 | **Toggleable Live Rear-View Mirror** (`Off` on Low, 30 Hz on Med/High) | Craft | 3 | 4 | 3 | **4.0** | P6 |
| 12 | **Dynamic Weather (`Dry`, `Wet Rain` 0.88× grip, `Alpine Fog/Snow`) + 5th Mode `Rival Pursuit`** | Craft / Delight | 3 | 4 | 3 | **4.0** | P6–P7 |

---

## 3. Side-by-Side Proof Table Template (Fill in Phase 8)

| Metric | *Traffic Rider* Baseline (Public/Inferred) | VeloRider3D Measured |
| :--- | :---: | :---: |
| Cold boot to garage | ~4–8 s (mobile) | *Measure in P8 (`< 1.5 s` target)* |
| Crash → retry | ~3–6 s (+ potential promo prompt) | *Measure in P8 (`< 0.3 s` target)* |
| Frame rate (target PC Low/Med) | N/A (iOS/Android only) | *Measure avg FPS & 1% low on i3 / Iris G1* |
| Draw calls / Triangles | Unknown | *Target `< 80` draws / `< 150k` tris* |
| Monetization pop-ups | Frequent (review pain point) | **0** |
| Real working mirrors | No (cosmetic) | **Yes (toggleable)** |
| Comfort sliders (Lean/FOV/Shake) | Limited | **Full (`0–100%`)** |
| Unit switch (`KM/H ↔ MPH`) | Limited | **Instant toggle** |
| Bilingual Nepali UI | No | **Yes (`EN / NE`)** |
| Local JSON save export | No | **Yes** |
