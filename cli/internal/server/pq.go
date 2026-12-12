package server

import (
	"encoding/hex"
	"encoding/json"
	"net/http"
	"strings"

	"github.com/latent-zk/latent/cli/internal/gnarkexport"
	"github.com/latent-zk/latent/cli/internal/wots"
)

type pqNoteRequest struct {
	NullifierHex   string `json:"nullifierHex"`
	NoteEntropyHex string `json:"noteEntropyHex"`
	SKSeedHex      string `json:"skSeedHex"`
	PubSeedHex     string `json:"pubSeedHex"`
}

type pqExitSignRequest struct {
	PoolID         uint64   `json:"poolId"`
	NullifierHex   string   `json:"nullifierHex"`
	NoteEntropyHex string   `json:"noteEntropyHex"`
	SKSeedHex      string   `json:"skSeedHex"`
	PubSeedHex     string   `json:"pubSeedHex"`
	LeavesHex      []string `json:"leavesHex"`
	LeafIndex      int      `json:"leafIndex"`
	Recipient      string   `json:"recipient"`
	Relayer        string   `json:"relayer"`
	Fee            int64    `json:"fee"`
}

func (s *ProverServer) handlePQDeriveNote(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeErr(w, http.StatusMethodNotAllowed, "POST required")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxJSONBodyBytes)
	var req pqNoteRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid json: "+err.Error())
		return
	}
	nullifier, err := parseCanonicalBN254FieldHex(req.NullifierHex)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "nullifierHex: "+err.Error())
		return
	}
	noteEntropy, err := parseFieldHex32(req.NoteEntropyHex)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "noteEntropyHex: "+err.Error())
		return
	}
	skSeed, err := parseFieldHex32(req.SKSeedHex)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "skSeedHex: "+err.Error())
		return
	}
	pubSeed, err := parseFieldHex32(req.PubSeedHex)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "pubSeedHex: "+err.Error())
		return
	}

	pqPKHash := wots.DerivePublicKeyHash(skSeed, pubSeed)
	secret := gnarkexport.HashSHA256Field(noteEntropy, pqPKHash)
	commitment := gnarkexport.HashSHA256Field(nullifier, secret)
	var one32 [32]byte
	one32[31] = 1
	nullifierHash := gnarkexport.HashSHA256Field(nullifier, one32)

	writeJSON(w, http.StatusOK, map[string]any{
		"pqPKHashHex":      hex.EncodeToString(pqPKHash[:]),
		"secretHex":        hex.EncodeToString(secret[:]),
		"commitmentHex":    hex.EncodeToString(commitment[:]),
		"nullifierHashHex": hex.EncodeToString(nullifierHash[:]),
	})
}

func (s *ProverServer) handlePQSignExit(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeErr(w, http.StatusMethodNotAllowed, "POST required")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxJSONBodyBytes)
	var req pqExitSignRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid json: "+err.Error())
		return
	}
	if req.PoolID == 0 {
		req.PoolID = 1
	}
	nullifier, err := parseCanonicalBN254FieldHex(req.NullifierHex)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "nullifierHex: "+err.Error())
		return
	}
	noteEntropy, err := parseFieldHex32(req.NoteEntropyHex)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "noteEntropyHex: "+err.Error())
		return
	}
	skSeed, err := parseFieldHex32(req.SKSeedHex)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "skSeedHex: "+err.Error())
		return
	}
	pubSeed, err := parseFieldHex32(req.PubSeedHex)
	if err != nil {
		writeErr(w, http.StatusBadRequest, "pubSeedHex: "+err.Error())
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
	if !isLikelyGnoAddress(strings.TrimSpace(req.Recipient)) {
		writeErr(w, http.StatusBadRequest, "recipient must be a valid Bech32 g1... address")
		return
	}
	if req.Fee < 0 || req.Fee > DefaultPoolDenom {
		writeErr(w, http.StatusBadRequest, "fee out of bounds")
		return
	}

	pqPKHash := wots.DerivePublicKeyHash(skSeed, pubSeed)
	secret := gnarkexport.HashSHA256Field(noteEntropy, pqPKHash)
	commitment := gnarkexport.HashSHA256Field(nullifier, secret)
	if leaves[req.LeafIndex] != commitment {
		writeErr(w, http.StatusBadRequest, "PQ note does not match leaf commitment at leafIndex")
		return
	}

	var one32 [32]byte
	one32[31] = 1
	nullifierHash := gnarkexport.HashSHA256Field(nullifier, one32)
	nulHashHex := hex.EncodeToString(nullifierHash[:])

	root, pathElems, _ := buildMerklePath(leaves, req.LeafIndex, gnarkexport.DefaultCircuitDepth)
	pathRaw := make([]byte, 0, len(pathElems)*32)
	for _, el := range pathElems {
		pathRaw = append(pathRaw, el[:]...)
	}

	recipient := strings.TrimSpace(req.Recipient)
	relayer := strings.TrimSpace(req.Relayer)
	exitMsg := wots.ExitMessagePQ(req.PoolID, nulHashHex, recipient, relayer, req.Fee)
	sig := wots.Sign(skSeed, pubSeed, exitMsg)
	verified := wots.Verify(pqPKHash, pubSeed, exitMsg, sig)

	writeJSON(w, http.StatusOK, map[string]any{
		"verified":         verified,
		"sigBytes":         len(sig),
		"poolId":           req.PoolID,
		"leafIndex":        req.LeafIndex,
		"rootHex":          hex.EncodeToString(root[:]),
		"commitmentHex":    hex.EncodeToString(commitment[:]),
		"nullifierHashHex": nulHashHex,
		"pqPKHashHex":      hex.EncodeToString(pqPKHash[:]),
		"pqPubSeedHex":     hex.EncodeToString(pubSeed[:]),
		"merklePathHex":    hex.EncodeToString(pathRaw),
		"wotsSigHex":       hex.EncodeToString(sig),
		"exitMessage":      string(exitMsg),
	})
}
