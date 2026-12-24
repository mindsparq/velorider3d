# Engine Choice for a Budget PC

A typical budget target: 4-core CPU, **8 GB RAM** (4 GB minimum), an integrated GPU (Intel UHD/Iris Xe, AMD Vega/680M)
or an older entry GPU (GTX 750–1050 class), an SSD preferred, and Windows 10/11 or Linux.
Measure the real machine first: run `scripts/sysprobe.sh` (Linux/macOS) or `scripts/sysprobe.ps1` (Windows).

## Decision matrix
| Need | Pick | Why |
|---|---|---|
| 3D/2D game or 3D app on a low-end PC, solo or small team, free | **Godot 4.x** | Editor download is roughly 100–150 MB with no install. It starts in seconds and is usable on 4–8 GB RAM. The **Compatibility renderer** (OpenGL 3.3 / GLES3) runs on old iGPUs. MIT license, no fees. |
| Need the C# ecosystem, Asset Store, big tutorials, console/mobile pipeline, job market | **Unity 6 LTS (URP)** | Mature tooling. The **URP** low-quality tier runs on iGPUs. But the editor and Hub need several GB of disk. Expect 16 GB RAM for comfort; 8 GB works if you close other apps. |
| 3D in a website, product viewer, interactive landing, light 3D game | **Three.js / R3F** | No install, runs in the browser, smallest footprint. |
| AAA-like visuals | Unreal 5 | **Not recommended on a budget PC.** The editor needs a strong GPU and 32 GB RAM to be pleasant. |
| 2D only | Godot 4 (2D) or Defold | Tiny and fast. |

**Default recommendation:** **Godot 4 + Compatibility renderer** to build on a budget PC.
Switch to **Mobile** renderer (Vulkan) if the GPU supports Vulkan and you need more lights. Use Unity 6 URP when
an explicit requirement (C#, Asset Store, a team standard) calls for it.

## Engine-independent budget-PC performance budget (1080p → render at 720p–900p and upscale if needed)
| Metric | Target |
|---|---|
| Frame time | 16.6 ms (60 fps). 33.3 ms acceptable for slow genres. |
| Draw calls / batches | < 300–500 (iGPU), aim for 200 |
| Triangles visible | < 500k–1M |
| Real-time lights | 1 directional with shadows + a few unshadowed |
| Shadow distance | 30–60 m, 2 cascades max |
| Texture memory | < 1–1.5 GB (iGPUs share system RAM) |
| Post-processing | tonemap + FXAA/SMAA. No SSR, SSAO only at low quality, no volumetrics |
| Physics | fixed 50–60 Hz, simple colliders (box/sphere/capsule) |
| RAM (game) | < 2–3 GB |

**Always ship quality presets** (Low/Medium/High) plus a **resolution-scale slider** (50–100%) with FSR 1 / bilinear
upscaling, an FPS cap, VSync on/off, and a toggle for shadows and post-FX. Auto-detect the starting preset.

## Workflow on a weak machine (developer side)
- Close the browser and other heavy apps while baking or building. Use an SSD for the project.
- Godot: disable editor "Update Continuously". Use a lower editor 3D viewport resolution scale.
- Unity: turn off Auto Refresh, use Enter Play Mode Options (no domain reload), and use the
  Preview half-res Game view and URP-Low while editing.
- Bake lighting at low settings while iterating. Do the final bake overnight.
- Use Git LFS for binaries and keep the repo lean.
- Profile on the target, not on a better machine: Godot Profiler and Monitors, Unity Profiler + Frame Debugger,
  browser Performance panel.
