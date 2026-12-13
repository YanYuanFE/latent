// Package server exposes a local HTTP API (`latent serve`) that bridges the
// Latent Web Studio with Consensys gnark BN254 Groth16 proving, Merkle path
// computation, and snarkjs-to-Gno verifying key code generation.
package server

import (
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"math/big"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"

	"github.com/consensys/gnark-crypto/ecc"
	"github.com/consensys/gnark/backend"
	"github.com/consensys/gnark/backend/groth16"
	"github.com/consensys/gnark/constraint"
	"github.com/consensys/gnark/frontend"
	"github.com/consensys/gnark/frontend/cs/r1cs"

	"github.com/latent-zk/latent/cli/internal/codegen"
	"github.com/latent-zk/latent/cli/internal/gnarkexport"
	"github.com/latent-zk/latent/cli/internal/snarkjs"
)

type circuitBundle struct {
	ccs constraint.ConstraintSystem
	pk  groth16.ProvingKey
	vk  groth16.VerifyingKey
}

// ProverServer manages cached BN254 Groth16 circuit artifacts and serves HTTP endpoints.
type ProverServer struct {
	cacheDir string

	mu          sync.RWMutex
	signalReady bool
	poolReady   bool
	warming     bool
	initErr     string
	signal      *circuitBundle
	pool        *circuitBundle

	relayerCfg  RelayerConfig
	relayerExec RelayerExecutor
	relayMu     sync.Mutex
}

// New creates a ProverServer backed by cacheDir. If autoWarmup is true,
// compiled R1CS and proving keys load/build asynchronously in the background.
func New(cacheDir string, autoWarmup bool) *ProverServer {
	return NewWithRelayer(cacheDir, autoWarmup, RelayerConfig{})
}

// NewWithRelayer creates a ProverServer with optional gas-sponsoring relayer configuration.
func NewWithRelayer(cacheDir string, autoWarmup bool, relayerCfg RelayerConfig) *ProverServer {
	s := &ProverServer{
		cacheDir:   cacheDir,
		warming:    autoWarmup,
		relayerCfg: normalizeRelayerConfig(relayerCfg),
	}
	if autoWarmup {
		go s.warmup()
	}
	return s
}

// SetRelayerExecutor overrides the default gnokey broadcast executor (used in tests).
func (s *ProverServer) SetRelayerExecutor(fn RelayerExecutor) {
	s.relayerExec = fn
}

func (s *ProverServer) warmup() {
	if err := os.MkdirAll(s.cacheDir, 0o755); err != nil {
		s.setErr(fmt.Sprintf("mkdir cache: %v", err))
		return
	}

	log.Printf("[latent-prover] preparing SignalCircuit (depth=%d)...", gnarkexport.DefaultCircuitDepth)
	sig, err := loadOrBuildCircuit(filepath.Join(s.cacheDir, "signal_d8"), &gnarkexport.SignalCircuit{})
	if err != nil {
		s.setErr(fmt.Sprintf("signal circuit setup: %v", err))
		return
	}
	s.mu.Lock()
	s.signal = sig
	s.signalReady = true
	s.mu.Unlock()
	log.Printf("[latent-prover] SignalCircuit ready (%d constraints)", sig.ccs.GetNbConstraints())

	log.Printf("[latent-prover] preparing PoolCircuit (depth=%d)...", gnarkexport.DefaultCircuitDepth)
	pool, err := loadOrBuildCircuit(filepath.Join(s.cacheDir, "pool_d8"), &gnarkexport.PoolCircuit{})
	if err != nil {
		s.setErr(fmt.Sprintf("pool circuit setup: %v", err))
		return
	}
	s.mu.Lock()
	s.pool = pool
	s.poolReady = true
	s.warming = false
	s.mu.Unlock()
	log.Printf("[latent-prover] PoolCircuit ready (%d constraints) — all provers online", pool.ccs.GetNbConstraints())
}

func (s *ProverServer) setErr(msg string) {
	log.Printf("[latent-prover] error: %s", msg)
	s.mu.Lock()
	s.initErr = msg
	s.warming = false
	s.mu.Unlock()
}

