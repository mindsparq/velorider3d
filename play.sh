#!/usr/bin/env bash
# VeloRider 3D — 1-command launcher (builds dist/ if needed and opens local preview server)
set -euo pipefail
cd "$(dirname "$0")"
if [ ! -d node_modules ]; then
  npm install
fi
if [ ! -d dist ]; then
  npm run build
fi
echo "Launching VeloRider 3D at http://localhost:4173 ..."
npx vite preview --port 4173 --open
