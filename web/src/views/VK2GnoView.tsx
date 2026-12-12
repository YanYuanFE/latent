import { useState } from "react";
import { Check, Copy, Download, FileCode2 } from "lucide-react";
import { requestVK2Gno, type ProverHealth } from "../lib/prover";

const SAMPLE_SNARKJS_VK = JSON.stringify(
  {
    protocol: "groth16",
    curve: "bn128",
    nPublic: 1,
    vk_alpha_1: ["1", "2", "1"],
    vk_beta_2: [
      [
        "10857046999023057135944570762232829481370756359578518086990519993285655852781",
        "11559732032986387107991004021392285783925812861821192530917403151452391805634",
      ],
      [
        "8495653923123431417604973247489272438418190587263600148770280649306958101930",
        "4082367875863433681332203403145435568316851327593401208105741076214120093531",
      ],
      ["1", "0"],
    ],
    vk_gamma_2: [
      [
        "10857046999023057135944570762232829481370756359578518086990519993285655852781",
        "11559732032986387107991004021392285783925812861821192530917403151452391805634",
      ],
      [
        "8495653923123431417604973247489272438418190587263600148770280649306958101930",
        "4082367875863433681332203403145435568316851327593401208105741076214120093531",
      ],
      ["1", "0"],
    ],
    vk_delta_2: [
      [
        "10857046999023057135944570762232829481370756359578518086990519993285655852781",
        "11559732032986387107991004021392285783925812861821192530917403151452391805634",
      ],
      [
        "8495653923123431417604973247489272438418190587263600148770280649306958101930",
        "4082367875863433681332203403145435568316851327593401208105741076214120093531",
      ],
      ["1", "0"],
    ],
    IC: [
      ["1", "2", "1"],
      ["1", "2", "1"],
    ],
  },
  null,
  2
);

export function VK2GnoView({ prover }: { prover: ProverHealth }) {
  const [vkJson, setVkJson] = useState(SAMPLE_SNARKJS_VK);
  const [pkgName, setPkgName] = useState("myapp");
  const [funcName, setFuncName] = useState("VerifyingKey");
  const [output, setOutput] = useState("");
  const [meta, setMeta] = useState<{ icCount: number; nPublic: number } | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleConvert = async () => {
    if (!prover.online) {
      setErrMsg(
        "Start `go run ./cmd/latent serve` in latent/cli to run BN254 G2 negation and curve validation."
      );
      return;
    }
    setBusy(true);
    setErrMsg(null);
    try {
      const res = await requestVK2Gno({ vkJson, pkgName, funcName });
      setOutput(res.gnoSource);
      setMeta({ icCount: res.icCount, nPublic: res.nPublic });
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : "Conversion failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async () => {
    if (!output) return;
    await navigator.clipboard.writeText(output);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleDownload = () => {
    if (!output) return;
    const blob = new Blob([output], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vk_${pkgName}.gno`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      <div className="pb-6 border-b border-[rgba(226,234,248,0.09)]">
        <h1 className="text-[28px] leading-[1.2] font-semibold tracking-[-0.025em] text-[#f2f5fa]">
          Convert Circom and snarkjs verifying keys to Gno
        </h1>
        <p className="mt-1.5 text-[15px] text-[#9fb0c9]">
          Validates BN254 curve membership, negates Beta, Gamma, and Delta on G2, reorders Fp2
          coordinates into EIP-197 bytes, and emits a ready-to-import .gno file.
        </p>
      </div>

      {errMsg && (
        <div className="px-4 py-3 rounded-[8px] text-[13px] bg-[#0d1320] text-[#f2f5fa] border-l-2 border-l-[#e06c6c]">
          {errMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="p-6 rounded-[12px] bg-[#0d1320] hairline space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-semibold text-[#f2f5fa]">
              snarkjs verification_key.json
            </h2>
            <button
              type="button"
              onClick={() => setVkJson(SAMPLE_SNARKJS_VK)}
              className="text-[13px] text-[#9fb0c9] hover:text-[#f2f5fa] t-ui cursor-pointer"
            >
              Load BN254 sample
            </button>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[13px] text-[#9fb0c9] mb-1.5">Gno package name</label>
              <input
                type="text"
                value={pkgName}
                onChange={(e) => setPkgName(e.target.value)}
                className="w-full px-3.5 py-2 rounded-[8px] bg-[#070b12] hairline text-[13px] font-mono text-[#f2f5fa] focus:outline-none focus:border-[#4c9aff]"
              />
            </div>
            <div>
              <label className="block text-[13px] text-[#9fb0c9] mb-1.5">Exported function</label>
              <input
                type="text"
                value={funcName}
                onChange={(e) => setFuncName(e.target.value)}
                className="w-full px-3.5 py-2 rounded-[8px] bg-[#070b12] hairline text-[13px] font-mono text-[#f2f5fa] focus:outline-none focus:border-[#4c9aff]"
              />
            </div>
          </div>

          <textarea
            rows={14}
            value={vkJson}
            onChange={(e) => setVkJson(e.target.value)}
            className="w-full p-4 rounded-[8px] bg-[#070b12] hairline text-[13px] font-mono text-[#9fb0c9] focus:outline-none focus:border-[#4c9aff] leading-relaxed"
          />

          <button
            type="button"
            onClick={handleConvert}
            disabled={busy}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-[8px] text-[13px] font-medium bg-[#f2f5fa] text-[#070b12] hover:bg-[#dce4f0] disabled:opacity-40 t-ui cursor-pointer"
          >
            <FileCode2 className="w-4 h-4" strokeWidth={1.5} />
            {busy ? "Validating BN254 points..." : "Generate Gno verifying key"}
          </button>
        </div>

        <div className="p-6 rounded-[12px] bg-[#0d1320] hairline flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-[15px] font-semibold text-[#f2f5fa]">
                Generated vk_{pkgName}.gno
              </h2>
              {meta && (
                <div className="text-[13px] font-mono text-[#44b883] tabular-nums">
                  {meta.nPublic} public inputs, {meta.icCount} IC points, EIP-197 G2 negated
                </div>
              )}
            </div>
            {output && (
              <div className="flex items-center gap-4 text-[13px]">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 text-[#9fb0c9] hover:text-[#f2f5fa] t-ui cursor-pointer"
                >
                  {copied ? (
                    <Check className="w-4 h-4 text-[#44b883]" strokeWidth={1.5} />
                  ) : (
                    <Copy className="w-4 h-4" strokeWidth={1.5} />
                  )}
                  Copy
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="inline-flex items-center gap-1.5 text-[#66b2ff] hover:text-[#f2f5fa] t-ui cursor-pointer"
                >
                  <Download className="w-4 h-4" strokeWidth={1.5} />
                  Download
                </button>
              </div>
            )}
          </div>

          <pre className="flex-1 min-h-[380px] p-4 rounded-[8px] bg-[#070b12] hairline text-[13px] font-mono text-[#9fb0c9] overflow-auto leading-relaxed">
            {output || '// Click "Generate Gno verifying key" to emit importable Gno source.'}
          </pre>
        </div>
      </div>
    </div>
  );
}
