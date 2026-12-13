package server

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"sort"
	"strconv"
	"time"
)

const (
	DefaultOnyxIndexerURL = "https://indexer.onyx.testnets.gno.land/graphql/query"
	DefaultSignalPkgPath  = "gno.land/r/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/signal"
)

type gqlRequest struct {
	Query string `json:"query"`
}

type gqlTxResponse struct {
	Data struct {
		GetTransactions []struct {
			Hash        string `json:"hash"`
			BlockHeight int64  `json:"block_height"`
			Response    struct {
				Events []struct {
					Type    string `json:"type"`
					PkgPath string `json:"pkg_path"`
					Attrs   []struct {
						Key   string `json:"key"`
						Value string `json:"value"`
					} `json:"attrs"`
				} `json:"events"`
			} `json:"response"`
		} `json:"getTransactions"`
	} `json:"data"`
}

type leafEntry struct {
	index      int
	commitment string
}

type chainSyncResult struct {
	SyncedAt string `json:"syncedAt"`
	ChainID  string `json:"chainId"`
	Signal   struct {
		PkgPath         string            `json:"pkgPath"`
		GroupID         int               `json:"groupId"`
		PollID          int               `json:"pollId"`
		Leaves          []string          `json:"leaves"`
		LatestRoot      string            `json:"latestRoot"`
		Tally           map[string]uint64 `json:"tally"`
		SpentNullifiers []string          `json:"spentNullifiers"`
	} `json:"signal"`
	Pool struct {
		PkgPath         string   `json:"pkgPath"`
		PoolID          int      `json:"poolId"`
		Leaves          []string `json:"leaves"`
		LatestRoot      string   `json:"latestRoot"`
		WithdrawalCount int      `json:"withdrawalCount"`
		SpentNullifiers []string `json:"spentNullifiers"`
	} `json:"pool"`
}

func (s *ProverServer) handleChainSync(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeErr(w, http.StatusMethodNotAllowed, "GET required")
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 12*time.Second)
	defer cancel()

	var out chainSyncResult
	out.SyncedAt = time.Now().UTC().Format(time.RFC3339)
	out.ChainID = DefaultOnyxChainID

	// 1. Sync Latent Signal Group #1 / Poll #1
	out.Signal.PkgPath = DefaultSignalPkgPath
	out.Signal.GroupID = 1
	out.Signal.PollID = 1
	out.Signal.Tally = map[string]uint64{"YES": 0, "NO": 0, "ABSTAIN": 0}
	out.Signal.Leaves = []string{}
	out.Signal.SpentNullifiers = []string{}

	sigTxs, err := queryOnyxEvents(ctx, DefaultSignalPkgPath)
	if err != nil {
		writeErr(w, http.StatusBadGateway, "sync signal events: "+err.Error())
		return
	}
	var sigLeaves []leafEntry
	for _, tx := range sigTxs.Data.GetTransactions {
		for _, ev := range tx.Response.Events {
			attrs := attrsToMap(ev.Attrs)
			switch ev.Type {
			case "LatentSignalJoin":
				if attrs["group_id"] != "1" {
					continue
				}
				idx, convErr := strconv.Atoi(attrs["leaf_index"])
				if convErr == nil && len(attrs["commitment"]) == 64 {
					sigLeaves = append(sigLeaves, leafEntry{index: idx, commitment: attrs["commitment"]})
					if attrs["root"] != "" {
						out.Signal.LatestRoot = attrs["root"]
					}
				}
			case "LatentSignalVote":
				if attrs["poll_id"] != "1" {
					continue
				}
				if choice := attrs["choice"]; choice != "" {
					out.Signal.Tally[choice]++
				}
				if nul := attrs["nullifier"]; nul != "" {
					out.Signal.SpentNullifiers = append(out.Signal.SpentNullifiers, nul)
				}
			}
		}
	}
	out.Signal.Leaves = sortOrderedLeaves(sigLeaves)

	// 2. Sync Latent Pool #1
	out.Pool.PkgPath = DefaultPoolPkgPath
	out.Pool.PoolID = 1
	out.Pool.Leaves = []string{}
	out.Pool.SpentNullifiers = []string{}

	poolTxs, err := queryOnyxEvents(ctx, DefaultPoolPkgPath)
	if err != nil {
		writeErr(w, http.StatusBadGateway, "sync pool events: "+err.Error())
		return
	}
	var poolLeaves []leafEntry
	for _, tx := range poolTxs.Data.GetTransactions {
		for _, ev := range tx.Response.Events {
			attrs := attrsToMap(ev.Attrs)
			switch ev.Type {
			case "LatentPoolDeposit":
				if attrs["pool_id"] != "1" {
					continue
				}
				idx, convErr := strconv.Atoi(attrs["leaf_index"])
				if convErr == nil && len(attrs["commitment"]) == 64 {
					poolLeaves = append(poolLeaves, leafEntry{index: idx, commitment: attrs["commitment"]})
					if attrs["root"] != "" {
						out.Pool.LatestRoot = attrs["root"]
					}
				}
			case "LatentPoolWithdraw":
				if attrs["pool_id"] != "1" {
					continue
				}
				out.Pool.WithdrawalCount++
				if nul := attrs["nullifier"]; nul != "" {
					out.Pool.SpentNullifiers = append(out.Pool.SpentNullifiers, nul)
				}
			}
		}
	}
	out.Pool.Leaves = sortOrderedLeaves(poolLeaves)

	writeJSON(w, http.StatusOK, out)
}

func queryOnyxEvents(ctx context.Context, pkgPath string) (gqlTxResponse, error) {
	query := fmt.Sprintf(
		`{ getTransactions(where: { success: { eq: true }, response: { events: { GnoEvent: { pkg_path: { eq: %q } } } } }) { hash block_height response { events { ... on GnoEvent { type pkg_path attrs { key value } } } } } }`,
		pkgPath,
	)
	body, err := json.Marshal(gqlRequest{Query: query})
	if err != nil {
		return gqlTxResponse{}, err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, DefaultOnyxIndexerURL, bytes.NewReader(body))
	if err != nil {
		return gqlTxResponse{}, err
	}
	req.Header.Set("Content-Type", "application/json")

	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return gqlTxResponse{}, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return gqlTxResponse{}, fmt.Errorf("indexer HTTP %d", resp.StatusCode)
	}
	var parsed gqlTxResponse
	if err := json.NewDecoder(resp.Body).Decode(&parsed); err != nil {
		return gqlTxResponse{}, err
	}
	return parsed, nil
}

func attrsToMap(attrs []struct {
	Key   string `json:"key"`
	Value string `json:"value"`
}) map[string]string {
	m := make(map[string]string, len(attrs))
	for _, a := range attrs {
		m[a.Key] = a.Value
	}
	return m
}

func sortOrderedLeaves(entries []leafEntry) []string {
	sort.Slice(entries, func(i, j int) bool {
		return entries[i].index < entries[j].index
	})
	seen := make(map[int]bool, len(entries))
	out := make([]string, 0, len(entries))
	for _, e := range entries {
		if seen[e.index] {
			continue
		}
		seen[e.index] = true
		out = append(out, e.commitment)
	}
	return out
}
