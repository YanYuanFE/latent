package server

import (
	"bytes"
	"context"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"math/big"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"
)

const (
	DefaultPoolPkgPath   = "gno.land/r/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/pool"
	DefaultOnyxRemote    = "https://rpc.onyx.testnets.gno.land:443"
	DefaultOnyxChainID   = "onyx-1"
	DefaultRelayerMinFee = int64(10_000)
	DefaultPoolDenom     = int64(1_000_000)
	DefaultRelayGasFee   = "1000000ugnot"
	DefaultRelayGasWant  = int64(35_000_000)
	DefaultRelayMaxDep   = "2000000ugnot"
)

// bn254ScalarR is the BN254 scalar field modulus R.
var bn254ScalarR, _ = new(big.Int).SetString("21888242871839275222246405745257275088548364400416034343698204186575808495617", 10)

// RelayerConfig configures the permissionless gas-sponsoring relayer for Latent Pool withdrawals.
type RelayerConfig struct {
	Enabled     bool
	GnokeyBin   string
	KeyName     string
	Address     string
	Password    string
	Remote      string
	ChainID     string
	PoolPkgPath string
	MinFee      int64
	GasFee      string
	GasWanted   int64
	MaxDeposit  string
	DryRun      bool
}

// RelayWithdrawRequest contains ONLY public withdrawal artifacts.
// It never carries the deposit note, secret, nullifier preimage, or Merkle path.
type RelayWithdrawRequest struct {
	PoolID           uint64 `json:"poolId"`
	RootHex          string `json:"rootHex"`
	NullifierHashHex string `json:"nullifierHashHex"`
	Recipient        string `json:"recipient"`
	Relayer          string `json:"relayer"`
	Fee              int64  `json:"fee"`
	ProofHex         string `json:"proofHex"`
}

// RelayExecResult captures the parsed on-chain receipt returned by gnokey.
type RelayExecResult struct {
	TxHash       string `json:"txHash"`
	Height       int64  `json:"height"`
	GasUsed      int64  `json:"gasUsed"`
	GasWanted    int64  `json:"gasWanted"`
	StorageDelta string `json:"storageDelta,omitempty"`
	RawOutput    string `json:"rawOutput,omitempty"`
}

// RelayerExecutor abstracts broadcasting a Pool.Withdraw transaction (swappable in tests).
type RelayerExecutor func(ctx context.Context, cfg RelayerConfig, req RelayWithdrawRequest) (RelayExecResult, error)

// ResolveGnokeyBinary locates gnokey on PATH or in $HOME/.gno/bin/gnokey.
func ResolveGnokeyBinary(explicit string) string {
	if explicit != "" {
		return explicit
	}
	if p, err := exec.LookPath("gnokey"); err == nil {
		return p
	}
	if home, err := os.UserHomeDir(); err == nil {
		cand := filepath.Join(home, ".gno", "bin", "gnokey")
		if st, err := os.Stat(cand); err == nil && !st.IsDir() {
			return cand
		}
	}
	return ""
}

