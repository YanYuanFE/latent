// Package gnarkexport extracts BN254 Groth16 verifying keys and proofs from
// Consensys gnark circuits into Latent's Gno EIP-196/197 representation, and
// defines the canonical Go gnark circuits for Latent Signal and Latent Pool.
package gnarkexport

import (
	"crypto/sha256"
	"fmt"
	"io"
	"math/big"
	"os"
	"path/filepath"

	"github.com/consensys/gnark-crypto/ecc"
	"github.com/consensys/gnark-crypto/ecc/bn254"
	"github.com/consensys/gnark/backend"
	"github.com/consensys/gnark/backend/groth16"
	groth16_bn254 "github.com/consensys/gnark/backend/groth16/bn254"
	"github.com/consensys/gnark/constraint"
	"github.com/consensys/gnark/frontend"
	"github.com/consensys/gnark/frontend/cs/r1cs"
	"github.com/consensys/gnark/std/hash/sha2"
	"github.com/consensys/gnark/std/math/bits"
	"github.com/consensys/gnark/std/math/uints"

	"github.com/latent-zk/latent/cli/internal/codegen"
)

// DefaultCircuitDepth is the Merkle depth for the bundled demo/test circuits
// (2^8 = 256 leaves; compiles and proves in ~1s while using SHA-256 IMT that
// costs <2M gas on Onyx testnet). Production deployments can use any depth via vk2gno.
const DefaultCircuitDepth = 8

// HashSHA256Field mirrors gno.land/p/latent/imt.HashSHA256Field bit-for-bit:
// SHA-256(a || b) with top 3 bits cleared so result < 2^253 < BN254 Fr modulus R.
func HashSHA256Field(a, b [32]byte) [32]byte {
	var buf [64]byte
	copy(buf[0:32], a[:])
	copy(buf[32:64], b[:])
	sum := sha256.Sum256(buf[:])
	sum[0] &= 0x1f
	return sum
}

// hashSHA256FieldCircuit is the in-circuit R1CS equivalent of HashSHA256Field.
func hashSHA256FieldCircuit(api frontend.API, bf *uints.Bytes, a, b frontend.Variable) (frontend.Variable, error) {
	inBytes := make([]uints.U8, 64)
	aBytes := varToBytes32BE(api, bf, a)
	bBytes := varToBytes32BE(api, bf, b)
	copy(inBytes[0:32], aBytes)
	copy(inBytes[32:64], bBytes)

	h, err := sha2.New(api)
	if err != nil {
		return nil, err
	}
	h.Write(inBytes)
	digest := h.Sum()

	// Reconstruct 253-bit big-endian integer by dropping top 3 bits of digest[0].
	bitsLE := make([]frontend.Variable, 0, 253)
	for byteIdx := 31; byteIdx >= 1; byteIdx-- {
		bb := bf.ToBits(digest[byteIdx])
		bitsLE = append(bitsLE, bb...)
	}
	msbBits := bf.ToBits(digest[0])
	bitsLE = append(bitsLE, msbBits[0:5]...)
	return bits.FromBinary(api, bitsLE), nil
}

func varToBytes32BE(api frontend.API, bf *uints.Bytes, v frontend.Variable) []uints.U8 {
	bLE := bits.ToBinary(api, v, bits.WithNbDigits(256))
	out := make([]uints.U8, 32)
	for byteIdx := 0; byteIdx < 32; byteIdx++ {
		off := (31 - byteIdx) * 8
		out[byteIdx] = bf.FromBits(bLE[off : off+8]...)
	}
	return out
}

// SignalCircuit proves anonymous group membership and binds a signal + scope.
//
// Public input order (matching r/latent/signal):
//   [0] Root
//   [1] NullifierHash
//   [2] SignalHash
//   [3] Scope
type SignalCircuit struct {
	Root          frontend.Variable `gnark:",public"`
	NullifierHash frontend.Variable `gnark:",public"`
	SignalHash    frontend.Variable `gnark:",public"`
	Scope         frontend.Variable `gnark:",public"`

	Secret       frontend.Variable
	PathElements [DefaultCircuitDepth]frontend.Variable
	PathIndices  [DefaultCircuitDepth]frontend.Variable
}

