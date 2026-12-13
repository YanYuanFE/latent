// HTTP client for `latent serve` (local Consensys gnark BN254 Groth16 prover).

export interface RelayerStatus {
  enabled: boolean;
  dryRun: boolean;
  address: string;
  minFee: number;
  chainId: string;
  poolPkgPath: string;
}

export interface ProverHealth {
  online: boolean;
  curve: string;
  depth: number;
  signalReady: boolean;
  poolReady: boolean;
  warming: boolean;
  error?: string;
  signalConstraints: number;
  poolConstraints: number;
  relayer?: RelayerStatus;
}

export interface RelayWithdrawResult {
  relayed: boolean;
  dryRun: boolean;
  txHash: string;
  height: number;
  gasUsed: number;
  gasWanted: number;
  storageDelta?: string;
  poolId: number;
  recipient: string;
  relayer: string;
  fee: number;
  payout: number;
  chainId: string;
  pkgPath: string;
  explorerUrl: string;
}

export interface PQNoteResult {
  pqPKHashHex: string;
  secretHex: string;
  commitmentHex: string;
  nullifierHashHex: string;
}

export interface PQExitSignResult {
  verified: boolean;
  sigBytes: number;
  poolId: number;
  leafIndex: number;
  rootHex: string;
  commitmentHex: string;
  nullifierHashHex: string;
  pqPKHashHex: string;
  pqPubSeedHex: string;
  merklePathHex: string;
  wotsSigHex: string;
  exitMessage: string;
}

export interface ChainSyncResult {
  syncedAt: string;
  chainId: string;
  signal: {
    pkgPath: string;
    groupId: number;
    pollId: number;
    leaves: string[];
    latestRoot: string;
    tally: Record<string, number>;
    spentNullifiers: string[];
  };
  pool: {
    pkgPath: string;
    poolId: number;
    leaves: string[];
    latestRoot: string;
    withdrawalCount: number;
    spentNullifiers: string[];
  };
}

export interface SignalProofResult {
  verified: boolean;
  proveMs: number;
  verifyMs: number;
  constraints: number;
  proofHex: string;
  proofBytes: number;
  commitmentHex: string;
  rootHex: string;
  nullifierHashHex: string;
  signalHashHex: string;
  scopeHex: string;
  pathElements: string[];
  pathIndices: number[];
}

export interface PoolProofResult {
  verified: boolean;
  proveMs: number;
  verifyMs: number;
  constraints: number;
  proofHex: string;
  proofBytes: number;
  commitmentHex: string;
  rootHex: string;
  nullifierHashHex: string;
  recipientField: string;
  relayerField: string;
  fee: number;
  pathElements: string[];
  pathIndices: number[];
}

export interface VK2GnoResult {
  gnoSource: string;
  icCount: number;
  nPublic: number;
}

const API_BASE = "";

export async function fetchProverHealth(): Promise<ProverHealth> {
  try {
    const res = await fetch(`${API_BASE}/api/health`, {
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return { online: true, ...data };
  } catch {
    return {
      online: false,
      curve: "BN254",
      depth: 8,
      signalReady: false,
      poolReady: false,
      warming: false,
      signalConstraints: 825978,
      poolConstraints: 825984,
    };
  }
}

export async function requestSignalProof(payload: {
  secretHex: string;
  leavesHex: string[];
  leafIndex: number;
  groupId: number;
  pollId: number;
  choice: string;
}): Promise<SignalProofResult> {
  const res = await fetch(`${API_BASE}/api/prove/signal`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `Prover returned HTTP ${res.status}`);
  }
  return data;
}

export async function requestPoolProof(payload: {
  nullifierHex: string;
  secretHex: string;
  leavesHex: string[];
  leafIndex: number;
  recipient: string;
  relayer: string;
  fee: number;
}): Promise<PoolProofResult> {
  const res = await fetch(`${API_BASE}/api/prove/pool`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `Prover returned HTTP ${res.status}`);
  }
  return data;
}

export async function requestVK2Gno(payload: {
  vkJson: string;
  pkgName: string;
  funcName: string;
}): Promise<VK2GnoResult> {
  const res = await fetch(`${API_BASE}/api/vk2gno`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `VK2Gno returned HTTP ${res.status}`);
  }
  return data;
}

export async function requestRelayWithdraw(payload: {
  poolId: number;
  rootHex: string;
  nullifierHashHex: string;
  recipient: string;
  relayer: string;
  fee: number;
  proofHex: string;
}): Promise<RelayWithdrawResult> {
  const res = await fetch(`${API_BASE}/api/relay/withdraw`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `Relayer returned HTTP ${res.status}`);
  }
  return data;
}

export async function requestPQDeriveNote(payload: {
  nullifierHex: string;
  noteEntropyHex: string;
  skSeedHex: string;
  pubSeedHex: string;
}): Promise<PQNoteResult> {
  const res = await fetch(`${API_BASE}/api/pq/note`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `PQ note derivation returned HTTP ${res.status}`);
  }
  return data;
}

export async function requestPQSignExit(payload: {
  poolId: number;
  nullifierHex: string;
  noteEntropyHex: string;
  skSeedHex: string;
  pubSeedHex: string;
  leavesHex: string[];
  leafIndex: number;
  recipient: string;
  relayer: string;
  fee: number;
}): Promise<PQExitSignResult> {
  const res = await fetch(`${API_BASE}/api/pq/sign-exit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `PQ WOTS+ signer returned HTTP ${res.status}`);
  }
  return data;
}

export async function fetchOnyxChainState(): Promise<ChainSyncResult> {
  const res = await fetch(`${API_BASE}/api/chain/sync`, {
    signal: AbortSignal.timeout(10000),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `Chain sync returned HTTP ${res.status}`);
  }
  return data;
}