// ResolveKeyAddress queries `gnokey list` to discover the Bech32 g1 address for keyName.
func ResolveKeyAddress(gnokeyBin, keyName string) (string, error) {
	if gnokeyBin == "" || keyName == "" {
		return "", errors.New("gnokey binary and key name are required")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	out, err := exec.CommandContext(ctx, gnokeyBin, "list").CombinedOutput()
	if err != nil {
		return "", fmt.Errorf("gnokey list: %w (%s)", err, strings.TrimSpace(string(out)))
	}
	// Format: `0. latent_onyx (local) - addr: g1... pub: gpub...`
	re := regexp.MustCompile(`\b` + regexp.QuoteMeta(keyName) + `\b[^\n]*addr:\s*(g1[0-9a-z]+)`)
	m := re.FindStringSubmatch(string(out))
	if len(m) < 2 {
		return "", fmt.Errorf("key %q not found in gnokey list", keyName)
	}
	return m[1], nil
}

// normalizeRelayerConfig fills sensible Onyx testnet defaults.
func normalizeRelayerConfig(cfg RelayerConfig) RelayerConfig {
	if cfg.Remote == "" {
		cfg.Remote = DefaultOnyxRemote
	}
	if cfg.ChainID == "" {
		cfg.ChainID = DefaultOnyxChainID
	}
	if cfg.PoolPkgPath == "" {
		cfg.PoolPkgPath = DefaultPoolPkgPath
	}
	if cfg.MinFee <= 0 {
		cfg.MinFee = DefaultRelayerMinFee
	}
	if cfg.GasFee == "" {
		cfg.GasFee = DefaultRelayGasFee
	}
	if cfg.GasWanted <= 0 {
		cfg.GasWanted = DefaultRelayGasWant
	}
	if cfg.MaxDeposit == "" {
		cfg.MaxDeposit = DefaultRelayMaxDep
	}
	if cfg.GnokeyBin == "" {
		cfg.GnokeyBin = ResolveGnokeyBinary("")
	}
	if cfg.Enabled && cfg.Address == "" && cfg.KeyName != "" && cfg.GnokeyBin != "" {
		if addr, err := ResolveKeyAddress(cfg.GnokeyBin, cfg.KeyName); err == nil {
			cfg.Address = addr
		}
	}
	return cfg
}

func (s *ProverServer) relayerStatusMap() map[string]any {
	cfg := s.relayerCfg
	return map[string]any{
		"enabled":     cfg.Enabled,
		"dryRun":      cfg.DryRun,
		"address":     cfg.Address,
		"minFee":      cfg.MinFee,
		"chainId":     cfg.ChainID,
		"poolPkgPath": cfg.PoolPkgPath,
	}
}

func (s *ProverServer) handleRelayStatus(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeErr(w, http.StatusMethodNotAllowed, "GET required")
		return
	}
	writeJSON(w, http.StatusOK, s.relayerStatusMap())
}

func (s *ProverServer) handleRelayWithdraw(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeErr(w, http.StatusMethodNotAllowed, "POST required")
		return
	}
	cfg := s.relayerCfg
	if !cfg.Enabled {
		writeErr(
			w,
			http.StatusServiceUnavailable,
			"relayer is disabled on this server (start `latent serve --relay-key <key>` with LATENT_RELAY_PASS to enable gasless withdrawals)",
		)
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, maxJSONBodyBytes)
	var req RelayWithdrawRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid json: "+err.Error())
		return
	}

	normReq, err := validateRelayWithdrawRequest(cfg, req)
	if err != nil {
		writeErr(w, http.StatusBadRequest, err.Error())
		return
	}

	// Serialize broadcasts so relayer account sequence numbers never collide.
	s.relayMu.Lock()
	defer s.relayMu.Unlock()

	execFn := s.relayerExec
	if execFn == nil {
		execFn = executeGnokeyWithdraw
	}

	ctx, cancel := context.WithTimeout(r.Context(), 45*time.Second)
	defer cancel()

	res, err := execFn(ctx, cfg, normReq)
	if err != nil {
		writeErr(w, http.StatusBadGateway, "relayer broadcast failed: "+err.Error())
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"relayed":      true,
		"dryRun":       cfg.DryRun,
		"txHash":       res.TxHash,
		"height":       res.Height,
		"gasUsed":      res.GasUsed,
		"gasWanted":    res.GasWanted,
		"storageDelta": res.StorageDelta,
		"poolId":       normReq.PoolID,
		"recipient":    normReq.Recipient,
		"relayer":      normReq.Relayer,
		"fee":          normReq.Fee,
		"payout":       DefaultPoolDenom - normReq.Fee,
		"chainId":      cfg.ChainID,
		"pkgPath":      cfg.PoolPkgPath,
		"explorerUrl":  "https://onyx.testnets.gno.land/" + strings.TrimPrefix(cfg.PoolPkgPath, "gno.land/"),
	})
}

