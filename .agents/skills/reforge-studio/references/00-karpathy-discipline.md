# Karpathy Discipline (always on)

Adapted from `forrestchang/andrej-karpathy-skills` (MIT): `CLAUDE.md` and the `karpathy-guidelines`
skill. These guidelines prefer caution over speed. Use judgment on trivial tasks.

## 1. Think before coding
- State your assumptions explicitly. When you are unsure, ask.
- If a request can be read more than one way, list the readings. Don't pick one silently.
- If a simpler approach exists, say so and push back when warranted.
- When something is unclear, stop, name what is confusing, and ask.

## 2. Simplicity first
- Write the minimum code that solves the problem. Nothing speculative.
- Add no features beyond the request, no abstractions for code used once, and no unrequested configurability.
- Skip error handling for impossible cases. If 200 lines could be 50, rewrite it.
- The test: would a senior engineer call this overcomplicated?

## 3. Surgical changes
- Touch only what the task needs. Match the existing style.
- Don't "improve" adjacent code, comments, or formatting. Mention unrelated dead code; don't delete it.
- Remove only the imports, variables, or functions that *your* change orphaned.
- Every changed line should trace back to the user's request.

## 4. Goal-driven execution
Turn tasks into verifiable goals:
- "Add validation" becomes: write tests for invalid input, then make them pass.
- "Fix the bug" becomes: write a test that reproduces it, then make it pass.
- "Make it look better" becomes: list the specific defects (contrast 3.1:1, line length 110ch, 4 font sizes
  off-scale), fix them, and re-screenshot.
- "Make it run on my PC" becomes: measure frame time and RAM first, set a budget, then change one variable at a time.

Plan format:
```
1. [step] → verify: [check]
2. [step] → verify: [check]
```

## Karpathy-style research habits (for reverse engineering and learning)
- **Become one with the data**: look at raw bytes, requests, and frames before you theorize.
- **Build from scratch to understand**: re-implement the smallest version of a mechanic (a "nanoGPT" of the
  feature) and compare its outputs with the original on many cases.
- **Overfit one example first**: get one screen, one request, or one mechanic exactly right, then generalize.
- **Visualize everything**: diagrams for flows, plots for curves (easing, speed ramps, damage tables).
- **Keep a lab notebook**: a finding ledger with hypotheses, tests, and outcomes, including failed ones.

**The rules are working if** diffs have fewer unneeded changes, there are fewer rewrites from overcomplication,
and clarifying questions come *before* mistakes, not after.
