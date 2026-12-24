# 04 — 3D Visuals, First-Person Cockpit & Biome Spec

Art direction: **Clean stylized motorsport realism** — crisp silhouettes, readable traffic at `120+ m`, rich sky-to-fog atmospheric depth, and low draw-call procedural geometry tailored for integrated GPUs (`Intel Iris Plus G1`).

---

## 1. First-Person Cockpit Hierarchy (`src/game/cockpit.ts`)

Framed across the **bottom ~32–36%** of the viewport (keeps the entire forward highway cone unobstructed):

```text
BikeRoot (x, y_road, z, yaw, roll_lean, pitch_wheelie)
├── FairingShell (paintColor, clearcoat sheen, windscreen tint)
├── TripleClamp & ForkCaps (brushed aluminum metallic)
├── HandlebarGroup (steers ±12° visually)
│   ├── LeftGrip + ClutchLever + LeftGlove (gloveColor, knuckle accents)
│   ├── RightGrip (rotates 0°→65° with throttle!) + BrakeLever (squeezes on brake!) + RightGlove
│   ├── LeftMirrorHousing + LiveMirrorQuad (toggleable 256×128 RT)
│   └── RightMirrorHousing + LiveMirrorQuad (toggleable 256×128 RT)
├── DashCluster (CanvasTexture 512×256 updated only when speed/rpm/gear changes)
│   ├── Primary Speed Digit (KM/H or MPH, amber glow >= 100 km/h)
│   ├── Curved RPM Bar (cyan -> amber -> redline shift flash)
│   ├── Gear Badge (N, 1..6)
│   └── Mini Indicators: High-Beam blue icon, Turn/Horn pulse, Wheelie amber icon
└── HeadlightBeamCone (visible in Sunset/Night/Fog moods)
```

- **Bike Archetype Cockpit Variations:** Scooter (upright flat bars, tall screen, simple LCD), Street Naked (wide bars, round TFT), Cruiser (swept chrome bars, twin analog dials), Superbike (clip-ons, angled race fairing, dual-bar shift light), Adventure (handguards, tall rally tower).

---

## 2. Procedural Low-Draw-Call Traffic Fleet

All traffic vehicles share **7 clean modular low-poly meshes** rendered via **`THREE.InstancedMesh`** (total `<= 15` draw calls for 40+ vehicles):
- Body shell (per-instance color variation from realistic curated automotive palette: pearl white, slate silver, charcoal, crimson, cobalt, desert gold, olive, taxi yellow).
- Tinted cabin glass, dark tire wheels, contact blob shadow underneath (`multiply` quad — zero shadow-map cost!).
- Emissive front headlights (white/warm), rear brake/tail bars (crimson, brighter when braking), and **left/right amber turn-signal quads** (blinking at `2.2 Hz` during `1.1 s` pre-lane-change telegraph).

---

## 3. 4 Biomes × 3 Lighting Moods × 3 Weather States

### 3.1 Biomes (Road, Guardrails, Horizon & Instanced Props)
| Biome | Road Surface | Roadside Architecture & Props (`InstancedMesh`) | Horizon Silhouette |
| :--- | :--- | :--- | :--- |
| **Interstate Highway** | Dark weathered asphalt + white dashes + yellow shoulder | Concrete Jersey barriers, overhead green gantries, light poles, pine groves | Rolling foothills |
| **Sunbaked Desert** | Dusty warm tarmac + pale lane stripes | Red rock mesas, saguaro cacti, mile markers, wooden fences, heat shimmer haze | Layered canyon ridges |
| **Neon Metro City** | Crisp urban charcoal + crosswalk/overpass markers | Mid-rise glass/concrete tower blocks, lit billboards, streetlights, bridge trusses | Dense stepped skyline |
| **Alpine Winter** | Cold slate road + frosted shoulders | Guardrail snowbanks, tall snow-tipped pines, tunnel arches, warning chevron signs | Sharp snow-capped peaks |

### 3.2 Time-of-Day Lighting Matrix
| Mood | Key Sun / Moon Light | Fog Color & Density | Specials |
| :--- | :--- | :--- | :--- |
| **Morning Crisp** | Warm-white angled `32°` (`#FFF3DC`), hemisphere sky blue | Pale sky mist (`near: 65 m, far: 260 m`) | Crisp long shadows, sharp contrast |
| **Golden Sunset** | Low amber `11°` (`#FFA45B`), violet-blue bounce fill | Warm peach-indigo (`near: 55 m, far: 240 m`) | Dramatic silhouette rim glow |
| **Neon Night** | Cool moonlight (`#8FB2FF`) + strong ambient lift so road stays legible | Deep slate-navy (`#0C1220`, `near: 40 m, far: 200 m`) | Active headlight cone, bright red tail-light trails, city emissive windows |

### 3.3 Dynamic Weather States
- **Dry:** Grip `1.00×`, full visibility.
- **Wet Rain:** Grip `0.88×`, darker slightly glossy asphalt (`roughness: 0.35`), instanced angled rain streaks (`400` streaks on Low, `900` on High), muted sky tint.
- **Alpine Fog / Snow:** Grip `0.82×`, closer atmospheric fog (`far: 150 m`), soft drifting snow particles (`250–600`).

---

## 4. Toggleable Live Rear-View Mirror
- **Low Preset (Default on weak iGPUs):** Static tinted glass + tiny glowing rear-threat chevron dot on mirror rim (costs `0 ms`).
- **Medium / High Preset (or manual toggle):** Dedicated backward-facing `PerspectiveCamera` rendering into a shared **`256×128` WebGLRenderTarget** every **2nd frame (`30 Hz`)**, showing oncoming/trailing headlights and distance accurately (`<= 1.8 ms` GPU cost).
