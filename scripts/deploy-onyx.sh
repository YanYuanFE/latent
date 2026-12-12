#!/usr/bin/env bash
set -euo pipefail

# Deploy Latent Layer 1 pure packages and Layer 3 realms to Gno.land Onyx Testnet (onyx-1).
#
# Usage:
#   KEY=latent_onyx NAMESPACE=g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg ./scripts/deploy-onyx.sh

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

deploy_pkg() {
  local pkg_path="$1"
  local pkg_dir="$2"
  echo "==> Deploying $pkg_path from $pkg_dir..."
  gnokey maketx addpkg \
    -pkgpath "$pkg_path" \
    -pkgdir "$pkg_dir" \
    -gas-fee "$GAS_FEE" \
    -gas-wanted "$GAS_WANTED" \
    -max-deposit "$MAX_DEPOSIT" \
    -broadcast \
    -chainid "$CHAIN_ID" \
    -remote "$REMOTE" \
    "$KEY"
}

# Deploy in strict dependency order:
# 1. Layer 1 Pure Packages
deploy_pkg "gno.land/p/$NAMESPACE/latent/field"    "$GNO_ROOT/p/$NAMESPACE/latent/field"
deploy_pkg "gno.land/p/$NAMESPACE/latent/poseidon" "$GNO_ROOT/p/$NAMESPACE/latent/poseidon"
deploy_pkg "gno.land/p/$NAMESPACE/latent/imt"      "$GNO_ROOT/p/$NAMESPACE/latent/imt"
deploy_pkg "gno.land/p/$NAMESPACE/latent/groth16"  "$GNO_ROOT/p/$NAMESPACE/latent/groth16"
deploy_pkg "gno.land/p/$NAMESPACE/latent/wots"     "$GNO_ROOT/p/$NAMESPACE/latent/wots"

# 2. Layer 3 Privacy Realms
deploy_pkg "gno.land/r/$NAMESPACE/latent/signal"   "$GNO_ROOT/r/$NAMESPACE/latent/signal"
deploy_pkg "gno.land/r/$NAMESPACE/latent/pool"     "$GNO_ROOT/r/$NAMESPACE/latent/pool"
deploy_pkg "gno.land/r/$NAMESPACE/latent/pool/v2"  "$GNO_ROOT/r/$NAMESPACE/latent/pool/v2"

echo "Done! Inspect your deployed realms on Onyx gnoweb:"
echo "  https://onyx.testnets.gno.land/r/$NAMESPACE/latent/signal"
echo "  https://onyx.testnets.gno.land/r/$NAMESPACE/latent/pool"
echo "  https://onyx.testnets.gno.land/r/$NAMESPACE/latent/pool/v2"
