# Latent — Onyx Testnet (`onyx-1`) Verification & Security Evidence Report

- **Network**: Gno.land Onyx Testnet (`onyx-1`)
- **Toolchain**: `gnolang/gno v1.8.0-rc.1` (matching live Onyx commit `fc79041f4`)
- **Deployer Namespace**: `g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg`
- **Block Gas Cap**: `3,000,000,000` (3B gas)
- **Machine-Readable Receipts**: [`docs/onyx-receipts.json`](./onyx-receipts.json)

---

## 1. Deployed On-Chain Packages & Realms (`onyx-1`)

All 8 packages and realms were deployed in dependency order onto Gno.land Onyx Testnet (`onyx-1`).

| Layer | Package / Realm Path | Block | Live gnoweb Link |
| :--- | :--- | ---: | :--- |
| Layer 1 (`p/`) | `gno.land/p/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/field` | `1494040` | https://onyx.testnets.gno.land/p/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/field |
| Layer 1 (`p/`) | `gno.land/p/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/poseidon` | `1494042` | https://onyx.testnets.gno.land/p/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/poseidon |
| Layer 1 (`p/`) | `gno.land/p/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/imt` | `1494044` | https://onyx.testnets.gno.land/p/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/imt |
| Layer 1 (`p/`) | `gno.land/p/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/groth16` | `1494046` | https://onyx.testnets.gno.land/p/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/groth16 |
| Layer 1 (`p/`) | `gno.land/p/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/wots` | `1830621` | https://onyx.testnets.gno.land/p/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/wots |
| Layer 3 (`r/`) | `gno.land/r/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/signal` | `1494047` | https://onyx.testnets.gno.land/r/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/signal |
| Layer 3 (`r/`) | `gno.land/r/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/pool` | `1494049` | https://onyx.testnets.gno.land/r/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/pool |
| Layer 3 (`r/`) | `gno.land/r/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/pool/v2` | `1830674` | https://onyx.testnets.gno.land/r/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/pool/v2 |

---

## 2. Live On-Chain Execution Receipts (`onyx-1`)

Every transaction below executed real BN254 pairing verification (`crypto/bn254.PairingCheck`) inside GnoVM against real `gnark` R1CS circuits (`825,978` constraints for `SignalCircuit`, `825,984` constraints for `PoolCircuit`) with on-chain trustless IMT state transitions.

| Operation | Realm Call | Block | Gas Used | % of 3B Cap | Storage Delta | TX Hash |
| :--- | :--- | ---: | ---: | ---: | ---: | :--- |
| Anonymous Vote | `signal.Vote` | `1494083` | `18,538,750` | `0.62%` | `+188B` | `oIVuUFgm55HyJilu8iPUtG0rVBVGIJT6b42u5bSt2Ck=` |
| Shielded Deposit (`1 GNOT`) | `pool.Deposit` | `1494085` | `8,800,781` | `0.29%` | `+219B` | `VnuaXzSTw3Nd8NxDNoY37KAaqa5rClTysRqnfzVMrS0=` |
| Shielded Withdrawal + Relayer Fee | `pool.Withdraw` | `1494087` | `19,807,185` | `0.66%` | `+173B` | `dRu6IZt2WL120A+tyxDY2/Vx2XqO75DJYe0+okxib74=` |

### Verified Shielded Payout Split (`pool.Withdraw` @ Block `1494087`)
- **Deposited Denomination**: `1,000,000 ugnot` (1 GNOT)
- **Recipient (`g1wfjkx6tsd9jkuap3ta047h6lta047h6lkk20gv`)**: received **`990,000 ugnot`** (0.99 GNOT)
- **Relayer (`g1wdjkuer9wgc47h6lta047h6lta047h6l56jtjc`)**: received **`10,000 ugnot`** (0.01 GNOT)
- **Pool Realm Net Escrow Balance After Withdrawal**: **`0 ugnot`**

---

## 3. Architectural & Gas Benchmarks

