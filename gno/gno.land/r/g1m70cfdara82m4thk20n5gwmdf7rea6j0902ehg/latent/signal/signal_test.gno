package signal

import (
	"strings"
	"testing"
)

func assertAborts(t *testing.T, name string, fn func()) {
	t.Helper()
	if r := revive(fn); r == nil {
		t.Fatalf("%s: expected cross-realm abort, but succeeded", name)
	}
}

func TestEndToEndAnonymousVoteWithRealGroth16Proof(cur realm, t *testing.T) {
	alice := address("g1wdjkuer9wgc47h6lta047h6lta047h6l56jtjc")
	testing.SetRealm(testing.NewUserRealm(alice))

	// 1. Create group and poll
	gid := CreateGroup(cross(cur), "GovDAO Privacy Working Group")
	if gid != 1 {
		t.Fatalf("expected group id 1, got %d", gid)
	}
	pid := CreatePoll(cross(cur), gid, "Enable Phase II Transfers?", "YES,NO,ABSTAIN")
	if pid != 1 {
		t.Fatalf("expected poll id 1, got %d", pid)
	}

	// 2. Register real identity commitment and confirm IMT root matches off-chain prover
	idx := JoinGroup(cross(cur), gid, testSignalCommitmentHex)
	if idx != 0 {
		t.Fatalf("expected leaf index 0, got %d", idx)
	}
	if gotRoot := GetGroupRoot(gid); gotRoot != testSignalRootHex {
		t.Fatalf("on-chain IMT root mismatch:\n got: %s\nwant: %s", gotRoot, testSignalRootHex)
	}

	// 3. Tampered choice ("NO" with proof bound to "YES") must fail Groth16 verification
	assertAborts(t, "tampered choice", func() {
		Vote(cross(cur), pid, testSignalRootHex, testSignalNullifierHex, "NO", testSignalProofHex)
	})

	// 4. Submit real anonymous vote ("YES") from a completely unrelated fresh address
	anonRelayer := address("g1wfjkx6tsd9jkuap3ta047h6lta047h6lkk20gv")
	testing.SetRealm(testing.NewUserRealm(anonRelayer))
	Vote(cross(cur), pid, testSignalRootHex, testSignalNullifierHex, "YES", testSignalProofHex)

	if tally := GetPollTally(pid, "YES"); tally != 1 {
		t.Fatalf("expected YES tally 1, got %d", tally)
	}

	// 5. Replaying the same nullifier must fail (double-vote protection)
	assertAborts(t, "double vote replay", func() {
		Vote(cross(cur), pid, testSignalRootHex, testSignalNullifierHex, "YES", testSignalProofHex)
	})

	// 6. Verify gnoweb Render() output
	rendered := Render("")
	if !strings.Contains(rendered, "GovDAO Privacy Working Group") || !strings.Contains(rendered, "**YES**: 1") {
		t.Fatalf("unexpected Render output:\n%s", rendered)
	}
}

func TestAdversarialSignalSecuritySuite(cur realm, t *testing.T) {
	alice := address("g1wdjkuer9wgc47h6lta047h6lta047h6l56jtjc")
	testing.SetRealm(testing.NewUserRealm(alice))

	gid := CreateGroup(cross(cur), "Adversarial Signal Group")
	pid := CreatePoll(cross(cur), gid, "Audit Poll", "YES,NO")
	JoinGroup(cross(cur), gid, testSignalCommitmentHex)

	// Vector 1: Duplicate identity commitment in the same group must be rejected.
	assertAborts(t, "duplicate identity commitment blocked", func() {
		JoinGroup(cross(cur), gid, testSignalCommitmentHex)
	})

	// Vector 2: Forged / unknown Merkle root must be rejected.
	forgedRoot := "000000000000000000000000000000000000000000000000000000000000cafe"
	assertAborts(t, "unknown group root blocked", func() {
		Vote(cross(cur), pid, forgedRoot, testSignalNullifierHex, "YES", testSignalProofHex)
	})

	// Vector 3: Non-canonical BN254 scalar (>= R) in nullifier must be rejected.
	nonCanonicalScalar := "30644e72e131a029b85045b68181585d2833e84879b9709143e1f593f0000001"
	assertAborts(t, "non-canonical nullifier >= R blocked", func() {
		Vote(cross(cur), pid, testSignalRootHex, nonCanonicalScalar, "YES", testSignalProofHex)
	})

	// Vector 4: Proof bound to group 1 / poll 1 must NOT replay on group 2 / poll 2 (domain scope isolation).
	assertAborts(t, "cross-poll proof replay blocked", func() {
		Vote(cross(cur), pid, testSignalRootHex, testSignalNullifierHex, "YES", testSignalProofHex)
	})

	// Vector 5: Corrupted proof bytes must be rejected on poll #1.
	corrupted := testSignalProofHex[:len(testSignalProofHex)-1] + "0"
	if testSignalProofHex[len(testSignalProofHex)-1] == '0' {
		corrupted = testSignalProofHex[:len(testSignalProofHex)-1] + "1"
	}
	assertAborts(t, "corrupted proof blocked", func() {
		Vote(cross(cur), 1, testSignalRootHex, "0000000000000000000000000000000000000000000000000000000000001234", "YES", corrupted)
	})
}
