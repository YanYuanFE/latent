#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$SCRIPT_DIR/.."

cleanup() {
  echo ""
  echo "==> Shutting down Latent Studio..."
  kill 0 2>/dev/null || true
}
trap cleanup EXIT INT TERM

# Optional: enable live gasless pool withdrawal relaying on Onyx testnet:
#   LATENT_RELAY_KEY=latent_onyx LATENT_RELAY_PASS=<passphrase> ./scripts/dev-studio.sh
echo "==> Starting local gnark BN254 prover (+ optional relayer) on http://127.0.0.1:8787 ..."
(cd "$ROOT_DIR/cli" && go run ./cmd/latent serve --addr 127.0.0.1:8787 --cache "$ROOT_DIR/.latent-cache") &

echo "==> Starting Latent Web Studio on http://localhost:5173 ..."
(cd "$ROOT_DIR/web" && npm run dev) &

wait
