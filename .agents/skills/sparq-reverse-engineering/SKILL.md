---
name: sparq-reverse-engineering
description: >-
  Use this skill for authorized reverse engineering, binary/APK/ASAR/firmware analysis,
  Unity IL2CPP and Godot PCK inspection, HAR/PCAP traffic analysis, and clean-room
  app teardowns (REA). Routes on-demand into ReForge/SparQ reverse-engineering Vault skills.
license: MIT
---

# Reverse Engineering & Clean-Room Teardowns (`sparq-reverse-engineering`)

## On-Demand Specialist Lookup
Fetch the exact 1–3 specialist skills before starting complex reverse engineering work:
```bash
reforge route "<your task>" --domain reverse-engineering --top 3
reforge get <skill-id>
```
*(Fallback path: `~/.sparq/vault/skills/reverse-engineering/<skill-id>/SKILL.md` or `core-skills/reforge-studio/SKILL.md`)*

## Core Execution Workflow
1. Confirm authorization and scope (own software, OSS license, CTF, or explicit permission). Refuse DRM/anti-cheat bypass, piracy, or credential theft.
2. Route the target first (`open_binary`, `analyze_javascript_application`, `inspect_android_package`, `inspect_il2cpp_metadata`, `inspect_web_network_capture`, etc.).
3. Work summary-first and label every finding **Observed**, **Inferred**, or **Unknown** with Evidence IDs or file offsets.
4. Keep clean-room boundaries: write behavioral specs and new implementations—never copy proprietary code, assets, or brand identity.
5. Turn teardowns into measurable Better-than-Original improvements using the 8-axis Gap Matrix.

## Core Specialist Skills in This Domain
- `rea-binary-artifact-analysis` — Native, JVM, .NET, APK, firmware routing and summary-first Evidence paging.
- `rea-web-electron-capture` — Electron ASAR/JS bundles, fuses, HAR/SAZ/PCAP api-surface analysis.
- `rea-unity-godot-game-re` — Unity Mono/IL2CPP, UnityFS v6–8, Godot PCK 1–4 mechanic recovery.
- `cleanroom-teardown-surpass` — Full teardown -> clean-room spec -> 8-axis Gap Matrix backlog.
- `budget-pc-godot-unity-60fps` — 60 fps presets for iGPU / 8 GB RAM in Godot 4 & Unity 6 URP.
- `distinctive-typography-tokens` — Anti-slop typography, OKLCH tokens, fluid scales, Devanagari shaping.

*Run `reforge list --domain reverse-engineering` to browse all skills in this domain.*
