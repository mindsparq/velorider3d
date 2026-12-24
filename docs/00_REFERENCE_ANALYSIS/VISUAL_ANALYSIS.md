# 00 — Visual Analysis of the Reference Folder

**Scope:** the 8 contact sheets in `/tmp/opencode/bike-ref/` built from the 71 JPEGs in `/home/mindsparq/Pictures/Bike/`.
**Method:** black-box visual reading only. Every statement is tagged **Observed** (visible in the sheets), **Inferred** (reasoned UX explanation) or **Unknown** (cannot be confirmed from the folder).

> This document describes **patterns**, not assets. No image, model, logo, brand name or UI screen from the folder is reproduced in the game.

---

## 1. Camera & Framing (Observed)

1. **Cockpit-first is the dominant riding view** across `root_1`, `a_1`, `m_1`. The camera sits roughly at rider eye level (~1.2–1.4 m above the road), slightly behind the handlebars.
2. **Foreground frame is built by the bike itself**: handlebar grips, gloved hands, fork tops, mirrors on stalks, a tinted fly-screen and the dashboard cluster. The lower 30–40 % of the frame is motorcycle; the road vanishing point sits above centre.
3. **Mirrors are placed asymmetrically** left/right at the upper-third corners and show a real reflected scene (road + following vehicles) rather than a static icon.
4. **Chase / cinematic shots** (`root_1` `2.jpeg`, `a_1` `a2/a3/a8.jpeg`, `s_1` `s1/s5.jpeg`) place the bike on the centre third with strong lean angle, low camera height and long-lens compression of the scenery.
5. **Garage/showroom renders** (`m_1` rows 1–2, `br_1`) use a neutral studio cyclorama, soft key light from upper-left, cool rim light and a soft contact shadow under the tyres — the bike reads as a product silhouette first, paint second.

**Inferred UX value:** the bike foreground instantly communicates "you are the rider", hides the unpainted road edge, frames speed, and lets HUD elements sit in calm corners (speed top-right, mini-map/telemetry mid-left or bottom).

---

## 2. Environment, Colour & Mood (Observed)

| Pattern | Evidence in sheets | Example frames |
| :--- | :--- | :--- |
| Warm golden-hour default | Amber sky, long shadows, warm asphalt, golden rim light | `root_1` `1/5/9.jpeg`, `a_1` `a3/a6.jpeg`, `s_1` `s12.jpeg` |
| Cool rainy/night contrast | Deep blue-teal shadows, wet-road specular streaks, cyan/magenta light accents, red tail-lights blooming | `s_1` `s3/s10/s13.jpeg`, `root_1` `7.jpeg` |
| Alpine/snow cold palette | White terrain, grey rock, muted sky, dark green conifers | `s_1` `s1/s11/s5.jpeg`, `root_1` `CUZ-…` |
| Desert/canyon light | Sandstone mesas, warm dry haze, saturated orange rock | `a_1` `a5.jpeg`, `s_1` `s12.jpeg` |
| City skyline depth | Tall glass towers receding into haze, elevated road/overpasses | `root_1` `2/3.jpeg`, `s_1` `s10/s2.jpeg` |
| Vegetation framing | Palm rows, conifer lines, tree tunnels along highway edges | `root_1` `10.jpeg`, `s_1` `s8.jpeg` |

**Inferred UX value:** each biome is identified by **one strong colour temperature + one skyline silhouette** (palms/city towers/mesas/conifers). Weather is readable from **road reflectivity and light bloom**.

---

## 3. Bike, Rider & Gear (Observed)

- Bikes are **fully faired sport bikes** with strong colour blocking: one saturated hero paint (green, red, orange, blue, yellow) against carbon/black mechanical parts.
- Rider renders (`br_1`, `br_2`) show **full race suits** with modular colour panels (shoulders, forearms, knees, shins), dark visors and gloves; some riders are shown standing or running for character sheets.
- Showroom renders show **paint response under soft studio light** with metallic/grey clay variants used for shape studies.
- Asset boards (`a_1` `br10.jpeg`) include **grey-box / wireframe** breakdowns of bike + rider proportions.

**Inferred UX value:** garage customisation reads best when **one paint swatch recolours the dominant fairing** while mechanical parts stay neutral, and when the rider suit picks up the same accent colour.

---

## 4. HUD & Typography (Observed)

- **Sparse overlays** during riding: speed number with unit (top-right in mobile cockpit shots), small circular mini-map (top-left), thin progress bar, large digital timer.
- **Analog + digital hybrid clusters** inside the dashboard (round tach arc + small LCD rectangle).
- **HUD accents are saturated but small**: amber/yellow for speed, cyan for progress/focus, red only for damage/crash.
- Cockpit close-ups (`m_1` `m15.jpeg`, `m2.jpeg`, `m6.jpeg`) show **real switches, hazard buttons and a centred TFT** — the dash is a physical object, not a flat overlay.

**Inferred UX value:** the HUD should feel like **telemetry instruments**, not a web dashboard: dark glass panels, tabular numerals, one accent colour per data type, and never covering the road vanishing point.

---

## 5. Traffic, Roads & Pedestrians (Observed)

- `c_1` shows **multi-lane highways** (3–4 lanes + shoulder), bus/lorry/car mix, concrete barriers, street lamps, overhead gantries.
- `c_1` `c2.jpeg` shows a **city street with a zebra-striped crosswalk and pedestrians on the pavement/sidewalk** — this is the only pedestrian/crosswalk evidence in the folder.
- Roads are clean, high-contrast asphalt with strong lane markings; wet variants carry vertical streak reflections.
- Scenic corridors include cliffs (`a_5.jpeg`), guard-rails, power lines and distant ridges.

**Inferred UX value:** traffic density should feel busy but lane-legible; crosswalks are a natural **"slow down / protect people"** beat in a highway game.

---

## 6. What the Reference Does NOT Show (Observed Absence)

- No combat, no weapons, no drones or hostile targets.
- No health/shield/nitro meters, no lock-on reticle, no pickup objects (coins/power-ups), no jump ramps.
- No mission list, garage economy or settings screens that we could inspect at readable resolution.
- No official logos or trademarks are carried into our project by design.

---

## 7. Transferable Principles (Synthesis)

1. **Cockpit is the hero view** — keep it the default first camera, with a physical dash and mirror.
2. **One biome = one colour temperature + one silhouette.**
3. **Warm vs cool duality** drives mood more than texture detail.
4. **Satellite HUD**: instruments hug the corners; the centre belongs to the road and lock reticle.
5. **Crosswalks with pedestrians** deserve a distinct visual language (zebra paint + warning amber) and **avoidance-only** gameplay.
6. **Showroom lighting** (soft key + cool rim + contact shadow) sells paint and bike detail in the garage.
7. **Everything missing from the reference** (combat, pickups, stunts, vitals, Riot Ops) is our **own original expansion**, built to the same "instrument-panel" visual language.

These principles map to concrete implementation choices in `DESIGN_DECISIONS.md` and `REFERENCE_MAPPING.md`.