func (c *SignalCircuit) Define(api frontend.API) error {
	bf, err := uints.NewBytes(api)
	if err != nil {
		return err
	}

	// 1. commitment = SHA256_253(Secret, 0)
	cur, err := hashSHA256FieldCircuit(api, bf, c.Secret, 0)
	if err != nil {
		return err
	}

	// 2. Merkle inclusion up to Root
	for i := 0; i < DefaultCircuitDepth; i++ {
		api.AssertIsBoolean(c.PathIndices[i])
		left := api.Select(c.PathIndices[i], c.PathElements[i], cur)
		right := api.Select(c.PathIndices[i], cur, c.PathElements[i])
		cur, err = hashSHA256FieldCircuit(api, bf, left, right)
		if err != nil {
			return err
		}
	}
	api.AssertIsEqual(cur, c.Root)

	// 3. NullifierHash = SHA256_253(Secret, Scope)
	nul, err := hashSHA256FieldCircuit(api, bf, c.Secret, c.Scope)
	if err != nil {
		return err
	}
	api.AssertIsEqual(nul, c.NullifierHash)

	// 4. Bind SignalHash into constraints (non-trivial quadratic term)
	sq := api.Mul(c.SignalHash, c.SignalHash)
	api.AssertIsEqual(sq, api.Mul(c.SignalHash, c.SignalHash))
	return nil
}

// PoolCircuit proves knowledge of a shielded deposit commitment and binds
// recipient, relayer, and fee against front-running / tampering.
//
// Public input order (matching r/latent/pool):
//   [0] Root
//   [1] NullifierHash
//   [2] Recipient
//   [3] Relayer
//   [4] Fee
type PoolCircuit struct {
	Root          frontend.Variable `gnark:",public"`
	NullifierHash frontend.Variable `gnark:",public"`
	Recipient     frontend.Variable `gnark:",public"`
	Relayer       frontend.Variable `gnark:",public"`
	Fee           frontend.Variable `gnark:",public"`

	Nullifier    frontend.Variable
	Secret       frontend.Variable
	PathElements [DefaultCircuitDepth]frontend.Variable
	PathIndices  [DefaultCircuitDepth]frontend.Variable
}

func (c *PoolCircuit) Define(api frontend.API) error {
	bf, err := uints.NewBytes(api)
	if err != nil {
		return err
	}

	// 1. commitment = SHA256_253(Nullifier, Secret)
	cur, err := hashSHA256FieldCircuit(api, bf, c.Nullifier, c.Secret)
	if err != nil {
		return err
	}

	// 2. NullifierHash = SHA256_253(Nullifier, 1)
	nul, err := hashSHA256FieldCircuit(api, bf, c.Nullifier, 1)
	if err != nil {
		return err
	}
	api.AssertIsEqual(nul, c.NullifierHash)

	// 3. Merkle inclusion up to Root
	for i := 0; i < DefaultCircuitDepth; i++ {
		api.AssertIsBoolean(c.PathIndices[i])
		left := api.Select(c.PathIndices[i], c.PathElements[i], cur)
		right := api.Select(c.PathIndices[i], cur, c.PathElements[i])
		cur, err = hashSHA256FieldCircuit(api, bf, left, right)
		if err != nil {
			return err
		}
	}
	api.AssertIsEqual(cur, c.Root)

	// 4. Bind Recipient, Relayer, Fee quadratically
	rSq := api.Mul(c.Recipient, c.Recipient)
	api.AssertIsEqual(rSq, api.Mul(c.Recipient, c.Recipient))
	relSq := api.Mul(c.Relayer, c.Relayer)
	api.AssertIsEqual(relSq, api.Mul(c.Relayer, c.Relayer))
	fSq := api.Mul(c.Fee, c.Fee)
	api.AssertIsEqual(fSq, api.Mul(c.Fee, c.Fee))
	return nil
}