func validateRelayWithdrawRequest(cfg RelayerConfig, req RelayWithdrawRequest) (RelayWithdrawRequest, error) {
	if req.PoolID == 0 {
		req.PoolID = 1
	}
	rootBytes, err := parseCanonicalBN254FieldHex(req.RootHex)
	if err != nil {
		return req, fmt.Errorf("rootHex: %w", err)
	}
	nullifierBytes, err := parseCanonicalBN254FieldHex(req.NullifierHashHex)
	if err != nil {
		return req, fmt.Errorf("nullifierHashHex: %w", err)
	}

	req.Recipient = strings.TrimSpace(req.Recipient)
	if !isLikelyGnoAddress(req.Recipient) {
		return req, errors.New("recipient must be a valid Bech32 g1... Gno address")
	}

	req.Relayer = strings.TrimSpace(req.Relayer)
	if req.Relayer == "" {
		req.Relayer = cfg.Address
	}
	if !isLikelyGnoAddress(req.Relayer) {
		return req, errors.New("relayer must be a valid Bech32 g1... Gno address")
	}
	if cfg.Address != "" && req.Relayer != cfg.Address {
		return req, fmt.Errorf("proof relayer (%s) must match active relayer address (%s)", req.Relayer, cfg.Address)
	}

	if req.Fee < cfg.MinFee {
		return req, fmt.Errorf("relayer fee %d ugnot is below minimum %d ugnot", req.Fee, cfg.MinFee)
	}
	if req.Fee > DefaultPoolDenom {
		return req, fmt.Errorf("relayer fee %d ugnot exceeds pool denomination %d ugnot", req.Fee, DefaultPoolDenom)
	}

	cleanProof := strings.TrimPrefix(strings.TrimSpace(req.ProofHex), "0x")
	proofBytes, err := hex.DecodeString(cleanProof)
	if err != nil {
		return req, errors.New("proofHex: invalid hex encoding")
	}
	if len(proofBytes) != 256 && len(proofBytes) != 384 {
		return req, fmt.Errorf("proofHex: expected 256 bytes (snarkjs) or 384 bytes (gnark BSB22), got %d bytes", len(proofBytes))
	}
	if isAllZeroBytes(proofBytes) {
		return req, errors.New("proofHex: trivial all-zero proof rejected")
	}

	req.RootHex = hex.EncodeToString(rootBytes[:])
	req.NullifierHashHex = hex.EncodeToString(nullifierBytes[:])
	req.ProofHex = hex.EncodeToString(proofBytes)
	return req, nil
}

func parseCanonicalBN254FieldHex(s string) ([32]byte, error) {
	b, err := parseFieldHex32(s)
	if err != nil {
		return b, err
	}
	v := new(big.Int).SetBytes(b[:])
	if v.Cmp(bn254ScalarR) >= 0 {
		return [32]byte{}, errors.New("scalar must be strictly less than BN254 Fr modulus R")
	}
	return b, nil
}

func isAllZeroBytes(b []byte) bool {
	var acc byte
	for _, v := range b {
		acc |= v
	}
	return acc == 0
}

func isLikelyGnoAddress(addr string) bool {
	if !strings.HasPrefix(addr, "g1") || len(addr) < 38 || len(addr) > 45 {
		return false
	}
	for i := 2; i < len(addr); i++ {
		c := addr[i]
		if !((c >= '0' && c <= '9') || (c >= 'a' && c <= 'z')) {
			return false
		}
	}
	return true
}

