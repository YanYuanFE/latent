#!/usr/bin/env bash
set -euo pipefail

# Deploy the Post-Quantum WOTS+ pure package and Shielded Pool v2 (Quantum Sunset Turnstile)
# to Gno.land Onyx Testnet (onyx-1).
#
# Usage:
#   KEY=latent_onyx ./scripts/deploy-pq-v2.sh

export PATH="$HOME/.gno/bin:$PATH"

KEY="${KEY:-latent_onyx}"
NAMESPACE="${NAMESPACE:-g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg}"
REMOTE="${REMOTE:-https://rpc.onyx.testnets.gno.land:443}"
CHAIN_ID="${CHAIN_ID:-onyx-1}"
GAS_FEE="${GAS_FEE:-1000000ugnot}"
GAS_WANTED="${GAS_WANTED:-80000000}"
MAX_DEPOSIT="${MAX_DEPOSIT:-100000000ugnot}"

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
GNO_ROOT="$SCRIPT_DIR/../gno/gno.land"

echo "==> [1/2] Deploying gno.land/p/$NAMESPACE/latent/wots ..."
gnokey maketx addpkg \
  -pkgpath "gno.land/p/$NAMESPACE/latent/wots" \
  -pkgdir "$GNO_ROOT/p/$NAMESPACE/latent/wots" \
  -gas-fee "$GAS_FEE" \
  -gas-wanted "$GAS_WANTED" \
  -max-deposit "$MAX_DEPOSIT" \
  -broadcast \
  -chainid "$CHAIN_ID" \
  -remote "$REMOTE" \
  "$KEY"

echo "==> Waiting 30s for Onyx inert approver to activate p/.../latent/wots ..."
sleep 30

echo "==> [2/2] Deploying gno.land/r/$NAMESPACE/latent/pool/v2 ..."
gnokey maketx addpkg \
  -pkgpath "gno.land/r/$NAMESPACE/latent/pool/v2" \
  -pkgdir "$GNO_ROOT/r/$NAMESPACE/latent/pool/v2" \
  -gas-fee "$GAS_FEE" \
  -gas-wanted "$GAS_WANTED" \
  -max-deposit "$MAX_DEPOSIT" \
  -broadcast \
  -chainid "$CHAIN_ID" \
  -remote "$REMOTE" \
  "$KEY"

echo "Done! Verify on Onyx gnoweb:"
echo "  https://onyx.testnets.gno.land/p/$NAMESPACE/latent/wots"
echo "  https://onyx.testnets.gno.land/r/$NAMESPACE/latent/pool/v2"
