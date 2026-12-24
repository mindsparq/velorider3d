# Motion & 3D Design

## Motion principles
- **Purpose first**: motion explains change (where something came from or went), confirms an action, or
  directs attention. Decorative loops are off by default.
- **One orchestrated moment** per view, such as a load sequence or a hero reveal. Don't add fade-up to every section.
- **Durations**: micro (hover, press) 80–150 ms · small (toggle, tooltip) 150–220 ms · medium (modal, drawer)
  220–320 ms · large (page or shared-element transition) 300–500 ms. Exits run about 20–30% faster than entrances.
- **Easing**: enter `cubic-bezier(0.2, 0, 0, 1)` (decelerate); exit `cubic-bezier(0.4, 0, 1, 1)`;
  standard `cubic-bezier(0.2, 0, 0, 1)`; springs for direct manipulation (stiffness 300–500, damping 25–35).
- The 12 Disney principles apply to UI: anticipation, follow-through, staging, slow-in/slow-out, arcs.
- **Animate only `transform` and `opacity`** (GPU-composited). Never animate width, height, top, or left in loops.
- `@media (prefers-reduced-motion: reduce)`: replace movement with opacity, or turn it off. Also offer an in-app "Low power / reduce motion" toggle.

## Web motion tools (lightest first)
CSS transitions and `@keyframes` → View Transitions API (page and shared-element) → Web Animations API →
Motion (Framer Motion) for React → GSAP (timelines, ScrollTrigger) → Lottie/Rive for illustrated motion
(Rive is lighter and interactive).

## 3D on the web (Three.js / React-Three-Fiber)
Stack: `three` + `@react-three/fiber` + `@react-three/drei` (+ `@react-three/postprocessing` only if the budget allows).
**Budget-PC performance budget (integrated GPU, 60 fps):**
| Item | Budget |
|---|---|
| Draw calls | < 100 (aim for 50) |
| Triangles on screen | < 300k |
| Textures | KTX2/Basis compressed, ≤ 2048², use mipmaps |
| Lights | 1 directional + ambient/hemisphere; bake the rest |
| Shadows | 1 shadow map at 1024–2048, or baked or contact shadows |
| Pixel ratio | `dpr={[1, 1.5]}` with adaptive downscale (drei `PerformanceMonitor`, `AdaptiveDpr`) |
| Post-FX | none, or FXAA plus one effect |
| Assets | glTF/GLB + Draco or Meshopt, `gltf-transform optimize` |

Techniques: instancing (`InstancedMesh`) for repeats, merged geometry, LOD (`<Detailed>`), frustum culling,
`frameloop="demand"` for static scenes (render only on change), lazy-load 3D below the fold, show a
poster image until WebGL is ready, and fall back gracefully when WebGL is unavailable.
Lighting: HDRI environment (small 1k `.hdr` or prefiltered) + ACES/AgX tone mapping + sRGB output.

## 3D UI and UX
- 3D must serve the job: a product configurator, spatial data, a game, or a single hero moment. Never
  hide navigation inside 3D.
- Keep critical UI in 2D DOM overlays: accessible, crisp, translatable.
- Camera: limit orbit ranges and damp controls (`OrbitControls` damping about 0.08). Show an affordance hint ("drag to rotate").
- Keyboard and reduced-motion alternatives for every 3D interaction.
- Loading: show a progress bar driven by real byte progress, not a fake spinner.

## Asset pipeline (free tools)
Blender → glTF 2.0 (+Y up, meters, apply transforms) → `gltf-transform` (Draco/Meshopt, KTX2, resize) →
engine. For Godot, import `.glb` directly. For Unity, use glTFast or FBX. Check scale and axis once with a 1 m reference cube.
Model texel density consistently. Keep UV padding at ≥ 4 px.

## Game feel / "juice" (Unity, Godot, web games)
Squash-and-stretch, hit-stop (40–80 ms), screen shake (small and decaying, with an off toggle), particles with short
lifetimes, layered audio, input buffering (100–150 ms), coyote time (80–120 ms), camera lead and smoothing.
Every effect gets an accessibility or comfort toggle.
