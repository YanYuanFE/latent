// Command latent is the CLI companion for Latent ZK Privacy Infra on Gno.land.
//
// Subcommands:
//   - vk2gno:           Convert snarkjs (verification_key.json) or gnark (.vk) verifying keys into .gno source
//   - proof2hex:        Convert snarkjs proof.json into a 256-byte hex string for Gno realm calls
//   - gen-vectors:      Compile real BN254 Groth16 circuits in gnark and emit verified Gno VK + test vector files
package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"flag"
	"fmt"
	"log"
	"net/http"
	"os"
	"path/filepath"

	"github.com/consensys/gnark-crypto/ecc"
	"github.com/consensys/gnark/backend/groth16"

	"github.com/latent-zk/latent/cli/internal/codegen"
	"github.com/latent-zk/latent/cli/internal/gnarkexport"
	"github.com/latent-zk/latent/cli/internal/server"
	"github.com/latent-zk/latent/cli/internal/snarkjs"
	"github.com/latent-zk/latent/cli/internal/wots"
)

func main() {
	if len(os.Args) < 2 {
		usage()
		os.Exit(1)
	}
	switch os.Args[1] {
	case "vk2gno":
		runVK2Gno(os.Args[2:])
	case "proof2hex":
		runProof2Hex(os.Args[2:])
	case "gen-vectors":
		runGenVectors(os.Args[2:])
	case "serve":
		runServe(os.Args[2:])
	case "pq-exit":
		runPQExit(os.Args[2:])
	default:
		usage()
		os.Exit(1)
	}
}

func usage() {
	fmt.Fprintln(os.Stderr, `Latent CLI — Zero-Knowledge Privacy Tooling for Gno.land

Usage:
  latent vk2gno      --from <snarkjs|gnark> --in <vk-file> --out <file.gno> --pkg <pkg> [--func VerifyingKey]
  latent proof2hex   --in <proof.json>
  latent gen-vectors --gno-dir <path/to/latent/gno>
  latent serve       [--addr 127.0.0.1:8787] [--cache .latent-cache] [--relay-key <gnokey-name>]
  latent pq-exit     --pool <id> --recipient <g1...> [--relayer <g1...>] [--fee 10000]`)
}

func runServe(args []string) {
	fs := flag.NewFlagSet("serve", flag.ExitOnError)
	addr := fs.String("addr", "127.0.0.1:8787", "HTTP listen address")
	cacheDir := fs.String("cache", ".latent-cache", "directory to cache compiled BN254 proving keys")
	relayKey := fs.String("relay-key", os.Getenv("LATENT_RELAY_KEY"), "gnokey key name for gasless /api/relay/withdraw (enables relayer when set)")
	relayAddr := fs.String("relay-addr", os.Getenv("LATENT_RELAY_ADDR"), "relayer g1 address (auto-resolved from gnokey list if omitted)")
	relayRemote := fs.String("relay-remote", envOrDefault("LATENT_RELAY_REMOTE", server.DefaultOnyxRemote), "Gno RPC remote URL for relayer broadcasts")
	relayChainID := fs.String("relay-chain-id", envOrDefault("LATENT_RELAY_CHAIN_ID", server.DefaultOnyxChainID), "Gno chain ID for relayer broadcasts")
	relayPoolPkg := fs.String("relay-pool-pkg", envOrDefault("LATENT_RELAY_POOL_PKG", server.DefaultPoolPkgPath), "deployed Latent Pool realm path")
	relayMinFee := fs.Int64("relay-min-fee", server.DefaultRelayerMinFee, "minimum relayer fee in ugnot")
	relayDryRun := fs.Bool("relay-dry-run", false, "validate and simulate relayer withdrawals without broadcasting")
	_ = fs.Parse(args)

	relayCfg := server.RelayerConfig{
		Enabled:     *relayKey != "" || *relayDryRun,
		KeyName:     *relayKey,
		Address:     *relayAddr,
		Password:    os.Getenv("LATENT_RELAY_PASS"),
		Remote:      *relayRemote,
		ChainID:     *relayChainID,
		PoolPkgPath: *relayPoolPkg,
		MinFee:      *relayMinFee,
		DryRun:      *relayDryRun,
	}

	srv := server.NewWithRelayer(*cacheDir, true, relayCfg)
	log.Printf("[latent-prover] listening on http://%s (cache: %s, relayerEnabled: %v)", *addr, *cacheDir, relayCfg.Enabled)
	if err := http.ListenAndServe(*addr, srv.Handler()); err != nil {
		fatalf("listen: %v", err)
	}
}

