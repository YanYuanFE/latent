# Latent — 2-Minute Demo Video Script (EN / ZH Bilingual)

- **Target Duration**: `2:00 – 2:15` (EN ~310 words)
- **Live App**: https://latent-coral.vercel.app/
- **Onyx Pool**: https://onyx.testnets.gno.land/r/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/pool
- **Onyx Signal**: https://onyx.testnets.gno.land/r/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/signal
- **GitHub Repo**: https://github.com/YanYuanFE/latent

---

## Segment 1｜0:00 – 0:20｜Opening & Positioning (Landing Page)

**On-Screen Action**: Open `https://latent-coral.vercel.app/`, hold on the hero for 3 seconds, scroll slowly and toggle `Anonymous vote` / `Shielded withdrawal`.

**English**
> Hi everyone. This is **Latent** — zero-trust zero-knowledge privacy infrastructure built natively for Gno.land.
> Instead of trusting off-chain root publishers, Latent brings three things together in pure Gno: the first non-custodial shielded `ugnot` pool, a universal BN254 Groth16 verifier for both Go `gnark` and Circom `snarkjs`, and a LAWS-aligned post-quantum emergency exit.

**中文**
> 大家好，这是 **Latent** —— 专为 Gno.land 原生打造的零信任零知识隐私基础设施。
> 我们不依赖任何中心化的链下喂根管理员，而是用纯 Gno 一次性打通三件事：Gno.land 首个非托管屏蔽资金池、同时兼容 Go `gnark` 和 Circom `snarkjs` 的通用 BN254 Groth16 验证器，以及对齐 Gno `LAWS.md` 的抗量子紧急逃生舱。

---

## Segment 2｜0:20 – 0:45｜Live Onyx On-Chain Proof (`gnoweb`)

**On-Screen Action**: Open the live `gnoweb` pages for `latent/pool` and `latent/signal`, hovering over the live `Render()` state tables and metrics.

**English**
> Everything is already live on Gno.land Onyx testnet across six deployed packages and realms.
> Our on-chain Incremental Merkle Tree uses native SHA-256 so every deposit updates the root atomically — just **4.67 million gas** at depth twenty, or **0.16 percent** of the block cap, with zero admin trust.
> And verifying a real 825-thousand-constraint Groth16 withdrawal proof on Onyx takes only **19.8 million gas** — **0.66 percent** of a block — already verified live at block 1,494,087 with a real split payout of 990 thousand `ugnot` to the recipient and 10 thousand `ugnot` to the relayer.

**中文**
> 我们的 6 个纯 Gno 包和 Realm 已经全部部署并运行在 Onyx 测试网上。
> 链上增量 Merkle 树默认采用原生 SHA-256，每次存款直接在链上原子更新树根——深度 20 插入仅需 **467 万 gas**，只占区块上限的 **0.16%**，完全不需要信任任何管理员。
> 在 Onyx 上验证一笔真实的 82.5 万约束 Groth16 提款证明仅需 **1,980 万 gas**（占区块上限 **0.66%**），已在区块 `1494087` 完成实盘验证：向收款人转出 `990,000 ugnot`，向中继者支付 `10,000 ugnot`。

---

## Segment 3｜0:45 – 1:30｜Shielded Pool, Front-Run Defense & 0-Gas Relayer (Studio)

**On-Screen Action**: Open `/studio` → **Pool** → show Deposit note & commitment (2s) → switch to **Withdraw** → enter fresh recipient & fee → click **Generate withdrawal proof** → expand `ProofPlate` → click **Simulate front-run** (show rejection banner) → hover over **Relay withdrawal (0-gas)**.

**English**
> Let's see Latent Pool in action inside our live Studio.
> On Deposit, the browser derives a secret withdrawal note and a SHA-256 leaf commitment. Transactions are strictly gated by Adena wallet signatures.
> Switching to Withdraw, I enter a fresh recipient address and relayer fee, and click **Generate withdrawal proof**. Our prover computes and verifies a real 825-thousand-constraint BN254 Groth16 proof.
> Now watch what happens if a mempool attacker tries to front-run and swap the recipient address: click **Simulate front-run** — immediately rejected, because recipient, relayer, and fee are quadratically bound inside the proof.
> And with **Relay withdrawal**, a zero-trust relayer broadcasts only the public proof, so a brand-new zero-GNOT address can receive shielded funds with zero gas.

