#!/usr/bin/env bash
# Rebuilds src/vendor/three.js (tree-shaken three.js) from tools/vendor/three-entry.js.
#   bash tools/vendor/build-three.sh [three-version]   (needs npm + esbuild)
set -euo pipefail
VER="${1:-0.186.1}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
TMP="$(mktemp -d)"
(cd "$TMP" && npm pack "three@$VER" --silent >/dev/null && tar -xzf "three-$VER.tgz")
mkdir -p "$ROOT/src/vendor"
npx --yes esbuild@0.25.0 "$ROOT/tools/vendor/three-entry.js" --bundle --format=esm --minify --legal-comments=none \
  --alias:three="$TMP/package/build/three.module.js" --outfile="$ROOT/src/vendor/three.js"
{ printf '/* three.js r%s (MIT, https://threejs.org/), tree-shaken. License: src/vendor/three.LICENSE */\n' "$VER"; cat "$ROOT/src/vendor/three.js"; } > "$TMP/out.js"
mv "$TMP/out.js" "$ROOT/src/vendor/three.js"
cp "$TMP/package/LICENSE" "$ROOT/src/vendor/three.LICENSE"