func loadOrBuildCircuit(prefix string, circuit frontend.Circuit) (*circuitBundle, error) {
	ccsPath := prefix + ".ccs"
	pkPath := prefix + ".pk"
	vkPath := prefix + ".vk"

	if fileExists(ccsPath) && fileExists(pkPath) && fileExists(vkPath) {
		ccs := groth16.NewCS(ecc.BN254)
		if err := readFromFile(ccsPath, ccs); err == nil {
			pk := groth16.NewProvingKey(ecc.BN254)
			vk := groth16.NewVerifyingKey(ecc.BN254)
			if err1 := readFromFile(pkPath, pk); err1 == nil {
				if err2 := readFromFile(vkPath, vk); err2 == nil {
					return &circuitBundle{ccs: ccs, pk: pk, vk: vk}, nil
				}
			}
		}
	}

	ccs, err := frontend.Compile(ecc.BN254.ScalarField(), r1cs.NewBuilder, circuit)
	if err != nil {
		return nil, err
	}
	pk, vk, err := groth16.Setup(ccs)
	if err != nil {
		return nil, err
	}

	_ = writeToFile(ccsPath, ccs)
	_ = writeToFile(pkPath, pk)
	_ = writeToFile(vkPath, vk)
	return &circuitBundle{ccs: ccs, pk: pk, vk: vk}, nil
}

func fileExists(p string) bool {
	st, err := os.Stat(p)
	return err == nil && st.Size() > 0
}

func writeToFile(path string, obj io.WriterTo) error {
	f, err := os.Create(path)
	if err != nil {
		return err
	}
	defer f.Close()
	_, err = obj.WriteTo(f)
	return err
}

func readFromFile(path string, obj io.ReaderFrom) error {
	f, err := os.Open(path)
	if err != nil {
		return err
	}
	defer f.Close()
	_, err = obj.ReadFrom(f)
	return err
}

// Handler returns the HTTP mux with permissive local CORS headers.
func (s *ProverServer) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/api/health", s.handleHealth)
	mux.HandleFunc("/api/vk2gno", s.handleVK2Gno)
	mux.HandleFunc("/api/prove/signal", s.handleProveSignal)
	mux.HandleFunc("/api/prove/pool", s.handleProvePool)
	mux.HandleFunc("/api/relay/status", s.handleRelayStatus)
	mux.HandleFunc("/api/relay/withdraw", s.handleRelayWithdraw)
	mux.HandleFunc("/api/pq/note", s.handlePQDeriveNote)
	mux.HandleFunc("/api/pq/sign-exit", s.handlePQSignExit)
	mux.HandleFunc("/api/chain/sync", s.handleChainSync)
	return corsMiddleware(mux)
}

func corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

const maxJSONBodyBytes = 1 << 20 // 1 MiB cap on all JSON POST bodies

var reValidGoIdent = regexp.MustCompile(`^[A-Za-z_][A-Za-z0-9_]{0,63}$`)

func (s *ProverServer) handleHealth(w http.ResponseWriter, r *http.Request) {
	s.mu.RLock()
	sigConstraints := 825978
	if s.signal != nil && s.signal.ccs != nil {
		sigConstraints = s.signal.ccs.GetNbConstraints()
	}
	poolConstraints := 825984
	if s.pool != nil && s.pool.ccs != nil {
		poolConstraints = s.pool.ccs.GetNbConstraints()
	}
	resp := map[string]any{
		"status":            "ok",
		"curve":             "BN254",
		"depth":             gnarkexport.DefaultCircuitDepth,
		"signalReady":       s.signalReady,
		"poolReady":         s.poolReady,
		"warming":           s.warming,
		"error":             s.initErr,
		"signalConstraints": sigConstraints,
		"poolConstraints":   poolConstraints,
		"relayer":           s.relayerStatusMap(),
	}
	s.mu.RUnlock()
	writeJSON(w, http.StatusOK, resp)
}

type vk2gnoRequest struct {
	VKJSON   string `json:"vkJson"`
	PkgName  string `json:"pkgName"`
	FuncName string `json:"funcName"`
}

