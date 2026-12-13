# Latent — Trustless Shielded Pools & Dual-Ecosystem ZK Privacy Infrastructure for Gno.land

**One-liner**: Gno.land's first non-custodial Shielded `ugnot` Pool, trustless on-chain Incremental Merkle Tree, and dual-ecosystem (`gnark` BSB22 + Circom/`snarkjs`) BN254 Groth16 privacy infrastructure — live and verified on Onyx (`onyx-1`).

---

## 1. The Problem

Gno.land (`v1.8.0-rc.1` / `onyx-1`) ships native EIP-196/197 `crypto/bn254` pairing bindings, unlocking zero-knowledge verification on-chain. However, building real privacy protocols on Gno.land hits three engineering walls:

1. **Trusted Root Publishers break privacy guarantees**: Computing pure-Gno Poseidon Merkle trees at depth 20 consumes hundreds of millions of gas per insertion, forcing many ZK apps to trust an off-chain `RootPublisher` admin to feed Merkle roots.
2. **Go/Gno builders are locked out of `gnark`**: Standard Solidity-style verifiers only accept 256-byte `snarkjs` proofs and fail on Go `gnark` BSB22 Pedersen-committed 384-byte proofs.
3. **No non-custodial shielded asset pool**: Anonymous voting alone does not solve private `ugnot` transfers or gasless withdrawals to fresh zero-balance accounts.

---

## 2. What Latent Builds (4 Composable Layers)

