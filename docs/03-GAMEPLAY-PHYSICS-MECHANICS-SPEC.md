# 03 — Gameplay, Physics, Scoring & Traffic AI Specification

All formulas below are **original clean-room mathematics** engineered to deliver authentic high-speed motorcycle feel, fair near-misses, and mathematically solvable traffic at **60 Hz fixed timestep** ($\Delta t = \frac{1}{60}\text{ s}$).

---

## 1. Coordinate System & Road Dimensions
- **Right-handed Y-up, meters.** Forward direction: **`-Z`**.
- **Road width:** 4 lanes × `3.6 m` = **`14.4 m`** total playable asphalt (`x ∈ [-7.2, +7.2]`).
  - Lane centers: `[-5.4, -1.8, +1.8, +5.4]`.
  - **One-Way mode:** all 4 lanes travel forward (`-Z`).
  - **Two-Way mode:** lanes `0, 1` (`x < 0`) are **oncoming traffic (`+Z`, Wrong-Way bonus zone)**; lanes `2, 3` (`x > 0`) travel forward (`-Z`).
- **Bike effective collider (AABB):** width `0.64 m`, length `2.05 m`, height `1.25 m`.

---

## 2. Longitudinal Physics (6-Speed Gearbox & Stat Mapping)

Each motorcycle has normalized stats `power`, `handling`, `braking` ∈ `[1..100]`, mapped linearly from base + upgrades:

- **Top speed (m/s):**
  $$v_{\max} = \frac{130 + 2.05 \cdot \text{power}}{3.6} \quad (\text{range } \approx 132\text{ km/h scooter to } 335\text{ km/h hyperbike})$$
- **Base peak acceleration ($m/s^2$):**
  $$a_{\text{peak}} = 4.2 + 0.088 \cdot \text{power}$$
- **Gear ratios (6 gears):** shift thresholds at `[0.18, 0.34, 0.50, 0.67, 0.84, 1.00] * v_max`.
  - Torque multiplier by normalized RPM $r \in [0.25, 1.0]$: $\tau(r) = 0.62 + 0.52 \cdot \sin(\pi \cdot r^{0.85})$.
  - Wheelie accel bonus (while actively wheeling): `1.06×` (`+6%` surge, capped at $1.04 \cdot v_{\max}$).
  - Slipstream accel bonus (inside wake cone): `1.12×`.
- **Aerodynamic drag & engine braking:**
  $$a_{\text{drag}} = 0.00048 \cdot v^2 + 0.35$$
- **Braking deceleration ($m/s^2$):**
  $$a_{\text{brake}} = (10.5 + 0.16 \cdot \text{braking}) \cdot \mu_{\text{weather}}$$
  where grip coefficient $\mu_{\text{weather}} = 1.00$ (`Dry`), $0.88$ (`Wet Rain`), $0.82$ (`Alpine Snow/Fog`).
- **Differential speed update (clamp `v ∈ [0, v_max * 1.06]`):**
  $$v_{t+1} = v_t + \big(u_{\text{thr}} \cdot a_{\text{peak}} \cdot \tau(r) - u_{\text{brk}} \cdot a_{\text{brake}} - a_{\text{drag}}\big) \cdot \Delta t$$

---

## 3. Lateral Steering, Lean Angle & Wheelie Balance

- **Lateral responsiveness ($m/s$):**
  $$v_{x,\max} = (4.8 + 0.065 \cdot \text{handling}) \cdot \mu_{\text{weather}} \cdot \Big(0.75 + 0.25 \cdot \min\big(1, \frac{v}{25}\big)\Big)$$
  Smoothed via critically damped spring (no jittery instant snap, yet crisp enough to thread gaps at `220 km/h`).
- **Banking / Lean Angle $\phi$:**
  $$\phi_{\text{target}} = -\text{clamp}(u_{\text{steer}}, -1, 1) \cdot \Big(0.18 + 0.28 \cdot \min\big(1, \frac{v}{45}\big)\Big) \quad \text{(max } \approx \pm 26.3^\circ\text{)}$$
  Camera roll equals `phi * settings.cameraLeanPercent` (user-adjustable `0%` to `100%` for motion-sickness comfort!).
- **Wheelie State Machine:**
  - Activates when `wheelieBtn` held AND `v >= 16.7 m/s (60 km/h)`.
  - Pitch climbs toward `targetPitch = +0.26 rad (15°)` at `1.2 rad/s`; soft wobble adds risk above `8 s` continuous wheelie; releasing drops smoothly back down with subtle front-fork compression bounce.
  - While wheeling, lateral steering authority drops to `0.68×` (authentic risk-reward!).

---

## 4. Sweeping Curves & Elevation (Anti-Monotony Road)