func (s *ProverServer) handleVK2Gno(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeErr(w, http.StatusMethodNotAllowed, "POST required")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxJSONBodyBytes)
	var req vk2gnoRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid json: "+err.Error())
		return
	}
	req.PkgName = strings.TrimSpace(req.PkgName)
	req.FuncName = strings.TrimSpace(req.FuncName)
	if req.PkgName == "" {
		req.PkgName = "verifier"
	}
	if req.FuncName == "" {
		req.FuncName = "VerifyingKey"
	}
	if !reValidGoIdent.MatchString(req.PkgName) {
		writeErr(w, http.StatusBadRequest, "pkgName must be a valid Go identifier")
		return
	}
	if !reValidGoIdent.MatchString(req.FuncName) {
		writeErr(w, http.StatusBadRequest, "funcName must be a valid Go identifier")
		return
	}
	gvk, err := snarkjs.ParseVerificationKey([]byte(req.VKJSON))
	if err != nil {
		writeErr(w, http.StatusBadRequest, err.Error())
		return
	}
	src := codegen.RenderVKFile(req.PkgName, req.FuncName, gvk)
	writeJSON(w, http.StatusOK, map[string]any{
		"gnoSource": src,
		"icCount":   len(gvk.IC),
		"nPublic":   len(gvk.IC) - 1,
	})
}

type proveSignalRequest struct {
	SecretHex string   `json:"secretHex"`
	LeavesHex []string `json:"leavesHex"`
	LeafIndex int      `json:"leafIndex"`
	GroupID   uint64   `json:"groupId"`
	PollID    uint64   `json:"pollId"`
	Choice    string   `json:"choice"`
}

func (s *ProverServer) handleProveSignal(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeErr(w, http.StatusMethodNotAllowed, "POST required")
		return
	}
	s.mu.RLock()
	bundle := s.signal
	ready := s.signalReady
	s.mu.RUnlock()
	if !ready || bundle == nil {
		writeErr(w, http.StatusServiceUnavailable, "SignalCircuit prover is still warming up — retry in a few seconds")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, maxJSONBodyBytes)
	var req proveSignalRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid json: "+err.Error())
		return
	}
	secretBytes, err := parseFieldHex32(req.SecretHex)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "secretHex: "+err.Error())
		return
	}
	leaves, err := parseLeavesHex(req.LeavesHex)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "leavesHex: "+err.Error())
		return
	}
	if req.LeafIndex < 0 || req.LeafIndex >= len(leaves) {
		writeErr(w, http.StatusBadRequest, "leafIndex out of range")
		return
	}

	var zero32 [32]byte
	commitment := gnarkexport.HashSHA256Field(secretBytes, zero32)
	if leaves[req.LeafIndex] != commitment {
		writeErr(w, http.StatusBadRequest, "secret does not match leaf commitment at leafIndex")
		return
	}

	root, pathElems, pathIndices := buildMerklePath(leaves, req.LeafIndex, gnarkexport.DefaultCircuitDepth)
	scopeStr := fmt.Sprintf("latent-signal:group:%d:poll:%d", req.GroupID, req.PollID)
	scope := hashToField253([]byte(scopeStr))
	signalHash := hashToField253([]byte(req.Choice))
	nullifierHash := gnarkexport.HashSHA256Field(secretBytes, scope)

	var pElems [gnarkexport.DefaultCircuitDepth]frontend.Variable
	var pIdx [gnarkexport.DefaultCircuitDepth]frontend.Variable
	for i := 0; i < gnarkexport.DefaultCircuitDepth; i++ {
		pElems[i] = gnarkexport.BytesToBig(pathElems[i])
		pIdx[i] = pathIndices[i]
	}

	assignment := &gnarkexport.SignalCircuit{
		Root:          gnarkexport.BytesToBig(root),
		NullifierHash: gnarkexport.BytesToBig(nullifierHash),
		SignalHash:    gnarkexport.BytesToBig(signalHash),
		Scope:         gnarkexport.BytesToBig(scope),
		Secret:        gnarkexport.BytesToBig(secretBytes),
		PathElements:  pElems,
		PathIndices:   pIdx,
	}

	t0 := time.Now()
	witness, err := frontend.NewWitness(assignment, ecc.BN254.ScalarField())
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "witness: "+err.Error())
		return
	}
	proof, err := groth16.Prove(bundle.ccs, bundle.pk, witness, backend.WithProverHashToFieldFunction(sha256.New()))
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "prove: "+err.Error())
		return
	}
	proveMs := time.Since(t0).Milliseconds()

	t1 := time.Now()
	pubWitness, err := witness.Public()
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "public witness: "+err.Error())
		return
	}
	if err := groth16.Verify(proof, bundle.vk, pubWitness, backend.WithVerifierHashToFieldFunction(sha256.New())); err != nil {
		writeErr(w, http.StatusInternalServerError, "verify failed: "+err.Error())
		return
	}
	verifyMs := float64(time.Since(t1).Microseconds()) / 1000.0

	gp, err := gnarkexport.ExtractProof(proof)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err.Error())
		return
	}

	pathHex := make([]string, len(pathElems))
	for i, el := range pathElems {
		pathHex[i] = hex.EncodeToString(el[:])
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"verified":         true,
		"proveMs":          proveMs,
		"verifyMs":         verifyMs,
		"constraints":      bundle.ccs.GetNbConstraints(),
		"proofHex":         hex.EncodeToString(gp.Bytes()),
		"proofBytes":       len(gp.Bytes()),
		"commitmentHex":    hex.EncodeToString(commitment[:]),
		"rootHex":          hex.EncodeToString(root[:]),
		"nullifierHashHex": hex.EncodeToString(nullifierHash[:]),
		"signalHashHex":    hex.EncodeToString(signalHash[:]),
		"scopeHex":         hex.EncodeToString(scope[:]),
		"pathElements":     pathHex,
		"pathIndices":      pathIndices,
	})
}

