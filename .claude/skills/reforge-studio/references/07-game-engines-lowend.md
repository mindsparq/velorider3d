# Godot 4 & Unity 6 — Low-End Setup Playbooks

## Godot 4.x (default)
### Project settings (`project.godot`)
See `templates/godot-lowend-project-settings.cfg` for a merge-ready block. Key items:
- `rendering/renderer/rendering_method = "gl_compatibility"` (or `"mobile"` if Vulkan is OK).
- `rendering/scaling_3d/mode`: bilinear or FSR 1 (FSR 2 only on Forward+). `scaling_3d/scale = 0.75` on Low.
- `rendering/anti_aliasing/quality/msaa_3d = 0` on Low, FXAA on. TAA off.
- Shadows: `directional_shadow/size = 2048` (Low 1024), soft shadow filter quality low, 2 splits.
- Avoid SDFGI and VoxelGI on low end (they aren't available in Compatibility anyway). Use **LightmapGI** baked lighting plus
  ReflectionProbes set to "Once".
- `physics/common/physics_ticks_per_second = 60`. Consider Jolt physics (built in since 4.4) for stability.
- `application/run/max_fps = 60` plus a VSync option in settings.

### Scene and code practices
- Use `MultiMeshInstance3D` for foliage, crowds, and debris. Use visibility ranges (HLOD) on `GeometryInstance3D`.
- Turn on occlusion culling (`OccluderInstance3D`) for indoor or city scenes.
- Use static typing in GDScript (`var speed: float = 5.0`). It's faster and catches bugs. Avoid per-frame `get_node()`; cache with `@onready`.
- Use signals for events and Resources for data (stats, items). Keep autoloads to a few.
- UI: Control nodes + Theme resources = your design tokens (colors, fonts, constants). Use anchors and containers for
  responsiveness. For Devanagari, set fallback fonts and test text-server shaping.
- Use object pools for bullets and particles. Use GPUParticles3D with low amounts, or CPUParticles on very old GPUs.

### Export
Export templates from the editor. Use PCK embedding as you prefer. Test the Compatibility build on the weakest target machine.

## Unity 6 LTS (URP)
### Setup
- Use the **URP** template, not HDRP. Create a `URP-Low` asset:
  - Render scale 0.75, MSAA off, HDR off (or on with care), depth/opaque texture off unless needed.
  - Main light shadows: 1024–2048, 2 cascades, distance 40 m. Additional lights: per-vertex or disabled.
  - Turn on the **SRP Batcher**. Use **GPU Resident Drawer** (Unity 6) with Forward+ only if the GPU handles it; test it on the target.
  - Post-processing: tonemapping + FXAA only on Low.
- Quality settings: Low/Med/High, each pointing at a URP asset. Texture quality: half resolution on Low. Anisotropic: per texture.
- Player: IL2CPP for release builds (faster runtime), Mono for fast iteration. Incremental GC on.
- Script in `templates/unity/LowEndQualityBootstrap.cs` auto-picks a tier from `SystemInfo`.

### Practices
- Static batching for static props, GPU instancing on shared materials, LOD Groups, occlusion culling bake.
- Bake lighting: Progressive GPU lightmapper (CPU if the GPU is weak), low resolution while iterating, light probes for dynamic objects.
- Code: ScriptableObjects for data, Assembly Definitions, the new Input System, object pooling (`UnityEngine.Pool`),
  no per-frame `GetComponent`/`Find`/LINQ allocations. Check GC allocations in the Profiler (aim for 0 B per frame in the gameplay loop).
- UI: **UI Toolkit** (UXML/USS = HTML/CSS-like, so tokens map directly to USS variables) for menus and HUD; uGUI with
  split canvases for world-space UI. TextMeshPro SDF fonts.
- Addressables for content loading on low-RAM machines.

## Shared: settings screen (UX)
Group options: Display (resolution, mode, scale, FPS cap, VSync) · Graphics (preset, shadows, AA, effects) ·
Audio · Controls (rebinding) · Accessibility (text size, colorblind filters, reduce shake/flash, subtitles,
hold-to-toggle). Preview changes live, apply with a 10 s revert countdown for display changes.