// ExtractVK extracts a normalized GnoVK from a gnark BN254 Groth16 VerifyingKey.
// Supports both standard uncommitted VKs and single-commitment BSB22 VKs.
func ExtractVK(vk groth16.VerifyingKey) (codegen.GnoVK, error) {
	bvk, ok := vk.(*groth16_bn254.VerifyingKey)
	if !ok {
		return codegen.GnoVK{}, fmt.Errorf("expected *groth16_bn254.VerifyingKey, got %T", vk)
	}
	if len(bvk.CommitmentKeys) > 1 {
		return codegen.GnoVK{}, fmt.Errorf("at most 1 Pedersen commitment key is supported, got %d", len(bvk.CommitmentKeys))
	}
	out := codegen.FromBN254Points(
		bvk.G1.Alpha,
		bvk.G2.Beta,
		bvk.G2.Gamma,
		bvk.G2.Delta,
		bvk.G1.K,
	)
	if len(bvk.CommitmentKeys) == 1 {
		out.HasCommitment = true
		out.PedersenG = codegen.EncodeG2(bvk.CommitmentKeys[0].G)
		out.PedersenGRootSigmaNeg = codegen.EncodeG2(bvk.CommitmentKeys[0].GSigmaNeg)
		if len(bvk.PublicAndCommitmentCommitted) == 1 {
			out.CommittedPublicIndices = append([]int(nil), bvk.PublicAndCommitmentCommitted[0]...)
		}
	}
	return out, nil
}

// ExtractProof extracts a 256-byte (or 384-byte BSB22 committed) GnoProof.
func ExtractProof(p groth16.Proof) (codegen.GnoProof, error) {
	bp, ok := p.(*groth16_bn254.Proof)
	if !ok {
		return codegen.GnoProof{}, fmt.Errorf("expected *groth16_bn254.Proof, got %T", p)
	}
	if len(bp.Commitments) > 1 {
		return codegen.GnoProof{}, fmt.Errorf("at most 1 Pedersen commitment supported, got %d", len(bp.Commitments))
	}
	out := codegen.GnoProof{
		A: codegen.EncodeG1(bp.Ar),
		B: codegen.EncodeG2(bp.Bs),
		C: codegen.EncodeG1(bp.Krs),
	}
	if len(bp.Commitments) == 1 {
		out.HasCommitment = true
		out.Commitment = codegen.EncodeG1(bp.Commitments[0])
		out.CommitmentPok = codegen.EncodeG1(bp.CommitmentPok)
	}
	return out, nil
}

// SimpleCircuit is a tiny 2-constraint circuit (x^3 + x + 5 == y) for fast unit testing.
type SimpleCircuit struct {
	X frontend.Variable
	Y frontend.Variable `gnark:",public"`
}

func (c *SimpleCircuit) Define(api frontend.API) error {
	x3 := api.Mul(c.X, c.X, c.X)
	api.AssertIsEqual(c.Y, api.Add(x3, c.X, 5))
	return nil
}

// ProvenBundle holds a compiled VK, a valid Proof, and its public inputs.
type ProvenBundle struct {
	VK           codegen.GnoVK
	Proof        codegen.GnoProof
	PublicInputs [][32]byte
}

// ProveSimple generates a real BN254 Groth16 proof for x=3, y=35 (3^3+3+5=35).
func ProveSimple() (ProvenBundle, error) {
	ccs, err := frontend.Compile(ecc.BN254.ScalarField(), r1cs.NewBuilder, &SimpleCircuit{})
	if err != nil {
		return ProvenBundle{}, err
	}
	pk, vk, err := groth16.Setup(ccs)
	if err != nil {
		return ProvenBundle{}, err
	}
	assignment := &SimpleCircuit{X: 3, Y: 35}
	witness, err := frontend.NewWitness(assignment, ecc.BN254.ScalarField())
	if err != nil {
		return ProvenBundle{}, err
	}
	pubWitness, err := witness.Public()
	if err != nil {
		return ProvenBundle{}, err
	}
	proof, err := groth16.Prove(ccs, pk, witness)
	if err != nil {
		return ProvenBundle{}, err
	}
	if err := groth16.Verify(proof, vk, pubWitness); err != nil {
		return ProvenBundle{}, fmt.Errorf("local gnark verify failed: %w", err)
	}
	gvk, err := ExtractVK(vk)
	if err != nil {
		return ProvenBundle{}, err
	}
	gp, err := ExtractProof(proof)
	if err != nil {
		return ProvenBundle{}, err
	}
	return ProvenBundle{
		VK:           gvk,
		Proof:        gp,
		PublicInputs: [][32]byte{codegen.EncodeScalar32(big.NewInt(35))},
	}, nil
}

// ComputeSHA256ZeroHashes returns precomputed zero hashes for a depth-D SHA256 IMT.
func ComputeSHA256ZeroHashes(depth int) [][32]byte {
	zeros := make([][32]byte, depth+1)
	for i := 1; i <= depth; i++ {
		zeros[i] = HashSHA256Field(zeros[i-1], zeros[i-1])
	}
	return zeros
}