type provePoolRequest struct {
	NullifierHex string   `json:"nullifierHex"`
	SecretHex    string   `json:"secretHex"`
	LeavesHex    []string `json:"leavesHex"`
	LeafIndex    int      `json:"leafIndex"`
	Recipient    string   `json:"recipient"`
	Relayer      string   `json:"relayer"`
	Fee          int64    `json:"fee"`
}

func (s *ProverServer) handleProvePool(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeErr(w, http.StatusMethodNotAllowed, "POST required")
		return
	}
	s.mu.RLock()
	bundle := s.pool
	ready := s.poolReady
	s.mu.RUnlock()
	if !ready || bundle == nil {
		writeErr(w, http.StatusServiceUnavailable, "PoolCircuit prover is still warming up — retry in a few seconds")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, maxJSONBodyBytes)
	var req provePoolRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid json: "+err.Error())
		return
	}
	nullifierBytes, err := parseFieldHex32(req.NullifierHex)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "nullifierHex: "+err.Error())
		return
	}
	secretBytes, err := parseFieldHex32(req.SecretHex)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "secretHex: "+err.Error())
		return
	}
	leaves, err := parseLeavesHex(req.LeavesHex)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "leavesHex: "+err.Error())
		return
	}
	if req.LeafIndex < 0 || req.LeafIndex >= len(leaves) {
		writeErr(w, http.StatusBadRequest, "leafIndex out of range")
		return
	}
	if req.Fee < 0 {
		writeErr(w, http.StatusBadRequest, "fee cannot be negative")
		return
	}

	commitment := gnarkexport.HashSHA256Field(nullifierBytes, secretBytes)
	if leaves[req.LeafIndex] != commitment {
		writeErr(w, http.StatusBadRequest, "note (nullifier, secret) does not match leaf commitment at leafIndex")
		return
	}

	one32 := codegen.EncodeScalar32(big.NewInt(1))
	nullifierHash := gnarkexport.HashSHA256Field(nullifierBytes, one32)
	root, pathElems, pathIndices := buildMerklePath(leaves, req.LeafIndex, gnarkexport.DefaultCircuitDepth)

	recipientField := hashToField253([]byte(req.Recipient))
	var relayerField [32]byte
	if strings.TrimSpace(req.Relayer) != "" {
		relayerField = hashToField253([]byte(req.Relayer))
	}
	var feeBytes [32]byte
	binary.BigEndian.PutUint64(feeBytes[24:32], uint64(req.Fee))

	var pElems [gnarkexport.DefaultCircuitDepth]frontend.Variable
	var pIdx [gnarkexport.DefaultCircuitDepth]frontend.Variable
	for i := 0; i < gnarkexport.DefaultCircuitDepth; i++ {
		pElems[i] = gnarkexport.BytesToBig(pathElems[i])
		pIdx[i] = pathIndices[i]
	}

	assignment := &gnarkexport.PoolCircuit{
		Root:          gnarkexport.BytesToBig(root),
		NullifierHash: gnarkexport.BytesToBig(nullifierHash),
		Recipient:     gnarkexport.BytesToBig(recipientField),
		Relayer:       gnarkexport.BytesToBig(relayerField),
		Fee:           gnarkexport.BytesToBig(feeBytes),
		Nullifier:     gnarkexport.BytesToBig(nullifierBytes),
		Secret:        gnarkexport.BytesToBig(secretBytes),
		PathElements:  pElems,
		PathIndices:   pIdx,
	}

	t0 := time.Now()
	witness, err := frontend.NewWitness(assignment, ecc.BN254.ScalarField())
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "witness: "+err.Error())
		return
	}
	proof, err := groth16.Prove(bundle.ccs, bundle.pk, witness, backend.WithProverHashToFieldFunction(sha256.New()))
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "prove: "+err.Error())
		return
	}
	proveMs := time.Since(t0).Milliseconds()

	t1 := time.Now()
	pubWitness, err := witness.Public()
	if err != nil {
		writeErr(w, http.StatusInternalServerError, "public witness: "+err.Error())
		return
	}
	if err := groth16.Verify(proof, bundle.vk, pubWitness, backend.WithVerifierHashToFieldFunction(sha256.New())); err != nil {
		writeErr(w, http.StatusInternalServerError, "verify failed: "+err.Error())
		return
	}
	verifyMs := float64(time.Since(t1).Microseconds()) / 1000.0

	gp, err := gnarkexport.ExtractProof(proof)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err.Error())
		return
	}

	pathHex := make([]string, len(pathElems))
	for i, el := range pathElems {
		pathHex[i] = hex.EncodeToString(el[:])
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"verified":         true,
		"proveMs":          proveMs,
		"verifyMs":         verifyMs,
		"constraints":      bundle.ccs.GetNbConstraints(),
		"proofHex":         hex.EncodeToString(gp.Bytes()),
		"proofBytes":       len(gp.Bytes()),
		"commitmentHex":    hex.EncodeToString(commitment[:]),
		"rootHex":          hex.EncodeToString(root[:]),
		"nullifierHashHex": hex.EncodeToString(nullifierHash[:]),
		"recipientField":   hex.EncodeToString(recipientField[:]),
		"relayerField":     hex.EncodeToString(relayerField[:]),
		"fee":              req.Fee,
		"pathElements":     pathHex,
		"pathIndices":      pathIndices,
	})
}

