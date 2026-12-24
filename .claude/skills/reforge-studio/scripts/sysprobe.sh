#!/usr/bin/env bash
# ReForge Studio — hardware probe (Linux/macOS). Read-only. Prints a profile + recommended engine tier.
set -u
os=$(uname -s)
cpu="unknown"; cores="?"; ram_gb="?"; gpu="unknown"
if [ "$os" = "Linux" ]; then
  cpu=$(grep -m1 'model name' /proc/cpuinfo 2>/dev/null | cut -d: -f2 | sed 's/^ //')
  cores=$(nproc 2>/dev/null || echo "?")
  ram_gb=$(awk '/MemTotal/ {printf "%.1f", $2/1048576}' /proc/meminfo 2>/dev/null)
  gpu=$( (command -v lspci >/dev/null && lspci | grep -Ei 'vga|3d|display' | sed 's/^[^:]*: //' | head -2 | tr '\n' ';') || echo "unknown")
  vulkan=$( (command -v vulkaninfo >/dev/null && vulkaninfo --summary 2>/dev/null | grep -m1 -i 'apiVersion' ) || echo "vulkaninfo not installed")
  gl=$( (command -v glxinfo >/dev/null && glxinfo -B 2>/dev/null | grep -m1 'OpenGL version') || echo "glxinfo not installed")
elif [ "$os" = "Darwin" ]; then
  cpu=$(sysctl -n machdep.cpu.brand_string 2>/dev/null)
  cores=$(sysctl -n hw.ncpu)
  ram_gb=$(awk "BEGIN{printf \"%.1f\", $(sysctl -n hw.memsize)/1073741824}")
  gpu=$(system_profiler SPDisplaysDataType 2>/dev/null | awk -F: '/Chipset Model/ {print $2}' | head -2 | tr '\n' ';')
  vulkan="MoltenVK (Godot Mobile/Forward+ via Metal)"; gl="Metal"
fi
disk_free=$(df -h . 2>/dev/null | awk 'NR==2 {print $4}')

echo "== ReForge Studio system probe =="
echo "OS:        $os"
echo "CPU:       $cpu ($cores threads)"
echo "RAM:       ${ram_gb} GB"
echo "GPU:       $gpu"
echo "Vulkan:    $vulkan"
echo "OpenGL:    $gl"
echo "Disk free: $disk_free (current dir)"
echo

ram_int=${ram_gb%.*}; [ -z "$ram_int" ] || [ "$ram_int" = "?" ] && ram_int=0
integrated=0; echo "$gpu" | grep -Eqi 'intel|uhd|iris|vega|radeon graphics|apple' && integrated=1

echo "== Recommendation (heuristic; confirm by profiling) =="
if [ "$ram_int" -lt 8 ]; then
  echo "- Tier: VERY LOW. Use Godot 4 Compatibility renderer or Three.js. Avoid Unity editor (too heavy)."
elif [ "$integrated" -eq 1 ] || [ "$ram_int" -lt 16 ]; then
  echo "- Tier: LOW. Godot 4 (Compatibility; Mobile if Vulkan OK) recommended. Unity 6 URP-Low workable if needed."
else
  echo "- Tier: MEDIUM+. Godot 4 Forward+ or Unity 6 URP both fine."
fi
echo "- Web 3D budget: <100 draw calls, <300k tris, KTX2 textures, dpr [1,1.5]."
echo "- See skills/reforge-studio/references/06-engine-choice-budget-pc.md"
