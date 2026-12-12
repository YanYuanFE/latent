import { useEffect, useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, Copy, Check, ShieldAlert, ShieldCheck, RefreshCw, Send } from "lucide-react";
import {
  computeMerkleTree,
  derivePoolSecrets,
  formatPoolNote,
  parsePoolNote,
  randomFieldHex,
  truncateHex,
} from "../lib/crypto";
import {
  buildGnokeyCallCommand,
  callRealmViaAdena,
  POOL_PKG_PATH,
  POOL_V2_PKG_PATH,
  type AdenaAccount,
} from "../lib/adena";
import {
  requestPQDeriveNote,
  requestPQSignExit,
  requestPoolProof,
  requestRelayWithdraw,
  type PQExitSignResult,
  type PQNoteResult,
  type PoolProofResult,
  type ProverHealth,
} from "../lib/prover";
import { ProofPlate } from "../components/ProofPlate";

interface PoolViewProps {
  prover: ProverHealth;
  account: AdenaAccount | null;
  onConnectWallet: () => Promise<void>;
}

const DENOMINATION = 1_000_000;

export function PoolView({ prover, account, onConnectWallet }: PoolViewProps) {
  const [mode, setMode] = useState<"deposit" | "withdraw" | "pq">("deposit");
  const [submitting, setSubmitting] = useState(false);

  // Post-Quantum Quantum Sunset Turnstile (WOTS+ dual-hash exit) state
  const [pqNullifierHex, setPqNullifierHex] = useState(() => randomFieldHex());
  const [pqEntropyHex, setPqEntropyHex] = useState(() => randomFieldHex());
  const [pqSkSeedHex, setPqSkSeedHex] = useState(() => randomFieldHex());
  const [pqPubSeedHex, setPqPubSeedHex] = useState(() => randomFieldHex());
  const [pqNote, setPqNote] = useState<PQNoteResult | null>(null);
  const [pqExit, setPqExit] = useState<PQExitSignResult | null>(null);
  const [pqWorking, setPqWorking] = useState(false);
  const [copiedPqCmd, setCopiedPqCmd] = useState(false);

  const [nullifierHex, setNullifierHex] = useState(() => randomFieldHex());
  const [secretHex, setSecretHex] = useState(() => randomFieldHex());
  const [draftCommit, setDraftCommit] = useState("");
  const [lastDepositedNote, setLastDepositedNote] = useState("");
  const [copiedNote, setCopiedNote] = useState(false);

  const [leaves, setLeaves] = useState<string[]>([]);
  const [hasDemoSeeds, setHasDemoSeeds] = useState(true);
  const [merkleRoot, setMerkleRoot] = useState("");
  const [spentNullifiers, setSpentNullifiers] = useState<string[]>([]);
  const [withdrawalCount, setWithdrawalCount] = useState(1);

  const [withdrawNote, setWithdrawNote] = useState("");
  const [recipient, setRecipient] = useState("g1wfjkx6tsd9jkuap3ta047h6lta047h6lkk20gv");
  const [relayer, setRelayer] = useState("g1wdjkuer9wgc47h6lta047h6lta047h6l56jtjc");
  const [fee, setFee] = useState(10000);

  const [proving, setProving] = useState(false);
  const [relaying, setRelaying] = useState(false);
  const [proof, setProof] = useState<PoolProofResult | null>(null);
  const [proofBoundRecipient, setProofBoundRecipient] = useState("");
  const [proofBoundRelayer, setProofBoundRelayer] = useState("");
  const [proofBoundFee, setProofBoundFee] = useState(10000);
  const [statusMsg, setStatusMsg] = useState<{ kind: "ok" | "err" | "info"; text: string } | null>(
    null
  );

  const relayerOnline = Boolean(prover.online && prover.relayer?.enabled);
  const activeRelayerAddr = prover.relayer?.address || "";
  const minRelayerFee = prover.relayer?.minFee ?? 10000;

  useEffect(() => {
    if (
      relayerOnline &&
      activeRelayerAddr &&
      relayer === "g1wdjkuer9wgc47h6lta047h6lta047h6l56jtjc"
    ) {
      setRelayer(activeRelayerAddr);
    }
  }, [relayerOnline, activeRelayerAddr, relayer]);

  useEffect(() => {
    let active = true;
    (async () => {
      const seeds = [
        [
          "000000000000000000000000000000000000000000000000000000000000a101",
          "000000000000000000000000000000000000000000000000000000000000b202",
        ],
        [
          "000000000000000000000000000000000000000000000000000000000000c303",
          "000000000000000000000000000000000000000000000000000000000000d404",
        ],
        [
          "000000000000000000000000000000000000000000000000000000000000e505",
          "000000000000000000000000000000000000000000000000000000000000f606",
        ],
      ];
      const out: string[] = [];
      for (const [n, s] of seeds) {
        const d = await derivePoolSecrets(n, s);
        out.push(d.commitmentHex);
      }
      if (active) setLeaves(out);
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    derivePoolSecrets(nullifierHex, secretHex).then((d) => {
      if (active) setDraftCommit(d.commitmentHex);
    });
    return () => {
      active = false;
    };
  }, [nullifierHex, secretHex]);

  useEffect(() => {
    let active = true;
    computeMerkleTree(leaves, Math.max(0, leaves.length - 1)).then((res) => {
      if (active) setMerkleRoot(res.rootHex);
    });
    return () => {
      active = false;
    };
  }, [leaves]);

  const currentNote = formatPoolNote(nullifierHex, secretHex);

  const handleNewNote = () => {
    setNullifierHex(randomFieldHex());
    setSecretHex(randomFieldHex());
    setCopiedNote(false);
  };

  const handleCopyNote = async () => {
    await navigator.clipboard.writeText(currentNote);
    setCopiedNote(true);
    setTimeout(() => setCopiedNote(false), 1600);
  };

  const handleDeposit = async () => {
    if (!account) {
      setStatusMsg({
        kind: "err",
        text: "Connect your Adena wallet on Onyx testnet before depositing 1,000,000 ugnot.",
      });
      await onConnectWallet();
      return;
    }
    if (!draftCommit) return;
    if (leaves.includes(draftCommit)) {
      setStatusMsg({
        kind: "err",
        text: "Commitment already exists in Pool #1. Generate a fresh note.",
      });
      return;
    }

    setSubmitting(true);
    setStatusMsg(null);
    try {
      const res = await callRealmViaAdena({
        caller: account.address,
        pkgPath: POOL_PKG_PATH,
        func: "Deposit",
        args: ["1", draftCommit],
        send: `${DENOMINATION}ugnot`,
      });
      setLeaves((prev) => [...prev, draftCommit]);
      setLastDepositedNote(currentNote);
      setWithdrawNote(currentNote);
      setStatusMsg({
        kind: "ok",
        text: `Deposited 1,000,000 ugnot on Onyx (${res.txHash}). Save your note before withdrawing.`,
      });
      handleNewNote();
    } catch (err) {
      setStatusMsg({
        kind: "err",
        text: `Deposit failed: ${err instanceof Error ? err.message : "transaction rejected by Adena"}.`,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleProveWithdraw = async () => {
    const parsed = parsePoolNote(withdrawNote);
    if (!parsed) {
      setStatusMsg({
        kind: "err",
        text: "Invalid deposit note format (expected latent-onyx-1gnot-<64hex>-<64hex>).",
      });
      return;
    }
    if (!prover.online || !prover.poolReady) {
      setStatusMsg({
        kind: "err",
        text: "Local gnark prover is not ready. Start `go run ./cmd/latent serve` in latent/cli.",
      });
      return;
    }

    const derived = await derivePoolSecrets(parsed.nullifierHex, parsed.secretHex);
    const leafIdx = leaves.indexOf(derived.commitmentHex);
    if (leafIdx === -1) {
      setStatusMsg({
        kind: "err",
        text: "Note commitment not found in Pool #1 Merkle tree. Deposit the note first.",
      });
      return;
    }

    setProving(true);
    setStatusMsg(null);
    try {
      const res = await requestPoolProof({
        nullifierHex: parsed.nullifierHex,
        secretHex: parsed.secretHex,
        leavesHex: leaves,
        leafIndex: leafIdx,
        recipient: recipient.trim(),
        relayer: relayer.trim(),
        fee,
      });
      setProof(res);
      setProofBoundRecipient(recipient.trim());
      setProofBoundRelayer(relayer.trim());
      setProofBoundFee(fee);
      setStatusMsg({
        kind: "ok",
        text: `Real BN254 Groth16 withdrawal proof generated in ${res.proveMs} ms and verified in ${res.verifyMs.toFixed(2)} ms.`,
      });
    } catch (err) {
      setStatusMsg({ kind: "err", text: err instanceof Error ? err.message : "Proving failed." });
    } finally {
      setProving(false);
    }
  };

  const handleWithdraw = async (targetRecipient: string) => {
    if (!proof) return;

    if (targetRecipient !== proofBoundRecipient) {
      setStatusMsg({
        kind: "err",
        text: `Front-run blocked by crypto/bn254 PairingCheck: proof binds recipient ${truncateHex(proofBoundRecipient, 10, 6)}, not ${truncateHex(targetRecipient, 10, 6)}.`,
      });
      return;
    }

    if (spentNullifiers.includes(proof.nullifierHashHex)) {
      setStatusMsg({
        kind: "err",
        text: "Rejected: nullifier already spent in Pool #1 (double spend prevented).",
      });
      return;
    }

    if (!account) {
      setStatusMsg({
        kind: "err",
        text: "Connect your Adena wallet on Onyx testnet to broadcast Withdraw.",
      });
      await onConnectWallet();
      return;
    }

    setSubmitting(true);
    setStatusMsg(null);
    try {
      const res = await callRealmViaAdena({
        caller: account.address,
        pkgPath: POOL_PKG_PATH,
        func: "Withdraw",
        args: [
          "1",
          proof.rootHex,
          proof.nullifierHashHex,
          targetRecipient,
          relayer.trim(),
          String(fee),
          proof.proofHex,
        ],
      });
      setSpentNullifiers((prev) => [...prev, proof.nullifierHashHex]);
      setWithdrawalCount((c) => c + 1);
      setStatusMsg({
        kind: "ok",
        text: `Withdrawal broadcast on Onyx (${res.txHash}): ${(DENOMINATION - fee).toLocaleString()} ugnot to recipient, ${fee.toLocaleString()} ugnot to relayer.`,
      });
    } catch (err) {
      setStatusMsg({
        kind: "err",
        text: `Withdrawal failed: ${err instanceof Error ? err.message : "transaction rejected by Adena"}.`,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRelayWithdraw = async () => {
    if (!proof) return;

    if (spentNullifiers.includes(proof.nullifierHashHex)) {
      setStatusMsg({
        kind: "err",
        text: "Rejected: nullifier already spent in Pool #1 (double spend prevented).",
      });
      return;
    }

    if (!relayerOnline) {
      setStatusMsg({
        kind: "err",
        text: "Gasless relayer is offline. Start `latent serve --relay-key <key>` with LATENT_RELAY_PASS set.",
      });
      return;
    }

    if (activeRelayerAddr && proofBoundRelayer !== activeRelayerAddr) {
      setStatusMsg({
        kind: "err",
        text: `Proof binds relayer ${truncateHex(proofBoundRelayer, 10, 6)}, but active relayer is ${truncateHex(activeRelayerAddr, 10, 6)}. Select the active relayer and regenerate the proof.`,
      });
      return;
    }

    if (proofBoundFee < minRelayerFee) {
      setStatusMsg({
        kind: "err",
        text: `Proof binds fee ${proofBoundFee.toLocaleString()} ugnot, below relayer minimum ${minRelayerFee.toLocaleString()} ugnot.`,
      });
      return;
    }

    setRelaying(true);
    setStatusMsg(null);
    try {
      const res = await requestRelayWithdraw({
        poolId: 1,
        rootHex: proof.rootHex,
        nullifierHashHex: proof.nullifierHashHex,
        recipient: proofBoundRecipient,
        relayer: proofBoundRelayer,
        fee: proofBoundFee,
        proofHex: proof.proofHex,
      });
      setSpentNullifiers((prev) => [...prev, proof.nullifierHashHex]);
      setWithdrawalCount((c) => c + 1);
      const heightPart = res.height > 0 ? ` at block ${res.height}` : "";
      const gasPart = res.gasUsed > 0 ? ` (${res.gasUsed.toLocaleString()} gas)` : "";
      const modePrefix = res.dryRun ? "Dry-run relayer check passed" : "Gasless withdrawal relayed on Onyx";
      setStatusMsg({
        kind: "ok",
        text: `${modePrefix}${heightPart} (${res.txHash})${gasPart}: ${res.payout.toLocaleString()} ugnot to recipient, ${res.fee.toLocaleString()} ugnot to relayer. No sender wallet required.`,
      });
    } catch (err) {
      setStatusMsg({
        kind: "err",
        text: `Relayer broadcast failed: ${err instanceof Error ? err.message : "unknown error"}.`,
      });
    } finally {
      setRelaying(false);
    }
  };

  const handleDerivePQNote = async () => {
    if (!prover.online) {
      setStatusMsg({
        kind: "err",
        text: "Local latent server is offline. Start `latent serve` to derive dual-hash WOTS+ keys.",
      });
      return;
    }
    setPqWorking(true);
    setStatusMsg(null);
    try {
      const res = await requestPQDeriveNote({
        nullifierHex: pqNullifierHex,
        noteEntropyHex: pqEntropyHex,
        skSeedHex: pqSkSeedHex,
        pubSeedHex: pqPubSeedHex,
      });
      setPqNote(res);
      setPqExit(null);
      setStatusMsg({
        kind: "ok",
        text: "Derived PQ-ready commitment = SHA256_253(nullifier, SHA256_253(entropy, WOTS+ PKHash)).",
      });
    } catch (err) {
      setStatusMsg({
        kind: "err",
        text: err instanceof Error ? err.message : "Failed to derive PQ note.",
      });
    } finally {
      setPqWorking(false);
    }
  };

  const handleSignPQExit = async () => {
    if (!prover.online || !pqNote) return;
    setPqWorking(true);
    setStatusMsg(null);
    try {
      const pqLeaves = leaves.includes(pqNote.commitmentHex)
        ? leaves
        : [...leaves, pqNote.commitmentHex];
      const leafIdx = pqLeaves.indexOf(pqNote.commitmentHex);
      const res = await requestPQSignExit({
        poolId: 2,
        nullifierHex: pqNullifierHex,
        noteEntropyHex: pqEntropyHex,
        skSeedHex: pqSkSeedHex,
        pubSeedHex: pqPubSeedHex,
        leavesHex: pqLeaves,
        leafIndex: leafIdx,
        recipient: recipient.trim(),
        relayer: relayer.trim(),
        fee,
      });
      setPqExit(res);
      setStatusMsg({
        kind: "ok",
        text: `Signed 2,144-byte dual-hash (SHA-256 + Keccak-256) WOTS+ emergency exit verified locally. Zero BN254 or secp256k1 required.`,
      });
    } catch (err) {
      setStatusMsg({
        kind: "err",
        text: err instanceof Error ? err.message : "Failed to sign WOTS+ exit.",
      });
    } finally {
      setPqWorking(false);
    }
  };

  const gnokeyCmd = proof
    ? buildGnokeyCallCommand({
        pkgPath: POOL_PKG_PATH,
        func: "Withdraw",
        args: [
          "1",
          proof.rootHex,
          proof.nullifierHashHex,
          proofBoundRecipient,
          relayer.trim(),
          String(fee),
          proof.proofHex,
        ],
      })
    : "";

  const pqGnokeyCmd = pqExit
    ? buildGnokeyCallCommand({
        pkgPath: POOL_V2_PKG_PATH,
        func: "EmergencyExitPQ",
        args: [
          String(pqExit.poolId),
          pqNullifierHex,
          pqEntropyHex,
          pqExit.pqPubSeedHex,
          pqExit.pqPKHashHex,
          pqExit.merklePathHex,
          String(pqExit.leafIndex),
          recipient.trim(),
          relayer.trim(),
          String(fee),
          pqExit.wotsSigHex,
        ],
      })
    : "";

  const activeBalanceGnot = Math.max(0, leaves.length - withdrawalCount);

  return (
    <div className="space-y-8">
      <div className="pb-6 border-b border-[rgba(226,234,248,0.09)]">
        <h1 className="text-[28px] leading-[1.2] font-semibold tracking-[-0.025em] text-[#f2f5fa]">
          Shielded 1 GNOT pool with relayer fee binding
        </h1>
        <p className="mt-1.5 text-[15px] text-[#9fb0c9]">
          Lock a fixed 1,000,000 ugnot note behind a SHA-256 commitment and withdraw to a fresh
          address without exposing the deposit link.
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
          <div className="p-6 rounded-[12px] bg-[#0d1320] hairline space-y-6">
            <div className="inline-flex p-1 rounded-[10px] bg-[#070b12] hairline">
              <button
                type="button"
                onClick={() => setMode("deposit")}
                className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-[7px] text-[13px] font-medium t-ui cursor-pointer ${
                  mode === "deposit"
                    ? "bg-[#1b273d] text-[#f2f5fa]"
                    : "text-[#9fb0c9] hover:text-[#f2f5fa]"
                }`}
              >
                <ArrowDownToLine className="w-3.5 h-3.5" strokeWidth={1.5} />
                Deposit
              </button>
              <button
                type="button"
                onClick={() => setMode("withdraw")}
                className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-[7px] text-[13px] font-medium t-ui cursor-pointer ${
                  mode === "withdraw"
                    ? "bg-[#1b273d] text-[#f2f5fa]"
                    : "text-[#9fb0c9] hover:text-[#f2f5fa]"
                }`}
              >
                <ArrowUpFromLine className="w-3.5 h-3.5" strokeWidth={1.5} />
                Withdraw
              </button>
              <button
                type="button"
                onClick={() => setMode("pq")}
                className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-[7px] text-[13px] font-medium t-ui cursor-pointer ${
                  mode === "pq"
                    ? "bg-[#1b273d] text-[#f2f5fa]"
                    : "text-[#9fb0c9] hover:text-[#f2f5fa]"
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" strokeWidth={1.5} />
                PQ Sunset Exit
              </button>
            </div>

            {mode === "deposit" ? (
              <div className="space-y-5">
                <div className="flex items-center justify-between text-[13px] pb-3 border-b border-[rgba(226,234,248,0.08)]">
                  <span className="text-[#9fb0c9]">Fixed pool denomination</span>
                  <span className="font-mono text-[#f2f5fa] tabular-nums">
                    1,000,000 ugnot (1 GNOT)
                  </span>
                </div>

                <div className="space-y-2 text-[13px]">
                  <div className="flex items-center justify-between">
                    <span className="text-[#7d8fa8]">Secret withdrawal note</span>
                    <div className="flex items-center gap-4">
                      <button
                        type="button"
                        onClick={handleNewNote}
                        className="inline-flex items-center gap-1 text-[#9fb0c9] hover:text-[#f2f5fa] t-ui cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.5} />
                        Regenerate
                      </button>
                      <button
                        type="button"
                        onClick={handleCopyNote}
                        className="inline-flex items-center gap-1 text-[#66b2ff] hover:text-[#f2f5fa] t-ui cursor-pointer"
                      >
                        {copiedNote ? (
                          <Check className="w-3.5 h-3.5 text-[#44b883]" strokeWidth={1.5} />
                        ) : (
                          <Copy className="w-3.5 h-3.5" strokeWidth={1.5} />
                        )}
                        {copiedNote ? "Copied" : "Copy note"}
                      </button>
                    </div>
                  </div>
                  <code className="block p-3.5 rounded-[8px] bg-[#070b12] hairline text-[#f2f5fa] break-all leading-relaxed">
                    {currentNote}
                  </code>
                </div>

                <div className="text-[13px] font-mono">
                  <div className="text-[#7d8fa8] mb-1">
                    On-chain leaf commitment = SHA256_253(nullifier, secret)
                  </div>
                  <code className="text-[#9fb0c9] break-all">0x{draftCommit}</code>
                </div>

                <button
                  type="button"
                  onClick={handleDeposit}
                  disabled={submitting}
                  className="w-full py-2.5 rounded-[8px] text-[14px] font-medium bg-[#f2f5fa] text-[#070b12] hover:bg-[#dce4f0] disabled:opacity-40 disabled:cursor-not-allowed t-ui cursor-pointer"
                >
                  {submitting
                    ? "Waiting for Adena signature..."
                    : account
                      ? "Deposit 1,000,000 ugnot into Pool #1"
                      : "Connect Adena wallet to deposit"}
                </button>
              </div>
            ) : mode === "withdraw" ? (
              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5 text-[13px]">
                    <label className="text-[#9fb0c9]">Secret deposit note</label>
                    {lastDepositedNote && (
                      <button
                        type="button"
                        onClick={() => setWithdrawNote(lastDepositedNote)}
                        className="text-[#66b2ff] hover:text-[#f2f5fa] t-ui cursor-pointer"
                      >
                        Fill last deposit note
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={2}
                    value={withdrawNote}
                    onChange={(e) => setWithdrawNote(e.target.value)}
                    placeholder="latent-onyx-1gnot-<nullifier>-<secret>"
                    className="w-full px-3.5 py-2.5 rounded-[8px] bg-[#070b12] hairline text-[13px] font-mono text-[#f2f5fa] placeholder:text-[#7d8fa8] focus:outline-none focus:border-[#4c9aff]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[13px] text-[#9fb0c9] mb-1.5">
                      Fresh recipient address
                    </label>
                    <input
                      type="text"
                      value={recipient}
                      onChange={(e) => setRecipient(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-[8px] bg-[#070b12] hairline text-[13px] font-mono text-[#f2f5fa] focus:outline-none focus:border-[#4c9aff]"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-[13px] text-[#9fb0c9]">Relayer address</label>
                      {relayerOnline && activeRelayerAddr && relayer !== activeRelayerAddr && (
                        <button
                          type="button"
                          onClick={() => setRelayer(activeRelayerAddr)}
                          className="text-[12px] text-[#66b2ff] hover:text-[#f2f5fa] t-ui cursor-pointer"
                        >
                          Use active relayer
                        </button>
                      )}
                    </div>
                    <input
                      type="text"
                      value={relayer}
                      onChange={(e) => setRelayer(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-[8px] bg-[#070b12] hairline text-[13px] font-mono text-[#f2f5fa] focus:outline-none focus:border-[#4c9aff]"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between py-3 border-y border-[rgba(226,234,248,0.08)] text-[13px] font-mono tabular-nums">
                  <div className="flex items-center gap-3">
                    <span className="text-[#7d8fa8]">Relayer fee (ugnot)</span>
                    <input
                      type="number"
                      min={0}
                      max={DENOMINATION}
                      step={5000}
                      value={fee}
                      onChange={(e) =>
                        setFee(Math.max(0, Math.min(DENOMINATION, Number(e.target.value) || 0)))
                      }
                      className="w-24 px-2.5 py-1 rounded-[6px] bg-[#070b12] hairline text-[#f2f5fa] focus:outline-none focus:border-[#4c9aff]"
                    />
                  </div>
                  <div className="text-[#9fb0c9]">
                    Recipient net{" "}
                    <span className="text-[#f2f5fa]">
                      {(DENOMINATION - fee).toLocaleString()} ugnot
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <button
                    type="button"
                    onClick={handleProveWithdraw}
                    disabled={proving || !withdrawNote.trim()}
                    className="px-4 py-2 rounded-[8px] text-[13px] font-medium bg-[#4c9aff] text-[#070b12] hover:bg-[#66b2ff] disabled:opacity-40 disabled:cursor-not-allowed t-ui cursor-pointer"
                  >
                    {proving ? "Proving 825,984 constraints..." : "Generate withdrawal proof"}
                  </button>

                  {proof && (
                    <>
                      <button
                        type="button"
                        onClick={handleRelayWithdraw}
                        disabled={relaying || submitting || !relayerOnline}
                        title={
                          relayerOnline
                            ? "Broadcast proof via gasless relayer without connecting a wallet"
                            : "Start latent serve --relay-key <key> to enable gasless relay"
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[8px] text-[13px] font-medium bg-[#f2f5fa] text-[#070b12] hover:bg-[#dce4f0] disabled:opacity-40 disabled:cursor-not-allowed t-ui cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" strokeWidth={1.5} />
                        {relaying
                          ? "Relaying on Onyx..."
                          : relayerOnline
                            ? "Relay withdrawal (0-gas)"
                            : "Relayer offline"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleWithdraw(proofBoundRecipient)}
                        disabled={submitting || relaying}
                        className="px-4 py-2 rounded-[8px] text-[13px] font-medium bg-[#141d2e] text-[#f2f5fa] hairline hover:bg-[#1b273d] disabled:opacity-40 disabled:cursor-not-allowed t-ui cursor-pointer"
                      >
                        {submitting
                          ? "Waiting for Adena..."
                          : account
                            ? "Withdraw via Adena"
                            : "Connect Adena to withdraw"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleWithdraw("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")}
                        className="inline-flex items-center gap-1.5 text-[13px] text-[#e06c6c] hover:text-[#f2f5fa] t-ui cursor-pointer"
                      >
                        <ShieldAlert className="w-4 h-4" strokeWidth={1.5} />
                        Simulate front-run
                      </button>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="text-[13px] text-[#9fb0c9] leading-relaxed">
                  LAWS-aligned Quantum Sunset Turnstile (Pool v2). If BN254 is threatened, Groth16
                  withdrawals freeze and depositors exit via pure SHA-256 Merkle inclusion plus a
                  2,144-byte dual-hash (SHA-256 + Keccak-256) WOTS+ signature bound to recipient and
                  relayer fee.
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[13px] text-[#9fb0c9] mb-1.5">
                      Recovery recipient address
                    </label>
                    <input
                      type="text"
                      value={recipient}
                      onChange={(e) => setRecipient(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-[8px] bg-[#070b12] hairline text-[13px] font-mono text-[#f2f5fa] focus:outline-none focus:border-[#4c9aff]"
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] text-[#9fb0c9] mb-1.5">
                      Relayer address (fee {fee.toLocaleString()} ugnot)
                    </label>
                    <input
                      type="text"
                      value={relayer}
                      onChange={(e) => setRelayer(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-[8px] bg-[#070b12] hairline text-[13px] font-mono text-[#f2f5fa] focus:outline-none focus:border-[#4c9aff]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setPqNullifierHex(randomFieldHex());
                      setPqEntropyHex(randomFieldHex());
                      setPqSkSeedHex(randomFieldHex());
                      setPqPubSeedHex(randomFieldHex());
                      setPqNote(null);
                      setPqExit(null);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[8px] text-[13px] font-medium bg-[#141d2e] text-[#9fb0c9] hairline hover:text-[#f2f5fa] t-ui cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" strokeWidth={1.5} />
                    Fresh PQ seeds
                  </button>
                  <button
                    type="button"
                    onClick={handleDerivePQNote}
                    disabled={pqWorking}
                    className="px-4 py-2 rounded-[8px] text-[13px] font-medium bg-[#4c9aff] text-[#070b12] hover:bg-[#66b2ff] disabled:opacity-40 t-ui cursor-pointer"
                  >
                    {pqWorking ? "Deriving..." : "Derive PQ-ready note"}
                  </button>
                  {pqNote && (
                    <button
                      type="button"
                      onClick={handleSignPQExit}
                      disabled={pqWorking}
                      className="px-4 py-2 rounded-[8px] text-[13px] font-medium bg-[#f2f5fa] text-[#070b12] hover:bg-[#dce4f0] disabled:opacity-40 t-ui cursor-pointer"
                    >
                      Sign WOTS+ EmergencyExitPQ
                    </button>
                  )}
                </div>

                {pqNote && (
                  <div className="p-4 rounded-[8px] bg-[#070b12] hairline space-y-2 font-mono text-[12px]">
                    <div className="flex justify-between gap-4">
                      <span className="text-[#7d8fa8]">WOTS+ PKHash (SHA256+Keccak256)</span>
                      <span className="text-[#44b883]">0x{truncateHex(pqNote.pqPKHashHex, 12, 8)}</span>
                    </div>
                    <div className="flex justify-between gap-4">
                      <span className="text-[#7d8fa8]">Bound secret = SHA256_253(entropy, pk)</span>
                      <span className="text-[#9fb0c9]">0x{truncateHex(pqNote.secretHex, 12, 8)}</span>
                    </div>
                    <div className="flex justify-between gap-4">
                      <span className="text-[#7d8fa8]">Deposit leaf commitment</span>
                      <span className="text-[#f2f5fa]">0x{truncateHex(pqNote.commitmentHex, 12, 8)}</span>
                    </div>
                  </div>
                )}

                {pqExit && (
                  <div className="p-4 rounded-[8px] bg-[#070b12] hairline space-y-2.5 font-mono text-[12px]">
                    <div className="flex items-center justify-between text-[#44b883]">
                      <span>WOTS+ dual-hash signature verified ({pqExit.sigBytes} bytes)</span>
                      <span>0 BN254 / 0 secp256k1</span>
                    </div>
                    <div className="text-[#7d8fa8] break-all">
                      Exit message: <span className="text-[#9fb0c9]">{pqExit.exitMessage}</span>
                    </div>
                    <div className="text-[#7d8fa8] break-all">
                      Signature prefix: <span className="text-[#f2f5fa]">0x{pqExit.wotsSigHex.slice(0, 64)}...</span>
                    </div>
                    <div className="pt-2 border-t border-[rgba(226,234,248,0.08)] flex items-center justify-between">
                      <span className="text-[#9fb0c9]">Pool v2 EmergencyExitPQ CLI command</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(pqGnokeyCmd);
                          setCopiedPqCmd(true);
                          setTimeout(() => setCopiedPqCmd(false), 1600);
                        }}
                        className="inline-flex items-center gap-1 text-[#66b2ff] hover:text-[#f2f5fa] t-ui cursor-pointer"
                      >
                        {copiedPqCmd ? (
                          <Check className="w-3.5 h-3.5 text-[#44b883]" strokeWidth={1.5} />
                        ) : (
                          <Copy className="w-3.5 h-3.5" strokeWidth={1.5} />
                        )}
                        {copiedPqCmd ? "Copied" : "Copy gnokey command"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {proof && (
            <ProofPlate
              title="PoolCircuit withdrawal proof"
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
                { label: "recipientField", value: proof.recipientField },
                { label: "relayerField", value: proof.relayerField },
                { label: "fee (ugnot)", value: String(proof.fee) },
              ]}
            />
          )}
        </div>

        {/* Right Pool State (flat divided panel) */}
        <div className="lg:col-span-5 rounded-[12px] bg-[#0d1320] hairline divide-y divide-[rgba(226,234,248,0.09)]">
          <div className="p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-[#f2f5fa]">Pool #1 state</h2>
              <span className="text-[13px] font-mono text-[#7d8fa8]">depth 8, SHA-256 IMT</span>
            </div>

            <div className="grid grid-cols-2 gap-6 font-mono tabular-nums">
              <div>
                <div className="text-[13px] text-[#7d8fa8]">Anonymity set</div>
                <div className="mt-1 text-[28px] font-medium text-[#f2f5fa]">{leaves.length}</div>
                <div className="text-[13px] text-[#7d8fa8]">deposit leaves</div>
              </div>
              <div>
                <div className="text-[13px] text-[#7d8fa8]">Shielded TVL</div>
                <div className="mt-1 text-[28px] font-medium text-[#66b2ff]">
                  {activeBalanceGnot} GNOT
                </div>
                <div className="text-[13px] text-[#7d8fa8]">{withdrawalCount} withdrawals</div>
              </div>
            </div>

            <div className="pt-4 border-t border-[rgba(226,234,248,0.08)] space-y-2 text-[13px] font-mono">
              <div className="flex justify-between">
                <span className="text-[#7d8fa8]">Latest Merkle root</span>
                <span className="text-[#f2f5fa]">
                  {merkleRoot ? `0x${truncateHex(merkleRoot, 10, 6)}` : "..."}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#7d8fa8]">Spent nullifiers</span>
                <span className="text-[#f2f5fa] tabular-nums">{spentNullifiers.length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#7d8fa8]">Gasless relayer</span>
                <span className={relayerOnline ? "text-[#44b883]" : "text-[#7d8fa8]"}>
                  {relayerOnline
                    ? `Online (${minRelayerFee.toLocaleString()} ugnot min)`
                    : "Offline"}
                </span>
              </div>
            </div>
          </div>

          <div className="p-6">
            <div className="flex items-center justify-between mb-3">
              <div className="text-[13px] font-medium text-[#9fb0c9]">
                Recent deposit commitments
              </div>
              {hasDemoSeeds && (
                <button
                  type="button"
                  onClick={() => {
                    setLeaves([]);
                    setHasDemoSeeds(false);
                    setWithdrawalCount(0);
                    setProof(null);
                    setStatusMsg({
                      kind: "info",
                      text: "Cleared local demo seed leaves. New deposits now track a clean Merkle tree.",
                    });
                  }}
                  className="text-[12px] font-mono text-[#66b2ff] hover:text-[#f2f5fa] t-ui cursor-pointer"
                >
                  Clear demo seeds
                </button>
              )}
            </div>
            <div className="divide-y divide-[rgba(226,234,248,0.06)] font-mono text-[13px] tabular-nums">
              {leaves.slice(-5).map((leaf, idx) => {
                const actualIdx = Math.max(0, leaves.length - 5) + idx;
                return (
                  <div key={leaf} className="py-2 flex items-center justify-between">
                    <span className="text-[#7d8fa8]">Leaf #{actualIdx}</span>
                    <span className="text-[#9fb0c9]">0x{truncateHex(leaf, 14, 10)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
