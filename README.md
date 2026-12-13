<p align="center">
  <img src="./brand/latent-favicon.svg" alt="Latent Logo" width="88" height="88" />
</p>

<h1 align="center">Latent</h1>

<p align="center">
  <strong>Zero-Knowledge Privacy Infrastructure, Shielded Pools &amp; LAWS-Aligned Post-Quantum Recovery for Gno.land</strong>
</p>

<p align="center">
  <a href="./docs/ONYX_EVIDENCE.md">Onyx Verification Report</a> ·
  <a href="./docs/onyx-receipts.json">Live Receipts JSON</a> ·
  <a href="./ARCHITECTURE.md">Architecture</a> ·
  <a href="./brand/latent-logo-sheet.png">Brand Sheet</a>
</p>

---

**Latent** is a modular, zero-trust Zero-Knowledge (ZK) privacy infrastructure built natively for **Gno.land** (`v1.8.0-rc.1` / Onyx Testnet & `gnoland-1`).

Instead of relying on centralized off-chain coprocessors, Latent leverages GnoVM's native EIP-196/197-compatible `crypto/bn254` pairing bindings to provide a complete, composable ZK stack in pure Gno:

- **Layer 1 — Composable Pure Packages (`/p/latent/...`)**
  - `gno.land/p/latent/field`: BN254 scalar field ($F_r$) arithmetic (`[4]uint64` Montgomery form — zero `math/big` dependency).
  - `gno.land/p/latent/poseidon`: `circomlib`-compatible **Poseidon(2)** ZK-friendly hash in pure Gno.
  - `gno.land/p/latent/imt`: **Incremental Merkle Tree** with $O(\text{depth})$ storage footprint (minimizing Gno Storage Deposit) and rolling root history.
  - `gno.land/p/latent/groth16`: **Universal BN254 Groth16 Verifier** built on native `crypto/bn254` with strict scalar `< R` malleability protection (supports both 256B `snarkjs` and 384B `gnark` BSB22 proofs).
  - `gno.land/p/latent/wots`: **Post-Quantum Dual-Hash WOTS+** (`crypto/sha256` + `crypto/keccak256`, 2,144-byte signature, zero elliptic curves) aligned with Gno.land's `docs/LAWS.md` Quantum Proof Roadmap.
- **Layer 2 — Developer Tooling, Local Prover & Gasless Relayer (`cli/`)**
  - `latent vk2gno`: CLI code generator that converts **Circom / snarkjs** (`verification_key.json`) and **Go `gnark`** verifying keys directly into importable `.gno` files (the Gno equivalent of `snarkjs zkey export solidityverifier`).
  - `latent gen-vectors`: Generates real 825k-constraint BN254 Groth16 proofs (`gnark` BSB22) and Gno test vectors for end-to-end verification.
  - `latent serve`: Local BN254 prover API (`/api/prove/signal`, `/api/prove/pool`, `/api/vk2gno`) plus a **zero-trust gasless withdrawal relayer** (`/api/relay/withdraw`, `/api/relay/status`) so fresh `0 GNOT` addresses can receive shielded withdrawals without paying gas.
- **Layer 3 — Privacy Protocol Realms (`/r/latent/...`)**
  - **Latent Signal (`gno.land/r/latent/signal`)**: Semaphore-style anonymous group membership & signaling / privacy-preserving voting realm (with native `gnoweb` `Render()` dashboard).
  - **Latent Pool & Pool v2 (`gno.land/r/latent/pool`, `.../pool/v2`)**: Shielded `ugnot` asset pool supporting fixed-denomination deposits, Groth16 zero-knowledge withdrawals, nullifier double-spend prevention, permissionless Relayer fee binding, and a **LAWS-aligned Quantum Sunset Turnstile** (`ActivateQuantumSunset` + pure SHA-256 / WOTS+ `EmergencyExitPQ` with shared cross-era nullifiers).
- **Layer 4 — Circom Circuits (`circuits/`)**
  - Browser-ready Circom 2 circuits (`signal.circom`, `pool.circom`) compatible with `snarkjs` WASM proving (<1.5s client-side proving).

---

## Live Deployment on Gno.land Onyx Testnet (`onyx-1`)

Deployer Namespace: `g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg`