func envOrDefault(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func runPQExit(args []string) {
	fs := flag.NewFlagSet("pq-exit", flag.ExitOnError)
	poolID := fs.Uint64("pool", 2, "target pool ID on r/.../latent/pool/v2")
	recipient := fs.String("recipient", "g1wfjkx6tsd9jkuap3ta047h6lta047h6lkk20gv", "post-quantum recovery recipient address")
	relayer := fs.String("relayer", "g1wdjkuer9wgc47h6lta047h6lta047h6l56jtjc", "relayer address")
	fee := fs.Int64("fee", 10000, "relayer fee in ugnot")
	seedByte := fs.Uint("seed", 0x55, "deterministic demo seed byte (for reproducible test vectors)")
	_ = fs.Parse(args)

	var nullifier, noteEntropy, skSeed, pubSeed [32]byte
	nullifier[31] = byte(*seedByte)
	noteEntropy[31] = byte(*seedByte + 0x22)
	skSeed[31] = byte(*seedByte + 0x55)
	pubSeed[31] = byte(*seedByte + 0x66)

	pqPKHash := wots.DerivePublicKeyHash(skSeed, pubSeed)
	secret := gnarkexport.HashSHA256Field(noteEntropy, pqPKHash)
	commitment := gnarkexport.HashSHA256Field(nullifier, secret)
	var one32 [32]byte
	one32[31] = 1
	nullifierHash := gnarkexport.HashSHA256Field(nullifier, one32)
	nulHashHex := hex.EncodeToString(nullifierHash[:])

	zeros := gnarkexport.ComputeSHA256ZeroHashes(gnarkexport.DefaultCircuitDepth)
	var pathRaw []byte
	for i := 0; i < gnarkexport.DefaultCircuitDepth; i++ {
		pathRaw = append(pathRaw, zeros[i][:]...)
	}

	exitMsg := wots.ExitMessagePQ(*poolID, nulHashHex, *recipient, *relayer, *fee)
	sig := wots.Sign(skSeed, pubSeed, exitMsg)
	if !wots.Verify(pqPKHash, pubSeed, exitMsg, sig) {
		fatalf("internal WOTS+ self-verification failed")
	}

	fmt.Printf("POOL_ID=%d\n", *poolID)
	fmt.Printf("COMMITMENT_HEX=%s\n", hex.EncodeToString(commitment[:]))
	fmt.Printf("NULLIFIER_HEX=%s\n", hex.EncodeToString(nullifier[:]))
	fmt.Printf("NULLIFIER_HASH_HEX=%s\n", nulHashHex)
	fmt.Printf("NOTE_ENTROPY_HEX=%s\n", hex.EncodeToString(noteEntropy[:]))
	fmt.Printf("PQ_PUB_SEED_HEX=%s\n", hex.EncodeToString(pubSeed[:]))
	fmt.Printf("PQ_PK_HASH_HEX=%s\n", hex.EncodeToString(pqPKHash[:]))
	fmt.Printf("MERKLE_PATH_HEX=%s\n", hex.EncodeToString(pathRaw))
	fmt.Printf("WOTS_SIG_HEX=%s\n", hex.EncodeToString(sig))
}

func runVK2Gno(args []string) {
	fs := flag.NewFlagSet("vk2gno", flag.ExitOnError)
	from := fs.String("from", "snarkjs", "input format: snarkjs or gnark")
	inPath := fs.String("in", "", "input verifying key file")
	outPath := fs.String("out", "", "output .gno file (stdout if omitted)")
	pkgName := fs.String("pkg", "verifier", "target Gno package name")
	funcName := fs.String("func", "VerifyingKey", "exported Gno function name returning *groth16.VerifyingKey")
	_ = fs.Parse(args)

	if *inPath == "" {
		fmt.Fprintln(os.Stderr, "error: --in is required")
		os.Exit(1)
	}
	raw, err := os.ReadFile(*inPath)
	if err != nil {
		fatalf("read input: %v", err)
	}

	var gvk codegen.GnoVK
	switch *from {
	case "snarkjs":
		gvk, err = snarkjs.ParseVerificationKey(raw)
	case "gnark":
		vk := groth16.NewVerifyingKey(ecc.BN254)
		if _, err = vk.ReadFrom(bytes.NewReader(raw)); err == nil {
			gvk, err = gnarkexport.ExtractVK(vk)
		}
	default:
		fatalf("unsupported --from format %q", *from)
	}
	if err != nil {
		fatalf("convert verifying key: %v", err)
	}

	src := codegen.RenderVKFile(*pkgName, *funcName, gvk)
	if *outPath == "" {
		fmt.Print(src)
		return
	}
	if err := os.MkdirAll(filepath.Dir(*outPath), 0o755); err != nil {
		fatalf("mkdir: %v", err)
	}
	if err := os.WriteFile(*outPath, []byte(src), 0o644); err != nil {
		fatalf("write output: %v", err)
	}
	fmt.Printf("wrote %s (%d IC points)\n", *outPath, len(gvk.IC))
}

func runProof2Hex(args []string) {
	fs := flag.NewFlagSet("proof2hex", flag.ExitOnError)
	inPath := fs.String("in", "", "input snarkjs proof.json")
	_ = fs.Parse(args)
	if *inPath == "" {
		fmt.Fprintln(os.Stderr, "error: --in is required")
		os.Exit(1)
	}
	raw, err := os.ReadFile(*inPath)
	if err != nil {
		fatalf("read proof: %v", err)
	}
	p, err := snarkjs.ParseProof(raw)
	if err != nil {
		fatalf("parse proof: %v", err)
	}
	fmt.Println(hex.EncodeToString(p.Bytes()))
}

func hashToField253(data []byte) [32]byte {
	sum := sha256.Sum256(data)
	sum[0] &= 0x1f
	return sum
}

func runGenVectors(args []string) {
	fs := flag.NewFlagSet("gen-vectors", flag.ExitOnError)
	gnoDir := fs.String("gno-dir", "../gno", "path to latent/gno root")
	cacheDir := fs.String("cache", "../.latent-cache", "shared proving/verifying key cache dir")
	namespace := fs.String("namespace", "g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg", "address namespace under gno.land/p/<ns>/latent and gno.land/r/<ns>/latent")
	_ = fs.Parse(args)

	pPrefix := filepath.Join(*gnoDir, "gno.land", "p", *namespace, "latent")
	rPrefix := filepath.Join(*gnoDir, "gno.land", "r", *namespace, "latent")
	groth16Import := "gno.land/p/" + *namespace + "/latent/groth16"

	// 1. Real SimpleCircuit proof for p/<ns>/latent/groth16/real_proof_test.gno
	fmt.Println("[1/3] Compiling & proving SimpleCircuit (x^3 + x + 5 == 35)...")
	simple, err := gnarkexport.ProveSimple()
	if err != nil {
		fatalf("ProveSimple: %v", err)
	}
	simpleTest := renderSimpleTest(simple)
	mustWrite(filepath.Join(pPrefix, "groth16", "real_proof_test.gno"), simpleTest)

	// 2. Real SignalCircuit proof (depth 8 SHA-256 IMT) for r/<ns>/latent/signal
	fmt.Println("[2/3] Compiling/loading & proving SignalCircuit (depth 8 SHA-256 IMT)...")
	scope := hashToField253([]byte("latent-signal:group:1:poll:1"))
	sigHash := hashToField253([]byte("YES"))
	sigCommit, sigBundle, err := gnarkexport.ProveSignalSingleLeaf(*cacheDir, 424242, scope, sigHash)
	if err != nil {
		fatalf("ProveSignal: %v", err)
	}
	mustWrite(
		filepath.Join(rPrefix, "signal", "vk_default.gno"),
		codegen.RenderVKFileWithImport("signal", "DefaultVerifyingKey", groth16Import, sigBundle.VK),
	)
	mustWrite(
		filepath.Join(rPrefix, "signal", "vectors_test.gno"),
		renderSignalVectors(sigCommit, sigBundle),
	)

	// 3. Real PoolCircuit proof (depth 8 SHA-256 IMT) for r/<ns>/latent/pool
	fmt.Println("[3/3] Compiling/loading & proving PoolCircuit (depth 8 SHA-256 IMT)...")
	// Valid Bech32 Gno test addresses (matching Gno's testutils.TestAddress).
	recipientAddr := "g1wfjkx6tsd9jkuap3ta047h6lta047h6lkk20gv"
	relayerAddr := "g1wdjkuer9wgc47h6lta047h6lta047h6l56jtjc"
	recipientField := hashToField253([]byte(recipientAddr))
	relayerField := hashToField253([]byte(relayerAddr))
	const relayerFee uint64 = 10000 // 0.01 GNOT
	poolCommit, poolBundle, err := gnarkexport.ProvePoolSingleLeaf(*cacheDir, 777777, 888888, recipientField, relayerField, relayerFee)
	if err != nil {
		fatalf("ProvePool: %v", err)
	}
	mustWrite(
		filepath.Join(rPrefix, "pool", "vk_default.gno"),
		codegen.RenderVKFileWithImport("pool", "DefaultVerifyingKey", groth16Import, poolBundle.VK),
	)
	mustWrite(
		filepath.Join(rPrefix, "pool", "vectors_test.gno"),
		renderPoolVectors(poolCommit, recipientAddr, relayerAddr, relayerFee, poolBundle),
	)

	fmt.Println("All real BN254 Groth16 verifying keys, cached proving keys, and test vectors generated successfully!")
}

func renderSimpleTest(b gnarkexport.ProvenBundle) string {
	var buf bytes.Buffer
	fmt.Fprintf(&buf, "// Code generated by `latent gen-vectors` using real gnark BN254 Groth16 proofs.\n")
	fmt.Fprintf(&buf, "package groth16\n\n")
	fmt.Fprintf(&buf, "import (\n\t\"encoding/hex\"\n\t\"testing\"\n)\n\n")
	fmt.Fprintf(&buf, "func TestRealBN254Groth16Proof(t *testing.T) {\n")
	fmt.Fprintf(&buf, "\tvk := &VerifyingKey{\n")
	fmt.Fprintf(&buf, "\t\tAlpha:    mustG1(%q),\n", hex.EncodeToString(b.VK.Alpha[:]))
	fmt.Fprintf(&buf, "\t\tBetaNeg:  mustG2(%q),\n", hex.EncodeToString(b.VK.BetaNeg[:]))
	fmt.Fprintf(&buf, "\t\tGammaNeg: mustG2(%q),\n", hex.EncodeToString(b.VK.GammaNeg[:]))
	fmt.Fprintf(&buf, "\t\tDeltaNeg: mustG2(%q),\n", hex.EncodeToString(b.VK.DeltaNeg[:]))
	fmt.Fprintf(&buf, "\t\tIC: []G1Point{\n")
	for _, ic := range b.VK.IC {
		fmt.Fprintf(&buf, "\t\t\tmustG1(%q),\n", hex.EncodeToString(ic[:]))
	}
	fmt.Fprintf(&buf, "\t\t},\n\t}\n\n")
	fmt.Fprintf(&buf, "\tproofBytes, _ := hex.DecodeString(%q)\n", hex.EncodeToString(b.Proof.Bytes()))
	fmt.Fprintf(&buf, "\tproof, ok := ParseProof(proofBytes)\n\tif !ok {\n\t\tt.Fatal(\"ParseProof failed\")\n\t}\n\n")
	fmt.Fprintf(&buf, "\tpub0 := must32(%q)\n", hex.EncodeToString(b.PublicInputs[0][:]))
	fmt.Fprintf(&buf, "\tif !Verify(vk, proof, [][32]byte{pub0}) {\n\t\tt.Fatal(\"valid real BN254 Groth16 proof failed verification on GnoVM!\")\n\t}\n\n")
	fmt.Fprintf(&buf, "\t// Tampering with public input (y=36 instead of 35) must fail.\n")
	fmt.Fprintf(&buf, "\tbadPub := pub0\n\tbadPub[31]++\n")
	fmt.Fprintf(&buf, "\tif Verify(vk, proof, [][32]byte{badPub}) {\n\t\tt.Fatal(\"tampered public input unexpectedly passed verification!\")\n\t}\n}\n\n")
	fmt.Fprintf(&buf, "func mustG1(s string) G1Point {\n\tb, _ := hex.DecodeString(s)\n\tvar out G1Point\n\tcopy(out[:], b)\n\treturn out\n}\n\n")
	fmt.Fprintf(&buf, "func mustG2(s string) G2Point {\n\tb, _ := hex.DecodeString(s)\n\tvar out G2Point\n\tcopy(out[:], b)\n\treturn out\n}\n\n")
	fmt.Fprintf(&buf, "func must32(s string) [32]byte {\n\tb, _ := hex.DecodeString(s)\n\tvar out [32]byte\n\tcopy(out[:], b)\n\treturn out\n}\n")
	return buf.String()
}

func renderSignalVectors(commit [32]byte, b gnarkexport.ProvenBundle) string {
	var buf bytes.Buffer
	fmt.Fprintf(&buf, "// Code generated by `latent gen-vectors` (real BN254 Groth16 SignalCircuit proof).\n")
	fmt.Fprintf(&buf, "package signal\n\n")
	fmt.Fprintf(&buf, "const (\n")
	fmt.Fprintf(&buf, "\ttestSignalCommitmentHex = %q\n", hex.EncodeToString(commit[:]))
	fmt.Fprintf(&buf, "\ttestSignalRootHex       = %q\n", hex.EncodeToString(b.PublicInputs[0][:]))
	fmt.Fprintf(&buf, "\ttestSignalNullifierHex  = %q\n", hex.EncodeToString(b.PublicInputs[1][:]))
	fmt.Fprintf(&buf, "\ttestSignalProofHex      = %q\n", hex.EncodeToString(b.Proof.Bytes()))
	fmt.Fprintf(&buf, ")\n")
	return buf.String()
}

func renderPoolVectors(commit [32]byte, recipient, relayer string, fee uint64, b gnarkexport.ProvenBundle) string {
	var buf bytes.Buffer
	fmt.Fprintf(&buf, "// Code generated by `latent gen-vectors` (real BN254 Groth16 PoolCircuit proof).\n")
	fmt.Fprintf(&buf, "package pool\n\n")
	fmt.Fprintf(&buf, "const (\n")
	fmt.Fprintf(&buf, "\ttestPoolCommitmentHex = %q\n", hex.EncodeToString(commit[:]))
	fmt.Fprintf(&buf, "\ttestPoolRootHex       = %q\n", hex.EncodeToString(b.PublicInputs[0][:]))
	fmt.Fprintf(&buf, "\ttestPoolNullifierHex  = %q\n", hex.EncodeToString(b.PublicInputs[1][:]))
	fmt.Fprintf(&buf, "\ttestPoolProofHex      = %q\n", hex.EncodeToString(b.Proof.Bytes()))
	fmt.Fprintf(&buf, "\ttestPoolRecipientAddr = %q\n", recipient)
	fmt.Fprintf(&buf, "\ttestPoolRelayerAddr   = %q\n", relayer)
	fmt.Fprintf(&buf, "\ttestPoolRelayerFee    = int64(%d)\n", fee)
	fmt.Fprintf(&buf, ")\n")
	return buf.String()
}

func mustWrite(path, content string) {
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		fatalf("mkdir %s: %v", path, err)
	}
	if err := os.WriteFile(path, []byte(content), 0o644); err != nil {
		fatalf("write %s: %v", path, err)
	}
	fmt.Println("  wrote", path)
}

func fatalf(format string, args ...any) {
	fmt.Fprintf(os.Stderr, "error: "+format+"\n", args...)
	os.Exit(1)
}
