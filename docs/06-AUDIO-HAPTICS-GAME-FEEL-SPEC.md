# 06 — Procedural Audio, Haptics & Game-Feel ("Juice") Spec

Zero multi-megabyte MP3 downloads: every sound is synthesized live via the **Web Audio API**, giving crisp, RPM-responsive motorcycle acoustics with **~0 KB asset footprint**.

---

## 1. Engine Exhaust Synthesizer (`src/game/audio.ts`)

Signal chain:
`[Osc1 (sawtooth) + Osc2 (triangle, sub/detuned)] -> [Soft Waveshaper Exhaust Grit] -> [Dynamic Bandpass Formant Filter] -> [Load-Controlled GainNode] -> [Master Compressor]`

### 4 Distinct Cylinder Profiles
| Profile | Bikes Using It | Base Freq @ Idle | Harmonics / Grit | Character |
| :--- | :--- | :---: | :--- | :--- |
| **Single-Cylinder Thumper** | Scooters / Commuter | `28 Hz` | Strong sub + pulsed AM chopper | Soft urban buzz |
| **Parallel-Twin** | Street / Naked / ADV | `42 Hz` | Dual detuned saw (`+4 cents`) | Punchy mid-range bark |
| **V-Twin Cruiser** | Cruiser / Chopper | `32 Hz` | Asymmetric dual pulse + deep low-pass | Heavy low rumble |
| **Inline-4 Superbike** | Sport / Hyperbike | `68 Hz` | Clean high-harmonic scream (`2x, 3x`) | Iconic high-RPM shriek |

- **Gear-shift audio:** Brief `85 ms` throttle-cut dip on upshift + subtle exhaust pop burst (`bandpass noise`, `420 Hz`).
- **Load sensitivity:** Opening throttle brightens filter cutoff (`450 Hz -> 2200 Hz`) and adds `+25%` warmth; coasting closes filter smoothly.

---

## 2. Environmental & Feedback SFX

| Sound Event | Synthesis Method | Dynamic Mapping |
| :--- | :--- | :--- |
| **Wind Rush** | Filtered pink/white noise (`bandpass`) | Gain scales with $v^2$; center freq `300 -> 1400 Hz` |
| **Close-Overtake Whoosh (`>100 km/h`)** | Stereo-panned noise sweep (`PannerNode`) | Left/right pan matches passed car side; pitch & vol scale with $\Delta v$ |
| **Dual-Tone Horn (`H` / `Space`)** | `410 Hz + 515 Hz` sawtooth pairs through low-pass | `0.35 s` punchy motorcycle horn |
| **Glancing Side-Scrape** | High-passed metallic noise + resonant ring | `0.28 s` burst synchronized with orange sparks |
| **Fatal Crash** | Low-frequency thud (`90 -> 28 Hz`) + crunch noise | `0.65 s` impact, engine cuts to silence |
| **Combo Chime / Coin** | Subtle rising harmonic triad (`523 -> 1046 Hz`) | Pitch steps up per combo tier `1x..10x` |
| **Rain Ambience** | Gentle high-shelved pink noise | Active only in `Wet Rain` weather |

---

## 3. Game Feel & Comfort-Gated Camera Physics

- **Dynamic FOV Warp:** Base FOV (`75°` default, user `60°–95°`) expands up to `+14°` smoothly as speed climbs from `100 -> 300 km/h` (multiplied by `settings.comfortFovWarp`).
- **Steering Lean:** Smoothly damped roll angle matching bike banking (scaled by `settings.cameraLeanPercent`, `0%` = flat horizon for zero motion sickness!).
- **Micro Screen Shake:** Small decaying jitter above `200 km/h`, during close overtakes, scrapes, or crashes (scaled by `settings.screenShakePercent`, `0%` disables completely).
- **Slipstream Feel:** Subtle forward camera pull + soft low wind hum while tucked inside wake, releasing with a crisp snap upon exit.
- **Audio Safety:** Unlocks cleanly on first click/key gesture; includes Master / Engine / SFX / Mute sliders saved automatically.
