---
name: sparq
description: >-
  Master Universal Skill Router for MindSparQ (SparQ). Use this skill whenever
  a user submits a multi-domain, complex, or unfamiliar engineering, AI, UI/UX,
  security, 3D, mobile, DevOps, or research request so the agent activates only
  the 1–3 exact specialist skills needed from the 1,999-skill Vault without
  bloating context or slowing down the IDE.
---

# SparQ — Master On-Demand Skill Router

SparQ keeps your IDE fast by exposing only **17 compact core skills** while indexing **1,999+ deduplicated specialist skills** in `~/.sparq/vault/skills/`.

## Fast 3-Step Routing Protocol

1. **Classify & Route (<25ms)**:
   Run the local zero-dependency router with the user's task:
   ```bash
   sparq route "<concise description of the user's task>" --top 3
   ```
   *(If no shell is available, pick the matching domain below and read directly from `~/.sparq/vault/skills/<domain>/`.)*

2. **Load Only Top 1–3 Specialist Skills**:
   ```bash
   sparq get <skill-id>
   ```
   Never bulk-load the Vault. Stay within a maximum of **3 active specialist skills** per task.

3. **Execute Using the Autonomous Engineering Loop**:
   - **Understand → Analyze → Plan → Route → Execute → Verify → Deliver**
   - Always inspect existing files before editing.
   - Run real tests/validators before reporting completion.
   - Enforce **L0–L4 Autonomy Gates**: ask explicit human confirmation before production deploys, destructive DB queries, force-pushes, secret changes, or financial actions.

## Domain Map (16 Domains · 1,999 Specialist Vault Skills)

| Core Skill | Domain | Vault Skills | Trigger Keywords |
| :--- | :--- | ---: | :--- |
| `sparq-architect` | Software Architecture & Strategy | 85 | architecture, system design, spec, roadmap, refactor |
| `sparq-frontend` | Frontend & Web Engineering | 81 | react, nextjs, frontend, typescript, javascript |
| `sparq-backend` | Backend & API Engineering | 70 | backend, api, rest, graphql, fastapi |
| `sparq-fullstack` | Full-Stack & General Engineering | 266 | fullstack, saas, web app, code review, workflow |
| `sparq-mobile` | Mobile Engineering (Android & iOS) | 17 | android, ios, mobile, flutter, react native |
| `sparq-ai-agents` | AI & Agentic Systems Engineering | 473 | ai, agent, agentic, multi-agent, rag |
| `sparq-mcp` | MCP & Tool Integrations | 41 | mcp, model context protocol, tool, connector, integration |
| `sparq-ui-ux` | UI/UX & Product Design | 124 | ui, ux, design, design system, figma |
| `sparq-security` | Security, OWASP & Compliance | 80 | security, owasp, asvs, audit, vulnerability |
| `sparq-database` | Database & Data Engineering | 35 | database, sql, postgres, postgresql, pgvector |
| `sparq-devops` | DevOps, Cloud & CI/CD | 59 | devops, ci/cd, github actions, docker, kubernetes |
| `sparq-testing` | Testing, QA & Debugging | 82 | test, testing, tdd, e2e, playwright |
| `sparq-3d-webgl` | 3D, WebGL, Blender & CAD | 93 | 3d, threejs, webgl, blender, shader |
| `sparq-gamedev` | Game Development | 63 | game, gamedev, unity, unreal, godot |
| `sparq-creative` | Creative, Video, Docs & Marketing | 200 | video, motion, animation, remotion, ffmpeg |
| `sparq-research` | Scientific, Data Science & Research | 230 | research, scientific, paper, arxiv, pubmed |

## Useful Quick Commands
- `sparq search "<keyword>"` — Instant full-text search across all 1,999 skills
- `sparq domains` — List all domains and skill counts
- `sparq pin <skill-id>` — Permanently expose a favorite specialist skill in your IDE
- `sparq doctor` — Verify global installation across all IDEs
