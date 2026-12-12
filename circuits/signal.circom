pragma circom 2.1.6;

include "circomlib/circuits/poseidon.circom";
include "circomlib/circuits/mux1.circom";

// Latent Signal Circuit (Semaphore-compatible anonymous group membership + signaling)
//
// Hash backend note:
//   This Circom 2 template targets depth-20 Poseidon(2) IMTs (`imt.NewPoseidon(20, 30)` +
//   custom VK via `signal.CreateGroupWithConfig` exported by `latent vk2gno --from snarkjs`).
//   The default Onyx testnet realm uses the depth-8 SHA-256 IMT gnark circuit (`cli/internal/gnarkexport`)
//   for 4.67M-gas on-chain Merkle inserts.
//
// Private inputs:
//   - secret:        user's identity secret in BN254 Fr
//   - pathElements:  Merkle sibling nodes from leaf to root
//   - pathIndices:   0 if current node is left child, 1 if right child
//
// Public inputs (order must match Gno realm r/latent/signal):
//   [0] root:          Merkle root of registered identity commitments
//   [1] nullifierHash: Poseidon(secret, scope) — prevents double signaling per scope
//   [2] signalHash:    hash of the vote/message bound quadratically into the proof
//   [3] scope:         domain separator (e.g. groupID || pollID)
template LatentSignal(levels) {
    signal input secret;
    signal input pathElements[levels];
    signal input pathIndices[levels];

    signal input root;
    signal input nullifierHash;
    signal input signalHash;
    signal input scope;

    // 1. Identity commitment = Poseidon(secret, 0)
    component idHash = Poseidon(2);
    idHash.inputs[0] <== secret;
    idHash.inputs[1] <== 0;

    // 2. Verify Merkle membership against root
    component hashers[levels];
    component mux[levels];
    signal cur[levels + 1];
    cur[0] <== idHash.out;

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

    // 3. Nullifier = Poseidon(secret, scope)
    component nulHash = Poseidon(2);
    nulHash.inputs[0] <== secret;
    nulHash.inputs[1] <== scope;
    nulHash.out === nullifierHash;

    // 4. Bind signalHash into constraints so relayers cannot tamper with the vote/message
    signal signalSq;
    signalSq <== signalHash * signalHash;
}

component main { public [root, nullifierHash, signalHash, scope] } = LatentSignal(20);