### Layer 1 — Pure-Gno Cryptographic Primitives (`gno.land/p/.../latent/*`)
- **`latent/field`**: Zero-dependency BN254 scalar field ($F_r$) CIOS Montgomery arithmetic (`[4]uint64`, no `math/big`) + strict `< R` canonical scalar validation.
- **`latent/poseidon`**: `circomlib`/`iden3`-exact Poseidon(2) (`t=3, RF=8, RP=57`) verified bit-for-bit against canonical test vectors.
- **`latent/imt`**: **100% trustless on-chain Incremental Merkle Tree** with $O(\text{depth})$ storage footprint, 30-root rolling history buffer, and dual hash backends:
  - `imt.NewSHA256` (default): **4.67M gas** at depth 20 (**0.16%** of Onyx's 3B block cap, `1,048,576` leaves) — zero `RootPublisher`, atomic on-chain root updates.
  - `imt.NewPoseidon`: Pure-Gno Poseidon backend for shallow trees and ZK-native interoperability.
- **`latent/groth16`**: Universal BN254 Groth16 verifier using native `crypto/bn254.PairingCheck` with:
  - **Dual proof support**: 256-byte `snarkjs`/Circom proofs AND 384-byte `gnark` BSB22 Pedersen-committed proofs.
  - **Strict `< R` malleability guard**: rejects aliased scalars (`x + R`) before `bn254.G1Mul`.
- **`latent/wots`** *(Gno `LAWS.md`-aligned Post-Quantum Defense)*: Pure-Gno dual-hash (`crypto/sha256` + `crypto/keccak256`) Winternitz One-Time Signatures (`w=16`, 67 chains, **2,144-byte signature**, 32-byte compact public key hash, zero elliptic curves).

### Layer 2 — Developer CLI, Local BN254 Prover & Zero-Trust Gasless Relayer (`cli/`)
- **`latent vk2gno --from <snarkjs|gnark>`**: Compiles Circom `verification_key.json` or Go `gnark` `.vk` artifacts directly into importable `.gno` files with EIP-197 G2 coordinate ordering.
- **`latent proof2hex` & `latent gen-vectors`**: Deterministic proof serialization and real 825k-constraint R1CS vector generation.
- **`latent serve`**: Local BN254 prover API (`/api/prove/signal`, `/api/prove/pool`, `/api/vk2gno`) plus a **zero-trust gasless withdrawal relayer** (`/api/relay/withdraw`, `/api/relay/status`) that receives only public proofs and broadcasts `pool.Withdraw` on Onyx so brand-new `0 GNOT` addresses can receive shielded funds without connecting a wallet.

### Layer 3 — Live Privacy Realms (`gno.land/r/.../latent/*`)
- **`latent/pool` & `latent/pool/v2` (Shielded 1 GNOT Pool + LAWS Quantum Sunset Turnstile)**:
  - Fixed-denomination `1,000,000 ugnot` deposits gated by `cur.Previous().IsUserCall()` to prevent contract/reentrant deposit spoofing.
  - Groth16 withdrawal proofs quadratically bind `recipient`, `relayer`, and `fee` so front-runners or malicious relayers cannot alter payouts.
  - Strict Checks-Effects-Interactions nullifier spend map before `BankerTypeRealmSend` payout split.
  - **Post-Quantum Turnstile (`pool/v2`)**: Notes privately commit a dual-hash WOTS+ key (`secret = SHA256_253(noteEntropy, pqPKHash)`). Under a demonstrated BN254 quantum threat, `ActivateQuantumSunset` permanently freezes Groth16 withdrawals (blocking Shor counterfeiting) and unlocks `EmergencyExitPQ` — 100% pure SHA-256 Merkle + WOTS+ dual-hash recovery with shared cross-era nullifiers and zero elliptic-curve dependence.
- **`latent/signal` (Anonymous Group Signaling & Private Voting)**:
  - Trustless on-chain group membership via `latent/imt`, domain-separated scope nullifiers (`latent-signal:group:<gid>:poll:<pid>`), and native `gnoweb` `Render()` dashboard.

### Layer 4 — Circom Circuits & Interactive Web Studio (`circuits/`, `web/`)
- Browser-ready Circom 2 circuits (`circuits/signal.circom`, `circuits/pool.circom`).
- Full web experience: Landing page (`/`), 9-article technical documentation portal (`/docs`), and interactive Studio (`/studio`) with Adena wallet integration, 0-gas Relayer withdrawal flow, front-run simulation, and live `vk2gno` playground.

---

## 3. Verified Live Proof on Onyx Testnet (`onyx-1`)

Deployer namespace: `g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg`

- **Layer 1 Pure Packages**:
  - `field` (Block `1494040`): https://onyx.testnets.gno.land/p/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/field
  - `poseidon` (Block `1494042`): https://onyx.testnets.gno.land/p/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/poseidon
  - `imt` (Block `1494044`): https://onyx.testnets.gno.land/p/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/imt
  - `groth16` (Block `1494046`): https://onyx.testnets.gno.land/p/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/groth16
  - `wots` (Block `1830621`): https://onyx.testnets.gno.land/p/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/wots
- **Layer 3 Privacy Realms**:
  - `signal` (Block `1494047`): https://onyx.testnets.gno.land/r/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/signal
  - `pool` (Block `1494049`): https://onyx.testnets.gno.land/r/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/pool
  - `pool/v2` (Block `1830674`): https://onyx.testnets.gno.land/r/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/pool/v2

### Committed Live Groth16 Transactions (`onyx-1`)
| Action | Block | Gas Used (% of 3B Cap) | Storage Delta | TX Hash |
| :--- | ---: | ---: | ---: | :--- |
| `signal.Vote` (825,978 constraints) | `1494083` | `18,538,750` (`0.62%`) | `+188B` | `oIVuUFgm55HyJilu8iPUtG0rVBVGIJT6b42u5bSt2Ck=` |
| `pool.Deposit` (`1,000,000 ugnot`) | `1494085` | `8,800,781` (`0.29%`) | `+219B` | `VnuaXzSTw3Nd8NxDNoY37KAaqa5rClTysRqnfzVMrS0=` |
| `pool.Withdraw` (825,984 constraints) | `1494087` | `19,807,185` (`0.66%`) | `+173B` | `dRu6IZt2WL120A+tyxDY2/Vx2XqO75DJYe0+okxib74=` |

Live `pool.Withdraw` verified balances on Onyx:
- Fresh recipient `g1wfjkx6tsd9jkuap3ta047h6lta047h6lkk20gv`: **`+990,000 ugnot`**
- Relayer `g1wdjkuer9wgc47h6lta047h6lta047h6l56jtjc`: **`+10,000 ugnot`**

---

## 4. Security & Testing Verification

- **18/18 GnoVM tests passing** across all 8 packages/realms (`./scripts/test-gno.sh`) + **4/4 Go test suites passing** (including bit-for-bit Go/Gno WOTS+ parity).
- **23 adversarial attack vectors verified** (see `docs/ONYX_EVIDENCE.md`): non-EOA `Deposit` blocked by `IsUserCall()`, wrong denomination, duplicate commitments, recipient front-run swap, relayer address swap, relayer fee inflation, out-of-bounds fee, unknown Merkle root, BN254 scalar malleability (`>= R`), 1-bit proof corruption, double-spend nullifier replay, tampered vote choice, cross-poll proof replay, relayer pre-broadcast griefing checks, unauthorized Quantum Sunset activation, Groth16 withdrawal after sunset freeze, WOTS+ mempool recipient/fee front-run during PQ exit, and cross-era (`Groth16 -> PQ exit`) double-spend replay.
- **Full evidence & machine-readable receipts**: `docs/ONYX_EVIDENCE.md` and `docs/onyx-receipts.json`.

---

## 5. Quick Start

```bash
# Run all 13 GnoVM package & adversarial realm tests
./scripts/test-gno.sh

# Run Go CLI, vk2gno, and relayer tests
cd cli && go test -v ./...

# Launch local BN254 Prover + Web Studio (optionally enable live Onyx gasless relayer)
LATENT_RELAY_KEY=latent_onyx LATENT_RELAY_PASS=<passphrase> ./scripts/dev-studio.sh
```