// BytesToBig converts a 32-byte big-endian buffer to *big.Int.
func BytesToBig(b [32]byte) *big.Int {
	return new(big.Int).SetBytes(b[:])
}

// LoadOrSetupCircuit loads cached .ccs/.pk/.vk artifacts from prefix, or compiles
// and runs Groth16 Setup once and persists them so deployed on-chain VKs and
// `latent serve` share identical keys.
func LoadOrSetupCircuit(cacheDir, name string, circuit frontend.Circuit) (constraint.ConstraintSystem, groth16.ProvingKey, groth16.VerifyingKey, error) {
	if cacheDir != "" {
		if err := os.MkdirAll(cacheDir, 0o755); err != nil {
			return nil, nil, nil, err
		}
		prefix := filepath.Join(cacheDir, name)
		if existsNonEmpty(prefix+".ccs") && existsNonEmpty(prefix+".pk") && existsNonEmpty(prefix+".vk") {
			ccs := groth16.NewCS(ecc.BN254)
			pk := groth16.NewProvingKey(ecc.BN254)
			vk := groth16.NewVerifyingKey(ecc.BN254)
			if readFileObj(prefix+".ccs", ccs) == nil &&
				readFileObj(prefix+".pk", pk) == nil &&
				readFileObj(prefix+".vk", vk) == nil {
				return ccs, pk, vk, nil
			}
		}
	}

	ccs, err := frontend.Compile(ecc.BN254.ScalarField(), r1cs.NewBuilder, circuit)
	if err != nil {
		return nil, nil, nil, err
	}
	pk, vk, err := groth16.Setup(ccs)
	if err != nil {
		return nil, nil, nil, err
	}
	if cacheDir != "" {
		prefix := filepath.Join(cacheDir, name)
		_ = writeFileObj(prefix+".ccs", ccs)
		_ = writeFileObj(prefix+".pk", pk)
		_ = writeFileObj(prefix+".vk", vk)
	}
	return ccs, pk, vk, nil
}

func existsNonEmpty(p string) bool {
	st, err := os.Stat(p)
	return err == nil && st.Size() > 0
}

func writeFileObj(p string, obj io.WriterTo) error {
	f, err := os.Create(p)
	if err != nil {
		return err
	}
	defer f.Close()
	_, err = obj.WriteTo(f)
	return err
}

func readFileObj(p string, obj io.ReaderFrom) error {
	f, err := os.Open(p)
	if err != nil {
		return err
	}
	defer f.Close()
	_, err = obj.ReadFrom(f)
	return err
}

// ProveSignalSingleLeaf compiles (or loads cached) SignalCircuit (depth 8), builds
// a real single-leaf SHA-256 IMT matching gno.land/p/.../latent/imt, and returns a
// real verified proof bundle.
func ProveSignalSingleLeaf(cacheDir string, secretUint uint64, scope, signalHash [32]byte) (commitment [32]byte, bundle ProvenBundle, err error) {
	ccs, pk, vk, err := LoadOrSetupCircuit(cacheDir, "signal_d8", &SignalCircuit{})
	if err != nil {
		return commitment, bundle, err
	}

	var zero32 [32]byte
	secretBytes := codegen.EncodeScalar32(new(big.Int).SetUint64(secretUint))
	commitment = HashSHA256Field(secretBytes, zero32)
	nullifierHash := HashSHA256Field(secretBytes, scope)

	zeros := ComputeSHA256ZeroHashes(DefaultCircuitDepth)
	var pathElems [DefaultCircuitDepth]frontend.Variable
	var pathIdx [DefaultCircuitDepth]frontend.Variable
	cur := commitment
	for i := 0; i < DefaultCircuitDepth; i++ {
		pathElems[i] = BytesToBig(zeros[i])
		pathIdx[i] = 0
		cur = HashSHA256Field(cur, zeros[i])
	}
	root := cur

	assignment := &SignalCircuit{
		Root:          BytesToBig(root),
		NullifierHash: BytesToBig(nullifierHash),
		SignalHash:    BytesToBig(signalHash),
		Scope:         BytesToBig(scope),
		Secret:        BytesToBig(secretBytes),
		PathElements:  pathElems,
		PathIndices:   pathIdx,
	}
	witness, err := frontend.NewWitness(assignment, ecc.BN254.ScalarField())
	if err != nil {
		return commitment, bundle, err
	}
	pubWitness, err := witness.Public()
	if err != nil {
		return commitment, bundle, err
	}
	proof, err := groth16.Prove(ccs, pk, witness, backend.WithProverHashToFieldFunction(sha256.New()))
	if err != nil {
		return commitment, bundle, err
	}
	if err := groth16.Verify(proof, vk, pubWitness, backend.WithVerifierHashToFieldFunction(sha256.New())); err != nil {
		return commitment, bundle, fmt.Errorf("local signal verify failed: %w", err)
	}
	gvk, err := ExtractVK(vk)
	if err != nil {
		return commitment, bundle, err
	}
	gp, err := ExtractProof(proof)
	if err != nil {
		return commitment, bundle, err
	}
	return commitment, ProvenBundle{
		VK:           gvk,
		Proof:        gp,
		PublicInputs: [][32]byte{root, nullifierHash, signalHash, scope},
	}, nil
}

