package server

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/consensys/gnark-crypto/ecc/bn254"

	"github.com/latent-zk/latent/cli/internal/snarkjs"
)

func TestHealthAndVK2GnoEndpoints(t *testing.T) {
	srv := New(t.TempDir(), false)
	h := srv.Handler()

	// 1. GET /api/health
	req := httptest.NewRequest(http.MethodGet, "/api/health", nil)
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("health status = %d", rec.Code)
	}
	if !strings.Contains(rec.Body.String(), `"curve":"BN254"`) {
		t.Fatalf("unexpected health body: %s", rec.Body.String())
	}

	// 2. POST /api/vk2gno
	_, _, g1Gen, g2Gen := bn254.Generators()
	vkJSON, _ := json.Marshal(snarkjs.VerificationKeyJSON{
		Protocol: "groth16",
		Curve:    "bn128",
		NPublic:  1,
		Alpha1:   []string{g1Gen.X.String(), g1Gen.Y.String(), "1"},
		Beta2:    [][]string{{g2Gen.X.A0.String(), g2Gen.X.A1.String()}, {g2Gen.Y.A0.String(), g2Gen.Y.A1.String()}, {"1", "0"}},
		Gamma2:   [][]string{{g2Gen.X.A0.String(), g2Gen.X.A1.String()}, {g2Gen.Y.A0.String(), g2Gen.Y.A1.String()}, {"1", "0"}},
		Delta2:   [][]string{{g2Gen.X.A0.String(), g2Gen.X.A1.String()}, {g2Gen.Y.A0.String(), g2Gen.Y.A1.String()}, {"1", "0"}},
		IC:       [][]string{{g1Gen.X.String(), g1Gen.Y.String(), "1"}, {g1Gen.X.String(), g1Gen.Y.String(), "1"}},
	})
	body, _ := json.Marshal(vk2gnoRequest{
		VKJSON:   string(vkJSON),
		PkgName:  "demo",
		FuncName: "DemoVK",
	})
	req2 := httptest.NewRequest(http.MethodPost, "/api/vk2gno", bytes.NewReader(body))
	rec2 := httptest.NewRecorder()
	h.ServeHTTP(rec2, req2)
	if rec2.Code != http.StatusOK {
		t.Fatalf("vk2gno status = %d body = %s", rec2.Code, rec2.Body.String())
	}
	if !strings.Contains(rec2.Body.String(), "func DemoVK() *groth16.VerifyingKey") {
		t.Fatalf("unexpected vk2gno body: %s", rec2.Body.String())
	}

	// 3. POST /api/vk2gno rejects invalid Go identifiers (injection defense)
	badIdentBody, _ := json.Marshal(vk2gnoRequest{
		VKJSON:   string(vkJSON),
		PkgName:  "demo; import \"os\"",
		FuncName: "DemoVK",
	})
	recBadIdent := httptest.NewRecorder()
	h.ServeHTTP(recBadIdent, httptest.NewRequest(http.MethodPost, "/api/vk2gno", bytes.NewReader(badIdentBody)))
	if recBadIdent.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for invalid pkgName, got %d", recBadIdent.Code)
	}
}