Road centerline at distance $s$:
- **Horizontal curvature:** $x_{\text{curve}}(s) = A_1 \sin(\omega_1 s) + A_2 \sin(\omega_2 s)$ (gentle highway arcs, max lateral offset `±14 m` over `400 m` so traffic sightlines stay `>= 120 m` clear).
- **Elevation hills:** $y_{\text{road}}(s) = H_1 \sin(\nu_1 s)$ (gentle `±3.5 m` crests; slope angle `< 3.5°`).
- **Invariant:** Every vehicle, prop, guardrail, and tire shadow evaluates `sampleRoad(z)` so **zero objects ever float or clip**.

---

## 5. Collision Rules: Glancing Scrape vs Fatal Crash

For every vehicle whose longitudinal range overlaps the bike (`|Δz| < (L_bike + L_veh) * 0.5`):
- Compute lateral overlap: $\text{overlap}_x = \frac{W_{\text{bike}} + W_{\text{veh}}}{2} - |x_{\text{bike}} - x_{\text{veh}}|$.
- Compute closing speed: $\Delta v = |v_{\text{bike}} - v_{\text{veh,signed}}|$ (`v_veh,signed` is negative for oncoming traffic!).
- **Case A — Fatal Crash:** $\text{overlap}_x \ge 0.18\text{ m}$ OR ($\text{overlap}_x > 0$ AND $\Delta v \ge 28\text{ km/h}$ AND impact hits front bumper zone). Triggers crash camera roll, crunch SFX, and results overlay.
- **Case B — Glancing Side-Scrape (Forgiving Skill Mechanic!):** $0 < \text{overlap}_x < 0.18\text{ m}$ AND hits side flank. Triggers metallic scrape SFX, burst of orange sparks, pushes bike `0.35 m` laterally clear, reduces speed by `18%`, resets active combo chain, **and lets the run continue** (`0.5 s` scrape cooldown).

---

## 6. Scoring, Close Overtakes, Slipstream & Wrong-Way

| Bonus Mechanic | Trigger Condition | Points / Cash / Time Reward |
| :--- | :--- | :--- |
| **Distance / Speed** | Continuous when `v > 0` | `points += v_kmh * 0.08 * dt` |
| **Close Overtake (`>100 km/h`)** | Passing vehicle with `v >= 100 km/h` and lateral clearance `<= 0.85 m` (once per vehicle ID) | `+100 pts * combo`, `+$25 * combo`, **`+0.6 s`** in Time Trial |
| **High-Speed Overtake (`>150 km/h`)** | Passing closely at `>= 150 km/h` | `1.5×` overtake reward + louder Doppler whoosh |
| **Combo Chain** | Another close overtake within `3.0 s` | Increments `combo` up to **`10×`** |
| **Wrong-Way Lane** | In oncoming lane (`x < 0`) during Two-Way mode while `v >= 80 km/h` | **`2.0×`** live multiplier on distance & overtake rewards |
| **Wheelie Hold** | Active wheelie (`>= 60 km/h`) | `+40 pts/s`, `+$12/s` + `+6%` accel surge |
| **Slipstream Draft-Snap** | Behind same-direction vehicle (`8 m <= Δz <= 26 m`, `|Δx| <= 1.2 m`) for `>= 0.7 s` | `+12%` acceleration boost until exiting wake (`Draft Ready` glow) |

---

## 7. Solvable Traffic AI Spawner & Horn Mechanic

### 7 Vehicle Archetypes
| Archetype | Width (m) | Length (m) | Height (m) | Speed Range (km/h) | Lane Rules |
| :--- | :---: | :---: | :---: | :---: | :--- |
| Compact | 1.72 | 3.85 | 1.45 | 62–92 | Any lane |
| Sedan | 1.82 | 4.50 | 1.45 | 70–108 | Any lane |
| Sport Coupe | 1.88 | 4.45 | 1.28 | 95–138 | Fast/inner lanes |
| SUV | 1.98 | 4.85 | 1.82 | 68–102 | Any lane |
| Pickup | 2.02 | 5.20 | 1.86 | 62–95 | Outer/mid lanes |
| Box Truck | 2.38 | 7.60 | 3.15 | 52–74 | Rightmost/slow lane |
| Coach Bus | 2.48 | 11.40 | 3.30 | 56–78 | Rightmost/slow lane |

### Solvable-Corridor Invariant (Never Unfair Walls)
- Before spawning any vehicle at window `[z, z + 18 m]`, the spawner simulates occupying lanes `0..3`.
- **Hard rule:** At least **one lane** (or adjacent seam gap `>= 1.45 m`) MUST remain open within every `22 m` longitudinal slice (accounting for relative speed closures!). If a candidate spawn would close the last escape gap, it is discarded or shifted forward.
- **Turn-Signal Telegraph:** Vehicles changing lanes blink amber on the target side for **`1.1 s`** before moving laterally over `1.6 s`.
- **Horn / High-Beam (`H` / `Space` / `L`):** Projects a `45 m` forward cone in the player's current lane. Any same-direction non-bus vehicle ahead checks if an adjacent lane is free and politely begins shifting out within `0.4 s` (with blinker telegraph). Cooldown: `2.0 s`.
