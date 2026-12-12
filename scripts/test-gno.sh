#!/usr/bin/env bash
set -euo pipefail

export PATH="$HOME/.gno/bin:$PATH"
export GNOROOT="${GNOROOT:-$HOME/.gno/gno}"
NAMESPACE="${NAMESPACE:-g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg}"

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR/../gno"

echo "==> Running all Latent Gno pure package & realm tests under namespace $NAMESPACE..."
gno test -v "./gno.land/p/$NAMESPACE/latent/..." "./gno.land/r/$NAMESPACE/latent/..."
