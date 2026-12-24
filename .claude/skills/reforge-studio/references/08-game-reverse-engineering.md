# Game Reverse Engineering (learn mechanics, rebuild better)

Purpose: understand *how* a game feels and works (speed curves, spawn rules, damage tables, camera,
UI flow), then re-implement it cleanly in your own engine. Never redistribute ripped assets or code. Never bypass
DRM or anti-cheat. Never touch online or multiplayer services.

## 1. Identify the engine (read-only)
| Clue | Engine |
|---|---|
| `UnityPlayer.dll`, `*_Data/`, `globalgamemanagers` | Unity |
| `*_Data/Managed/Assembly-CSharp.dll` | Unity **Mono** backend (decompile with ILSpy) |
| `GameAssembly.dll` / `libil2cpp.so` + `il2cpp_data/Metadata/global-metadata.dat` | Unity **IL2CPP** |
| `.pck` file or a PCK embedded in the exe, `GDPC` magic | Godot |
| `*.pak`, `UE4`/`UE5` strings | Unreal |
| `data.win` | GameMaker |
| `.asar`, `resources/app` | Electron/HTML5 |

## 2. REA routes (see [01](01-reverse-engineering-rea.md))
- IL2CPP: `inspect_il2cpp_metadata` on `global-metadata.dat` gives assemblies, types, methods, fields, and string literals by
  namespace. Mapping methods to native code addresses in `GameAssembly`/`UnityFramework` is a separate native step
  (`open_binary` + Ghidra).
- UnityFS AssetBundles (header v6–8): `inspect_artifact` / `extract_artifact`. Members are CAB-* SerializedFiles and .resS.
- Godot PCK (formats 1–4): `inspect_artifact` / `extract_artifact`. No game execution, no Godot needed.
- HTML5/Electron games: `analyze_javascript_application`. The REA "Dino" showcase recovered the speed rule
  (start 6, +0.001 per update while < 13) and rebuilt it with a slider. That's the pattern to follow.
- Fallback free tools: ILSpy (Mono), Cpp2IL / Il2CppDumper (IL2CPP), AssetRipper / AssetStudio (assets),
  gdsdecomp / GDRE Tools (Godot).

## 3. Observe the feel (no decompiling needed)
- Record gameplay at 60 fps and step through frames: measure jump height/time, acceleration, camera lag,
  hit-stop length, UI transition durations.
- Write the rules as tunables: `jump_velocity`, `gravity_up`, `gravity_down`, `coyote_ms`, `buffer_ms`, `max_speed`, `accel`, `decel`.
- Graph curves (speed over time, difficulty ramp, XP curve). Karpathy habit: visualize everything.

## 4. Spec → rebuild → verify
1. Mechanic spec (`templates/mechanic-spec.md`): rule, parameters, evidence (Observed/Inferred), edge cases.
2. Re-implement in Godot/Unity/Three.js with **your own** code, art, and audio.
3. Verify: feed identical inputs to the original and yours (recorded input or numeric cases) and compare outputs within tolerance.
   REA's `verify_reconstruction` evaluates finite typed claims. The DX-Ball showcase checked 3,205 cases.
4. Surpass: add accessibility (remapping, colorblind modes, difficulty assists), budget-PC presets, better onboarding, and clearer UI.
