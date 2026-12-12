pragma circom 2.1.6;

include "circomlib/circuits/poseidon.circom";
include "circomlib/circuits/mux1.circom";

// Latent Pool Circuit (Shielded ugnot withdrawal with Relayer fee binding)
//
// Hash backend note:
//   This Circom 2 template targets depth-20 Poseidon(2) IMTs (`imt.NewPoseidon(20, 30)` +
//   custom VK via `pool.CreatePool` exported by `latent vk2gno --from snarkjs`).
//   The default Onyx testnet realm uses the depth-8 SHA-256 IMT gnark circuit (`cli/internal/gnarkexport`)
//   for 4.67M-gas on-chain Merkle inserts.
//
// Private inputs:
//   - nullifier:     random secret nullifier in BN254 Fr
//   - secret:        random secret blinding factor in BN254 Fr
//   - pathElements:  Merkle sibling nodes from commitment leaf to root
//   - pathIndices:   0 if left child, 1 if right child
//
// Public inputs (order must match Gno realm r/latent/pool):
//   [0] root:          Merkle root of deposit commitments
//   [1] nullifierHash: Poseidon(nullifier, 1) — marks deposit spent
//   [2] recipient:     hash-to-field of Gno recipient address
//   [3] relayer:       hash-to-field of Gno relayer address (0 if self-relay)
//   [4] fee:           relayer fee in ugnot
template LatentPool(levels) {
    signal input nullifier;
    signal input secret;
    signal input pathElements[levels];
    signal input pathIndices[levels];

    signal input root;
    signal input nullifierHash;
    signal input recipient;
    signal input relayer;
    signal input fee;

    // 1. Commitment = Poseidon(nullifier, secret)
    component commitHash = Poseidon(2);
    commitHash.inputs[0] <== nullifier;
    commitHash.inputs[1] <== secret;

    // 2. NullifierHash = Poseidon(nullifier, 1)
    component nulHash = Poseidon(2);
    nulHash.inputs[0] <== nullifier;
    nulHash.inputs[1] <== 1;
    nulHash.out === nullifierHash;

    // 3. Verify Merkle membership against root
    component hashers[levels];
    component mux[levels];
    signal cur[levels + 1];
    cur[0] <== commitHash.out;

    for (var i = 0; i < levels; i++) {
        pathIndices[i] * (1 - pathIndices[i]) === 0;

        mux[i] = MultiMux1(2);
        mux[i].c[0][0] <== cur[i];
        mux[i].c[0][1] <== pathElements[i];
        mux[i].c[1][0] <== pathElements[i];
        mux[i].c[1][1] <== cur[i];
        mux[i].s <== pathIndices[i];

        hashers[i] = Poseidon(2);
        hashers[i].inputs[0] <== mux[i].out[0];
        hashers[i].inputs[1] <== mux[i].out[1];
        cur[i + 1] <== hashers[i].out;
    }
    cur[levels] === root;

    // 4. Bind recipient, relayer, and fee quadratically to prevent front-running / tampering
    signal recipientSq;
    signal relayerSq;
    signal feeSq;
    recipientSq <== recipient * recipient;
    relayerSq <== relayer * relayer;
    feeSq <== fee * fee;
}

component main { public [root, nullifierHash, recipient, relayer, fee] } = LatentPool(20);