func hashToField253(data []byte) [32]byte {
	sum := sha256.Sum256(data)
	sum[0] &= 0x1f
	return sum
}

func parseFieldHex32(s string) ([32]byte, error) {
	b, err := hex.DecodeString(strings.TrimPrefix(strings.TrimSpace(s), "0x"))
	if err != nil || len(b) != 32 {
		return [32]byte{}, fmt.Errorf("must be 64 hex chars (32 bytes)")
	}
	var out [32]byte
	copy(out[:], b)
	return out, nil
}

func parseLeavesHex(list []string) ([][32]byte, error) {
	out := make([][32]byte, len(list))
	for i, h := range list {
		b, err := parseFieldHex32(h)
		if err != nil {
			return nil, fmt.Errorf("leaf[%d]: %w", i, err)
		}
		out[i] = b
	}
	return out, nil
}

// buildMerklePath computes the exact root and sibling proof for leafIndex in a
// fixed-depth SHA-256 IMT matching gno.land/p/latent/imt.
func buildMerklePath(leaves [][32]byte, leafIndex int, depth int) (root [32]byte, pathElems [][32]byte, pathIndices []int) {
	zeros := gnarkexport.ComputeSHA256ZeroHashes(depth)
	pathElems = make([][32]byte, depth)
	pathIndices = make([]int, depth)

	layer := make([][32]byte, len(leaves))
	copy(layer, leaves)

	idx := leafIndex
	for level := 0; level < depth; level++ {
		isRight := idx & 1
		pathIndices[level] = isRight
		sibIdx := idx ^ 1
		if sibIdx < len(layer) {
			pathElems[level] = layer[sibIdx]
		} else {
			pathElems[level] = zeros[level]
		}

		nextLen := (len(layer) + 1) / 2
		if nextLen == 0 {
			nextLen = 1
		}
		next := make([][32]byte, nextLen)
		for p := 0; p < nextLen; p++ {
			left := zeros[level]
			right := zeros[level]
			if 2*p < len(layer) {
				left = layer[2*p]
			}
			if 2*p+1 < len(layer) {
				right = layer[2*p+1]
			}
			next[p] = gnarkexport.HashSHA256Field(left, right)
		}
		layer = next
		idx >>= 1
	}

	return layer[0], pathElems, pathIndices
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func writeErr(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}