func executeGnokeyWithdraw(ctx context.Context, cfg RelayerConfig, req RelayWithdrawRequest) (RelayExecResult, error) {
	if cfg.DryRun {
		return RelayExecResult{
			TxHash:       "DRY_RUN_" + req.NullifierHashHex[:16],
			Height:       0,
			GasUsed:      19807185,
			GasWanted:    cfg.GasWanted,
			StorageDelta: "+173B",
		}, nil
	}
	if cfg.GnokeyBin == "" {
		return RelayExecResult{}, errors.New("gnokey binary not found in PATH or ~/.gno/bin")
	}
	if cfg.KeyName == "" {
		return RelayExecResult{}, errors.New("relayer key name is not configured")
	}

	args := []string{
		"maketx", "call",
		"-pkgpath", cfg.PoolPkgPath,
		"-func", "Withdraw",
		"-args", strconv.FormatUint(req.PoolID, 10),
		"-args", req.RootHex,
		"-args", req.NullifierHashHex,
		"-args", req.Recipient,
		"-args", req.Relayer,
		"-args", strconv.FormatInt(req.Fee, 10),
		"-args", req.ProofHex,
		"-gas-fee", cfg.GasFee,
		"-gas-wanted", strconv.FormatInt(cfg.GasWanted, 10),
		"-max-deposit", cfg.MaxDeposit,
		"-broadcast",
		"-chainid", cfg.ChainID,
		"-remote", cfg.Remote,
		"-insecure-password-stdin",
		cfg.KeyName,
	}

	cmd := exec.CommandContext(ctx, cfg.GnokeyBin, args...)
	cmd.Stdin = strings.NewReader(cfg.Password + "\n")
	var out bytes.Buffer
	cmd.Stdout = &out
	cmd.Stderr = &out

	err := cmd.Run()
	raw := strings.TrimSpace(out.String())
	if err != nil {
		return RelayExecResult{RawOutput: raw}, fmt.Errorf("%w: %s", err, compactErrorOutput(raw))
	}

	res := parseGnokeyBroadcastOutput(raw)
	if res.TxHash == "" {
		return res, fmt.Errorf("broadcast completed without TX hash: %s", compactErrorOutput(raw))
	}
	return res, nil
}

var (
	reGnokeyHash    = regexp.MustCompile(`(?m)^HASH:\s*(\S+)`)
	reGnokeyHeight  = regexp.MustCompile(`(?m)^HEIGHT:\s*(\d+)`)
	reGnokeyGasUsed = regexp.MustCompile(`(?m)^GAS USED:\s*(\d+)`)
	reGnokeyGasWant = regexp.MustCompile(`(?m)^GAS WANTED:\s*(\d+)`)
	reGnokeyStorage = regexp.MustCompile(`(?m)^STORAGE DELTA:\s*(.+)$`)
)

func parseGnokeyBroadcastOutput(raw string) RelayExecResult {
	var res RelayExecResult
	if m := reGnokeyHash.FindStringSubmatch(raw); len(m) >= 2 {
		res.TxHash = strings.TrimSpace(m[1])
	}
	if m := reGnokeyHeight.FindStringSubmatch(raw); len(m) >= 2 {
		res.Height, _ = strconv.ParseInt(m[1], 10, 64)
	}
	if m := reGnokeyGasUsed.FindStringSubmatch(raw); len(m) >= 2 {
		res.GasUsed, _ = strconv.ParseInt(m[1], 10, 64)
	}
	if m := reGnokeyGasWant.FindStringSubmatch(raw); len(m) >= 2 {
		res.GasWanted, _ = strconv.ParseInt(m[1], 10, 64)
	}
	if m := reGnokeyStorage.FindStringSubmatch(raw); len(m) >= 2 {
		res.StorageDelta = strings.TrimSpace(m[1])
	}
	return res
}

func compactErrorOutput(raw string) string {
	lines := strings.Split(raw, "\n")
	filtered := make([]string, 0, len(lines))
	for _, line := range lines {
		t := strings.TrimSpace(line)
		if t == "" || strings.HasPrefix(t, "Enter password") {
			continue
		}
		filtered = append(filtered, t)
	}
	joined := strings.Join(filtered, " | ")
	if len(joined) > 360 {
		return joined[:360] + "..."
	}
	return joined
}
