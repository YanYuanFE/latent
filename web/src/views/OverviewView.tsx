import { ArrowUpRight } from "lucide-react";
import type { ProverHealth } from "../lib/prover";

interface OverviewViewProps {
  prover: ProverHealth;
  onNavigate: (tab: "signal" | "pool" | "vk2gno") => void;
}

const NS = "g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg";

const GAS_BENCHMARKS = [
  {
    name: "IMT SHA-256 insert (depth 20)",
    gasM: 4.67,
    pctOfBlock: 0.16,
    note: "Native crypto/sha256, 1,048,576 leaf capacity",
    highlight: false,
  },
  {
    name: "Groth16 pairing verify (BN254)",
    gasM: 17.9,
    pctOfBlock: 0.6,
    note: "Native crypto/bn254 EIP-196 and EIP-197, 0.00s in GnoVM",
    highlight: true,
  },
  {
    name: "Latent Pool shielded withdraw (onyx-1)",
    gasM: 19.81,
    pctOfBlock: 0.66,
    note: "825,984 constraints, block 1,494,087, +173 B storage",
    highlight: false,
  },
  {
    name: "Latent Signal anonymous vote (onyx-1)",
    gasM: 18.54,
    pctOfBlock: 0.62,
    note: "825,978 constraints, block 1,494,083, +188 B storage",
    highlight: false,
  },
  {
    name: "Pure-Gno Poseidon(2) single hash",
    gasM: 414.53,
    pctOfBlock: 13.82,
    note: "Interpreted [4]uint64 Montgomery, circomlib exact",
    highlight: false,
  },
];

const PACKAGES = [
  {
    path: `gno.land/p/${NS}/latent/field`,
    role: "BN254 Fr Montgomery arithmetic ([4]uint64)",
    block: "1494040",
  },
  {
    path: `gno.land/p/${NS}/latent/poseidon`,
    role: "Circomlib-exact Poseidon(2) hash (t=3, RF=8, RP=57)",
    block: "1494042",
  },
  {
    path: `gno.land/p/${NS}/latent/imt`,
    role: "O(depth) incremental Merkle tree (SHA-256 and Poseidon)",
    block: "1494044",
  },
  {
    path: `gno.land/p/${NS}/latent/groth16`,
    role: "Universal BN254 Groth16 verifier (snarkjs and gnark BSB22)",
    block: "1494046",
  },
  {
    path: `gno.land/p/${NS}/latent/wots`,
    role: "LAWS-aligned post-quantum dual-hash WOTS+ (SHA-256 and Keccak-256)",
    block: "1830621",
  },
  {
    path: `gno.land/r/${NS}/latent/signal`,
    role: "Anonymous identity groups and private polls",
    block: "1494047",
  },
  {
    path: `gno.land/r/${NS}/latent/pool`,
    role: "Fixed-denomination shielded ugnot pool with relayer fee binding",
    block: "1494049",
  },
  {
    path: `gno.land/r/${NS}/latent/pool/v2`,
    role: "Shielded pool v2 with LAWS Quantum Sunset Turnstile and WOTS+ exit",
    block: "1830674",
  },
];

