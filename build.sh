#!/usr/bin/env bash
set -euo pipefail

MODE="${1:-release}"
[ -d "dist" ] && rm -r dist


case "$MODE" in
  dev)
    CARGO_ARGS=(--profile dev)
    TARGET_DIR="debug"
    WASM_BINDGEN_ARGS=(--debug --keep-debug)
    RUST_BACKTRACE=full
    ;;

  release)
    CARGO_ARGS=(--release)
    TARGET_DIR="release"

    ## fixme:
    WASM_BINDGEN_ARGS=(-- )
    ;;

  *)
    echo "Usage: $0 [dev|release]" >&2
    exit 2
    ;;
esac

RUSTFLAGS="-C target-feature=+simd128" \
cargo build \
  "${CARGO_ARGS[@]}" \
  --target "wasm32-unknown-unknown"

wasm-bindgen \
  --target nodejs \
  --out-dir "dist/wasm" \
  "${WASM_BINDGEN_ARGS[@]}" \
  "target/wasm32-unknown-unknown/$TARGET_DIR/nail_salon.wasm"

./node_modules/.bin/tsc -p ./tsconfig.ci.json
./node_modules/.bin/tsc -p ./tsconfig.bench.json

# Setup the build suffix for dev mode
if [[ "$MODE" == "dev" ]]; then
  PACKAGE_JSON_BACKUP="$(mktemp)"

  cp package.json "$PACKAGE_JSON_BACKUP"

  cleanup() {
    cp "$PACKAGE_JSON_BACKUP" package.json
    rm -f "$PACKAGE_JSON_BACKUP"
  }
  trap cleanup EXIT

  jq '.version |= if endswith("-dev") then . else . + "-dev" end' \
    package.json > package.json.tmp
  mv package.json.tmp package.json
fi

npm pack .
