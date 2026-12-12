export const DEPLOYER_NS = "g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg";

export interface DocBlock {
  type: "paragraph" | "heading" | "code" | "list" | "table" | "callout";
  title?: string;
  text?: string;
  items?: string[];
  code?: string;
  label?: string;
  lang?: string;
  headers?: string[];
  rows?: string[][];
  tone?: "neutral" | "accent" | "verified";
}

export interface DocPageData {
  id: string;
  group: string;
  title: string;
  summary: string;
  blocks: DocBlock[];
}

export const DOC_GROUPS = [
  "Getting started",
  "Layer 1 packages",
  "Developer CLI",
  "Privacy realms",
  "Security and Onyx",
] as const;

export const DOC_PAGES: DocPageData[] = [
  {
    id: "introduction",
    group: "Getting started",
    title: "Introduction to Latent",
    summary:
      "How Latent builds a zero-trust cryptographic privacy layer directly on GnoVM's native crypto/bn254 bindings.",
    blocks: [
      {
        type: "paragraph",
        text: "Gno.land is radically transparent by design: source code, realm state, balances, and transactions live on-chain in plain readable form. That transparency works well for public goods and auditable governance, but private voting, anonymous whistleblowing, and shielded asset transfers require an opt-in zero-knowledge layer.",
      },
      {
        type: "paragraph",
        text: "Latent delivers on-chain privacy without modifying L1 consensus or relying on centralized off-chain coprocessors. Starting with Gno v1.8.0-rc.1 on onyx-1 and gnoland-1, GnoVM exposes native EIP-196 and EIP-197 bindings over the BN254 curve in crypto/bn254. Latent packages those primitives into composable Gno libraries and reference privacy realms.",
      },
      {
        type: "heading",
        title: "Four-layer architecture",
      },
      {
        type: "table",
        headers: ["Layer", "Components", "Role"],
        rows: [
          [
            "Layer 1 pure packages",
            "field, poseidon, imt, groth16",
            "Immutable on-chain libraries any realm can import directly",
          ],
          [
            "Layer 2 CLI tooling",
            "latent vk2gno, proof2hex, serve",
            "Convert snarkjs and gnark VKs to Gno and run local proving",
          ],
          [
            "Layer 3 privacy realms",
            "r/.../latent/signal, r/.../latent/pool",
            "Reference anonymous voting and shielded 1 GNOT pool protocols",
          ],
          [
            "Layer 4 circuits and UI",
            "Circom 2, gnark R1CS, Web Studio",
            "Client-side proof generation and Adena wallet broadcasting",
          ],
        ],
      },
      {
        type: "callout",
        tone: "accent",
        title: "Zero off-chain trust assumption",
        text: "Every state transition and BN254 pairing check executes deterministically inside GnoVM. Even if a prover server or relayer goes offline or attempts to tamper with parameters, funds and votes stay cryptographically bound to the user's proof.",
      },
    ],
  },
  {
    id: "quickstart",
    group: "Getting started",
    title: "Quickstart",
    summary:
      "Install Gno v1.8.0-rc.1, run all six on-chain package tests locally, and launch the interactive Web Studio with the local gnark prover.",
    blocks: [
      {
        type: "heading",
        title: "Install Gno v1.8.0-rc.1 matching Onyx",
      },
      {
        type: "code",
        label: "shell",
        lang: "bash",
        code: `curl -fsSL https://raw.githubusercontent.com/gnolang/gno/master/misc/install.sh | sh -s -- --version v1.8.0-rc.1
git clone --depth 1 --branch v1.8.0-rc.1 https://github.com/gnolang/gno.git "$HOME/.gno/gno"

export PATH="$HOME/.gno/bin:$PATH"
export GNOROOT="$HOME/.gno/gno"`,
      },
      {
        type: "heading",
        title: "Run on-chain Gno tests with real BN254 proofs",
      },
      {
        type: "paragraph",
        text: "The test suite executes real 825k-constraint Groth16 proofs verified natively on GnoVM across field, poseidon, imt, groth16, signal, and pool.",
      },
      {
        type: "code",
        label: "scripts/test-gno.sh",
        lang: "bash",
        code: `cd latent
./scripts/test-gno.sh`,
      },
      {
        type: "heading",
        title: "Launch Latent Web Studio and local prover",
      },
      {
        type: "code",
        label: "scripts/dev-studio.sh",
        lang: "bash",
        code: `cd latent
./scripts/dev-studio.sh
# Prover API:  http://127.0.0.1:8787
# Web Studio:  http://localhost:5173`,
      },
      {
        type: "callout",
        tone: "verified",
        title: "Synchronized proving and verifying keys",
        text: "Proving keys cached in .latent-cache/ match the exact VerifyingKeys deployed live on onyx-1. Proofs generated locally in Web Studio verify directly against the live Onyx realms.",
      },
    ],
  },
  {
    id: "groth16",
    group: "Layer 1 packages",
    title: "Universal BN254 Groth16 verifier",
    summary:
      "gno.land/p/.../latent/groth16 verifies both Circom/snarkjs (256-byte proofs) and Consensys gnark BSB22 Pedersen-committed circuits (384-byte proofs).",
    blocks: [
      {
        type: "code",
        label: "Import path on Onyx",
        lang: "gno",
        code: `import "gno.land/p/${DEPLOYER_NS}/latent/groth16"`,
      },
      {
        type: "heading",
        title: "Verification equation",
      },
      {
        type: "paragraph",
        text: "VerifyingKeys store pre-negated G2 elements (-Beta, -Gamma, -Delta) in EIP-197 imaginary-first byte order (x_imag | x_real | y_imag | y_real). Verification executes a single 4-pairing check through crypto/bn254.PairingCheck:",
      },
      {
        type: "code",
        label: "Pairing check",
        lang: "text",
        code: `vkX = IC[0] + sum(publicInputs[i] * IC[i+1])
e(A, B) * e(vkX, -Gamma) * e(C, -Delta) * e(Alpha, -Beta) == 1`,
      },
      {
        type: "heading",
        title: "Usage in any Gno realm",
      },
      {
        type: "code",
        label: "verify_example.gno",
        lang: "gno",
        code: `func SubmitProof(cur realm, proofBytes []byte, pub0, pub1 [32]byte) {
    proof, ok := groth16.ParseProof(proofBytes)
    if !ok {
        panic("invalid proof length: expected 256B or 384B")
    }
    if !groth16.Verify(MyVerifyingKey(), proof, [][32]byte{pub0, pub1}) {
        panic("invalid BN254 Groth16 proof")
    }
}`,
      },
      {
        type: "callout",
        tone: "accent",
        title: "Critical security invariant: strict scalar range check",
        text: "Gno's crypto/bn254.G1Mul reduces scalars modulo R internally. Without checking 0 <= input < R beforehand, an attacker could submit (nullifier + R) and pass pairing verification while bypassing nullifiers[hash] replay protection. latent/groth16 enforces field.IsCanonicalBytes on every caller-supplied public input before calling G1Mul.",
      },
      {
        type: "heading",
        title: "BSB22 Pedersen commitment extension for gnark",
      },
      {
        type: "paragraph",
        text: "Modern gnark circuits that use lookup tables (std/hash/sha2, std/math/uints, std/rangecheck) emit a 384-byte proof carrying a Pedersen commitment and proof of knowledge (Commitment | CommitmentPok). When vk.HasCommitment is true, Verify checks e(Commitment, GSigmaNeg) * e(CommitmentPok, G) == 1, hashes Commitment via SHA-256 into the challenge wire, folds Commitment into vkX, and runs the final 4-pairing check.",
      },
    ],
  },
  {
    id: "field-poseidon",
    group: "Layer 1 packages",
    title: "BN254 field arithmetic and Poseidon",
    summary:
      "Constant-size 256-bit Montgomery arithmetic over BN254 Fr ([4]uint64) and circomlib-exact Poseidon(2) hashing with zero math/big dependency.",
    blocks: [
      {
        type: "paragraph",
        text: "Gno's standard library omits math/big. p/latent/field implements 4-limb CIOS Montgomery arithmetic using math/bits (Add64, Sub64, Mul64) over the BN254 scalar field modulus R = 0x30644e72e131a029b85045b68181585d2833e84879b9709143e1f593f0000001.",
      },
      {
        type: "code",
        label: "field and poseidon usage",
        lang: "gno",
        code: `import (
    "gno.land/p/${DEPLOYER_NS}/latent/field"
    "gno.land/p/${DEPLOYER_NS}/latent/poseidon"
)

// Circomlib and iden3 exact Poseidon(1, 2):
// 0x115cc0f5e7d690413df64c6b9662e9cf2a3617f2743245519e19607a4417189a
digest := poseidon.Hash2(field.FromUint64(1), field.FromUint64(2)).ToBytes()`,
      },
      {
        type: "heading",
        title: "Circomlib verified test vectors",
      },
      {
        type: "table",
        headers: ["Input", "Expected BN254 Fr digest (hex)", "Status"],
        rows: [
          [
            "Poseidon(1, 2)",
            "115cc0f5e7d690413df64c6b9662e9cf2a3617f2743245519e19607a4417189a",
            "Bit-for-bit match",
          ],
          [
            "Poseidon(0, 0)",
            "2098f5fb9e239eab3ceac3f27b81e481dc3124d55ffed523a839ee8446b64864",
            "Bit-for-bit match",
          ],
        ],
      },
    ],
  },
  {
    id: "imt",
    group: "Layer 1 packages",
    title: "Incremental Merkle tree",
    summary:
      "Storage-deposit optimized Incremental Merkle Tree with rolling 30-root history and pluggable SHA-256 or Poseidon backends.",
    blocks: [
      {
        type: "paragraph",
        text: "On Gno.land, every persisted byte locks ugnot as a Storage Deposit. Storing a full depth-20 Merkle tree (2M nodes) would lock excessive capital. p/latent/imt stores only depth filled subtrees plus a circular buffer of 30 recent roots, keeping total state under 2 KB regardless of tree size.",
      },
      {
        type: "heading",
        title: "Choosing between SHA-256 and Poseidon backends",
      },
      {
        type: "table",
        headers: ["Backend", "Gas per insert", "Onyx MaxGas (3B) fit", "Recommended use"],
        rows: [
          [
            "imt.NewSHA256(20, 30)",
            "4.67M gas (depth 20)",
            "0.16% of block cap",
            "Production Onyx and mainnet realms",
          ],
          [
            "imt.NewPoseidon(d, 30)",
            "415M gas per level",
            "Shallow trees (depth <= 5)",
            "Circomlib compatibility or future native Poseidon",
          ],
        ],
      },
      {
        type: "code",
        label: "imt_example.gno",
        lang: "gno",
        code: `import "gno.land/p/${DEPLOYER_NS}/latent/imt"

tree := imt.NewSHA256(20, 30) // 1,048,576 leaves, under 2 KB state
leafIdx, newRoot := tree.Insert(commitmentBytes)
if !tree.IsKnownRoot(proofRoot) {
    panic("stale or unknown Merkle root")
}`,
      },
    ],
  },
  {
    id: "cli",
    group: "Developer CLI",
    title: "CLI exporter and prover server",
    summary:
      "Convert Circom/snarkjs or gnark verifying keys into Gno code, encode proofs to hex, and run a cached HTTP prover bridge for web apps.",
    blocks: [
      {
        type: "heading",
        title: "Export a snarkjs verification key to Gno",
      },
      {
        type: "paragraph",
        text: "The Gno counterpart to snarkjs zkey export solidityverifier. It validates every G1 and G2 point on BN254, negates Beta, Gamma, and Delta on G2, reorders snarkjs [real, imag] pairs into EIP-197 [imag, real] bytes, and emits a clean .gno file.",
      },
      {
        type: "code",
        label: "vk2gno CLI",
        lang: "bash",
        code: `cd latent/cli

# From Circom and snarkjs
go run ./cmd/latent vk2gno \\
  --from snarkjs \\
  --in ../circuits/build/signal_vk.json \\
  --out vk_signal.gno \\
  --pkg signal

# From binary Consensys gnark VK
go run ./cmd/latent vk2gno \\
  --from gnark \\
  --in ../.latent-cache/signal_d8.vk \\
  --out vk_signal.gno \\
  --pkg signal

# Convert snarkjs proof.json into 256-byte hex for gnokey maketx call
go run ./cmd/latent proof2hex --in proof.json`,
      },
      {
        type: "heading",
        title: "Local HTTP Prover API (latent serve)",
      },
      {
        type: "table",
        headers: ["Endpoint", "Method", "Purpose"],
        rows: [
          ["/api/health", "GET", "Prover readiness, curve, depth, and constraint counts"],
          ["/api/prove/signal", "POST", "Build Merkle path and prove SignalCircuit (825,978 constraints)"],
          ["/api/prove/pool", "POST", "Build Merkle path and prove PoolCircuit (825,984 constraints)"],
          ["/api/vk2gno", "POST", "Validate snarkjs JSON and return EIP-197 Gno VK source"],
        ],
      },
    ],
  },
  {
    id: "signal-realm",
    group: "Privacy realms",
    title: "Latent Signal realm",
    summary:
      "Semaphore-style anonymous group membership, private voting, and arbitrary anonymous signaling verified on-chain via crypto/bn254.",
    blocks: [
      {
        type: "code",
        label: "Live Onyx realm path",
        lang: "text",
        code: `gno.land/r/${DEPLOYER_NS}/latent/signal`,
      },
      {
        type: "heading",
        title: "Public inputs layout (4 field elements)",
      },
      {
        type: "table",
        headers: ["Index", "Signal", "Derivation"],
        rows: [
          ["[0]", "root", "Known SHA-256 IMT root from group.Tree.IsKnownRoot"],
          ["[1]", "nullifierHash", "SHA256_253(secret, scope) prevents double voting"],
          ["[2]", "signalHash", "HashToField253(choice) bound quadratically in circuit"],
          ["[3]", "scope", "HashToField253(\"latent-signal:group:<gid>:poll:<pid>\")"],
        ],
      },
      {
        type: "heading",
        title: "Realm entrypoints",
      },
      {
        type: "list",
        items: [
          "CreateGroup(cur realm, name string) uint64 deploys a new anonymous group using the default depth-8 VK.",
          "CreateGroupWithConfig(cur realm, name string, depth int, vk *groth16.VerifyingKey) uint64 plugs in any custom Circom or gnark VK.",
          "JoinGroup(cur realm, groupID uint64, commitmentHex string) uint32 appends a blinded identity commitment (+221 B storage).",
          "CreatePoll(cur realm, groupID uint64, title, optionsCSV string) uint64 opens a scoped anonymous poll.",
          "Vote(cur realm, pollID uint64, rootHex, nullifierHex, choice, proofHex string) verifies the Groth16 proof and tallies the vote (+188 B storage).",
          "BroadcastSignal(cur realm, groupID uint64, scopeLabel, message, rootHex, nullifierHex, proofHex string) supports general-purpose anonymous messages.",
        ],
      },
    ],
  },
  {
    id: "pool-realm",
    group: "Privacy realms",
    title: "Latent Pool realm",
    summary:
      "Non-custodial fixed-denomination shielded ugnot pool with zero-knowledge withdrawals and cryptographic relayer fee binding.",
    blocks: [
      {
        type: "code",
        label: "Live Onyx realm path",
        lang: "text",
        code: `gno.land/r/${DEPLOYER_NS}/latent/pool`,
      },
      {
        type: "heading",
        title: "Public inputs layout (5 field elements)",
      },
      {
        type: "table",
        headers: ["Index", "Signal", "Purpose"],
        rows: [
          ["[0]", "root", "Known deposit Merkle root in pool.Tree"],
          ["[1]", "nullifierHash", "SHA256_253(nullifier, 1) marks deposit spent"],
          ["[2]", "recipientField", "HashToField253(recipient.String()) blocks address swap"],
          ["[3]", "relayerField", "HashToField253(relayer.String()) binds relayer payout"],
          ["[4]", "fee", "Relayer fee in ugnot (0 <= fee <= denomination)"],
        ],
      },
      {
        type: "heading",
        title: "Gno v1.8 security protections",
      },
      {
        type: "list",
        items: [
          "Direct EOA payment guard: Deposit enforces cur.Previous().IsUserCall() before inspecting unsafe.OriginSend(), preventing phantom-send exploits via MsgRun ephemeral realms.",
          "Checks-Effects-Interactions: Withdraw marks pool.Nullifiers[nulKey] = true before calling banker.NewBanker(banker.BankerTypeRealmSend, cur).SendCoins(...).",
          "Front-running immunity: recipient, relayer, and fee are quadratically constrained inside PoolCircuit. Swapping any parameter invalidates the BN254 pairing check.",
        ],
      },
    ],
  },
  {
    id: "onyx-deployment",
    group: "Security and Onyx",
    title: "Live Onyx deployment and benchmarks",
    summary:
      "All six deployed package addresses, real on-chain BN254 Groth16 transaction hashes, and measured gas and storage footprints on onyx-1.",
    blocks: [
      {
        type: "heading",
        title: "Deployed packages on onyx-1 (v1.8.0-rc.1)",
      },
      {
        type: "table",
        headers: ["Package", "Height", "Deploy gas", "TX hash"],
        rows: [
          ["p/.../latent/field", "1494040", "13,240,661", "YJVrE1jFYLr/+vlYu/5IyvOLj35UJSh1zHKZiScbN7A="],
          ["p/.../latent/poseidon", "1494042", "56,778,157", "MnV++ZTqJKlqEe2JqZaBODim/ALBFl8cNTODgXU8Sro="],
          ["p/.../latent/imt", "1494044", "11,624,800", "AlaqUvzzvvGvq4FjRG+z6oEke4rc1lxrI2ZKiEZAoUo="],
          ["p/.../latent/groth16", "1494046", "16,506,655", "50dZAHVqfF1Qg7vWOYjj2H8NQ9m6TDP2PgtRu1/1Po0="],
          ["r/.../latent/signal", "1494047", "24,829,299", "a4BgDiCw07pbUPDfnMp6V9T86Ey//H0aQgCBVGffYcU="],
          ["r/.../latent/pool", "1494049", "23,190,692", "QnepxWI9nfGeOvXKBP+lo8ogpS+IP8MCXtgks1nyIe8="],
        ],
      },
      {
        type: "heading",
        title: "Live Groth16 execution benchmarks on onyx-1",
      },
      {
        type: "table",
        headers: ["Transaction", "Height", "Gas used", "Storage delta", "TX hash"],
        rows: [
          [
            "signal.JoinGroup",
            "1494081",
            "8,302,453",
            "+221 B",
            "JzuF5Wy+8e/Gy3Job5qhgUjTYRwEVyUG1nUotzpTGLI=",
          ],
          [
            "signal.Vote (Groth16)",
            "1494083",
            "18,538,750",
            "+188 B",
            "oIVuUFgm55HyJilu8iPUtG0rVBVGIJT6b42u5bSt2Ck=",
          ],
          [
            "pool.Deposit (1 GNOT)",
            "1494085",
            "8,800,781",
            "+219 B",
            "VnuaXzSTw3Nd8NxDNoY37KAaqa5rClTysRqnfzVMrS0=",
          ],
          [
            "pool.Withdraw (Groth16)",
            "1494087",
            "19,807,185",
            "+173 B",
            "dRu6IZt2WL120A+tyxDY2/Vx2XqO75DJYe0+okxib74=",
          ],
        ],
      },
      {
        type: "callout",
        tone: "verified",
        title: "Verified shielded payout split",
        text: "pool.Withdraw verified an 825,984-constraint BN254 proof on Onyx at block 1494087, transferring 990,000 ugnot to fresh recipient g1wfjkx6tsd9jkuap3ta047h6lta047h6lkk20gv and 10,000 ugnot to relayer g1wdjkuer9wgc47h6lta047h6lta047h6l56jtjc.",
      },
    ],
  },
];
