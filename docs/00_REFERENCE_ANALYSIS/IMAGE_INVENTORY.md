# 00 — Reference Image Inventory

**Reference folder (read-only source):** `/home/mindsparq/Pictures/Bike/`
**Contact sheets used for review:** `/tmp/opencode/bike-ref/` (regenerable thumbnail montages; not shipped)
**Date reviewed:** 2026-12-23
**Label legend:** **Observed** = directly visible in the files; **Inferred** = reasoned interpretation; **Unknown** = not verifiable from the folder.

---

## 1. Folder-Level Facts (Observed)

| Property | Value |
| :--- | :--- |
| Total files | **71** image files (no sub-folders, no text/JSON/licence files) |
| Formats | `.jpeg` only (71/71) |
| Total size | **12.29 MB** (`13M` on disk) |
| Per-file size | min `24.4 KB` · median `122.0 KB` · max `993.1 KB` |
| Provenance | No author, licence, or source metadata is bundled in the folder → **Unknown** |
| Nature of content | Screenshots, key art and 3D renders harvested from **multiple different motorcycle games and asset stores** (captions in the montage reference file names such as `1.jpeg …`, `a1.jpeg …`, `br1.jpeg …`, `m1.jpeg …`) |

> **Clean-room rule applied:** every file in this folder was treated as **reference data only**. No pixel, mesh, texture, logo, rider likeness, brand name or UI layout was copied into `VeloRider3D`. The folder is never bundled or read by the game.

---

## 2. Review Sheets Built From the Folder (Observed)

Each sheet is a labelled contact sheet (1920 px wide, dark background) built to review the 71 files efficiently. The original 71 files were not modified.

| Sheet | Dimensions | Files shown | Dominant content (Observed) |
| :--- | :---: | :---: | :--- |
| `root_1.jpg` | 1920×978 | 12 | Mobile/PC **first-person cockpit** riding shots (`1.jpeg`, `4–7.jpeg`, `9–11.jpeg`), third-person highway riding (`2.jpeg`, `3.jpeg`), showroom bike (`8.jpeg`), scenic road art (`CUZ-…`) |
| `a_1.jpg` | 1920×978 | 12 | **Cockpit first-person + third-person racer** shots (`a1–a10.jpeg`), including a top-down **bike wireframe/rig helper** (`br10.jpeg`) and close-up red fairing (`a9.jpeg`) |
| `br_1.jpg` | 1920×978 | 12 | **Rider & bike character renders** on neutral studio backdrops (full-body rider poses, riders on sport/naked/dirt bikes, grey bike renders) |
| `br_2.jpg` | 1920×652 | 8 | More rider/bike studio renders and reference-board grids (partially reviewed for gear colour blocks and rider proportions) |
| `c_1.jpg` | 1920×652 | 5 | **Traffic & street environment** renders: aerial highway traffic (`c1.jpeg`), city street with buses **and a zebra crosswalk with pavement pedestrians** (`c2.jpeg`), highway bend traffic (`c3.jpeg`), service road trucks (`c6.jpeg`), downtown tower street (`c7.jpeg`) |
| `m_1.jpg` | 1920×978 | 12 | **Motorcycle asset renders & showrooms** (clay/grey sport bikes, showroom line-ups, detailed cockpit close-ups like `m15.jpeg`, `m2.jpeg`, `m6.jpeg`) |
| `m_2.jpg` | 1920×326 | 4 | Wide banner-style bike renders / night city compositions |
| `s_1.jpg` | 1920×978 | 10 | **Riding/environment mood boards**: wet alpine road (`s1.jpeg`), rainy city street (`s10.jpeg`), snow mountain pass (`s11.jpeg`), dry desert highway rider (`s12.jpeg`), rainy night highway (`s3.jpeg`), city junction (`s2.jpeg`, `s4.jpeg`), alpine vista with rider (`s5.jpeg`), forest road (`s8.jpeg`) |

**Coverage:** the 8 sheets were reviewed in full for visual patterns; per-file inspection of all 71 originals was **not** performed (the montage is sufficient for an inventory and pattern study). Category counts below are therefore **approximate / Inferred from the sheets**.

---

## 3. Approximate Content Categories (Inferred from Sheets)

| Category | Share of sheets | Typical subjects | Used for |
| :--- | :---: | :--- | :--- |
| First-person cockpit riding | ~35 % | Handlebars, gloved hands, TFT/dial dash, mirrors, fork tops, screen | Cockpit hierarchy, dash readability, mirror placement |
| Third-person / cinematic riding | ~20 % | Rider + bike on highway, canyon, track, city | Chase & cinematic camera framing, rider lean silhouette |
| Bike showroom / asset renders | ~20 % | Neutral or studio backdrops, clay/grey/painted sport bikes, showroom rows | Garage/showroom lighting, paint response, silhouette |
| Rider & gear character renders | ~15 % | Full-body riders in race suits, helmets, standing/running poses | Rider gear colour blocking, rider proportions |
| Crosswalks & street traffic scenes | ~8 % | Zebra-striped crosswalks, buses, cars at city junctions, pavement pedestrians | Marked crosswalk visual language, pedestrian safety framing (avoidance only) |
| Environment / road vista art | ~18 % | Sweeping highway, canyon, palms, alpine snow, wet night roads, forest curves | Road curvature, horizon depth, biome × mood × weather identity |

---

## 4. What Is NOT in the Reference Folder

- No reference images of hostile drones, energy blasters, power-up pickups, shield/health bars, ramps or a lock-on reticle were found in the reviewed sheets (**Observed absence**). The folder does show road traffic, crosswalks with pedestrians, wet/night/snow weather and showroom bikes.
- The **Road Riot Evolution** combat/pickup/jump systems were therefore designed from an **original action-arcade brief** (see `01_GAME_DESIGN/ROAD_RIOT_EVOLUTION_SPEC.md`) and are labelled **Original / Inferred** in `DESIGN_DECISIONS.md`, not attributed to the reference folder.
- No reference source files, PSD/FBX/GLB, audio, fonts or code exist in the folder (JPEG only).

---

## 5. Handling & Storage

- Reference files stay outside the project tree and are **excluded from `dist/`, the Tauri bundle and the desktop sync**.
- Review montages live under `/tmp/opencode/bike-ref/` and are not part of the deliverable.
- Gameplay screenshots produced by this project live under `docs/screenshots/` and are 100 % renders of our own procedural Three.js scenes.
