# UI/UX Design System

Distilled from Anthropic's `frontend-design`, `canvas-design`, `theme-factory`, and `web-artifacts-builder` skills
(github.com/anthropics/skills, Apache-2.0), with standard UX practice added (WCAG 2.2, Nielsen heuristics, Material/HIG conventions).
These are paraphrased principles, not verbatim copies.

## 1. Ground the design in the subject
- Before designing, name the **subject, the audience, and the primary job**. Propose them if the brief doesn't say.
- Distinctive choices come from the subject's world: its materials, vernacular, artifacts, and era.
  A kids' learning app and a trader's dashboard should never look alike.
- Use real content from the brief. Lorem ipsum hides the real layout problems.

## 2. Plan → review against the brief → build → critique
1. Write a 5-line design plan: palette (with hex values), type families and scale, layout idea, the one signature
   element, and the motion moment.
2. **Anti-template check**: ask, "Would I produce this for any similar brief?" If yes, revise that part
   and say what changed. Known AI-generated tells to avoid unless the brief really calls for them:
   - cream background (~#F4F1EA) + high-contrast serif + terracotta accent (~#D97757)
   - near-black background + a single acid-green or vermilion accent
   - broadsheet hairlines + zero radius + dense newspaper columns
   - the SaaS-card kit: identical rounded cards, one radius everywhere, the same grey shadow, gradient washes
   - purple gradients, everything centered, Inter for everything
   - a hero built from a big number + small label + stats row + gradient accent
3. Build, take a screenshot, critique, and fix. Repeat at least once.

## 3. Principles
- **Spend boldness in one place.** Make one memorable element and keep everything else quiet and disciplined.
  Before shipping, remove one accessory (Chanel's rule).
- **Visual structure is information.** Borders, numbering, eyebrows, and dividers must encode real
  structure. Use 01/02/03 markers only for real sequences.
- **Hero = the most characteristic thing in the subject's world**: a headline, image, live demo, or interaction.
- **Motion**: one orchestrated moment beats scattered fades. Motion that answers a user's action (open,
  expand, confirm) is welcome when it shows what changed. See [05](05-motion-3d-design.md).
- **CSS hygiene**: watch selector specificity. Element and utility classes cancelling each other's
  padding or margin is a common bug.

## 4. Quality floor (always, without announcing it)
- Responsive from 320 px up. Content-first breakpoints, commonly 480 / 768 / 1024 / 1280 / 1536.
- Keyboard: logical tab order, a visible `:focus-visible` ring (≥ 2 px, ≥ 3:1 contrast), no traps, Esc closes overlays.
- **WCAG 2.2 AA**: text contrast ≥ 4.5:1 (≥ 3:1 for large text ≥ 24 px, or 18.66 px bold); UI and graphics ≥ 3:1;
  target size ≥ 24×24 CSS px (aim for 44×44 on touch); no information conveyed by color alone; `prefers-reduced-motion` respected;
  text resizes to 200% without loss; labels on every input; meaningful alt text.
- Every component state is designed: default, hover, focus, active, disabled, loading, empty, error, success,
  offline, and skeleton.
- Performance: system font fallbacks, `font-display: swap`, no layout shift from images (set width and height).

## 5. Tokens first (single source of truth)
Use `templates/design-tokens.json` and `templates/tokens.css`. Layers:
1. **Primitive**: raw palette (`--blue-600`), raw sizes.
2. **Semantic**: `--color-bg`, `--color-surface`, `--color-text`, `--color-text-muted`, `--color-accent`,
   `--color-danger`, `--color-border`, `--focus-ring`.
3. **Component**: `--button-bg`, `--card-radius`.
Themes (light, dark, high-contrast) only remap the semantic layer.

**Spacing**: a 4 px base. Scale: 4, 8, 12, 16, 24, 32, 48, 64, 96. **Radius**: give it hierarchy
(e.g., 4 inputs / 8 cards / 16 sheets / 999 pills). Don't use one radius everywhere. **Elevation**: 3–4 levels max.
In dark mode, show elevation with lighter surfaces, not shadows.

**Color**: start from the subject. Build 1 brand hue + neutrals (tinted toward the brand hue) + semantic
states. Use OKLCH for perceptually even ramps (`oklch(62% 0.15 250)`). Check every text/background pair against WCAG.
Dark mode: avoid pure #000. Use a ~#0E0F12–#16181D surface; desaturate accents.

**Layout**: 12-column grid (desktop), 4-column (mobile). Max content width about 1200–1440 px. Reading column ≤ 72ch.

## 6. UX heuristics checklist (Nielsen + practice)
Visibility of system status · match the real world (user words, not system words) · user control (undo,
cancel, back) · consistency (one name per action through the whole flow) · error prevention (constraints, confirm only destructive actions) ·
recognition over recall · flexibility (shortcuts for experts) · minimalist design · good error messages ·
help where needed. Plus: Fitts's law (big, near targets for frequent actions), Hick's law (fewer choices per step),
Jakob's law (follow platform conventions unless the deviation clearly wins).

## 7. Writing in the interface (copy is design)
- Write from the user's perspective, in plain words. "Manage notifications", not "Webhook config".
- Active voice. A CTA says exactly what happens: "Save changes", not "Submit". Keep the action's name consistent:
  a "Publish" button produces a "Published" toast.
- Errors say what happened and how to fix it. They don't apologize and are never vague. Empty states invite action.
- Sentence case, plain verbs, no filler. Each text element does one job.

## 8. Stack notes
- React + TypeScript + Vite + Tailwind + shadcn/ui is fine. **Re-theme it**: change fonts, radii, palette, and density so it
  doesn't look like default shadcn.
- For a single-file artifact, bundle with Parcel/Vite into one HTML file (see Anthropic's web-artifacts-builder approach).
- Accessibility primitives: Radix UI / React Aria. Icons: Lucide, Phosphor, or Tabler, in one set only with a consistent stroke.
