import { useEffect, useState } from "react";
import { ArrowRight, ArrowUpRight, CheckCircle2 } from "lucide-react";
import { DEPLOYER_NS } from "../data/docsContent";
import { CodeBlock } from "../components/CodeBlock";
import { LatentMark } from "../components/LatentMark";

interface LandingPageProps {
  onOpenStudio: (tab?: "overview" | "signal" | "pool" | "vk2gno") => void;
  onOpenDocs: (docId?: string) => void;
}

const ONYX_SIGNAL_URL = `https://onyx.testnets.gno.land/r/${DEPLOYER_NS}/latent/signal`;
const ONYX_POOL_URL = `https://onyx.testnets.gno.land/r/${DEPLOYER_NS}/latent/pool`;

const HERO_PROOFS = {
  vote: {
    label: "Anonymous vote",
    realm: `gno.land/r/${DEPLOYER_NS.slice(0, 10)}...${DEPLOYER_NS.slice(-4)}/latent/signal.Vote`,
    block: "1,494,083",
    constraints: "825,978 R1CS constraints",
    gas: "18,538,750 gas (0.62% of block cap)",
    storage: "+188 bytes",
    root: "0x0580364e621154959c9721717bcff6eb3571fbcaafe4f723f3d9af065d5ed2ac",
    nullifier: "0x0b40d338cf1f624e7240714c1aa8b373af5e650ef9e297fa0b967aedac80b60a",
    tx: "oIVuUFgm55HyJilu8iPUtG0rVBVGIJT6b42u5bSt2Ck=",
    url: ONYX_SIGNAL_URL,
  },
  withdraw: {
    label: "Shielded withdrawal",
    realm: `gno.land/r/${DEPLOYER_NS.slice(0, 10)}...${DEPLOYER_NS.slice(-4)}/latent/pool.Withdraw`,
    block: "1,494,087",
    constraints: "825,984 R1CS constraints",
    gas: "19,807,185 gas (0.66% of block cap)",
    storage: "+173 bytes",
    root: "0x09210347ab1910e338e14457ffa9ad2047349b8849875305e8305fbc9d66d6b2",
    nullifier: "0x0a7ac0359068cbc1024e5f5ad2a2d4ba3ab523bbc18c766e87a312417e5c8069",
    tx: "dRu6IZt2WL120A+tyxDY2/Vx2XqO75DJYe0+okxib74=",
    url: ONYX_POOL_URL,
  },
} as const;

const PRIMITIVES = [
  {
    pkg: "p/.../latent/groth16",
    headline: "Verify Circom and gnark proofs natively",
    detail:
      "Runs BN254 pairing checks through crypto/bn254 with strict scalar < R protection against nullifier malleability.",
    metric: "17.90M gas",
    doc: "groth16",
  },
  {
    pkg: "p/.../latent/field",
    headline: "Constant-size BN254 scalar arithmetic",
    detail:
      "Implements 4-limb CIOS Montgomery math in pure Gno using math/bits with zero math/big dependency.",
    metric: "7.07M gas",
    doc: "field-poseidon",
  },
  {
    pkg: "p/.../latent/poseidon",
    headline: "Circomlib-exact Poseidon hashing",
    detail:
      "Pre-encoded Montgomery round constants produce bit-for-bit identical digests to circomlib and iden3 circuits.",
    metric: "t=3, RF=8, RP=57",
    doc: "field-poseidon",
  },
  {
    pkg: "p/.../latent/imt",
    headline: "Compact incremental Merkle trees",
    detail:
      "Persists only O(depth) filled subtrees plus 30 rolling roots, keeping storage deposits minimal for over one million leaves.",
    metric: "4.67M gas (depth 20)",
    doc: "imt",
  },
  {
    pkg: "p/.../latent/wots",
    headline: "LAWS-aligned post-quantum WOTS+ recovery",
    detail:
      "Dual-hash SHA-256 and Keccak-256 one-time signatures power Pool v2 Quantum Sunset emergency exits with zero elliptic-curve assumptions.",
    metric: "2,144 B sig, 0 curves",
    doc: "pool",
  },
  {
    pkg: "cli/cmd/latent",
    headline: "Export verifying keys in one command",
    detail:
      "Converts snarkjs verification_key.json and binary gnark keys into EIP-197 pre-negated .gno files ready to import.",
    metric: "vk2gno + serve",
    doc: "cli",
  },
];