export function OverviewView({ prover, onNavigate }: OverviewViewProps) {
  return (
    <div className="space-y-10">
      {/* Direct workspace heading (no marketing banner, no eyebrow) */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[rgba(226,234,248,0.09)]">
        <div>
          <h1 className="text-[28px] leading-[1.2] font-semibold tracking-[-0.025em] text-[#f2f5fa]">
            Workbench overview
          </h1>
          <p className="mt-1.5 text-[15px] text-[#9fb0c9]">
            Live Onyx benchmarks, prover diagnostics, and deployed package status.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate("signal")}
          className="px-4 py-2 rounded-[8px] text-[14px] font-medium bg-[#f2f5fa] text-[#070b12] hover:bg-[#dce4f0] t-ui cursor-pointer self-start sm:self-auto"
        >
          Open anonymous voting
        </button>
      </div>

      {/* Flat divided metrics bar (no nested card cages) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[rgba(226,234,248,0.09)] rounded-[12px] bg-[#0d1320] hairline">
        <div className="p-5">
          <div className="text-[13px] text-[#7d8fa8]">Onyx block gas cap</div>
          <div className="mt-1.5 text-[28px] font-medium font-mono tabular-nums text-[#f2f5fa]">
            3,000M
          </div>
          <div className="mt-1 text-[13px] text-[#7d8fa8]">onyx-1 consensus</div>
        </div>
        <div className="p-5">
          <div className="text-[13px] text-[#7d8fa8]">Groth16 pairing verify</div>
          <div className="mt-1.5 text-[28px] font-medium font-mono tabular-nums text-[#66b2ff]">
            17.90M
          </div>
          <div className="mt-1 text-[13px] text-[#7d8fa8]">0.60% of block cap</div>
        </div>
        <div className="p-5">
          <div className="text-[13px] text-[#7d8fa8]">IMT depth-20 insert</div>
          <div className="mt-1.5 text-[28px] font-medium font-mono tabular-nums text-[#f2f5fa]">
            4.67M
          </div>
          <div className="mt-1 text-[13px] text-[#7d8fa8]">642x under MaxGas</div>
        </div>
        <div className="p-5">
          <div className="text-[13px] text-[#7d8fa8]">Local gnark prover</div>
          <div className="mt-1.5 text-[28px] font-medium font-mono tabular-nums text-[#f2f5fa]">
            {prover.online
              ? prover.signalReady && prover.poolReady
                ? "Ready"
                : "Warming"
              : "Offline"}
          </div>
          <div className="mt-1 text-[13px] text-[#7d8fa8]">
            {prover.online ? `${prover.curve}, depth ${prover.depth}` : "Run latent serve"}
          </div>
        </div>
      </div>

      {/* Main asymmetric grid: Gas comparison chart + Direct module links */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 p-6 rounded-[12px] bg-[#0d1320] hairline">
          <div className="flex items-baseline justify-between gap-4 mb-6">
            <div>
              <h2 className="text-[15px] font-semibold text-[#f2f5fa]">
                Measured GnoVM gas against Onyx block limit
              </h2>
              <p className="text-[13px] text-[#7d8fa8] mt-0.5">
                Measured on gno v1.8.0-rc.1 and live onyx-1 blocks (log-scaled widths)
              </p>
            </div>
            <span className="text-[13px] font-mono text-[#7d8fa8] tabular-nums">MaxGas 3,000M</span>
          </div>

          <div className="space-y-5">
            {GAS_BENCHMARKS.map((row) => {
              const widthPct = Math.max(
                4,
                Math.min(100, (Math.log10(row.gasM) / Math.log10(3000)) * 100)
              );
              return (
                <div key={row.name} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-4 text-[13px]">
                    <span className={row.highlight ? "text-[#f2f5fa] font-medium" : "text-[#9fb0c9]"}>
                      {row.name}
                    </span>
                    <span className="font-mono tabular-nums text-[#f2f5fa]">
                      {row.gasM.toFixed(2)}M{" "}
                      <span className="text-[#7d8fa8]">({row.pctOfBlock.toFixed(2)}%)</span>
                    </span>
                  </div>
                  <div className="h-2 rounded-[4px] bg-[#141d2e] overflow-hidden">
                    <div
                      className={`h-full rounded-[4px] ${
                        row.highlight ? "bg-[#4c9aff]" : "bg-[#3b4e6d]"
                      }`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                  <div className="text-[13px] text-[#7d8fa8]">{row.note}</div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-4 rounded-[12px] bg-[#0d1320] hairline divide-y divide-[rgba(226,234,248,0.09)]">
          {[
            {
              id: "signal" as const,
              title: "Latent Signal",
              desc: "Register blinded commitments and cast Groth16 anonymous votes.",
            },
            {
              id: "pool" as const,
              title: "Latent Pool",
              desc: "Deposit 1 GNOT notes and prove shielded relayer withdrawals.",
            },
            {
              id: "vk2gno" as const,
              title: "VK2Gno Studio",
              desc: "Convert Circom and snarkjs verification keys into Gno code.",
            },
          ].map((mod) => (
            <button
              key={mod.id}
              type="button"
              onClick={() => onNavigate(mod.id)}
              className="w-full text-left p-5 hover:bg-[#141d2e]/70 t-ui cursor-pointer group"
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[15px] font-medium text-[#f2f5fa]">{mod.title}</span>
                <ArrowUpRight
                  className="w-4 h-4 text-[#7d8fa8] group-hover:text-[#66b2ff] t-ui"
                  strokeWidth={1.5}
                />
              </div>
              <p className="text-[13px] leading-[1.55] text-[#9fb0c9]">{mod.desc}</p>
            </button>
          ))}
        </div>
      </div>

      {/* Package registry table */}
      <div className="rounded-[12px] bg-[#0d1320] hairline overflow-hidden">
        <div className="px-5 py-4 border-b border-[rgba(226,234,248,0.09)] flex items-center justify-between">
          <h2 className="text-[15px] font-semibold text-[#f2f5fa]">Deployed packages on onyx-1</h2>
          <span className="text-[13px] font-mono text-[#7d8fa8]">8 packages</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[rgba(226,234,248,0.09)] text-[13px] text-[#7d8fa8]">
                <th className="py-2.5 px-5 font-medium whitespace-nowrap">Package path</th>
                <th className="py-2.5 px-4 font-medium whitespace-nowrap">Responsibility</th>
                <th className="py-2.5 px-5 font-medium text-right whitespace-nowrap">Block</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgba(226,234,248,0.06)] text-[13px]">
              {PACKAGES.map((pkg) => (
                <tr key={pkg.path} className="hover:bg-[#141d2e]/50 t-ui">
                  <td className="py-3 px-5 font-mono text-[#f2f5fa] whitespace-nowrap">
                    {pkg.path}
                  </td>
                  <td className="py-3 px-4 text-[#9fb0c9]">{pkg.role}</td>
                  <td className="py-3 px-5 text-right font-mono tabular-nums text-[#44b883] whitespace-nowrap">
                    #{pkg.block}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
