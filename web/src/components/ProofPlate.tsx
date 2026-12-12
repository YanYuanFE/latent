import { useState } from "react";
import { Check, Copy, Terminal, CheckCircle2, XCircle } from "lucide-react";
import { truncateHex } from "../lib/crypto";

export interface ProofPlateProps {
  title: string;
  verified: boolean;
  proveMs: number;
  verifyMs: number;
  constraints: number;
  proofHex: string;
  publicInputs: Array<{ label: string; value: string }>;
  pathElements?: string[];
  pathIndices?: number[];
  gnokeyCommand: string;
}

export function ProofPlate({
  title,
  verified,
  proveMs,
  verifyMs,
  constraints,
  proofHex,
  publicInputs,
  pathElements,
  pathIndices,
  gnokeyCommand,
}: ProofPlateProps) {
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [showCli, setShowCli] = useState(false);

  const clean = proofHex.replace(/^0x/, "");
  const byteLen = clean.length / 2;
  const isCommitted = byteLen === 384;

  const segments = [
    { id: "A", desc: "G1 (64B)", hex: clean.slice(0, 128) },
    { id: "B", desc: "G2 EIP-197 (128B)", hex: clean.slice(128, 384) },
    { id: "C", desc: "G1 (64B)", hex: clean.slice(384, 512) },
    ...(isCommitted
      ? [
          { id: "Com", desc: "BSB22 G1 (64B)", hex: clean.slice(512, 640) },
          { id: "PoK", desc: "Pedersen G1 (64B)", hex: clean.slice(640, 768) },
        ]
      : []),
  ];

  const copy = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedField(key);
    setTimeout(() => setCopiedField(null), 1600);
  };

  return (
    <div className="rounded-[12px] bg-[#0d1320] hairline overflow-hidden">
      {/* Header strip */}
      <div className="px-5 py-4 border-b border-[rgba(226,234,248,0.09)] flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-3 min-w-0">
          {verified ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#44b883]" strokeWidth={1.5} />
          ) : (
            <XCircle className="w-4 h-4 shrink-0 text-[#e06c6c]" strokeWidth={1.5} />
          )}
          <div className="min-w-0">
            <div className="text-[15px] font-medium text-[#f2f5fa] truncate">{title}</div>
            <div className="text-[13px] text-[#7d8fa8] font-mono tabular-nums">
              BN254 Groth16, {constraints.toLocaleString()} constraints, {byteLen} bytes
            </div>
          </div>
        </div>
        <div className="flex items-center gap-4 text-[13px] font-mono tabular-nums shrink-0">
          <span className="text-[#9fb0c9]">
            Prove <span className="text-[#f2f5fa]">{proveMs} ms</span>
          </span>
          <span className="text-[#9fb0c9]">
            Verify <span className="text-[#44b883]">{verifyMs.toFixed(2)} ms</span>
          </span>
        </div>
      </div>

      {/* Pairing equation bar */}
      <div className="px-5 py-3 bg-[#0a0f1a] border-b border-[rgba(226,234,248,0.09)] flex items-center justify-between gap-4 flex-wrap">
        <code className="text-[13px] text-[#9fb0c9]">
          e(A, B) * e(vkX, -gamma) * e(C, -delta) * e(alpha, -beta) ={" "}
          <span className={verified ? "text-[#44b883] font-medium" : "text-[#e06c6c] font-medium"}>
            {verified ? "1" : "0"}
          </span>
        </code>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => copy("proof", proofHex)}
            className="inline-flex items-center gap-1.5 text-[13px] text-[#9fb0c9] hover:text-[#f2f5fa] t-ui cursor-pointer"
          >
            {copiedField === "proof" ? (
              <Check className="w-4 h-4 text-[#44b883]" strokeWidth={1.5} />
            ) : (
              <Copy className="w-4 h-4" strokeWidth={1.5} />
            )}
            Copy proof hex
          </button>
          <button
            type="button"
            onClick={() => setShowCli((v) => !v)}
            className="inline-flex items-center gap-1.5 text-[13px] text-[#66b2ff] hover:text-[#f2f5fa] t-ui cursor-pointer"
          >
            <Terminal className="w-4 h-4" strokeWidth={1.5} />
            {showCli ? "Hide gnokey" : "gnokey command"}
          </button>
        </div>
      </div>

      {/* Flat divided sections (no nested card cages) */}
      <div className="divide-y divide-[rgba(226,234,248,0.08)]">
        <div className="p-5">
          <div className="text-[13px] text-[#7d8fa8] mb-3">Wire proof layout</div>
          <div className="divide-y divide-[rgba(226,234,248,0.06)]">
            {segments.map((seg) => (
              <div key={seg.id} className="py-2 flex items-center gap-4 text-[13px] font-mono">
                <span className="w-10 font-medium text-[#66b2ff] shrink-0">{seg.id}</span>
                <span className="w-40 text-[#7d8fa8] shrink-0">{seg.desc}</span>
                <code className="text-[#f2f5fa] truncate flex-1">
                  0x{truncateHex(seg.hex, 20, 14)}
                </code>
              </div>
            ))}
          </div>
        </div>

        <div className="p-5">
          <div className="text-[13px] text-[#7d8fa8] mb-3">Canonical BN254 Fr public inputs</div>
          <div className="divide-y divide-[rgba(226,234,248,0.06)]">
            {publicInputs.map((inp, idx) => (
              <div key={inp.label} className="py-2 flex items-center justify-between gap-4 text-[13px]">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono text-[#7d8fa8] tabular-nums w-6">[{idx}]</span>
                  <span className="text-[#9fb0c9]">{inp.label}</span>
                </div>
                <code className="text-[#f2f5fa] tabular-nums">
                  {inp.value.length > 26 ? `0x${truncateHex(inp.value, 14, 10)}` : inp.value}
                </code>
              </div>
            ))}
          </div>
        </div>

        {pathElements && pathElements.length > 0 && (
          <div className="p-5">
            <div className="text-[13px] text-[#7d8fa8] mb-3">
              Merkle inclusion trace (depth {pathElements.length})
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2 text-[13px] font-mono tabular-nums">
              {pathElements.map((el, i) => (
                <div
                  key={i}
                  className="py-1.5 border-b border-[rgba(226,234,248,0.06)] flex items-center justify-between"
                >
                  <span className="text-[#7d8fa8]">
                    L{i} {pathIndices?.[i] === 1 ? "R" : "L"}
                  </span>
                  <span className="text-[#9fb0c9]">{el.slice(0, 8)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {showCli && (
          <div className="p-5 bg-[#0a0f1a]">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[13px] text-[#9fb0c9]">Broadcast to Onyx testnet via gnokey</span>
              <button
                type="button"
                onClick={() => copy("cli", gnokeyCommand)}
                className="inline-flex items-center gap-1.5 text-[13px] text-[#66b2ff] hover:text-[#f2f5fa] t-ui cursor-pointer"
              >
                {copiedField === "cli" ? (
                  <Check className="w-4 h-4 text-[#44b883]" strokeWidth={1.5} />
                ) : (
                  <Copy className="w-4 h-4" strokeWidth={1.5} />
                )}
                Copy
              </button>
            </div>
            <pre className="text-[13px] font-mono text-[#9fb0c9] overflow-x-auto leading-relaxed">
              {gnokeyCommand}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
