// Adena Wallet integration (`window.adena`) and gnokey CLI transaction builders
// for gno.land/r/latent/signal and gno.land/r/latent/pool on Onyx Testnet.

export interface AdenaAccount {
  address: string;
  coins: string;
  chainId: string;
}

interface AdenaResponse<T = unknown> {
  code: number;
  status: string;
  type: string;
  message: string;
  data?: T;
}

interface AdenaProvider {
  AddEstablish(siteName: string): Promise<AdenaResponse>;
  GetAccount(): Promise<AdenaResponse<{ address: string; coins: string; chainId?: string }>>;
  DoContract(params: {
    messages: Array<{
      type: "/vm.m_call";
      value: {
        caller: string;
        send: string;
        pkg_path: string;
        func: string;
        args: string[];
      };
    }>;
    gasFee: number;
    gasWanted: number;
    memo?: string;
  }): Promise<AdenaResponse<{ hash?: string }>>;
}

declare global {
  interface Window {
    adena?: AdenaProvider;
  }
}

export const ONYX_CHAIN_ID = "onyx-1";
export const ONYX_RPC = "https://rpc.onyx.testnets.gno.land:443";
export const DEPLOYER_NAMESPACE = "g1m70cfdara82m4thk20n5gwmdf7rea6j0902ehg";
export const SIGNAL_PKG_PATH = `gno.land/r/${DEPLOYER_NAMESPACE}/latent/signal`;
export const POOL_PKG_PATH = `gno.land/r/${DEPLOYER_NAMESPACE}/latent/pool`;
export const POOL_V2_PKG_PATH = `gno.land/r/${DEPLOYER_NAMESPACE}/latent/pool/v2`;

export function isAdenaInstalled(): boolean {
  return typeof window !== "undefined" && typeof window.adena !== "undefined";
}

export async function connectAdena(): Promise<AdenaAccount> {
  if (!window.adena) {
    throw new Error("Adena extension not detected in this browser");
  }
  await window.adena.AddEstablish("Latent Studio");
  const res = await window.adena.GetAccount();
  if (!res?.data?.address) {
    throw new Error(res?.message || "Failed to read Adena account");
  }
  return {
    address: res.data.address,
    coins: res.data.coins || "0ugnot",
    chainId: res.data.chainId || ONYX_CHAIN_ID,
  };
}

export async function callRealmViaAdena(params: {
  caller: string;
  pkgPath: string;
  func: string;
  args: string[];
  send?: string;
  gasWanted?: number;
}): Promise<{ txHash: string }> {
  if (!window.adena) {
    throw new Error("Adena wallet not connected");
  }
  const res = await window.adena.DoContract({
    messages: [
      {
        type: "/vm.m_call",
        value: {
          caller: params.caller,
          send: params.send || "",
          pkg_path: params.pkgPath,
          func: params.func,
          args: params.args,
        },
      },
    ],
    gasFee: 1000000,
    gasWanted: params.gasWanted ?? 60000000,
    memo: "Latent ZK tx",
  });
  if (res.status === "failure" || (res.code !== 0 && res.code !== 200)) {
    throw new Error(res.message || "Transaction rejected by Adena");
  }
  return { txHash: res.data?.hash || "submitted" };
}

export function buildGnokeyCallCommand(params: {
  pkgPath: string;
  func: string;
  args: string[];
  send?: string;
  gasWanted?: number;
}): string {
  const argFlags = params.args.map((a) => `  -args ${JSON.stringify(a)}`).join(" \\\n");
  const sendLine = params.send ? `  -send ${JSON.stringify(params.send)} \\\n` : "";
  return [
    `gnokey maketx call \\`,
    `  -pkgpath ${JSON.stringify(params.pkgPath)} \\`,
    `  -func ${JSON.stringify(params.func)} \\`,
    argFlags ? `${argFlags} \\` : null,
    sendLine ? sendLine.trimEnd() : null,
    `  -gas-fee "1000000ugnot" \\`,
    `  -gas-wanted ${params.gasWanted ?? 60000000} \\`,
    `  -chainid "${ONYX_CHAIN_ID}" \\`,
    `  -remote "${ONYX_RPC}" \\`,
    `  -broadcast mykey`,
  ]
    .filter(Boolean)
    .join("\n");
}
