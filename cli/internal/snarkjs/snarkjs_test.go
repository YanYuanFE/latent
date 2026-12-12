package snarkjs

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/consensys/gnark-crypto/ecc/bn254"

	"github.com/latent-zk/latent/cli/internal/codegen"
)

func TestParseSnarkJSVKAndRenderGno(t *testing.T) {
	_, _, g1Gen, g2Gen := bn254.Generators()

	vkJSON := VerificationKeyJSON{
		Protocol: "groth16",
		Curve:    "bn128",
		NPublic:  1,
		Alpha1:   []string{g1Gen.X.String(), g1Gen.Y.String(), "1"},
		Beta2: [][]string{
			{g2Gen.X.A0.String(), g2Gen.X.A1.String()},
			{g2Gen.Y.A0.String(), g2Gen.Y.A1.String()},
			{"1", "0"},
		},
		Gamma2: [][]string{
			{g2Gen.X.A0.String(), g2Gen.X.A1.String()},
			{g2Gen.Y.A0.String(), g2Gen.Y.A1.String()},
			{"1", "0"},
		},
		Delta2: [][]string{
			{g2Gen.X.A0.String(), g2Gen.X.A1.String()},
			{g2Gen.Y.A0.String(), g2Gen.Y.A1.String()},
			{"1", "0"},
		},
		IC: [][]string{
			{g1Gen.X.String(), g1Gen.Y.String(), "1"},
			{g1Gen.X.String(), g1Gen.Y.String(), "1"},
		},
	}

	raw, err := json.Marshal(vkJSON)
	if err != nil {
		t.Fatal(err)
	}

	gvk, err := ParseVerificationKey(raw)
	if err != nil {
		t.Fatalf("ParseVerificationKey failed: %v", err)
	}
	if len(gvk.IC) != 2 {
		t.Fatalf("expected 2 IC points, got %d", len(gvk.IC))
	}
	if gvk.HasCommitment {
		t.Fatal("snarkjs VK must not have Pedersen commitment")
	}

	src := codegen.RenderVKFile("demo", "DemoVK", gvk)
	if !strings.Contains(src, "func DemoVK() *groth16.VerifyingKey") {
		t.Fatalf("unexpected generated Gno source:\n%s", src)
	}
}
