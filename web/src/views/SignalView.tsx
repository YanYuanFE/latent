import { useEffect, useState } from "react";
import { UserPlus, Check, ShieldAlert, Send, RefreshCw } from "lucide-react";
import {
  computeMerkleTree,
  deriveSignalCommitment,
  randomFieldHex,
  truncateHex,
} from "../lib/crypto";
import {
  buildGnokeyCallCommand,
  callRealmViaAdena,
  SIGNAL_PKG_PATH,
  type AdenaAccount,
} from "../lib/adena";
import {
  fetchOnyxChainState,
  requestSignalProof,
  type ProverHealth,
  type SignalProofResult,
} from "../lib/prover";
import { ProofPlate } from "../components/ProofPlate";

interface SignalViewProps {
  prover: ProverHealth;
  account: AdenaAccount | null;
  onConnectWallet: () => Promise<void>;
}

const POLL_OPTIONS = ["YES", "NO", "ABSTAIN"] as const;

export function SignalView({ prover, account, onConnectWallet }: SignalViewProps) {
  const [submitting, setSubmitting] = useState(false);
  const [secretHex, setSecretHex] = useState<string>(() => {
    const saved = localStorage.getItem("latent_signal_secret");
    if (saved && /^[0-9a-f]{64}$/.test(saved)) return saved;
    const fresh = randomFieldHex();
    localStorage.setItem("latent_signal_secret", fresh);
    return fresh;
  });

  const [commitmentHex, setCommitmentHex] = useState("");
  const [leaves, setLeaves] = useState<string[]>([]);
  const [syncingChain, setSyncingChain] = useState(false);
  const [myLeafIndex, setMyLeafIndex] = useState<number | null>(null);
  const [merkleRoot, setMerkleRoot] = useState("");
  const [choice, setChoice] = useState<(typeof POLL_OPTIONS)[number]>("YES");
  const [tally, setTally] = useState<Record<string, number>>({ YES: 0, NO: 0, ABSTAIN: 0 });
  const [spentNullifiers, setSpentNullifiers] = useState<string[]>([]);

  const [proving, setProving] = useState(false);
  const [proof, setProof] = useState<SignalProofResult | null>(null);
  const [proofBoundChoice, setProofBoundChoice] = useState<string>("");
  const [statusMsg, setStatusMsg] = useState<{ kind: "ok" | "err" | "info"; text: string } | null>(
    null
  );

  const syncFromOnyx = async () => {
    setSyncingChain(true);
    try {
      const state = await fetchOnyxChainState();
      setLeaves(state.signal.leaves);
      setTally({
        YES: state.signal.tally.YES ?? 0,
        NO: state.signal.tally.NO ?? 0,
        ABSTAIN: state.signal.tally.ABSTAIN ?? 0,
      });
      setSpentNullifiers(state.signal.spentNullifiers);
    } catch {
      // Fallback: keep current leaves if indexer is momentarily unreachable.
    } finally {
      setSyncingChain(false);
    }
  };

  useEffect(() => {
    void syncFromOnyx();
  }, []);

  useEffect(() => {
    let active = true;
    deriveSignalCommitment(secretHex).then((c) => {
      if (active) setCommitmentHex(c);
    });
    return () => {
      active = false;
    };
  }, [secretHex]);

  useEffect(() => {
    if (!commitmentHex) return;
    const idx = leaves.indexOf(commitmentHex);
    setMyLeafIndex(idx === -1 ? null : idx);
  }, [leaves, commitmentHex]);

  useEffect(() => {
    let active = true;
    computeMerkleTree(leaves, myLeafIndex ?? 0).then((res) => {
      if (active) setMerkleRoot(res.rootHex);
    });
    return () => {
      active = false;
    };
  }, [leaves, myLeafIndex]);

  const rotateSecret = () => {
    const fresh = randomFieldHex();
    localStorage.setItem("latent_signal_secret", fresh);
    setSecretHex(fresh);
    setMyLeafIndex(null);
    setProof(null);
    setStatusMsg({ kind: "info", text: "Generated new local 253-bit identity secret." });
  };

  const handleJoinGroup = async () => {
    if (!account) {
      setStatusMsg({
        kind: "err",
        text: "Connect your Adena wallet on Onyx testnet to join Group #1.",
      });
      await onConnectWallet();
      return;
    }
    if (!commitmentHex) return;
    if (leaves.includes(commitmentHex)) {
      setMyLeafIndex(leaves.indexOf(commitmentHex));
      setStatusMsg({ kind: "info", text: "Commitment is already registered in Group #1." });
      return;
    }

    setSubmitting(true);
    setStatusMsg(null);
    try {
      const res = await callRealmViaAdena({
        caller: account.address,
        pkgPath: SIGNAL_PKG_PATH,
        func: "JoinGroup",
        args: ["1", commitmentHex],
      });
      const idx = leaves.length;
      setLeaves((prev) => [...prev, commitmentHex]);
      setMyLeafIndex(idx);
      setProof(null);
      setStatusMsg({
        kind: "ok",
        text: `Joined Group #1 on Onyx at leaf #${idx} (${res.txHash}).`,
      });
    } catch (err) {
      setStatusMsg({
        kind: "err",
        text: `JoinGroup failed: ${err instanceof Error ? err.message : "transaction rejected by Adena"}.`,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleProve = async () => {
    if (myLeafIndex === null) {
      setStatusMsg({
        kind: "err",
        text: "Join the group first so your commitment is in the Merkle tree.",
      });
      return;
    }
    if (!prover.online || !prover.signalReady) {
      setStatusMsg({
        kind: "err",
        text: "Local gnark prover is not ready. Start `go run ./cmd/latent serve` in latent/cli.",
      });
      return;
    }

    setProving(true);
    setStatusMsg(null);
    try {
      const res = await requestSignalProof({
        secretHex,
        leavesHex: leaves,
        leafIndex: myLeafIndex,
        groupId: 1,
        pollId: 1,
        choice,
      });
      setProof(res);
      setProofBoundChoice(choice);
      setStatusMsg({
        kind: "ok",
        text: `Real BN254 Groth16 proof generated in ${res.proveMs} ms and verified in ${res.verifyMs.toFixed(2)} ms.`,
      });
    } catch (err) {
      setStatusMsg({ kind: "err", text: err instanceof Error ? err.message : "Proving failed." });
    } finally {
      setProving(false);
    }
  };

  const handleCastVote = async (submittedChoice: string) => {
    if (!proof) return;

    const isTamperTest = submittedChoice !== proofBoundChoice;

    if (isTamperTest && !account) {
      setStatusMsg({
        kind: "err",
        text: `Local pre-check (connect Adena to verify live on Onyx): proof binds "${proofBoundChoice}", not "${submittedChoice}".`,
      });
      return;
    }

    if (!isTamperTest && spentNullifiers.includes(proof.nullifierHashHex)) {
      setStatusMsg({
        kind: "err",
        text: "Rejected: nullifier already recorded in Poll #1 (double vote prevented).",
      });
      return;
    }

    if (!account) {
      setStatusMsg({
        kind: "err",
        text: "Connect your Adena wallet on Onyx testnet to submit an anonymous vote.",
      });
      await onConnectWallet();
      return;
    }

    setSubmitting(true);
    setStatusMsg(null);
    try {
      const res = await callRealmViaAdena({
        caller: account.address,
        pkgPath: SIGNAL_PKG_PATH,
        func: "Vote",
        args: ["1", proof.rootHex, proof.nullifierHashHex, submittedChoice, proof.proofHex],
      });
      setSpentNullifiers((prev) => [...prev, proof.nullifierHashHex]);
      setTally((prev) => ({ ...prev, [submittedChoice]: (prev[submittedChoice] || 0) + 1 }));
      setStatusMsg({
        kind: "ok",
        text: `Anonymous vote "${submittedChoice}" broadcast on Onyx (${res.txHash}).`,
      });
      void syncFromOnyx();
    } catch (err) {
      setStatusMsg({
        kind: "err",
        text: isTamperTest
          ? `On-chain rejection confirmed for tampered choice "${submittedChoice}": ${err instanceof Error ? err.message : "invalid Groth16 proof"}.`
          : `Vote failed: ${err instanceof Error ? err.message : "transaction rejected by Adena"}.`,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const totalVotes = Object.values(tally).reduce((a, b) => a + b, 0);
  const gnokeyCmd = proof
    ? buildGnokeyCallCommand({
        pkgPath: SIGNAL_PKG_PATH,
        func: "Vote",
        args: ["1", proof.rootHex, proof.nullifierHashHex, proofBoundChoice, proof.proofHex],
      })
    : "";

  const gnowebPreview = `# Latent Signal, Poll #1
Enable Phase II GNOT Transfers? (Group #1)

- Members (Anonymity Set): ${leaves.length}
- Latest Root: ${merkleRoot ? merkleRoot.slice(0, 16) + "..." : "..."}
- Verified Votes: ${totalVotes}
  - YES: ${tally.YES}
  - NO: ${tally.NO}
  - ABSTAIN: ${tally.ABSTAIN}`;

  return (
    <div className="space-y-8">
      <div className="pb-6 border-b border-[rgba(226,234,248,0.09)]">
        <h1 className="text-[28px] leading-[1.2] font-semibold tracking-[-0.025em] text-[#f2f5fa]">
          Anonymous voting with Latent Signal
        </h1>
        <p className="mt-1.5 text-[15px] text-[#9fb0c9]">
          Prove membership in a SHA-256 incremental Merkle tree and cast one verifiable vote per
          poll without exposing your address.
        </p>
      </div>

      {statusMsg && (
        <div
          className={`px-4 py-3 rounded-[8px] text-[13px] border-l-2 bg-[#0d1320] ${
            statusMsg.kind === "ok"
              ? "border-l-[#44b883] text-[#f2f5fa]"
              : statusMsg.kind === "err"
                ? "border-l-[#e06c6c] text-[#f2f5fa]"
                : "border-l-[#4c9aff] text-[#9fb0c9]"
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-6">
          {/* Flat divided workflow container (no nested boxes) */}
          <div className="rounded-[12px] bg-[#0d1320] hairline divide-y divide-[rgba(226,234,248,0.09)]">
            {/* Step 1 */}
            <div className="p-6 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <h2 className="text-[15px] font-semibold text-[#f2f5fa]">
                  1. Local identity and group membership
                </h2>
                <button
                  type="button"
                  onClick={rotateSecret}
                  className="inline-flex items-center gap-1.5 text-[13px] text-[#9fb0c9] hover:text-[#f2f5fa] t-ui cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.5} />
                  New identity
                </button>
              </div>

              <div className="space-y-3 text-[13px] font-mono">
                <div className="py-2 border-b border-[rgba(226,234,248,0.06)]">
                  <div className="text-[#7d8fa8] mb-1">Private secret (browser only)</div>
                  <code className="text-[#f2f5fa] break-all">0x{secretHex}</code>
                </div>
                <div className="py-2">
                  <div className="text-[#7d8fa8] mb-1">
                    Public commitment = SHA256_253(secret, 0)
                  </div>
                  <code className="text-[#66b2ff] break-all">0x{commitmentHex || "..."}</code>
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 pt-1">
                <span className="text-[13px] font-mono text-[#9fb0c9] tabular-nums">
                  {myLeafIndex !== null
                    ? `Registered at leaf #${myLeafIndex} of ${leaves.length}`
                    : `Not yet in Group #1 (${leaves.length} existing members)`}
                </span>
                <button
                  type="button"
                  onClick={handleJoinGroup}
                  disabled={myLeafIndex !== null || submitting}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-[8px] text-[13px] font-medium bg-[#f2f5fa] text-[#070b12] hover:bg-[#dce4f0] disabled:opacity-40 disabled:cursor-not-allowed t-ui cursor-pointer"
                >
                  {myLeafIndex !== null ? (
                    <>
                      <Check className="w-4 h-4" strokeWidth={1.5} />
                      Joined Group #1
                    </>
                  ) : submitting ? (
                    "Waiting for Adena..."
                  ) : account ? (
                    <>
                      <UserPlus className="w-4 h-4" strokeWidth={1.5} />
                      Join Group #1
                    </>
                  ) : (
                    "Connect Adena to join"
                  )}
                </button>
              </div>
            </div>

            {/* Step 2 */}
            <div className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-semibold text-[#f2f5fa]">
                  2. Generate BN254 Groth16 vote proof
                </h2>
                <span className="text-[13px] font-mono text-[#7d8fa8]">Poll #1, depth 8</span>
              </div>

              <p className="text-[15px] text-[#9fb0c9]">
                Proposal: Enable Phase II GNOT transfers on gnoland-1?
              </p>

              {/* Connected segmented vote selector */}
              <div
                role="radiogroup"
                aria-label="Vote choice"
                className="grid grid-cols-3 p-1 rounded-[10px] bg-[#070b12] hairline"
              >
                {POLL_OPTIONS.map((opt) => {
                  const selected = choice === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setChoice(opt)}
                      className={`py-2 rounded-[7px] text-[13px] font-medium font-mono t-ui cursor-pointer ${
                        selected
                          ? "bg-[#1b273d] text-[#f2f5fa]"
                          : "text-[#9fb0c9] hover:text-[#f2f5fa]"
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <button
                  type="button"
                  onClick={handleProve}
                  disabled={proving || myLeafIndex === null}
                  className="px-4 py-2 rounded-[8px] text-[13px] font-medium bg-[#4c9aff] text-[#070b12] hover:bg-[#66b2ff] disabled:opacity-40 disabled:cursor-not-allowed t-ui cursor-pointer"
                >
                  {proving ? "Proving 825,978 constraints..." : "Generate Groth16 proof"}
                </button>

                {proof && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleCastVote(proofBoundChoice)}
                      disabled={submitting}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[8px] text-[13px] font-medium bg-[#f2f5fa] text-[#070b12] hover:bg-[#dce4f0] disabled:opacity-40 disabled:cursor-not-allowed t-ui cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" strokeWidth={1.5} />
                      {submitting
                        ? "Waiting for Adena..."
                        : account
                          ? `Submit vote (${proofBoundChoice})`
                          : "Connect Adena to vote"}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCastVote(proofBoundChoice === "YES" ? "NO" : "YES")}
                      className="inline-flex items-center gap-1.5 text-[13px] text-[#e06c6c] hover:text-[#f2f5fa] t-ui cursor-pointer"
                    >
                      <ShieldAlert className="w-4 h-4" strokeWidth={1.5} />
                      Test tampered vote
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {proof && (
            <ProofPlate
              title={`SignalCircuit proof bound to "${proofBoundChoice}"`}
              verified={proof.verified}
              proveMs={proof.proveMs}
              verifyMs={proof.verifyMs}
              constraints={proof.constraints}
              proofHex={proof.proofHex}
              pathElements={proof.pathElements}
              pathIndices={proof.pathIndices}
              gnokeyCommand={gnokeyCmd}
              publicInputs={[
                { label: "root", value: proof.rootHex },
                { label: "nullifierHash", value: proof.nullifierHashHex },
                { label: "signalHash", value: proof.signalHashHex },
                { label: "scope", value: proof.scopeHex },
              ]}
            />
          )}
        </div>

        {/* Right live tally & gnoweb Markdown preview */}
        <div className="lg:col-span-5 rounded-[12px] bg-[#0d1320] hairline divide-y divide-[rgba(226,234,248,0.09)]">
          <div className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-[#f2f5fa]">Poll #1 live tally</h2>
              <span className="text-[13px] font-mono text-[#7d8fa8] tabular-nums">
                {totalVotes} votes
              </span>
            </div>

            <div className="space-y-3.5">
              {POLL_OPTIONS.map((opt) => {
                const count = tally[opt] || 0;
                const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                return (
                  <div key={opt} className="space-y-1.5">
                    <div className="flex items-center justify-between text-[13px] font-mono tabular-nums">
                      <span className="text-[#f2f5fa]">{opt}</span>
                      <span className="text-[#9fb0c9]">
                        {count} <span className="text-[#7d8fa8]">({pct}%)</span>
                      </span>
                    </div>
                    <div className="h-2 rounded-[4px] bg-[#141d2e] overflow-hidden">
                      <div
                        className={`h-full rounded-[4px] ${
                          opt === "YES" ? "bg-[#4c9aff]" : "bg-[#3b4e6d]"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-4 border-t border-[rgba(226,234,248,0.08)] space-y-2 text-[13px] font-mono">
              <div className="flex justify-between items-center">
                <span className="text-[#7d8fa8]">Anonymity set (Onyx live)</span>
                <div className="flex items-center gap-3">
                  <span className="text-[#f2f5fa] tabular-nums">{leaves.length} members</span>
                  <button
                    type="button"
                    onClick={() => void syncFromOnyx()}
                    disabled={syncingChain}
                    className="text-[12px] text-[#66b2ff] hover:text-[#f2f5fa] disabled:opacity-50 t-ui cursor-pointer"
                  >
                    {syncingChain ? "Syncing..." : "Sync Onyx"}
                  </button>
                </div>
              </div>
              <div className="flex justify-between">
                <span className="text-[#7d8fa8]">Current IMT root</span>
                <span className="text-[#9fb0c9]">
                  {merkleRoot ? `0x${truncateHex(merkleRoot, 8, 6)}` : "..."}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#7d8fa8]">Spent nullifiers</span>
                <span className="text-[#f2f5fa] tabular-nums">{spentNullifiers.length}</span>
              </div>
            </div>
          </div>

          <div className="p-6">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[13px] font-medium text-[#f2f5fa]">
                gnoweb Render(&quot;&quot;) output
              </span>
              <span className="text-[13px] font-mono text-[#7d8fa8]">Markdown</span>
            </div>
            <pre className="p-4 rounded-[8px] bg-[#070b12] hairline text-[13px] font-mono text-[#9fb0c9] whitespace-pre-wrap leading-relaxed">
              {gnowebPreview}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