const QUICKSTART_IMPORT = `import (
    "gno.land/p/${DEPLOYER_NS}/latent/groth16"
    "gno.land/p/${DEPLOYER_NS}/latent/imt"
)

func VerifyAnonymousAction(proofBytes []byte, root, nullifier [32]byte) bool {
    proof, ok := groth16.ParseProof(proofBytes)
    if !ok || !groupTree.IsKnownRoot(root) || spent[nullifier] {
        return false
    }
    return groth16.Verify(VerifyingKey(), proof, [][32]byte{root, nullifier})
}`;

export function LandingPage({ onOpenStudio, onOpenDocs }: LandingPageProps) {
  const [scrolled, setScrolled] = useState(false);
  const [selectedProof, setSelectedProof] = useState<"vote" | "withdraw">("vote");

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const activeProof = HERO_PROOFS[selectedProof];

  return (
    <div className="min-h-screen bg-[#070b12] text-[#f2f5fa]">
      {/* Fixed single-line header: borderless at y=0, clean surface separation on scroll */}
      <header
        className={`fixed top-0 inset-x-0 z-40 t-ui ${
          scrolled
            ? "bg-[#070b12]/90 backdrop-blur-md border-b border-[rgba(226,234,248,0.1)]"
            : "bg-transparent border-b border-transparent"
        }`}
      >
        <div className="max-w-[1320px] mx-auto h-16 px-6 md:px-10 flex items-center justify-between gap-6">
          <div className="flex items-center gap-10 min-w-0">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className="flex items-center gap-2.5 shrink-0"
            >
              <LatentMark className="w-6 h-6 shrink-0" />
              <span className="text-[19px] font-semibold tracking-[-0.02em] text-[#f2f5fa] whitespace-nowrap">
                Latent
              </span>
            </a>

            <nav className="hidden md:flex items-center gap-7 text-[14px] text-[#9fb0c9] whitespace-nowrap">
              <button
                type="button"
                onClick={() => onOpenDocs("introduction")}
                className="hover:text-[#f2f5fa] t-ui cursor-pointer"
              >
                Documentation
              </button>
              <button
                type="button"
                onClick={() => onOpenDocs("groth16")}
                className="hover:text-[#f2f5fa] t-ui cursor-pointer"
              >
                Packages
              </button>
              <button
                type="button"
                onClick={() => onOpenDocs("onyx-deployment")}
                className="hover:text-[#f2f5fa] t-ui cursor-pointer"
              >
                Benchmarks
              </button>
              <a
                href={ONYX_SIGNAL_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 hover:text-[#f2f5fa] t-ui"
              >
                Onyx realms
                <ArrowUpRight className="w-3.5 h-3.5 text-[#7d8fa8]" strokeWidth={1.5} />
              </a>
            </nav>
          </div>

          <div className="flex items-center gap-5 shrink-0 whitespace-nowrap">
            <button
              type="button"
              onClick={() => onOpenDocs("introduction")}
              className="md:hidden text-[14px] text-[#9fb0c9] hover:text-[#f2f5fa] t-ui cursor-pointer"
            >
              Docs
            </button>
            <button
              type="button"
              onClick={() => onOpenStudio("overview")}
              className="px-4 py-2 rounded-[8px] text-[14px] font-medium bg-[#f2f5fa] text-[#070b12] hover:bg-[#dce4f0] t-ui cursor-pointer"
            >
              Open Studio
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* Full-bleed hero bleeding to y=0 with monumental centered display type + wide live proof stage */}
        <section className="relative min-h-[100dvh] flex flex-col justify-between pt-28 md:pt-36 pb-12 overflow-hidden border-b border-[rgba(226,234,248,0.09)]">
          {/* Art-directed optical prism photography */}
          <div className="absolute inset-0 pointer-events-none select-none">
            <img
              src="/hero-latent.jpg"
              alt=""
              className="w-full h-full object-cover object-bottom opacity-90"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  "linear-gradient(180deg, rgba(7,11,18,0.62) 0%, rgba(7,11,18,0.22) 48%, rgba(7,11,18,0.92) 100%)",
              }}
            />
          </div>

          <div className="relative z-10 max-w-[1320px] w-full mx-auto px-6 md:px-10 flex flex-col items-center text-center hero-reveal">
            <h1 className="max-w-[16ch] text-[clamp(3rem,6.6vw,5.75rem)] leading-[0.96] font-semibold tracking-[-0.04em] text-[#f2f5fa]">
              Zero-knowledge privacy for Gno.land
            </h1>
            <p className="mt-6 max-w-[54ch] text-[15px] leading-[1.6] text-[#c3d0e4]">
              Verify BN254 Groth16 proofs natively inside GnoVM for anonymous voting and shielded
              ugnot transfers without off-chain trust.
            </p>
            <div className="mt-8">
              <button
                type="button"
                onClick={() => onOpenStudio("signal")}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-[8px] text-[15px] font-medium bg-[#f2f5fa] text-[#070b12] hover:bg-[#dce4f0] t-ui cursor-pointer"
              >
                Open Latent Studio
                <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>
          </div>

          {/* Wide interactive live Onyx proof stage rising from the lower edge */}
          <div className="relative z-10 max-w-[1120px] w-full mx-auto px-6 md:px-10 mt-14 hero-reveal-delay">
            <div className="rounded-[14px] bg-[#0d1320]/95 backdrop-blur-md hairline-strong overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[rgba(226,234,248,0.09)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-[14px]">
                  <CheckCircle2 className="w-4 h-4 text-[#44b883] shrink-0" strokeWidth={1.75} />
                  <span className="font-medium text-[#f2f5fa]">
                    Verified live on Onyx testnet, block {activeProof.block}
                  </span>
                </div>

                {/* Connected segmented toggle (non-button wall control) */}
                <div
                  role="tablist"
                  aria-label="Select live Onyx proof"
                  className="inline-flex p-0.5 rounded-[8px] bg-[#070b12] hairline self-start sm:self-auto"
                >
                  {(["vote", "withdraw"] as const).map((key) => {
                    const active = selectedProof === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setSelectedProof(key)}
                        className={`px-3.5 py-1.5 rounded-[6px] text-[13px] font-medium t-ui cursor-pointer whitespace-nowrap ${
                          active
                            ? "bg-[#1b273d] text-[#f2f5fa]"
                            : "text-[#9fb0c9] hover:text-[#f2f5fa]"
                        }`}
                      >
                        {HERO_PROOFS[key].label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-[rgba(226,234,248,0.09)] text-[13px] font-mono">
                <div className="md:col-span-7 p-5 space-y-2.5">
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-[#7d8fa8]">Realm entrypoint</span>
                    <span className="text-[#f2f5fa] truncate">{activeProof.realm}</span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-[#7d8fa8]">Merkle root</span>
                    <span className="text-[#9fb0c9] truncate">
                      {activeProof.root.slice(0, 20)}...{activeProof.root.slice(-10)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-[#7d8fa8]">Nullifier</span>
                    <span className="text-[#9fb0c9] truncate">
                      {activeProof.nullifier.slice(0, 20)}...{activeProof.nullifier.slice(-10)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-[#7d8fa8]">Pairing check</span>
                    <span className="text-[#44b883]">e(A,B)*e(vkX,-g)*e(C,-d)*e(a,-b) = 1</span>
                  </div>
                </div>

                <div className="md:col-span-5 p-5 flex flex-col justify-between gap-4 bg-[#0a0f1a]/80">
                  <div className="space-y-2 tabular-nums">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[#7d8fa8]">Circuit size</span>
                      <span className="text-[#f2f5fa]">{activeProof.constraints}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[#7d8fa8]">Execution cost</span>
                      <span className="text-[#66b2ff]">{activeProof.gas}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[#7d8fa8]">Storage delta</span>
                      <span className="text-[#f2f5fa]">{activeProof.storage}</span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[rgba(226,234,248,0.08)] flex items-center justify-between gap-3">
                    <span className="text-[#7d8fa8] truncate">TX {activeProof.tx.slice(0, 14)}...</span>
                    <a
                      href={activeProof.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[#f2f5fa] hover:text-[#66b2ff] t-ui shrink-0"
                    >
                      Inspect on gnoweb
                      <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.5} />
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Band 1: Full-width architectural ledger of composable Gno packages */}
        <section className="border-b border-[rgba(226,234,248,0.09)]">
          <div className="max-w-[1320px] mx-auto px-6 md:px-10 py-20 md:py-24">
            <div className="max-w-[60ch] mb-12">
              <h2 className="text-[28px] leading-[1.2] font-medium tracking-[-0.025em] text-[#f2f5fa]">
                Composable zero-knowledge primitives in pure Gno
              </h2>
              <p className="mt-3 text-[15px] leading-[1.65] text-[#9fb0c9]">
                Every cryptographic building block deploys as an immutable /p/ package so any realm
                can import Groth16 verification, BN254 field arithmetic, and incremental Merkle trees
                directly.
              </p>
            </div>

            <div className="border-t border-[rgba(226,234,248,0.1)] divide-y divide-[rgba(226,234,248,0.09)]">
              {PRIMITIVES.map((item) => (
                <button
                  key={item.pkg}
                  type="button"
                  onClick={() => onOpenDocs(item.doc)}
                  className="w-full py-6 px-3 -mx-3 rounded-[8px] hover:bg-[#0d1320] text-left grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-6 items-baseline t-ui cursor-pointer group"
                >
                  <div className="md:col-span-3 font-mono text-[13px] text-[#66b2ff]">
                    {item.pkg}
                  </div>
                  <div className="md:col-span-6 space-y-1">
                    <div className="text-[15px] font-medium text-[#f2f5fa]">{item.headline}</div>
                    <p className="text-[15px] leading-[1.6] text-[#9fb0c9]">{item.detail}</p>
                  </div>
                  <div className="md:col-span-3 flex items-center justify-between md:justify-end gap-4 font-mono text-[13px] tabular-nums">
                    <span className="text-[#7d8fa8]">{item.metric}</span>
                    <ArrowRight
                      className="w-4 h-4 text-[#7d8fa8] group-hover:text-[#f2f5fa] group-hover:translate-x-0.5 t-ui shrink-0"
                      strokeWidth={1.5}
                    />
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Band 2: Two reference privacy protocols separated cleanly by whitespace & 1px divider */}
        <section className="border-b border-[rgba(226,234,248,0.09)] bg-[#0a0f1a]">
          <div className="max-w-[1320px] mx-auto px-6 md:px-10 py-20 md:py-24">
            <h2 className="text-[28px] leading-[1.2] font-medium tracking-[-0.025em] text-[#f2f5fa] max-w-[32ch] mb-14">
              Two reference realms running live on Onyx testnet
            </h2>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-0 lg:divide-x divide-[rgba(226,234,248,0.1)]">
              {/* Latent Signal */}
              <div className="lg:pr-12 flex flex-col justify-between gap-8">
                <div className="space-y-4">
                  <div className="font-mono text-[13px] text-[#66b2ff]">Latent Signal</div>
                  <h3 className="text-[28px] leading-[1.2] font-medium tracking-[-0.02em] text-[#f2f5fa]">
                    Vote privately without revealing identity
                  </h3>
                  <p className="text-[15px] leading-[1.65] text-[#9fb0c9] max-w-[56ch]">
                    Members register a blinded identity commitment once into a group Merkle tree,
                    then submit BN254 Groth16 proofs to vote in GovDAO polls or broadcast anonymous
                    signals. Per-poll nullifiers prevent double voting while leaving voter addresses
                    unlinked.
                  </p>
                  <div className="pt-4 border-t border-[rgba(226,234,248,0.08)] grid grid-cols-2 gap-6 font-mono text-[13px] tabular-nums">
                    <div>
                      <div className="text-[#7d8fa8]">Measured vote cost</div>
                      <div className="text-[#f2f5fa] mt-1">18,538,750 gas</div>
                    </div>
                    <div>
                      <div className="text-[#7d8fa8]">On-chain state delta</div>
                      <div className="text-[#f2f5fa] mt-1">+188 bytes per vote</div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-6">
                  <button
                    type="button"
                    onClick={() => onOpenStudio("signal")}
                    className="px-5 py-2.5 rounded-[8px] text-[14px] font-medium bg-[#f2f5fa] text-[#070b12] hover:bg-[#dce4f0] t-ui cursor-pointer"
                  >
                    Try anonymous voting
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenDocs("signal-realm")}
                    className="text-[14px] text-[#9fb0c9] hover:text-[#f2f5fa] t-ui cursor-pointer"
                  >
                    Read Signal docs
                  </button>
                </div>
              </div>

              {/* Latent Pool */}
              <div className="lg:pl-12 pt-10 lg:pt-0 border-t lg:border-t-0 border-[rgba(226,234,248,0.1)] flex flex-col justify-between gap-8">
                <div className="space-y-4">
                  <div className="font-mono text-[13px] text-[#66b2ff]">Latent Pool</div>
                  <h3 className="text-[28px] leading-[1.2] font-medium tracking-[-0.02em] text-[#f2f5fa]">
                    Transfer ugnot without leaking fund origin
                  </h3>
                  <p className="text-[15px] leading-[1.65] text-[#9fb0c9] max-w-[56ch]">
                    Depositors lock fixed 1 GNOT notes into an incremental Merkle tree. Withdrawals
                    verify membership via Groth16 while cryptographically binding recipient,
                    relayer, and fee so a fresh wallet receives funds without prior gas.
                  </p>
                  <div className="pt-4 border-t border-[rgba(226,234,248,0.08)] grid grid-cols-2 gap-6 font-mono text-[13px] tabular-nums">
                    <div>
                      <div className="text-[#7d8fa8]">Measured withdraw cost</div>
                      <div className="text-[#f2f5fa] mt-1">19,807,185 gas</div>
                    </div>
                    <div>
                      <div className="text-[#7d8fa8]">On-chain state delta</div>
                      <div className="text-[#f2f5fa] mt-1">+173 bytes per spend</div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-6">
                  <button
                    type="button"
                    onClick={() => onOpenStudio("pool")}
                    className="px-5 py-2.5 rounded-[8px] text-[14px] font-medium bg-[#f2f5fa] text-[#070b12] hover:bg-[#dce4f0] t-ui cursor-pointer"
                  >
                    Try shielded pool
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenDocs("pool-realm")}
                    className="text-[14px] text-[#9fb0c9] hover:text-[#f2f5fa] t-ui cursor-pointer"
                  >
                    Read Pool docs
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Band 3: Developer integration snippet + Docs CTA */}
        <section className="border-b border-[rgba(226,234,248,0.09)]">
          <div className="max-w-[1320px] mx-auto px-6 md:px-10 py-20 md:py-24 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-5 space-y-5">
              <h2 className="text-[28px] leading-[1.2] font-medium tracking-[-0.025em] text-[#f2f5fa]">
                Add Groth16 verification to any realm in ten lines
              </h2>
              <p className="text-[15px] leading-[1.65] text-[#9fb0c9]">
                Export your Circom or Consensys gnark verifying key with latent vk2gno, import
                groth16 and imt, and verify zero-knowledge proofs with sub-1% Onyx block gas
                overhead.
              </p>
              <div className="pt-2 flex items-center gap-6">
                <button
                  type="button"
                  onClick={() => onOpenDocs("quickstart")}
                  className="px-5 py-2.5 rounded-[8px] text-[14px] font-medium bg-[#4c9aff] text-[#070b12] hover:bg-[#66b2ff] t-ui cursor-pointer"
                >
                  Start building
                </button>
                <button
                  type="button"
                  onClick={() => onOpenStudio("vk2gno")}
                  className="text-[14px] text-[#9fb0c9] hover:text-[#f2f5fa] t-ui cursor-pointer"
                >
                  Open VK2Gno converter
                </button>
              </div>
            </div>

            <div className="lg:col-span-7">
              <CodeBlock code={QUICKSTART_IMPORT} label="my_private_realm.gno" lang="gno" />
            </div>
          </div>
        </section>
      </main>

      {/* Minimal footer */}
      <footer className="max-w-[1320px] mx-auto px-6 md:px-10 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-[13px] text-[#7d8fa8]">
        <div className="font-mono">
          <span className="text-[#f2f5fa] font-medium">Latent</span>, zero-knowledge privacy
          infrastructure for Gno.land
        </div>
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => onOpenDocs("introduction")}
            className="hover:text-[#f2f5fa] t-ui cursor-pointer"
          >
            Documentation
          </button>
          <button
            type="button"
            onClick={() => onOpenStudio("overview")}
            className="hover:text-[#f2f5fa] t-ui cursor-pointer"
          >
            Studio
          </button>
          <a
            href={ONYX_SIGNAL_URL}
            target="_blank"
            rel="noreferrer"
            className="hover:text-[#f2f5fa] t-ui"
          >
            Onyx Signal
          </a>
          <a
            href={ONYX_POOL_URL}
            target="_blank"
            rel="noreferrer"
            className="hover:text-[#f2f5fa] t-ui"
          >
            Onyx Pool
          </a>
        </div>
      </footer>
    </div>
  );
}