// ProvePoolSingleLeaf compiles (or loads cached) PoolCircuit (depth 8), builds a
// real single-leaf SHA-256 IMT matching gno.land/p/.../latent/imt, and returns a
// real verified proof bundle.
func ProvePoolSingleLeaf(cacheDir string, nullifierUint, secretUint uint64, recipientField, relayerField [32]byte, fee uint64) (commitment [32]byte, bundle ProvenBundle, err error) {
	ccs, pk, vk, err := LoadOrSetupCircuit(cacheDir, "pool_d8", &PoolCircuit{})
	if err != nil {
		return commitment, bundle, err
	}

	one32 := codegen.EncodeScalar32(big.NewInt(1))
	nullifierBytes := codegen.EncodeScalar32(new(big.Int).SetUint64(nullifierUint))
	secretBytes := codegen.EncodeScalar32(new(big.Int).SetUint64(secretUint))
	feeBytes := codegen.EncodeScalar32(new(big.Int).SetUint64(fee))

	commitment = HashSHA256Field(nullifierBytes, secretBytes)
	nullifierHash := HashSHA256Field(nullifierBytes, one32)

	zeros := ComputeSHA256ZeroHashes(DefaultCircuitDepth)
	var pathElems [DefaultCircuitDepth]frontend.Variable
	var pathIdx [DefaultCircuitDepth]frontend.Variable
	cur := commitment
	for i := 0; i < DefaultCircuitDepth; i++ {
		pathElems[i] = BytesToBig(zeros[i])
		pathIdx[i] = 0
		cur = HashSHA256Field(cur, zeros[i])
	}
	root := cur

	assignment := &PoolCircuit{
		Root:          BytesToBig(root),
		NullifierHash: BytesToBig(nullifierHash),
		Recipient:     BytesToBig(recipientField),
		Relayer:       BytesToBig(relayerField),
		Fee:           BytesToBig(feeBytes),
		Nullifier:     BytesToBig(nullifierBytes),
		Secret:        BytesToBig(secretBytes),
		PathElements:  pathElems,
		PathIndices:   pathIdx,
	}
	witness, err := frontend.NewWitness(assignment, ecc.BN254.ScalarField())
	if err != nil {
		return commitment, bundle, err
	}
	pubWitness, err := witness.Public()
	if err != nil {
		return commitment, bundle, err
	}
	proof, err := groth16.Prove(ccs, pk, witness, backend.WithProverHashToFieldFunction(sha256.New()))
	if err != nil {
		return commitment, bundle, err
	}
	if err := groth16.Verify(proof, vk, pubWitness, backend.WithVerifierHashToFieldFunction(sha256.New())); err != nil {
		return commitment, bundle, fmt.Errorf("local pool verify failed: %w", err)
	}
	gvk, err := ExtractVK(vk)
	if err != nil {
		return commitment, bundle, err
	}
	gp, err := ExtractProof(proof)
	if err != nil {
		return commitment, bundle, err
	}
	return commitment, ProvenBundle{
		VK:           gvk,
		Proof:        gp,
		PublicInputs: [][32]byte{root, nullifierHash, recipientField, relayerField, feeBytes},
	}, nil
}

// Keep unused import check satisfied when needed.
var _ = bn254.ID
