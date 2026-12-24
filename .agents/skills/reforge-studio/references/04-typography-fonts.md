# Typography & Fonts

## Rules (from Anthropic frontend-design + *The Elements of Typographic Style*)
- Typography carries the personality. Use **one family, or two that are clearly distinct.**
- Choose the typeface deliberately for this subject. Don't fall back on the habitual default.
- Set a clear **type scale** with intentional weights, widths, and letter-spacing.
- When type is the headline or hero, treat the type itself as the design element.
- Line length: **45–75 characters** (aim for about 66). Never above 80 for body text. Serif body text can run slightly longer and needs slightly more line height.
- Avoid the common AI tells: accenting one word in a headline (italic, bold, or color), ALL-CAPS labels everywhere, decorative eyebrows above every block.

## Type scale
Pick a ratio by density:
| Ratio | Use |
|---|---|
| 1.125 (major second) | Dense apps, dashboards |
| 1.200 (minor third) | General product UI |
| 1.250 (major third) | Marketing + product |
| 1.333 (perfect fourth) | Editorial, landing pages |
| 1.5–1.618 | Posters, expressive heroes |

Base 16 px (body is never under 16 px on mobile web). Example at 1.25: 12.8 · 16 · 20 · 25 · 31.25 · 39 · 48.8 · 61.
Use fluid sizes with `clamp()`:
```css
--step-0: clamp(1rem, 0.96rem + 0.2vw, 1.125rem);
--step-1: clamp(1.25rem, 1.17rem + 0.4vw, 1.5rem);
--step-2: clamp(1.56rem, 1.42rem + 0.7vw, 2rem);
--step-3: clamp(1.95rem, 1.7rem + 1.2vw, 2.67rem);
--step-4: clamp(2.44rem, 2rem + 2.2vw, 3.55rem);
```
**Line height**: body 1.5–1.65 (serif 1.6–1.7), UI labels 1.2–1.35, display 1.0–1.15.
**Letter-spacing**: display −0.01 to −0.03 em; small caps or labels +0.02 to +0.06 em; body 0.
**Weights**: use 2–3 (e.g., 400 / 600 / 750 with a variable font). Prefer variable fonts: one file, many weights.
**Numbers**: `font-variant-numeric: tabular-nums` in tables and timers. Use `lining-nums` in UI.
**Paragraph spacing**: 0.75–1 em. Headings get more space above than below (proximity).

## Free, high-quality font pairings (Google Fonts / Fontsource, OFL)
Choose by subject. Don't default to the first one.
| Mood | Display | Body / UI | Mono |
|---|---|---|---|
| Precise / technical | Space Grotesk | IBM Plex Sans | IBM Plex Mono |
| Editorial / literary | Fraunces | Source Serif 4 | — |
| Warm / friendly | Bricolage Grotesque | Nunito Sans | — |
| Neutral product | Geist / Manrope | Geist / Manrope | Geist Mono / JetBrains Mono |
| Luxury / fashion | Playfair Display / Cormorant | Jost | — |
| Gaming / futuristic | Chakra Petch / Orbitron (display only) | Exo 2 / Rajdhani | Share Tech Mono |
| Kids / education | Baloo 2 / Fredoka | Atkinson Hyperlegible | — |
| Data dashboards | Inter Tight / Public Sans | Public Sans | Roboto Mono |
| Accessibility-first | Atkinson Hyperlegible | Atkinson Hyperlegible | Atkinson Hyperlegible Mono |

**Devanagari (Nepali/Hindi)**: Mukta, Hind, Noto Sans Devanagari, Tiro Devanagari Hindi (serif), Baloo 2,
Yatra One (display). Pair Latin + Devanagari families with similar x-height and stroke weight (e.g., Mukta pairs with
Mukta's Latin; Noto Sans pairs with Noto Sans Devanagari). Devanagari needs about **+10–15% line height** (conjuncts and matras),
`lang="ne"` / `lang="hi"` for correct shaping, and should never be letter-spaced or set in fake bold or italic.

## Web loading (performance + no layout shift)
```css
@font-face { font-family: "Body"; src: url(/fonts/body-var.woff2) format("woff2");
  font-weight: 300 800; font-display: swap; unicode-range: U+0000-00FF, U+0900-097F; }
```
- Self-host WOFF2 (Fontsource). Subset it. Preload only the 1–2 fonts above the fold.
- Use `size-adjust` / `ascent-override` on a fallback (`local("Arial")`) to stop layout shift on swap.
- Total font payload under 100 KB on a budget target.

## Fonts in game engines
- **Godot 4**: `FontFile` with MSDF enabled stays sharp at any scale and in 3D (`Label3D`). Set fallbacks for
  Devanagari. Use theme type variations for the scale.
- **Unity**: TextMeshPro with SDF font assets. Build a Dynamic SDF atlas for Devanagari (or use Unity 6 Advanced Text Gen in
  UI Toolkit for complex scripts). Keep atlases at 1024–2048 px on low-end GPUs.
- HUD text: minimum about 18 px at 1080p and scaled by resolution; a 4.5:1 contrast plate or outline over 3D scenes.

## Typography QA checklist
- [ ] Everything is on the scale (no ad-hoc 15 px or 17 px).
- [ ] Measure is 45–75ch; line heights are per role.
- [ ] There are at most 2 families and 3 weights.
- [ ] Contrast is ≥ 4.5:1 for body and ≥ 3:1 for large text.
- [ ] Layout survives 200% zoom and long German or Nepali strings.
- [ ] There is no FOIT, and CLS < 0.1 from fonts.
