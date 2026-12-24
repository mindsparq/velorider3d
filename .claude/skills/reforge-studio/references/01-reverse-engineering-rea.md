# Reverse Engineering with REA (Reverse Engineer Anything)

Extracted and condensed from `github.com/morluto/rea` (MIT). Snapshot: commit `3cd400c`, 2026-12-23;
skill `reverse-engineer-anything` metadata version 64; npm package `rea-agents` 7.1.0.
Always prefer the connected server's actual `tools/list` schemas over this summary. Newer servers can have more tools.

## When to use REA (and when not to)
- **Use REA** when a claim depends on a shipped binary or package, decompilation, runtime evidence, or a
  version comparison that the available source can't establish.
- **Skip REA** for a complete source repository. Use normal tools (tree, grep, tree-sitter, tests).
- **For web apps you only see in a browser**, use browser DevTools / REA browser capture plus UX teardown ([02](02-teardown-to-better-product.md)).

## Install (once per machine)
```bash
# Node.js 20+ required. Run from a trusted folder OUTSIDE the target project.
npx rea-agents setup            # choose your agent, approve the plan, restart the agent
npx rea-agents@latest setup     # update later (or: rea update for a global install)
rea doctor                      # diagnose only when something is actually broken
```
Manual MCP registration (works in any MCP-capable IDE):
```json
{ "mcpServers": { "rea": { "command": "npx", "args": ["-y", "rea-agents@latest", "mcp"] } } }
```
Native engines are optional and **never** installed by REA setup. Use what exists:
Ghidra (free, needs a JDK), Hopper, IDA, or Kuna. JADX is for Android. Binwalk/Unblob are for firmware (Linux).
Budget-PC tip: Ghidra headless runs on 8 GB RAM. For large binaries, raise `ghidra.startup_timeout_ms`
(default 330 s) with `update_analysis_settings` instead of retrying cold imports.

The JavaScript/Electron workflow needs **no MCP server and no native engine**:
```bash
npx -y rea-agents@latest analyze-javascript-application /abs/path/to/app --detail complete --json > app-evidence.json
```

## Route the target first (pick the first tool from what the user gave you)
| Target | First tool |
|---|---|
| ASAR / extracted Electron or JS tree | `analyze_javascript_application` (big: `detail:"summary"` then `inspect_analysis_view`) |
| ZIP/APK/IPA/MSIX/DMG/PyInstaller member inventory | `open_binary` → `inspect_artifact` (`detail:"summary"`) |
| Android code/classes/methods | `inspect_android_package` → `search_android_classes` → `inspect_android_method` → `trace_android_references` |
| JAR / `.class` | `decompile_jvm_artifact` (new output dir) |
| .NET assembly | `inspect_managed_artifact`; features: `inventory_managed_features`; WPF views: `inspect_baml`; protobuf: `recover_protobuf_descriptors` |
| Bun / Deno single-file executable | `open_binary` → `inspect_artifact` (embedded module graph = the app layer) |
| Native exe/dll/so/dylib | `open_binary` → focused tools (`analyze_function`, `batch_decompile`, `binary_overview`) |
| Go / Rust binaries | `inspect_go_binary` / `inspect_rust_binary` |
| **Unity IL2CPP** `global-metadata.dat` | `inspect_il2cpp_metadata` (no Unity install needed) |
| **UnityFS AssetBundle**, **Godot PCK** | `inspect_artifact` / `extract_artifact` (formats: UnityFS v6–8, PCK 1–4) |
| WebAssembly | `inspect_wasm_artifact` |
| GGUF / Safetensors model | `inspect_model_artifact` |
| HAR / SAZ / mitmproxy / qlog captures | `inspect_web_network_capture`; API map: `inspect_analysis_view` with `view:{kind:"api-surface"}` |
| Live browser page you own | `list_browser_targets`; scripted actions: `capture_browser_scenario` |
| Live Electron app you own | `list_electron_targets` (check `inspect_electron_fuses` first) |
| Release-exposure audit of your own app | `audit_release_exposure` |
| Firmware (UEFI, ESP32) | `inspect_uefi_firmware`, `inspect_artifact` |
| PCAP | `inspect_packet_capture` / `inspect_pcap_capture` (needs TShark) |
| Unknown format | `inspect_byte_entropy`, `inspect_file_strings`, `inspect_yara_matches`, then a read-only hex dump. **Never run the target.** |

If the user says "my app" with no name or path, **ask which app**. Never pick an example target yourself.

## Work summary-first
1. Start with the default or summary result. Use its inline Evidence and graph context.
2. For big results, page the retained parent with `inspect_analysis_view` and
   `{kind:"retained-evidence", evidence_id}`. Don't re-run the producer.
3. Make a follow-up only when a specific question is still unanswered. Don't repeat identical calls.
4. If a client truncated the output, don't parse the preview. Use views or `export_evidence_bundle`.
5. Track open questions with `record_unknown` / `update_unknown`.
6. Comparisons: `compare_artifacts`, `compare_functions`, `find_changed_behavior`,
   `build_call_path`, `correlate_static_and_runtime`, `verify_reconstruction`. A pass covers only the declared claims.
7. Finish: `close_binary`, then `reset_investigation` with `save_path` to checkpoint the bundle.

## Finding ledger (mandatory for multi-feature investigations)
Use `templates/finding-ledger.md`. Each row has: question, conclusion, Observed/Inferred/Unknown,
Evidence IDs or file:offset, confidence, search boundary, and remaining unknowns. Before you finish, mark each question as
answered, partially answered, or unresolved. A bounded negative search proves only that bound.

## Recovery (only when a real blocker shows up)
- Tools missing: is the server registered? Is it stale? Did the client deny it? Fix the actual cause; don't re-run setup blindly.
- Plugin installs (Claude Code/Codex/Cursor marketplace) update through the client, not `rea setup`.
- Host timeout with no REA result: don't repeat the unchanged call. Check the server-side deadline.
- `capability_unavailable` + `selection_reason:"ambiguous"`: choose a reported `provider_id` and retry.

## Reverse engineering without REA (fallback toolbox, all free)
- Web: DevTools (Network/Sources/Performance/Coverage), Lighthouse, `wappalyzer`-style stack detection,
  source maps if shipped, HAR export.
- Android: JADX, apktool. JVM: CFR/Vineflower. .NET: ILSpy/dnSpyEx. Native: Ghidra, radare2/Cutter.
- Unity (Mono): ILSpy on `Assembly-CSharp.dll`. Unity (IL2CPP): Il2CppDumper/Cpp2IL + Ghidra. Assets: AssetRipper/AssetStudio.
- Godot: gdsdecomp (GDRE Tools) for PCK and GDScript.
- Network: mitmproxy, Wireshark.

## Legal and safety
- Allowed: your own software, open source within its license, CTFs, apps with explicit permission,
  interoperability and education where your jurisdiction allows, studying publicly observable UX.
- Not allowed: bypassing DRM, licensing, or anti-cheat; account or credential theft; redistributing ripped assets,
  code, or brand identity; attacking services you don't own.
- **Clean-room rule:** person/agent A writes the behavior spec from evidence. The implementation is
  written fresh from that spec, never pasted from decompiled code. Ripped assets are reference only. Ship
  original or licensed assets.
