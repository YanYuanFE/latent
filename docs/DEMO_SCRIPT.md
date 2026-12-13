# Latent — 2.5-Minute Demo Video Script (EN / ZH Bilingual)

- **Target Duration**: `2:15 – 2:30` (EN ~345 words)
- **Live App**: https://latent-coral.vercel.app/
- **Onyx Signal**: https://onyx.testnets.gno.land/r/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/signal
- **Onyx Pool**: https://onyx.testnets.gno.land/r/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/pool
- **Onyx Pool v2 (PQ)**: https://onyx.testnets.gno.land/r/g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg/latent/pool/v2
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

## Segment 2｜0:20 – 0:45｜Live Onyx On-Chain Proof (`gnoweb` & Overview)

**On-Screen Action**: Show `Overview` (8 deployed packages on `onyx-1`) and open the live `gnoweb` pages for `latent/signal` and `latent/pool`.

**English**
> Everything is already deployed on Gno.land Onyx testnet across **eight packages and realms** — five pure cryptographic packages (`field`, `poseidon`, `imt`, `groth16`, and post-quantum `wots`) plus three privacy realms (`signal`, `pool`, and `pool/v2`).
> Our on-chain Incremental Merkle Tree uses native SHA-256 so every join or deposit updates the root atomically — just **4.67 million gas** at depth twenty, or **0.16 percent** of the block cap, with zero admin trust.
> And verifying a real 825-thousand-constraint Groth16 proof on Onyx takes only **18.5 to 19.8 million gas** — around **0.65 percent** of a block — already verified live for both anonymous voting and a real shielded payout split of 990 thousand `ugnot` to a fresh recipient and 10 thousand `ugnot` to the relayer.

**中文**
> 我们的全部 **8 个包与 Realm** 已部署在 Onyx 测试网上：包括 5 个纯 Gno 密码学底层包（`field`、`poseidon`、`imt`、`groth16` 和抗量子 `wots`）以及 3 个隐私应用 Realm（`signal`、`pool`、`pool/v2`）。
> 链上增量 Merkle 树默认采用原生 SHA-256，每次入群或存款都在链上原子更新树根——深度 20 插入仅需 **467 万 gas**（仅占区块上限 **0.16%**），完全不需要信任任何管理员。
> 在 Onyx 上验证一笔真实的 82.5 万约束 Groth16 证明仅需 **1,850 万到 1,980 万 gas**（约占区块上限 **0.65%**），已在链上实盘跑通匿名投票，以及屏蔽池的真实分账提款（收款人 `990,000 ugnot` + 中继者 `10,000 ugnot`）。

---

## Segment 3｜0:45 – 1:15｜Anonymous Voting Demo (`Latent Signal`)

**On-Screen Action**: Open `/studio` → **Signal** → point to the live Onyx-synced anonymity set (`Sync Onyx`) and current IMT root → select `YES` and click **Generate Groth16 proof** → click **Test tampered vote** (show live Adena/Onyx rejection `invalid Groth16 proof`) → click **Submit vote (YES)** via Adena.

**English**
> First, let's try **Latent Signal**, our Semaphore-style anonymous voting realm.
> Notice the Studio syncs live commitments, Merkle roots, and vote tallies directly from Onyx's GraphQL indexer. My local secret is registered at leaf two without exposing my address.
> I pick **YES** and generate a real 825-thousand-constraint BN254 Groth16 proof.
> If I click **Test tampered vote** to sneak in **NO** using the **YES** proof, Onyx's `crypto/bn254` pairing check immediately rejects it on-chain. Submitting the authentic **YES** vote passes Adena verification and records a unique nullifier to prevent double voting.

**中文**
> 首先演示 **Latent Signal** 匿名投票。
> 页面通过 Onyx 官方 GraphQL 索引器实时同步链上全部真实成员叶子、树根和票数；我的本地私钥已在 `leaf #2` 完成匿名入群。
> 选中 **YES**，点击 **Generate Groth16 proof** 生成一笔真实的 82.5 万约束 BN254 Groth16 证明。
> 如果点 **Test tampered vote** 故意拿着 `YES` 的证明去投 `NO`，Onyx 链上的 `crypto/bn254` 配对校验会当场拒签；而提交原始的 **YES** 投票则顺利通过验证，并记入唯一 Nullifier 防止重复投票。

---

## Segment 4｜1:15 – 1:50｜Shielded Pool, Front-Run Defense & 0-Gas Relayer (`Latent Pool`)

**On-Screen Action**: Switch to **Pool** → show Deposit note & commitment (2s) → switch to **Withdraw** → enter fresh recipient & fee → click **Generate withdrawal proof** → expand `ProofPlate` → click **Simulate front-run** → hover over **Relay withdrawal (0-gas)**.

