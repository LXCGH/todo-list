#!/usr/bin/env sh
set -eu

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
NODE_BIN="${NODE_BIN:-node}"

exec "$NODE_BIN" "$SCRIPT_DIR/install_ai_standards_skill.mjs" "$@"
