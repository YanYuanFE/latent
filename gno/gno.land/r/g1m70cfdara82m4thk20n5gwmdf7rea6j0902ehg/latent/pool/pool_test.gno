package pool

import (
	"chain"
	"chain/banker"
	"strings"
	"testing"
)

func assertAborts(t *testing.T, name string, fn func()) {
	t.Helper()
	if r := revive(fn); r == nil {
		t.Fatalf("%s: expected cross-realm abort, but succeeded", name)
	}
}

func TestEndToEndShieldedDepositAndWithdraw(cur realm, t *testing.T) {
	depositor := address("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")
	recipient := address(testPoolRecipientAddr)
	relayer := address(testPoolRelayerAddr)
	attacker := address("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")
	realmAddr := chain.PackageAddress("gno.land/r/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/pool")

	// Fund the realm's deposit envelope in testing context to mirror maketx call -send.
	testing.IssueCoins(realmAddr, chain.NewCoins(chain.NewCoin(NativeDenom, DefaultDenomination)))
	testing.SetRealm(testing.NewUserRealm(depositor))
	testing.SetOriginSend(chain.NewCoins(chain.NewCoin(NativeDenom, DefaultDenomination)))

	// 1. Deposit exact 1 GNOT with real commitment
	idx := Deposit(cross(cur), 1, testPoolCommitmentHex)
	if idx != 0 {
		t.Fatalf("expected leaf index 0, got %d", idx)
	}
	if gotRoot := GetPoolRoot(1); gotRoot != testPoolRootHex {
		t.Fatalf("on-chain IMT root mismatch:\n got: %s\nwant: %s", gotRoot, testPoolRootHex)
	}

	// 2. Front-running attempt: attacker swaps recipient address while reusing valid proof -> MUST FAIL
	testing.SetRealm(testing.NewUserRealm(attacker))
	testing.SetOriginSend(nil)
	assertAborts(t, "front-run recipient swap", func() {
		Withdraw(cross(cur), 1, testPoolRootHex, testPoolNullifierHex, attacker, relayer, testPoolRelayerFee, testPoolProofHex)
	})

	// 3. Relayer executes valid withdrawal on behalf of fresh recipient
	testing.SetRealm(testing.NewUserRealm(relayer))
	Withdraw(cross(cur), 1, testPoolRootHex, testPoolNullifierHex, recipient, relayer, testPoolRelayerFee, testPoolProofHex)

	if !IsNullifierSpent(1, testPoolNullifierHex) {
		t.Fatal("nullifier must be marked spent after withdrawal")
	}

	ro := banker.NewReadonlyBanker()
	wantRecipient := DefaultDenomination - testPoolRelayerFee
	if got := ro.GetCoin(recipient, NativeDenom); got != wantRecipient {
		t.Fatalf("recipient balance mismatch: got %d, want %d", got, wantRecipient)
	}
	if got := ro.GetCoin(relayer, NativeDenom); got != testPoolRelayerFee {
		t.Fatalf("relayer fee balance mismatch: got %d, want %d", got, testPoolRelayerFee)
	}
	if got := ro.GetCoin(realmAddr, NativeDenom); got != 0 {
		t.Fatalf("pool balance after full withdrawal should be 0, got %d", got)
	}

	// 4. Double-spend replay must panic
	assertAborts(t, "double spend replay", func() {
		Withdraw(cross(cur), 1, testPoolRootHex, testPoolNullifierHex, recipient, relayer, testPoolRelayerFee, testPoolProofHex)
	})

	// 5. Verify gnoweb Render() output
	rendered := Render("")
	if !strings.Contains(rendered, "1 GNOT Shielded Pool") {
		t.Fatalf("unexpected Render output:\n%s", rendered)
	}
}