**中文**
> 下面在我们的在线 Studio 里实操 Latent Pool。
> 在存款页，浏览器本地生成隐私提款凭证和 SHA-256 叶子承诺，所有链上操作都严格通过 Adena 钱包签名触发。
> 切到提款页，填入一个全新收款地址和中继费，点击 **Generate withdrawal proof**，后端立即生成并校验一笔真实的 82.5 万约束 BN254 Groth16 证明。
> 现在看如果内存池攻击者企图抢跑、把收款人替换成自己：点击 **Simulate front-run** —— 立刻被拦截，因为收款人、中继地址和手续费都绑定在零知识证明里。
> 再配合 **Relay withdrawal**，零信任中继只接收公开证明、绝不接触私钥，让一个全新的零余额地址也能零 Gas 匿名提款。

---

## Segment 4｜1:30 – 1:55｜LAWS Quantum Sunset Turnstile & VK2Gno

**On-Screen Action**: Click **PQ Sunset Exit** tab in Pool → click **Derive PQ-ready note** → click **Sign WOTS+ EmergencyExitPQ** → show 2,144-byte dual-hash signature & copyable `gnokey` command → switch briefly to **VK2Gno** tab and generate `.gno` VK code.

**English**
> What about post-quantum security? Following Gno.land's official `LAWS.md` roadmap, Pool v2 adds a **Quantum Sunset Turnstile**.
> Deposits secretly bind a dual-hash **WOTS+** public key inside SHA-256. If BN254 is ever threatened by quantum computers, the circuit breaker freezes Groth16 withdrawals and unlocks `EmergencyExitPQ`.
> Here we derive a PQ-ready note and sign a **2,144-byte** pure SHA-256 and Keccak-256 WOTS+ exit — zero elliptic curves, zero secp256k1, and shared nullifiers prevent cross-era double spends.
> And for developers, **VK2Gno** compiles both Circom `snarkjs` and Go `gnark` verifying keys straight into ready-to-import Gno code.

**中文**
> 面对抗量子挑战，我们严格对齐 Gno.land 官方 `LAWS.md` 路线图，在 Pool v2 中引入了 **Quantum Sunset 量子熔断逃生舱**。
> 存款时将双哈希 **WOTS+** 公钥隐私藏进 SHA-256 承诺中；一旦未来 BN254 遭遇量子威胁，熔断器立刻冻结 Groth16 提款并解锁 `EmergencyExitPQ`。
> 这里我们现场派生抗量子凭证并签出一份 **2,144 字节** 的纯 SHA-256 + Keccak-256 WOTS+ 退出签名——全程零椭圆曲线、零 secp256k1，且前后两时代共享 Nullifier 集合，彻底防止跨时代双花。
> 同时，开发者还可以通过 **VK2Gno** 一键把 Circom `snarkjs` 或 Go `gnark` 的验证密钥编译成可直接导入的 `.gno` 代码。

---

## Segment 5｜1:55 – 2:15｜CLI Test Verification & Outro

**On-Screen Action**: Switch to terminal and run `./scripts/test-gno.sh` (~3s, 8 packages / 18 tests all `PASS`), then end on `https://latent-coral.vercel.app/docs` or `https://github.com/YanYuanFE/latent` for 3 seconds.

**English**
> Finally, running `./scripts/test-gno.sh` executes all **18 GnoVM tests** across all eight packages and realms, including **23 adversarial security vectors** covering scalar malleability, front-running, reentrancy, and cross-era double spends — all green in seconds.
> Try the live app at `latent-coral.vercel.app`, explore the full docs and Onyx receipts on GitHub, and thank you for watching!

**中文**
> 最后在终端运行 `./scripts/test-gno.sh`，几秒内全部跑通 8 个 Gno 包和 Realm 共 **18 项 GnoVM 测试**，完整覆盖标量延展攻击、抢跑、重入与跨时代双花等 **23 个对抗性安全向量**。
> 欢迎直接在 `latent-coral.vercel.app` 在线体验，或在 GitHub 查看完整文档与 Onyx 链上实证报告，感谢观看！

---

## Recording Checklist

- Pre-warm local prover (`./scripts/dev-studio.sh`) until `all provers online` so Segment 3 generates proofs in ~1–2 seconds.
- Record at `1920×1080`, browser zoom `110%`, terminal font `16–18pt`.
- Keep all mnemonics and keystore passphrases off screen.
- Upload to YouTube (`Unlisted` or `Public`) or Loom and attach to the DoraHacks BUIDL before **Dec 16, 2026 01:00 UTC (09:00 UTC+8)** for Batch 2 mainnet GNOT screening.
