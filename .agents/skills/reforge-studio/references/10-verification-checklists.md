# Verification Checklists (evidence before "done")

Rule: a claim without evidence (a command output, screenshot, number, or Evidence ID) is reported as **unverified**.

## Reverse engineering
- [ ] Authorization and scope stated.
- [ ] Every conclusion is labeled Observed, Inferred, or Unknown, with Evidence IDs or file:offset.
- [ ] Each question in the request is marked answered, partial, or unresolved.
- [ ] No proprietary code, assets, or brand copied into the build (clean-room).
- [ ] Reconstruction checked against the original on N cases (state N and the tolerance).

## UI/UX
- [ ] Design plan written. The anti-template check is done and the revisions are noted.
- [ ] Tokens are the single source. No hard-coded colors or sizes in components.
- [ ] Typography QA passes ([04](04-typography-fonts.md#typography-qa-checklist)).
- [ ] WCAG 2.2 AA: contrast (automated: axe or Lighthouse), keyboard pass, focus visible, reduced motion, 200% zoom.
- [ ] All states designed: empty, loading, error, success, offline, disabled.
- [ ] Screenshots at 360 px, 768 px, 1280 px, and 1920 px have been reviewed by looking at them.
- [ ] Copy: active voice, consistent action names, helpful errors.

## Web performance (budget device, throttled "Slow 4G" + 4× CPU)
- [ ] LCP < 2.5 s, INP < 200 ms, CLS < 0.1.
- [ ] Initial JS < 170 KB gzipped; fonts < 100 KB; images in AVIF/WebP with dimensions set.
- [ ] Lighthouse Performance ≥ 90, Accessibility ≥ 95 (report the actual numbers).

## 3D / game (on the target budget PC)
- [ ] Average fps and 1% low on the Low preset are reported, along with the GPU model.
- [ ] Draw calls, triangles, and texture memory are within the [06](06-engine-choice-budget-pc.md) budget.
- [ ] Quality presets + a resolution-scale slider + an FPS cap work.
- [ ] No GC spikes in the gameplay loop (Unity Profiler / Godot Monitors).
- [ ] Accessibility: remapping, subtitles, reduce shake/flash, text size.

## Better-than-original proof
- [ ] A side-by-side metrics table: steps per job, time per job, perf, a11y issues, size.
- [ ] Each improvement maps to a gap-matrix row and a user pain with evidence.
