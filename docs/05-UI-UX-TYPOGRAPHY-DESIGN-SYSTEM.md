# 05 — UI/UX, Typography & Design System

Aesthetic direction: **Precision Motorsport Telemetry** — dark carbon-slate glass overlays (never pure `#000`), high-visibility amber/cyan/crimson signal cues, razor-sharp `tabular-nums` alignment, and **zero AI-slop defaults** (no purple gradients, no uniform card soup, no decorative eyebrows).

---

## 1. Typography System (Latin + Nepali Devanagari)

| Role | Font Family (Free OFL) | Weight | Size (`clamp()`) | Line Height | Usage |
| :--- | :--- | :---: | :--- | :---: | :--- |
| **Display / Speed** | `Chakra Petch` (with system fallback) | 600–700 | `clamp(1.9rem, 3.2vw, 3.2rem)` | `1.05` | Title logo, big telemetry readouts, race countdown |
| **UI / Body (Latin)** | `IBM Plex Sans` | 400–600 | `clamp(0.95rem, 1vw, 1.05rem)` | `1.50` | Menus, mission text, settings labels |
| **UI / Body (Nepali `ne`)** | `Mukta` *(Devanagari + matching Latin)* | 400–600 | Same base | **`1.65` (+15%)** | Zero letter-spacing, zero fake italic/bold, `lang="ne"` |
| **Telemetry / Numbers** | `JetBrains Mono` | 500–700 | `clamp(1rem, 1.2vw, 1.25rem)` | `1.20` | `tabular-nums` for speed, timer, combo, cash, FPS |

- **Total font budget:** `< 90 KB` self-hosted/subsetted WOFF2 (graceful system fallback if offline).
- **Minimum readable HUD size:** `16–18 px` at `1280×720`, scaling smoothly down to `360 px` mobile width.

---

## 2. Color Tokens (Summary of `design-tokens/design-tokens.json`)

- **Surfaces:** Carbon Canvas `oklch(16% 0.012 245)` · Panel Surface `oklch(22% 0.016 245 / 88%)` · Elevated `oklch(28% 0.018 245)` · Hairline Border `oklch(38% 0.018 245)`.
- **Text:** Primary `oklch(96% 0.008 245)` (`>13:1` contrast) · Muted `oklch(74% 0.012 245)` (`>6.5:1`).
- **Semantic Motorsport Accents:**
  - **Primary / Active / `>100 km/h` Bonus:** Telemetry Amber `oklch(78% 0.17 72)`
  - **Slipstream / Cool Telemetry / Info:** Track Cyan `oklch(76% 0.14 215)`
  - **Danger / Wrong-Way / Brake / Crash:** Signal Crimson `oklch(62% 0.22 26)`
  - **Reward / Complete / Cash:** Checkered Green `oklch(74% 0.16 150)`
- **Radius Hierarchy:** `4px` gauges/inputs · `8px` buttons/panels · `16px` modal sheets · `999px` status pills.
- **High-Contrast Mode:** Pure `#000` surfaces, `#FFF` text, `#FFD400` active borders, zero blur.

---

## 3. Screen-by-Screen UX Spec (All 6 Screens)

1. **Title / Quick-Entry Garage (Instant Interactive Backdrop):**
   - Full-viewport live 3D garage orbit of the selected bike.
   - Left/Bottom clean rail: Brand mark `VeloRider`, primary button **`RIDE`** (Enter), secondary tabs: `Garage`, `Career`, `Modes`, `Settings`.
   - Zero pop-ups, zero ad banners, instant cash & level indicator in top-right.
2. **3D Showroom Garage (`Garage`):**
   - Bike carousel (arrows / swipe / `A`/`D`), clear **3 stat bars** (`Power`, `Handling`, `Braking`) showing **live green delta preview** when hovering an upgrade!
   - One-click **Paint swatch** & **Rider Glove swatch** (previewed live on the 3D cockpit).
   - Real physical tooltip numbers (`Top Speed: 218 km/h`, `0–100: 3.4 s`).
3. **Mode & Environment Selector:**
   - Cards for `Career`, `Endless`, `Time Trial`, `Free Ride`, `Rival Pursuit`.
   - Compact toggles: `1-Way / 2-Way`, Biome (`Highway / Desert / City / Winter`), Time (`Morning / Sunset / Night`), Weather (`Dry / Rain / Snow`).
4. **In-Race Minimal HUD (Keeps 85%+ View Clear):**
   ```text
   ┌───────────────────────────────────────────────────────────┐
   │ [SCORE 14,250]   [TIME 00:42.8 +0.6s]     [CASH $1,240]  │
   │ [MISSION: 12/20]                        [60 FPS] [II]    │
   │                                                           │
   │              (Clear First-Person Highway)                 │
   │       +100 CLOSE! x4 (amber transient popup, 1.0s)        │
   │                                                           │
   │ [WRONG WAY 2×]                        [UNIT: 148 KM/H]   │
   │ [WHEELIE] [DRAFT]                      [GEAR 4 | H:HORN] │
   └───────────────────────────────────────────────────────────┘
   ```
   - On touch devices, clean low-opacity side throttle/brake/steer pads appear automatically.
5. **Post-Run Telemetry & Results Overlay:**
   - Headline (`Run Complete` / `Crashed` / `Time Up` — never apologetic).
   - **SVG Speed-over-Time Sparkline** (showing peak speed & `100 km/h` zone line).
   - Clean itemized earnings: Distance + Close Overtakes + Wrong-Way + Wheelie + Slipstream + Mission Stars = Total `$`.
   - Primary CTA: **`Ride Again [R]`** (`< 0.3 s` instant reset) · Secondary: `Garage [G]`.
6. **Tabbed Settings (Live Preview):**
   - `Controls` (Keyboard remap, Touch layout, Gamepad deadzone)
   - `Graphics` (`Low / Med / High`, `50–100%` Resolution Scale, Live Mirror toggle, FPS Cap, VSync hint)
   - `Comfort & Access` (`Camera Lean 0–100%`, `FOV 60–95°`, `Screen Shake 0–100%`, `KM/H ↔ MPH`, High-Contrast, Colorblind labels)
   - `Audio` (Master, Engine, SFX/Wind, Mute)
   - `Language & Data` (`English / नेपाली`, Export/Import Save JSON, Reset Progress with confirm)

---

## 4. Microcopy & Accessibility Floor
- Active verbs throughout: `Upgrade (+$400)`, `Ride Again`, `Export Save`, `Reset Defaults`.
- Consistent names: button says `Pause`, overlay title says `Paused`.
- WCAG 2.2 AA: `>= 4.5:1` contrast, color **always** paired with icon + text (e.g., `▲ WRONG WAY 2×`), visible `:focus-visible` `3 px` amber ring, `prefers-reduced-motion` honoured automatically.