func TestRelayWithdrawValidationAndExecution(t *testing.T) {
	relayerAddr := "g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg"
	recipientAddr := "g1wfjkx6tsd9jkuap3ta047h6lta047h6lkk20gv"
	validHex32 := strings.Repeat("01", 32)
	validProof384 := strings.Repeat("ab", 384)

	// 1. Disabled relayer returns 503
	disabledSrv := New(t.TempDir(), false)
	recDisabled := httptest.NewRecorder()
	disabledSrv.Handler().ServeHTTP(recDisabled, httptest.NewRequest(http.MethodPost, "/api/relay/withdraw", strings.NewReader(`{}`)))
	if recDisabled.Code != http.StatusServiceUnavailable {
		t.Fatalf("expected 503 when relayer disabled, got %d", recDisabled.Code)
	}

	// 2. Enabled relayer with stubbed executor
	srv := NewWithRelayer(t.TempDir(), false, RelayerConfig{
		Enabled: true,
		KeyName: "latent_onyx",
		Address: relayerAddr,
		MinFee:  10_000,
	})
	var captured RelayWithdrawRequest
	srv.SetRelayerExecutor(func(_ context.Context, _ RelayerConfig, req RelayWithdrawRequest) (RelayExecResult, error) {
		captured = req
		return RelayExecResult{
			TxHash:       "dRu6IZt2WL120A+tyxDY2/Vx2XqO75DJYe0+okxib74=",
			Height:       1494087,
			GasUsed:      19807185,
			GasWanted:    35000000,
			StorageDelta: "+173B",
		}, nil
	})
	h := srv.Handler()

	// 2a. GET /api/relay/status
	recStatus := httptest.NewRecorder()
	h.ServeHTTP(recStatus, httptest.NewRequest(http.MethodGet, "/api/relay/status", nil))
	if recStatus.Code != http.StatusOK || !strings.Contains(recStatus.Body.String(), relayerAddr) {
		t.Fatalf("unexpected relay status: code=%d body=%s", recStatus.Code, recStatus.Body.String())
	}

	// 2b. Non-canonical BN254 scalar (>= R) rejected with 400
	nonCanonR := "30644e72e131a029b85045b68181585d2833e84879b9709143e1f593f0000001"
	badScalarBody, _ := json.Marshal(RelayWithdrawRequest{
		PoolID:           1,
		RootHex:          validHex32,
		NullifierHashHex: nonCanonR,
		Recipient:        recipientAddr,
		Relayer:          relayerAddr,
		Fee:              10_000,
		ProofHex:         validProof384,
	})
	recBadScalar := httptest.NewRecorder()
	h.ServeHTTP(recBadScalar, httptest.NewRequest(http.MethodPost, "/api/relay/withdraw", bytes.NewReader(badScalarBody)))
	if recBadScalar.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for non-canonical scalar >= R, got %d (%s)", recBadScalar.Code, recBadScalar.Body.String())
	}

	// 2c. Relayer address mismatch rejected with 400
	wrongRelayerBody, _ := json.Marshal(RelayWithdrawRequest{
		PoolID:           1,
		RootHex:          validHex32,
		NullifierHashHex: validHex32,
		Recipient:        recipientAddr,
		Relayer:          "g1wdjkuer9wgc47h6lta047h6lta047h6l56jtjc",
		Fee:              10_000,
		ProofHex:         validProof384,
	})
	recWrongRel := httptest.NewRecorder()
	h.ServeHTTP(recWrongRel, httptest.NewRequest(http.MethodPost, "/api/relay/withdraw", bytes.NewReader(wrongRelayerBody)))
	if recWrongRel.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for mismatched relayer, got %d", recWrongRel.Code)
	}

	// 2d. Fee below minimum rejected with 400
	lowFeeBody, _ := json.Marshal(RelayWithdrawRequest{
		PoolID:           1,
		RootHex:          validHex32,
		NullifierHashHex: validHex32,
		Recipient:        recipientAddr,
		Relayer:          relayerAddr,
		Fee:              500,
		ProofHex:         validProof384,
	})
	recLowFee := httptest.NewRecorder()
	h.ServeHTTP(recLowFee, httptest.NewRequest(http.MethodPost, "/api/relay/withdraw", bytes.NewReader(lowFeeBody)))
	if recLowFee.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for fee below minimum, got %d", recLowFee.Code)
	}

	// 2d-bis. Trivial all-zero proof rejected with 400 before touching gas
	zeroProofBody, _ := json.Marshal(RelayWithdrawRequest{
		PoolID:           1,
		RootHex:          validHex32,
		NullifierHashHex: validHex32,
		Recipient:        recipientAddr,
		Relayer:          relayerAddr,
		Fee:              10_000,
		ProofHex:         strings.Repeat("00", 384),
	})
	recZeroProof := httptest.NewRecorder()
	h.ServeHTTP(recZeroProof, httptest.NewRequest(http.MethodPost, "/api/relay/withdraw", bytes.NewReader(zeroProofBody)))
	if recZeroProof.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for all-zero proof, got %d", recZeroProof.Code)
	}

	// 2e. Valid request relays cleanly and returns payout split
	okBody, _ := json.Marshal(RelayWithdrawRequest{
		PoolID:           1,
		RootHex:          validHex32,
		NullifierHashHex: validHex32,
		Recipient:        recipientAddr,
		Relayer:          relayerAddr,
		Fee:              10_000,
		ProofHex:         validProof384,
	})
	recOK := httptest.NewRecorder()
	h.ServeHTTP(recOK, httptest.NewRequest(http.MethodPost, "/api/relay/withdraw", bytes.NewReader(okBody)))
	if recOK.Code != http.StatusOK {
		t.Fatalf("expected 200 for valid relay withdraw, got %d (%s)", recOK.Code, recOK.Body.String())
	}
	if captured.Recipient != recipientAddr || captured.Fee != 10_000 {
		t.Fatalf("executor received unexpected request: %+v", captured)
	}
	if !strings.Contains(recOK.Body.String(), `"payout":990000`) || !strings.Contains(recOK.Body.String(), `"relayed":true`) {
		t.Fatalf("unexpected relay response: %s", recOK.Body.String())
	}

	// 3. Verify gnokey output parser
	sampleOut := "OK!\nGAS WANTED: 35000000\nGAS USED:   19807185\nHEIGHT:     1494087\nHASH:       dRu6IZt2WL120A+tyxDY2/Vx2XqO75DJYe0+okxib74=\nSTORAGE DELTA: +173B\n"
	parsed := parseGnokeyBroadcastOutput(sampleOut)
	if parsed.TxHash != "dRu6IZt2WL120A+tyxDY2/Vx2XqO75DJYe0+okxib74=" || parsed.Height != 1494087 || parsed.GasUsed != 19807185 || parsed.StorageDelta != "+173B" {
		t.Fatalf("unexpected parsed gnokey output: %+v", parsed)
	}
}