### Why Trustless On-Chain SHA-256 IMT + Pure-Gno Poseidon Dual Backend?
1. **Zero trusted `RootPublisher`**: Every `signal.JoinGroup` and `pool.Deposit` updates the Incremental Merkle Tree atomically inside GnoVM and pushes the new root into a 30-root rolling history ring buffer (`p/latent/imt`). No off-chain admin can censor leaves or forge group roots.
2. **Depth-20 scalability on GnoVM**:
   - `imt.NewSHA256(20, 30)` insert (`TestIMTSHA256Depth20LowGas`): **`4,674,056` gas** (**0.16%** of Onyx's 3B block cap, supporting `1,048,576` shielded commitments per pool).
   - Pure-Gno `poseidon.Hash2` (`circomlib`/`iden3`-exact `t=3, RF=8, RP=57`, verified bit-for-bit against `Poseidon(1,2)` and `Poseidon(0,0)`): provided in `p/latent/poseidon` for applications that prefer Poseidon commitments or shallow trees without trusting an external publisher.
3. **Dual-ecosystem BN254 Groth16 verification (`p/latent/groth16`)**:
   - Standard **256-byte proofs** (`A | B | C`, EIP-197 G2 order `x_imag | x_real | y_imag | y_real`) from **Circom / `snarkjs`**.
   - Extended **384-byte BSB22 Pedersen-committed proofs** (`A | B | C | Commitment | CommitmentPok`) from **Consensys `gnark`**, enabling Go-native circuits (`std/hash/sha2`) to verify directly on Gno.land.

### Local GnoVM Gas Profile (`./scripts/test-gno.sh`)

| Package / Realm | Test Function | Status | Measured GnoVM Gas |
| :--- | :--- | :---: | ---: |
| `p/.../latent/field` | `TestBasicArithmetic` | PASS | `7,071,566` |
| `p/.../latent/field` | `TestModulusWrapAndCanonical` | PASS | `3,693,977` |
| `p/.../latent/poseidon` | `TestPoseidonCircomlibVectors` | PASS | `826,157,944` |
| `p/.../latent/poseidon` | `TestPoseidonBytesValidation` | PASS | `414,528,183` |
| `p/.../latent/imt` | `TestIMTSHA256Depth20LowGas` | PASS | `4,674,056` |
| `p/.../latent/imt` | `TestIMTPoseidonInsertAndHistory` | PASS | `5,784,749,638` |
| `p/.../latent/groth16` | `TestVerifyRejectsMalformedAndMalleableInputs` | PASS | `970,892` |
| `p/.../latent/groth16` | `TestTrivialIdentityPairingCheck` | PASS | `2,375,076` |
| `p/.../latent/groth16` | `TestRealBN254Groth16Proof` | PASS | `17,892,801` |
| `r/.../latent/signal` | `TestEndToEndAnonymousVoteWithRealGroth16Proof` | PASS | `47,168,715` |
| `r/.../latent/signal` | `TestAdversarialSignalSecuritySuite` | PASS | `41,526,805` |
| `r/.../latent/pool` | `TestEndToEndShieldedDepositAndWithdraw` | PASS | `29,314,889` |
| `r/.../latent/pool` | `TestAdversarialPoolSecuritySuite` | PASS | `67,158,879` |
| `p/.../latent/wots` | `TestWOTSDualHashSignAndVerify` | PASS | `58,353,422` *(derive + sign + verify)* |
| `p/.../latent/wots` | `TestWOTSAdversarialRejections` | PASS | `101,891,160` |
| `r/.../latent/pool/v2` | `TestV2Groth16ShieldedWithdraw` | PASS | `14,465,587` |
| `r/.../latent/pool/v2` | `TestQuantumSunsetTurnstileAndWOTSExit` | PASS | `246,355,888` |
| `r/.../latent/pool/v2` | `TestCrossEraDoubleSpendBlocked` | PASS | `7,283,223` |

---

## 4. Adversarial Security Matrix (Verified in GnoVM & Go)

All 17 adversarial vectors below are automated in `./scripts/test-gno.sh` and `cd cli && go test -v ./...`.

| # | Attack Vector | Target | Defense Mechanism | Verified Outcome |
| :-: | :--- | :--- | :--- | :--- |
| 1 | Non-EOA / contract reentrant `Deposit` | `r/latent/pool` | `cur.Previous().IsUserCall()` guard before `unsafe.OriginSend()` | Aborts (`Deposit must be a direct user call`) |
| 2 | Underfunded / wrong denomination `Deposit` | `r/latent/pool` | Exact denomination check (`1,000,000 ugnot`) | Aborts |
| 3 | Duplicate leaf commitment replay | `r/latent/pool` | Commitment uniqueness map before IMT insert | Aborts (`commitment already deposited`) |
| 4 | Recipient front-running swap | `r/latent/pool` | Recipient field quadratically constrained in `PoolCircuit` + `PairingCheck` | Aborts (`invalid Groth16 withdrawal proof`) |
| 5 | Relayer address swap | `r/latent/pool` | Relayer field quadratically constrained in `PoolCircuit` | Aborts (`invalid Groth16 withdrawal proof`) |
| 6 | Relayer fee inflation (`10k -> 20k ugnot`) | `r/latent/pool` | Fee scalar constrained in `PoolCircuit` + `PairingCheck` | Aborts (`invalid Groth16 withdrawal proof`) |
| 7 | Fee out of bounds (`< 0` or `> 1 GNOT`) | `r/latent/pool` | Explicit bounds check before pairing | Aborts (`fee out of bounds`) |
| 8 | Forged / unknown Merkle root | `r/latent/pool` | Rolling 30-root history check (`Tree.IsKnownRoot`) | Aborts (`unknown Merkle root`) |
| 9 | BN254 scalar malleability (`nullifier >= R`) | `r/latent/pool` & `p/latent/groth16` | Strict `field.IsCanonicalBytes` check prior to `bn254.G1Mul` | Aborts (`invalid canonical BN254 field hex`) |
| 10 | 1-bit corrupted Groth16 proof | `r/latent/pool` | Native `crypto/bn254.PairingCheck` | Aborts (`invalid Groth16 withdrawal proof`) |
| 11 | Double-spend nullifier replay | `r/latent/pool` | Checks-Effects-Interactions nullifier spend map | Aborts (`nullifier already spent`) |
| 12 | Tampered vote choice (`YES -> NO`) | `r/latent/signal` | `SignalHash` bound as public input in `SignalCircuit` | Aborts |
| 13 | Duplicate identity commitment in group | `r/latent/signal` | Per-group commitment uniqueness map | Aborts |
| 14 | Unknown group Merkle root | `r/latent/signal` | Per-group IMT rolling root history | Aborts |
| 15 | Non-canonical nullifier scalar (`>= R`) | `r/latent/signal` | Strict `field.IsCanonicalBytes` check | Aborts |
| 16 | Cross-poll / cross-group proof replay | `r/latent/signal` | Domain-separated scope `latent-signal:group:<gid>:poll:<pid>` | Aborts |
| 17 | Relayer griefing (low fee / wrong relayer / `>= R` scalar) | `cli/internal/server` | Pre-broadcast validator in `/api/relay/withdraw` + serialized broadcast mutex | HTTP `400` rejected before touching gas |
| 18 | Unauthorized Quantum Sunset trigger | `r/latent/pool/v2` | Guardian check (`cur.Previous().Address() == p.Guardian`) | Aborts |
| 19 | `EmergencyExitPQ` invoked before Quantum Sunset | `r/latent/pool/v2` | Turnstile state gate (`p.QuantumSunset == true`) | Aborts |
| 20 | BN254 Groth16 withdrawal after Quantum Sunset | `r/latent/pool/v2` | One-way circuit breaker freezes `Withdraw` & `Deposit` | Aborts (`use EmergencyExitPQ`) |
| 21 | Mempool recipient front-run during PQ exit | `r/latent/pool/v2` + `p/latent/wots` | 2,144-byte dual-hash (`SHA-256 + Keccak-256`) WOTS+ signature over exit payload | Aborts (`invalid post-quantum WOTS+ exit signature`) |
| 22 | Fee inflation / bad Merkle path during PQ exit | `r/latent/pool/v2` + `p/latent/wots` | WOTS+ signature + pure SHA-256 Merkle inclusion check | Aborts |
| 23 | Cross-era double spend (`Groth16` pre-sunset -> `EmergencyExitPQ` post-sunset) | `r/latent/pool/v2` | Shared `p.Nullifiers` set (`SHA256_253(nullifier, 1)`) | Aborts (`nullifier already spent`) |

---

## 5. Zero-Trust Gasless Relayer Architecture (`/api/relay/withdraw`)

A shielded pool only provides end-to-end withdrawal privacy if a brand-new `0 GNOT` address can receive funds without first funding itself from a public exchange or depositor wallet.

- **Endpoint**: `POST /api/relay/withdraw` (status via `GET /api/relay/status` and `GET /api/health`)
- **Zero-Trust Boundary**: The relayer accepts **only** public artifacts (`poolId`, `rootHex`, `nullifierHashHex`, `recipient`, `relayer`, `fee`, `proofHex`). It **never** receives the deposit note, `secret`, `nullifier` preimage, or Merkle path.
- **Tamper-Proof Economics**: Because `recipient`, `relayer`, and `fee` are bound as public inputs inside the BN254 Groth16 proof, even a malicious relayer cannot redirect payouts or inflate fees.
- **Run with live Onyx relaying**:
  ```bash
  LATENT_RELAY_KEY=latent_onyx LATENT_RELAY_PASS=<passphrase> ./scripts/dev-studio.sh
  ```

---

## 6. Post-Quantum Defense-in-Depth (`p/latent/wots` & `r/latent/pool/v2`)

Shielded pools face two distinct quantum risks: **retrospective privacy loss** ("Harvest Now, Decrypt Later") and **soundness forgery** (Shor's algorithm breaking BN254 Groth16 to counterfeit withdrawals).

1. **Retrospective Privacy (Already Quantum-Resistant)**: Latent's Groth16 proofs are information-theoretically (perfectly) zero-knowledge, and leaf commitments + IMT internal nodes use native `SHA-256` (~126-bit Grover resistance).
2. **Quantum Counterfeiting Defense (Gno.land `LAWS.md` Quantum Sunset Turnstile)**:
   - **`p/latent/wots`**: Pure-Gno Winternitz One-Time Signatures (`w=16`, 67 chains, **2,144-byte signature**, **32-byte public key hash**) hardened with alternating `crypto/sha256` + `crypto/keccak256` chain steps and a dual-family root commitment. Bit-for-bit parity verified between Go (`cli/internal/wots`) and GnoVM (`p/.../latent/wots`).
   - **Privacy-Preserving Note Binding**: Deposits hide the WOTS+ public key inside two SHA-256 layers: `secret = SHA256_253(noteEntropy, pqPKHash)` and `commitment = SHA256_253(nullifier, secret)`. Zero extra Groth16 circuit constraints in normal mode.
   - **One-Way Circuit Breaker (`ActivateQuantumSunset`)**: Freezes `Deposit` and BN254 `Withdraw`, unlocking `EmergencyExitPQ` (pure SHA-256 Merkle inclusion + WOTS+ dual-hash signature — zero BN254, zero secp256k1). Both eras share `p.Nullifiers`, preventing cross-era double spends.

---

## 7. Reproducibility & Disclosures

### Reproduce All Verification Suites Locally
```bash
# 1. All 13 GnoVM package & realm tests (including 17 adversarial vectors)
./scripts/test-gno.sh

# 2. Go CLI, snarkjs/gnark codegen, and relayer unit tests
cd cli && go test -v ./...

# 3. Web Studio + Landing + Docs production build
cd web && npm run build
```

### Current Scope Disclosures
- **Developer Preview**: Latent has not undergone a third-party external cryptography audit. All on-chain test transactions were executed on Gno.land Onyx testnet (`onyx-1`).
- **Circuit Depth**: Default live pools and groups on Onyx use depth-8 SHA-256 IMT circuits (`256` leaves) for fast interactive proving (~1–2s in Go `gnark`), while `p/latent/imt` is benchmarked at depth 20 (`1,048,576` leaves, `4.67M` gas/insert) and `circuits/*.circom` provide browser-ready depth-20 Circom circuits.
