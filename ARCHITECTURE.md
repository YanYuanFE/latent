# Latent Architecture & Cryptographic Specification

## 1. Design Philosophy

Gno.land is transparent by default: source code, realm state, and balances are stored in plain text on-chain. **Latent** adds a **zero-trust cryptographic privacy layer** on top of Gno.land without requiring L1 consensus changes or trusted off-chain FHE/TEE operators.

Every core primitive is packaged as an immutable Gno pure package (`/p/latent/...`) so any realm on Gno.land can import ZK verification, Poseidon hashing, and incremental Merkle trees with zero boilerplate.

---

## 2. Cryptographic Primitives & Compatibility

### 2.1 Curve & Pairing (`crypto/bn254`)
GnoVM `v1.8.0-rc.1` (live on `onyx-1` and `gnoland-1`) provides native bindings in `crypto/bn254`:
- `G1Add(128 bytes)` -> `64 bytes` (EIP-196)
- `G1Mul(96 bytes)` -> `64 bytes` (EIP-196)
- `PairingCheck(k * 192 bytes)` -> `32 bytes` (`0x...01` iff product == 1 in $G_T$, EIP-197)

Groth16 verification checks the standard 4-pairing equation:
$$e(A, B) \cdot e(\text{vk}_x, -\gamma) \cdot e(C, -\delta) \cdot e(\alpha, -\beta) = 1$$
where:
$$\text{vk}_x = \text{IC}_0 + \sum_{i=1}^{n} \text{pub}_i \cdot \text{IC}_i$$

**Critical Security Invariant**:
Because `bn254.G1Mul` internally reduces scalars $\bmod R$ where:
$$R = \text{0x30644e72e131a029b85045b68181585d2833e84879b9709143e1f593f0000001}$$
`latent/groth16` validates every public input strictly satisfies $0 \le \text{pub}_i < R$ before computing `G1Mul`. Otherwise an attacker could submit `nullifier + R` and pass verification while bypassing `nullifiers[hash]` replay protection.

### 2.2 BN254 Scalar Field (`p/latent/field`)
Gno's stdlib intentionally omits `math/big`. `p/latent/field` implements constant-size 256-bit Montgomery arithmetic over $F_r$ using `[4]uint64` limbs and `math/bits` (`Add64`, `Sub64`, `Mul64`), providing:
- `FromBytes([32]byte)` / `ToBytes() [32]byte` (big-endian canonical representation)
- `Add`, `Sub`, `Mul`, `Square`, `Pow5` (hot path for Poseidon S-box $x^5$)

### 2.3 Poseidon(2) Hash (`p/latent/poseidon`)
Implements `circomlib`-compatible **Poseidon** over BN254 $F_r$ with width $t = 3$ (2 inputs + capacity 1):
- Full rounds $R_F = 8$ (4 + 4), partial rounds $R_P = 57$, S-box $\alpha = 5$.
- Uses exact `circomlib` / `iden3` round constants (`C`) and MDS matrix (`M`), guaranteeing bit-for-bit identical digests between Circom circuits (`circomlib/circuits/poseidon.circom`), `circomlibjs`, Go off-chain tools, and on-chain Gno realms.

### 2.4 Incremental Merkle Tree (`p/latent/imt`)
- Fixed depth $D$ (default $D = 20$, capacity $1,048,576$ leaves).
- Precomputed zero hashes `zeros[0..D-1]` where `zeros[0] = 0` (or configurable zero leaf) and `zeros[i] = Poseidon(zeros[i-1], zeros[i-1])`.
- Only stores `filledSubtrees[D]` + ring buffer `roots[30]` (`IsKnownRoot`), keeping Gno Storage Deposit minimal regardless of tree size.

---

## 3. Protocol Realms

### 3.1 Latent Signal (`r/latent/signal`) — Anonymous Identity & Voting
Inspired by Semaphore v4:
1. **Identity**: User holds private `secret` $\in F_r$; registers `commitment = Poseidon(secret, 0)` into a group's IMT.
2. **Anonymous Signaling / Voting**:
   - External nullifier `scope = HashToField(groupID, pollID)`
   - Public inputs: `[root, nullifierHash, signalHash, scope]`
   - Circuit proves:
     - `commitment = Poseidon(secret, 0)` is a leaf in Merkle tree with `root`
     - `nullifierHash = Poseidon(secret, scope)`
     - `signalHash` is quadratically constrained to prevent proof tampering
   - On-chain realm checks `IsKnownRoot(root)`, `!nullifierUsed[nullifierHash]`, and `groth16.Verify(vk, proof, publicInputs)`.

### 3.2 Latent Pool (`r/latent/pool`) — Shielded `ugnot` Pool
Inspired by Tornado / Privacy Pools:
1. **Deposit**: User sends exact `denomination` (e.g., `1000000ugnot`) with `commitment = Poseidon(nullifier, secret)`. Pool appends `commitment` to its IMT via `banker.BankerTypeOriginSend`.
2. **Withdraw**:
   - Public inputs: `[root, nullifierHash, recipientField, relayerField, feeField]`
   - Circuit proves knowledge of `(nullifier, secret)` for a leaf under `root` with `nullifierHash = Poseidon(nullifier, 1)`, while binding `recipient`, `relayer`, and `fee` into the proof so a Relayer cannot tamper with the payout address or steal funds.
   - Realm verifies proof, marks `nullifierHash` spent, and sends `(denomination - fee)` to `recipient` and `fee` to `relayer` via `banker.BankerTypeRealmSend`.

---

## 4. Circuit Stack Recommendation

**Primary: Circom 2 + `snarkjs` (BN254 Groth16)**, with **Go `gnark` export support** in `latent-cli`:
- **Why Circom + `snarkjs` for end-users**: Tiny browser WASM prover (~2 MB), <1.5s client-side proof generation in any browser, zero backend proving infrastructure, direct compatibility with existing Circom/Semaphore/Tornado circuits.
- **Why `gnark` support in `latent-cli`**: Native Go developers can write circuits in Go (`gnark`), run automated Go-to-Gno integration tests in CI, and export Gno Verifying Keys with the exact same `latent/groth16` on-chain verifier.