**English**
> Next is **Latent Pool**, Gno.land's first non-custodial shielded `ugnot` pool.
> Depositors lock a fixed **1 GNOT** note behind a SHA-256 commitment. On Withdraw, I enter a fresh recipient address and relayer fee, and generate an 825-thousand-constraint Groth16 proof.
> Clicking **Simulate front-run** tries to hijack the payout to an attacker address — rejected immediately, because recipient, relayer, and fee are quadratically bound inside the proof.
> And with **Relay withdrawal**, a zero-trust relayer broadcasts only the public proof so a brand-new zero-GNOT address can withdraw with zero gas.

**中文**
> 接下来是 **Latent Pool** —— Gno.land 首个非托管屏蔽资金池。
> 存款人锁入固定面额 **1 GNOT** 及 SHA-256 承诺。提款时输入全新收款地址和中继费，生成 82.5 万约束的 Groth16 提款证明。
> 点击 **Simulate front-run** 模拟攻击者抢跑篡改收款人——立即被拦截，因为收款人、中继者和手续费都在证明里绑定死了。
> 配合 **Relay withdrawal** 零信任中继，只提交公开证明，全新零余额地址也能零 Gas 匿名提款。

---

## Segment 5｜1:50 – 2:10｜LAWS Post-Quantum Turnstile & `VK2Gno`

**On-Screen Action**: Click **PQ Sunset Exit** tab in Pool → click **Derive PQ-ready note** → click **Sign WOTS+ EmergencyExitPQ** → show 2,144-byte dual-hash signature & copyable `gnokey` command → switch briefly to **VK2Gno** tab and click **Generate Gno verifying key**.

**English**
> Following Gno.land's official `LAWS.md` roadmap, **Pool v2** adds a **Quantum Sunset Turnstile**.
> Deposits secretly bind a dual-hash **WOTS+** key inside SHA-256. If BN254 is ever threatened by quantum computers, the circuit breaker freezes Groth16 and unlocks `EmergencyExitPQ` — here we sign a **2,144-byte** pure SHA-256 and Keccak-256 exit with zero elliptic curves and shared cross-era nullifiers.
> Developers can also use **VK2Gno** to compile both Circom `snarkjs` and Go `gnark` verifying keys straight into Gno code.

**中文**
> 对齐 Gno.land 官方 `LAWS.md` 路线图，**Pool v2** 新增了 **Quantum Sunset 量子熔断逃生舱**。
> 存款时将双哈希 **WOTS+** 公钥隐私藏入 SHA-256 承诺；若未来 BN254 遭遇量子威胁，熔断器冻结 Groth16 并解锁 `EmergencyExitPQ`——这里现场签出 **2,144 字节** 的纯 SHA-256 + Keccak-256 退出签名，零椭圆曲线且跨时代共享 Nullifier 防双花。
> 开发者还可用 **VK2Gno** 一键将 Circom `snarkjs` 和 Go `gnark` 验证密钥编译为 `.gno` 源码。

---

## Segment 6｜2:10 – 2:25｜CLI Adversarial Suite & Outro

**On-Screen Action**: Switch to terminal and run `./scripts/test-gno.sh` (~3s, 8 packages / 18 tests all `PASS`), then end on `https://latent-coral.vercel.app/docs` or `https://github.com/YanYuanFE/latent` for 3 seconds.

**English**
> Finally, running `./scripts/test-gno.sh` passes all **18 GnoVM tests** across all **8 packages and realms**, covering **23 adversarial security vectors** including scalar malleability, front-running, reentrancy, and cross-era double spends.
> Try the live app at `latent-coral.vercel.app`, inspect our Onyx receipts on GitHub, and thank you for watching!

**中文**
> 最后在终端运行 `./scripts/test-gno.sh`，几秒内全绿通过 **8 个包与 Realm 的全部 18 项 GnoVM 测试**，覆盖标量延展攻击、抢跑、重入与跨时代双花等 **23 个对抗性安全向量**。
> 欢迎直接在 `latent-coral.vercel.app` 在线体验，或在 GitHub 查阅完整文档与 Onyx 链上实证报告，感谢观看！

---

## Recording Checklist

- Use `https://latent-coral.vercel.app/studio` (or local `./scripts/dev-studio.sh` for 1–2s proving speed).
- Verify Signal right-side `Current IMT root` shows the live Onyx root (`0x002c1201...`) before generating a vote proof.
- Record at `1920×1080`, browser zoom `110%`, terminal font `16–18pt`; keep mnemonics and passphrases off screen.
- Upload to YouTube (`Unlisted` or `Public`) or Loom and attach to DoraHacks before **Dec 16, 2026 01:00 UTC (09:00 UTC+8)**.
