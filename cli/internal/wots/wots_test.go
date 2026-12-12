package wots

import (
	"encoding/hex"
	"testing"
)

func TestParityWithGnoWOTSPackage(t *testing.T) {
	var skSeed, pubSeed [32]byte
	skSeed[31] = 0x42
	pubSeed[31] = 0x99

	pkHash := DerivePublicKeyHash(skSeed, pubSeed)
	// Exact PKHash produced by GnoVM in gno.land/p/.../latent/wots/wots_test.gno
	const wantGnoPKHash = "40a849ba510be95d478621fffaa96552c5039742f2c00ec0a6735aeaa2132c49"
	if got := hex.EncodeToString(pkHash[:]); got != wantGnoPKHash {
		t.Fatalf("Go/Gno WOTS+ PKHash parity mismatch:\n got: %s\nwant: %s", got, wantGnoPKHash)
	}

	msg := ExitMessagePQ(2, "010203", "g1wfjkx6tsd9jkuap3ta047h6lta047h6lkk20gv", "g1wdjkuer9wgc47h6lta047h6lta047h6l56jtjc", 10000)
	sig := Sign(skSeed, pubSeed, msg)
	if !Verify(pkHash, pubSeed, msg, sig) {
		t.Fatal("valid WOTS+ signature failed Go Verify")
	}
	if Verify(pkHash, pubSeed, ExitMessagePQ(2, "010203", "g1attacker", "g1wdjkuer9wgc47h6lta047h6lta047h6l56jtjc", 10000), sig) {
		t.Fatal("tampered recipient unexpectedly passed WOTS+ Verify")
	}
}
