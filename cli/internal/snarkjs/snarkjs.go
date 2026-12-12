// Package snarkjs parses Circom/snarkjs BN254 Groth16 verification_key.json
// and proof.json files into Latent's EIP-196/197 Gno representation.
package snarkjs

import (
	"encoding/json"
	"fmt"
	"math/big"

	"github.com/consensys/gnark-crypto/ecc/bn254"

	"github.com/latent-zk/latent/cli/internal/codegen"
)

// VerificationKeyJSON matches the standard snarkjs verification_key.json schema.
type VerificationKeyJSON struct {
	Protocol string       `json:"protocol"`
	Curve    string       `json:"curve"`
	NPublic  int          `json:"nPublic"`
	Alpha1   []string     `json:"vk_alpha_1"`
	Beta2    [][]string   `json:"vk_beta_2"`
	Gamma2   [][]string   `json:"vk_gamma_2"`
	Delta2   [][]string   `json:"vk_delta_2"`
	IC       [][]string   `json:"IC"`
}

// ProofJSON matches the standard snarkjs proof.json schema.
type ProofJSON struct {
	PiA []string   `json:"pi_a"`
	PiB [][]string `json:"pi_b"`
	PiC []string   `json:"pi_c"`
}

// ParseVerificationKey converts snarkjs JSON bytes into a GnoVK.
func ParseVerificationKey(data []byte) (codegen.GnoVK, error) {
	var raw VerificationKeyJSON
	if err := json.Unmarshal(data, &raw); err != nil {
		return codegen.GnoVK{}, fmt.Errorf("parse snarkjs vk json: %w", err)
	}
	if raw.Protocol != "" && raw.Protocol != "groth16" {
		return codegen.GnoVK{}, fmt.Errorf("unsupported protocol %q (expected groth16)", raw.Protocol)
	}
	if raw.Curve != "" && raw.Curve != "bn128" && raw.Curve != "bn254" {
		return codegen.GnoVK{}, fmt.Errorf("unsupported curve %q (expected bn128/bn254)", raw.Curve)
	}

	alpha, err := parseG1(raw.Alpha1)
	if err != nil {
		return codegen.GnoVK{}, fmt.Errorf("vk_alpha_1: %w", err)
	}
	beta, err := parseG2(raw.Beta2)
	if err != nil {
		return codegen.GnoVK{}, fmt.Errorf("vk_beta_2: %w", err)
	}
	gamma, err := parseG2(raw.Gamma2)
	if err != nil {
		return codegen.GnoVK{}, fmt.Errorf("vk_gamma_2: %w", err)
	}
	delta, err := parseG2(raw.Delta2)
	if err != nil {
		return codegen.GnoVK{}, fmt.Errorf("vk_delta_2: %w", err)
	}

	ic := make([]bn254.G1Affine, len(raw.IC))
	for i, pt := range raw.IC {
		p, err := parseG1(pt)
		if err != nil {
			return codegen.GnoVK{}, fmt.Errorf("IC[%d]: %w", i, err)
		}
		ic[i] = p
	}
	if len(ic) < 1 {
		return codegen.GnoVK{}, fmt.Errorf("IC must have at least 1 element")
	}

	return codegen.FromBN254Points(alpha, beta, gamma, delta, ic), nil
}

// ParseProof converts snarkjs proof.json bytes into a 256-byte GnoProof.
func ParseProof(data []byte) (codegen.GnoProof, error) {
	var raw ProofJSON
	if err := json.Unmarshal(data, &raw); err != nil {
		return codegen.GnoProof{}, fmt.Errorf("parse snarkjs proof json: %w", err)
	}
	a, err := parseG1(raw.PiA)
	if err != nil {
		return codegen.GnoProof{}, fmt.Errorf("pi_a: %w", err)
	}
	b, err := parseG2(raw.PiB)
	if err != nil {
		return codegen.GnoProof{}, fmt.Errorf("pi_b: %w", err)
	}
	c, err := parseG1(raw.PiC)
	if err != nil {
		return codegen.GnoProof{}, fmt.Errorf("pi_c: %w", err)
	}
	return codegen.GnoProof{
		A: codegen.EncodeG1(a),
		B: codegen.EncodeG2(b),
		C: codegen.EncodeG1(c),
	}, nil
}

func parseBig(s string) (*big.Int, error) {
	v, ok := new(big.Int).SetString(s, 0)
	if !ok {
		return nil, fmt.Errorf("invalid integer %q", s)
	}
	return v, nil
}

func parseG1(coords []string) (bn254.G1Affine, error) {
	if len(coords) < 2 {
		return bn254.G1Affine{}, fmt.Errorf("expected >= 2 coordinates, got %d", len(coords))
	}
	x, err := parseBig(coords[0])
	if err != nil {
		return bn254.G1Affine{}, err
	}
	y, err := parseBig(coords[1])
	if err != nil {
		return bn254.G1Affine{}, err
	}
	var p bn254.G1Affine
	p.X.SetBigInt(x)
	p.Y.SetBigInt(y)
	if !p.IsOnCurve() {
		return bn254.G1Affine{}, fmt.Errorf("G1 point is not on BN254 curve")
	}
	return p, nil
}

func parseG2(coords [][]string) (bn254.G2Affine, error) {
	if len(coords) < 2 || len(coords[0]) < 2 || len(coords[1]) < 2 {
		return bn254.G2Affine{}, fmt.Errorf("invalid G2 coordinate array")
	}
	// snarkjs outputs [real, imag] for each Fp2 coordinate.
	xReal, err := parseBig(coords[0][0])
	if err != nil {
		return bn254.G2Affine{}, err
	}
	xImag, err := parseBig(coords[0][1])
	if err != nil {
		return bn254.G2Affine{}, err
	}
	yReal, err := parseBig(coords[1][0])
	if err != nil {
		return bn254.G2Affine{}, err
	}
	yImag, err := parseBig(coords[1][1])
	if err != nil {
		return bn254.G2Affine{}, err
	}
	var p bn254.G2Affine
	p.X.A0.SetBigInt(xReal)
	p.X.A1.SetBigInt(xImag)
	p.Y.A0.SetBigInt(yReal)
	p.Y.A1.SetBigInt(yImag)
	if !p.IsOnCurve() {
		return bn254.G2Affine{}, fmt.Errorf("G2 point is not on BN254 curve")
	}
	if !p.IsInSubGroup() {
		return bn254.G2Affine{}, fmt.Errorf("G2 point is not in BN254 prime-order subgroup")
	}
	return p, nil
}