func TestAdversarialPoolSecuritySuite(cur realm, t *testing.T) {
	// Create an isolated Pool #2 so each adversarial vector runs against a clean state.
	pid := CreatePool(cross(cur), "Adversarial Audit Pool", DefaultDenomination, DefaultTreeDepth, DefaultVerifyingKey())

	depositor := address("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")
	recipient := address(testPoolRecipientAddr)
	relayer := address(testPoolRelayerAddr)
	attacker := address("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")
	realmAddr := chain.PackageAddress("gno.land/r/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/pool")

	// Vector 1: Non-EOA (contract/code-realm) Deposit must be blocked by IsUserCall() guard.
	testing.SetRealm(testing.NewCodeRealm("gno.land/r/attacker/reentrant"))
	testing.SetOriginSend(chain.NewCoins(chain.NewCoin(NativeDenom, DefaultDenomination)))
	assertAborts(t, "non-EOA contract Deposit blocked", func() {
		Deposit(cross(cur), pid, testPoolCommitmentHex)
	})

	// Vector 2: Underfunded / wrong denomination Deposit must be rejected.
	testing.SetRealm(testing.NewUserRealm(depositor))
	testing.SetOriginSend(chain.NewCoins(chain.NewCoin(NativeDenom, DefaultDenomination/2)))
	assertAborts(t, "underfunded Deposit blocked", func() {
		Deposit(cross(cur), pid, testPoolCommitmentHex)
	})

	// Valid Deposit into Pool #2.
	testing.IssueCoins(realmAddr, chain.NewCoins(chain.NewCoin(NativeDenom, DefaultDenomination)))
	testing.SetOriginSend(chain.NewCoins(chain.NewCoin(NativeDenom, DefaultDenomination)))
	Deposit(cross(cur), pid, testPoolCommitmentHex)

	// Vector 3: Duplicate commitment Deposit must be rejected.
	assertAborts(t, "duplicate commitment Deposit blocked", func() {
		Deposit(cross(cur), pid, testPoolCommitmentHex)
	})

	testing.SetRealm(testing.NewUserRealm(attacker))
	testing.SetOriginSend(nil)

	// Vector 4: Relayer swap attack (valid proof bound to relayer, attacker substitutes own address).
	assertAborts(t, "relayer address swap blocked", func() {
		Withdraw(cross(cur), pid, testPoolRootHex, testPoolNullifierHex, recipient, attacker, testPoolRelayerFee, testPoolProofHex)
	})

	// Vector 5: Relayer fee inflation attack (valid proof bound to 10,000 ugnot, attacker demands 20,000).
	assertAborts(t, "relayer fee inflation blocked", func() {
		Withdraw(cross(cur), pid, testPoolRootHex, testPoolNullifierHex, recipient, relayer, testPoolRelayerFee+10000, testPoolProofHex)
	})

	// Vector 6: Out-of-bounds fee (> Denomination and < 0) must be rejected.
	assertAborts(t, "fee exceeding denomination blocked", func() {
		Withdraw(cross(cur), pid, testPoolRootHex, testPoolNullifierHex, recipient, relayer, DefaultDenomination+1, testPoolProofHex)
	})
	assertAborts(t, "negative fee blocked", func() {
		Withdraw(cross(cur), pid, testPoolRootHex, testPoolNullifierHex, recipient, relayer, -1, testPoolProofHex)
	})

	// Vector 7: Forged / unknown Merkle root must be rejected before pairing check.
	forgedRoot := "000000000000000000000000000000000000000000000000000000000000dead"
	assertAborts(t, "unknown Merkle root blocked", func() {
		Withdraw(cross(cur), pid, forgedRoot, testPoolNullifierHex, recipient, relayer, testPoolRelayerFee, testPoolProofHex)
	})

	// Vector 8: Non-canonical BN254 scalar (>= R) malleability attack must be rejected.
	nonCanonicalScalar := "30644e72e131a029b85045b68181585d2833e84879b9709143e1f593f0000001"
	assertAborts(t, "non-canonical scalar >= R blocked", func() {
		Withdraw(cross(cur), pid, testPoolRootHex, nonCanonicalScalar, recipient, relayer, testPoolRelayerFee, testPoolProofHex)
	})

	// Vector 9: 1-byte tampered proof must fail native BN254 pairing check.
	corruptedProof := flipLastHexNibble(testPoolProofHex)
	assertAborts(t, "tampered Groth16 proof blocked", func() {
		Withdraw(cross(cur), pid, testPoolRootHex, testPoolNullifierHex, recipient, relayer, testPoolRelayerFee, corruptedProof)
	})

	// Confirm the legitimate withdrawal still succeeds cleanly after all 9 failed attack attempts.
	testing.SetRealm(testing.NewUserRealm(relayer))
	Withdraw(cross(cur), pid, testPoolRootHex, testPoolNullifierHex, recipient, relayer, testPoolRelayerFee, testPoolProofHex)
}

func flipLastHexNibble(h string) string {
	last := h[len(h)-1]
	if last == '0' {
		return h[:len(h)-1] + "1"
	}
	return h[:len(h)-1] + "0"
}
