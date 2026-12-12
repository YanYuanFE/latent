// Browser-native cryptographic helpers that mirror gno.land/p/latent/imt and
// cli/internal/gnarkexport bit-for-bit using WebCrypto SHA-256 truncated to
// 253 bits (< BN254 scalar field modulus R).

export const DEFAULT_DEPTH = 8;
export const ZERO32_HEX = "00".repeat(32);
export const ONE32_HEX = "00".repeat(31) + "01";

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim().replace(/^0x/, "");
  if (clean.length % 2 !== 0) {
    throw new Error("Invalid hex length");
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/** Generate a cryptographically random 253-bit canonical BN254 Fr scalar. */
export function randomFieldHex(): string {
  const buf = new Uint8Array(32);
  crypto.getRandomValues(buf);
  buf[0] &= 0x1f; // strictly < 2^253 < R
  return bytesToHex(buf);
}

/** Deterministic SHA-256(data) with top 3 bits cleared (< 2^253 < R). */
export async function hashToField253(text: string): Promise<string> {
  const enc = new TextEncoder().encode(text);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", enc));
  digest[0] &= 0x1f;
  return bytesToHex(digest);
}

/** Mirrors imt.HashSHA256Field(a, b) bit-for-bit. */
export async function hashPair253(aHex: string, bHex: string): Promise<string> {
  const a = hexToBytes(aHex);
  const b = hexToBytes(bHex);
  if (a.length !== 32 || b.length !== 32) {
    throw new Error("hashPair253 requires 32-byte inputs");
  }
  const combined = new Uint8Array(64);
  combined.set(a, 0);
  combined.set(b, 32);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", combined));
  digest[0] &= 0x1f;
  return bytesToHex(digest);
}

/** Compute identity commitment = SHA256_253(secret, 0). */
export async function deriveSignalCommitment(secretHex: string): Promise<string> {
  return hashPair253(secretHex, ZERO32_HEX);
}

/** Compute poll nullifier = SHA256_253(secret, HashToField253(scope)). */
export async function deriveSignalNullifier(
  secretHex: string,
  groupId: number,
  pollId: number
): Promise<{ scopeHex: string; nullifierHex: string }> {
  const scopeHex = await hashToField253(`latent-signal:group:${groupId}:poll:${pollId}`);
  const nullifierHex = await hashPair253(secretHex, scopeHex);
  return { scopeHex, nullifierHex };
}

/** Compute pool commitment & nullifierHash matching r/latent/pool. */
export async function derivePoolSecrets(
  nullifierHex: string,
  secretHex: string
): Promise<{ commitmentHex: string; nullifierHashHex: string }> {
  const commitmentHex = await hashPair253(nullifierHex, secretHex);
  const nullifierHashHex = await hashPair253(nullifierHex, ONE32_HEX);
  return { commitmentHex, nullifierHashHex };
}

/** Format and parse human-transferable Latent Pool deposit notes. */
export function formatPoolNote(nullifierHex: string, secretHex: string): string {
  return `latent-onyx-1gnot-${nullifierHex}-${secretHex}`;
}

export function parsePoolNote(
  note: string
): { nullifierHex: string; secretHex: string } | null {
  const trimmed = note.trim();
  const match = /^latent-onyx-1gnot-([0-9a-fA-F]{64})-([0-9a-fA-F]{64})$/.exec(trimmed);
  if (!match) return null;
  return {
    nullifierHex: match[1].toLowerCase(),
    secretHex: match[2].toLowerCase(),
  };
}

/** Compute SHA-256 IMT root and Merkle sibling path for a leaf index. */
export async function computeMerkleTree(
  leavesHex: string[],
  leafIndex: number,
  depth = DEFAULT_DEPTH
): Promise<{
  rootHex: string;
  pathElements: string[];
  pathIndices: number[];
}> {
  const zeros: string[] = [ZERO32_HEX];
  for (let i = 1; i <= depth; i++) {
    zeros.push(await hashPair253(zeros[i - 1], zeros[i - 1]));
  }

  if (leavesHex.length === 0) {
    return { rootHex: zeros[depth], pathElements: zeros.slice(0, depth), pathIndices: Array(depth).fill(0) };
  }

  let layer = [...leavesHex];
  const pathElements: string[] = [];
  const pathIndices: number[] = [];
  let idx = Math.max(0, leafIndex);

  for (let level = 0; level < depth; level++) {
    const isRight = idx & 1;
    pathIndices.push(isRight);
    const sibIdx = idx ^ 1;
    pathElements.push(sibIdx < layer.length ? layer[sibIdx] : zeros[level]);

    const nextLen = Math.max(1, Math.ceil(layer.length / 2));
    const next: string[] = [];
    for (let p = 0; p < nextLen; p++) {
      const left = 2 * p < layer.length ? layer[2 * p] : zeros[level];
      const right = 2 * p + 1 < layer.length ? layer[2 * p + 1] : zeros[level];
      next.push(await hashPair253(left, right));
    }
    layer = next;
    idx >>= 1;
  }

  return {
    rootHex: layer[0],
    pathElements,
    pathIndices,
  };
}

export function truncateHex(hex: string, head = 10, tail = 8): string {
  if (hex.length <= head + tail + 3) return hex;
  return `${hex.slice(0, head)}...${hex.slice(-tail)}`;
}