| Layer | Package Path | Block | Live Link |
| :--- | :--- | ---: | :--- |
| Layer 1 | `gno.land/p/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/field` | `1494040` | [View on Onyx](https://onyx.testnets.gno.land/p/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/field) |
| Layer 1 | `gno.land/p/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/poseidon` | `1494042` | [View on Onyx](https://onyx.testnets.gno.land/p/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/poseidon) |
| Layer 1 | `gno.land/p/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/imt` | `1494044` | [View on Onyx](https://onyx.testnets.gno.land/p/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/imt) |
| Layer 1 | `gno.land/p/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/groth16` | `1494046` | [View on Onyx](https://onyx.testnets.gno.land/p/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/groth16) |
| Layer 1 | `gno.land/p/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/wots` | `1830621` | [View on Onyx](https://onyx.testnets.gno.land/p/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/wots) |
| Layer 3 | `gno.land/r/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/signal` | `1494047` | [Open Latent Signal](https://onyx.testnets.gno.land/r/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/signal) |
| Layer 3 | `gno.land/r/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/pool` | `1494049` | [Open Latent Pool](https://onyx.testnets.gno.land/r/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/pool) |
| Layer 3 | `gno.land/r/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/pool/v2` | `1830674` | [Open Latent Pool v2 (PQ)](https://onyx.testnets.gno.land/r/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/pool/v2) |

### Verified Live Groth16 Transactions on `onyx-1`
- **Anonymous Vote (`signal.Vote`, 825,978 constraints)**: Block `1494083` · Gas `18,538,750` (0.62% of block cap) · Storage `+188B` · TX `oIVuUFgm55HyJilu8iPUtG0rVBVGIJT6b42u5bSt2Ck=`
- **Shielded 1 GNOT Deposit (`pool.Deposit`)**: Block `1494085` · Gas `8,800,781` (0.29% of block cap) · Storage `+219B` · TX `VnuaXzSTw3Nd8NxDNoY37KAaqa5rClTysRqnfzVMrS0=`
- **Shielded Withdrawal + Relayer Fee (`pool.Withdraw`, 825,984 constraints)**: Block `1494087` · Gas `19,807,185` (0.66% of block cap) · Storage `+173B` · TX `dRu6IZt2WL120A+tyxDY2/Vx2XqO75DJYe0+okxib74=` (`990,000 ugnot` to recipient, `10,000 ugnot` to relayer)

> Full benchmark tables, 17-vector adversarial security matrix, and machine-readable receipts: [`docs/ONYX_EVIDENCE.md`](./docs/ONYX_EVIDENCE.md) · [`docs/onyx-receipts.json`](./docs/onyx-receipts.json) · [`docs/DORAHACKS_SUBMISSION.md`](./docs/DORAHACKS_SUBMISSION.md)

---

## Repository Structure

```text
latent/
├── README.md
├── ARCHITECTURE.md
├── gno/
│   └── gno.land/
│       ├── p/latent/
│       │   ├── field/       # BN254 Fr Montgomery arithmetic ([4]uint64)
│       │   ├── poseidon/    # Circomlib-compatible Poseidon(2) hash
│       │   ├── imt/         # Incremental Merkle Tree (rolling root history)
│       │   └── groth16/     # Universal BN254 Groth16 Verifier
│       └── r/latent/
│           ├── signal/      # Anonymous identity groups & private voting realm
│           └── pool/        # Shielded ugnot pool with Relayer fee support
├── cli/                     # Go CLI: vk2gno (snarkjs & gnark) + real proof gen
├── circuits/                # Circom 2 circuits (signal.circom, pool.circom)
└── scripts/                 # Local test & Onyx testnet deployment helpers
```

---

## Quick Start

### 1. Prerequisites
- Gno CLI (`v1.8.0-rc.1`, matching Onyx testnet `onyx-1`):
  ```bash
  curl -fsSL https://raw.githubusercontent.com/gnolang/gno/master/misc/install.sh | sh -s -- --version v1.8.0-rc.1
  export PATH="$HOME/.gno/bin:$PATH"
  export GNOROOT="$HOME/.gno/gno"
  ```
- Go `1.25+` (for `cli/` and `gnark` proof generation)

### 2. Run All Gno On-Chain Tests
```bash
./scripts/test-gno.sh
```

### 3. Launch the Interactive Web Studio + Local BN254 Prover (+ Optional Gasless Relayer)
```bash
# Prover + Web Studio
./scripts/dev-studio.sh

# Prover + Web Studio + Live Onyx Gasless Relayer (/api/relay/withdraw)
LATENT_RELAY_KEY=latent_onyx LATENT_RELAY_PASS=<passphrase> ./scripts/dev-studio.sh
```
This starts:
- `latent serve` on `http://127.0.0.1:8787` (caches compiled `SignalCircuit` & `PoolCircuit` proving keys in `.latent-cache/`, exposes `/api/relay/withdraw` when `--relay-key` or `LATENT_RELAY_KEY` is set)
- `Latent Studio` on `http://localhost:5173` (Landing page `/`, Docs `/docs`, and Studio `/studio` with Adena wallet + gasless relayer mode for **Latent Signal**, **Latent Pool**, and **VK2Gno Studio**)

### 4. Export a Verifying Key to Gno (`vk2gno`)
```bash
cd cli
go run ./cmd/latent vk2gno --from snarkjs --in ../circuits/build/signal_vk.json --out vk_signal.gno --pkg signal
```

---

## Security Highlights

1. **Strict Scalar Range Check (`input < R`)**: `crypto/bn254.G1Mul` reduces scalars modulo $R$ internally; `latent/groth16` explicitly rejects any public input $\ge R$ to prevent proof malleability and nullifier replay attacks.
2. **EIP-197 G2 Coordinate Ordering**: All G2 points strictly follow `x_imag | x_real | y_imag | y_real` (128-byte big-endian) as required by `crypto/bn254.PairingCheck`, handled automatically by `latent vk2gno`.
3. **Storage Deposit Optimization**: `latent/imt` stores only `depth` filled subtrees + a circular buffer of recent roots instead of full tree nodes.
