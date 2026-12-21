#!/usr/bin/env bash
# Build the Typst package's generated files: the plugin (typst/han-compose.wasm) and the sans style
# pack (typst/pack/sans), which git does not hold. With --bundle DIR, also copy the package as Typst
# installs it into DIR.
#
#   scripts/build_typst_package.sh [--bundle DIR]
#
# Needs cargo with the wasm32-unknown-unknown target, and bun with the JS dependencies installed.
set -euo pipefail
shopt -s inherit_errexit
bundle=''
while [ $# -gt 0 ]; do
  case "$1" in
    --bundle) bundle="${2:?--bundle needs a folder}"; shift 2 ;;
    *) echo "$1 is not a flag this script knows" >&2; exit 1 ;;
  esac
done
root="$(git -C "$(dirname "$0")" rev-parse --show-toplevel)"
cd "$root"

cargo build --quiet --release --target wasm32-unknown-unknown --manifest-path typst/plugin/Cargo.toml
cp typst/plugin/target/wasm32-unknown-unknown/release/han_compose_typst.wasm typst/han-compose.wasm

(cd js && bun run --silent data && bun scripts/typst-pack.js --style sans)

if [ -n "$bundle" ]; then
  mkdir -p "$bundle"
  bundle="$(cd "$bundle" && pwd)"
  cp typst/typst.toml typst/lib.typ typst/compose.typ typst/han-compose.wasm typst/README.md LICENSE "$bundle/"
  mkdir -p "$bundle/pack"
  cp -r typst/pack/sans "$bundle/pack/"
  du -sh "$bundle"
fi
