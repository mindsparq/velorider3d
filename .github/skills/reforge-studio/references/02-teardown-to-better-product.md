# Teardown → Better-than-Original Product

Goal: analyze an application completely, then ship something that beats it on measurable axes. Don't make a pixel copy.

## Phase A — Map the product (Observed facts only)
Fill `templates/teardown-report.md`.
1. **Identity**: platform(s), version, tech stack (REA, DevTools, or `package.json` / manifests), size, permissions.
2. **Feature inventory**: every screen, its primary job, and its features. Number them F01, F02, and so on.
3. **User flows**: top 5 jobs-to-be-done. For each, count the steps, clicks, keystrokes, and seconds. Draw a Mermaid flowchart.
4. **Information architecture**: navigation tree, naming, search, settings depth.
5. **Visual system extraction**: colors (computed styles), type families, sizes, weights, line heights,
   spacing scale, radii, shadows, iconography, grid and breakpoints, motion durations and easings.
   For web, read computed styles in DevTools. Record them as tokens in `templates/design-tokens.json`.
6. **Data and API surface**: requests, endpoints, payload shapes (HAR → REA `api-surface` view),
   offline behavior, sync, storage.
7. **Performance baseline**: cold start, TTI/LCP/INP/CLS (web), memory, fps, bundle size, battery and CPU.
8. **Accessibility baseline**: contrast failures, keyboard traps, focus visibility, screen-reader labels,
   reduced motion, text scaling to 200%.
9. **Sentiment mining**: app-store and Reddit complaints and feature requests. Cluster them into themes, then count.

## Phase B — Clean-room spec
- Write behavior as user-observable rules ("Search returns results as you type after 150 ms of idle") plus
  data contracts. Write **no** copied code, assets, or brand.
- Label each rule Observed, Inferred, or Unknown, with its evidence.

## Phase C — Surpass: the Gap Matrix
Score each area 0–5 for the original and for the target:

| Axis | Questions |
|---|---|
| Speed | Faster start, fewer network trips, optimistic UI, offline-first? |
| Clarity | Fewer steps per job, plain names, progressive disclosure? |
| Craft | Type scale, rhythm, contrast, purposeful motion, polish of every state? |
| Accessibility | WCAG 2.2 AA, keyboard-first, screen reader, RTL/Devanagari, text scaling? |
| Power | Command palette (Ctrl/Cmd+K), shortcuts, bulk actions, undo everywhere, export? |
| Trust | Privacy by default, transparent permissions, no dark patterns? |
| Reach | Runs on budget hardware, small download, works on slow networks, localized? |
| Delight | One signature moment (interaction, 3D, sound) that fits the product? |

**"Better than real" feature menu** (pick the ones the evidence supports; don't add them all):
command palette · universal undo/redo · offline-first with sync · instant search with fuzzy match ·
keyboard shortcuts with a cheat sheet (`?`) · empty states that teach · skeletons instead of spinners ·
autosave + version history · dark/light/high-contrast themes from one token set · reduced-motion and low-power modes ·
local-first data export (JSON/CSV) · Nepali/Hindi/English i18n · onboarding in under 30 s · accessible charts ·
performance mode for low-end PCs · plugin/extension hooks (only if requested).

Rank the backlog by **(user pain × frequency) ÷ effort**. Ship one vertical slice first.

## Phase D — Build
- Build tokens first, then primitives (Button, Input, Card, Dialog), then screens. See [03](03-uiux-design-system.md).
- Keep feature parity on core jobs only. Each improvement maps to a gap-matrix row.
- For each feature, write acceptance checks before code (Karpathy rule 4).

## Phase E — Prove it's better
A side-by-side table, original vs ours: steps per job, time per job, LCP/INP, bundle size, RAM, fps,
contrast failures, keyboard coverage. Add before/after screenshots. Any claim without a number is "unverified".
