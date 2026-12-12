import { useEffect, useState } from "react";
import {
  Layers,
  Vote,
  Shield,
  FileCode2,
  Wallet,
  Terminal,
  BookOpen,
  Home,
} from "lucide-react";
import { connectAdena, isAdenaInstalled, ONYX_CHAIN_ID, type AdenaAccount } from "./lib/adena";
import { truncateHex } from "./lib/crypto";
import { fetchProverHealth, type ProverHealth } from "./lib/prover";
import { OverviewView } from "./views/OverviewView";
import { SignalView } from "./views/SignalView";
import { PoolView } from "./views/PoolView";
import { VK2GnoView } from "./views/VK2GnoView";
import { LandingPage } from "./pages/LandingPage";
import { DocsPage } from "./pages/DocsPage";
import { LatentMark } from "./components/LatentMark";

type StudioTab = "overview" | "signal" | "pool" | "vk2gno";
type RouteState =
  | { page: "landing" }
  | { page: "docs"; docId: string }
  | { page: "studio"; tab: StudioTab };

const NAV_ITEMS: Array<{ id: StudioTab; label: string; icon: typeof Layers }> = [
  { id: "overview", label: "Overview", icon: Layers },
  { id: "signal", label: "Latent Signal", icon: Vote },
  { id: "pool", label: "Latent Pool", icon: Shield },
  { id: "vk2gno", label: "VK2Gno Studio", icon: FileCode2 },
];

function parseLocation(): RouteState {
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  if (path === "/docs" || path.startsWith("/docs/")) {
    const docId = path.slice("/docs".length).replace(/^\/+/, "") || "introduction";
    return { page: "docs", docId };
  }
  if (path === "/studio" || path.startsWith("/studio/")) {
    const seg = path.slice("/studio".length).replace(/^\/+/, "");
    const valid: StudioTab[] = ["overview", "signal", "pool", "vk2gno"];
    const tab = valid.includes(seg as StudioTab) ? (seg as StudioTab) : "overview";
    return { page: "studio", tab };
  }
  return { page: "landing" };
}

function routeToPath(r: RouteState): string {
  if (r.page === "landing") return "/";
  if (r.page === "docs") return r.docId === "introduction" ? "/docs" : `/docs/${r.docId}`;
  return r.tab === "overview" ? "/studio" : `/studio/${r.tab}`;
}

export function App() {
  const [route, setRoute] = useState<RouteState>(() => parseLocation());
  const [account, setAccount] = useState<AdenaAccount | null>(null);
  const [walletErr, setWalletErr] = useState<string | null>(null);
  const [prover, setProver] = useState<ProverHealth>({
    online: false,
    curve: "BN254",
    depth: 8,
    signalReady: false,
    poolReady: false,
    warming: false,
    signalConstraints: 825978,
    poolConstraints: 825984,
  });

  const navigate = (next: RouteState) => {
    const targetPath = routeToPath(next);
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, "", targetPath);
    }
    setRoute(next);
    window.scrollTo({ top: 0 });
  };

  useEffect(() => {
    const onPop = () => setRoute(parseLocation());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    let active = true;
    const poll = async () => {
      const h = await fetchProverHealth();
      if (active) setProver(h);
    };
    poll();
    const timer = setInterval(poll, 3500);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const handleConnect = async () => {
    setWalletErr(null);
    if (!isAdenaInstalled()) {
      setWalletErr("Adena wallet extension not detected. Install Adena to sign Onyx transactions.");
      return;
    }
    try {
      const acc = await connectAdena();
      setAccount(acc);
    } catch (err) {
      setWalletErr(err instanceof Error ? err.message : "Failed to connect Adena.");
    }
  };

  if (route.page === "landing") {
    return (
      <LandingPage
        onOpenStudio={(tab = "overview") => navigate({ page: "studio", tab })}
        onOpenDocs={(docId = "introduction") => navigate({ page: "docs", docId })}
      />
    );
  }

  if (route.page === "docs") {
    return (
      <DocsPage
        activeDocId={route.docId}
        onSelectDoc={(docId) => navigate({ page: "docs", docId })}
        onOpenLanding={() => navigate({ page: "landing" })}
        onOpenStudio={(tab = "overview") => navigate({ page: "studio", tab })}
      />
    );
  }

  const tab = route.tab;

  const proverStatusLabel = !prover.online
    ? "Prover offline"
    : prover.signalReady && prover.poolReady
      ? "gnark BN254 ready"
      : "Warming circuits";

  const proverStatusTone = !prover.online
    ? "text-[#7d8fa8]"
    : prover.signalReady && prover.poolReady
      ? "text-[#44b883]"
      : "text-[#66b2ff]";

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#070b12] text-[#f2f5fa]">
      {/* Left sidebar — fixed to viewport height on desktop so main content scrolls independently */}
      <aside className="w-full md:w-[256px] shrink-0 md:sticky md:top-0 md:h-screen md:overflow-y-auto border-b md:border-b-0 md:border-r border-[rgba(226,234,248,0.09)] bg-[#0a0f1a] flex flex-col justify-between p-4">
        <div>
          <button
            type="button"
            onClick={() => navigate({ page: "landing" })}
            className="w-full px-2 py-2 mb-6 flex items-center justify-between cursor-pointer"
          >
            <span className="flex items-center gap-2.5">
              <LatentMark className="w-5 h-5 shrink-0" />
              <span className="text-[18px] font-semibold tracking-[-0.02em] text-[#f2f5fa]">
                Latent
              </span>
            </span>
            <span className="text-[13px] font-mono text-[#7d8fa8]">{ONYX_CHAIN_ID}</span>
          </button>

          <div className="px-2.5 text-[13px] text-[#7d8fa8] mb-2">Workbench</div>
          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate({ page: "studio", tab: item.id })}
                  className={`w-full h-9 px-2.5 rounded-[8px] flex items-center gap-2.5 text-[13px] t-ui cursor-pointer ${
                    active
                      ? "bg-[#141d2e] text-[#f2f5fa] font-medium"
                      : "text-[#9fb0c9] hover:text-[#f2f5fa] hover:bg-[#0d1320]"
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 ${active ? "text-[#4c9aff]" : "text-[#7d8fa8]"}`}
                    strokeWidth={1.5}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="px-2.5 text-[13px] text-[#7d8fa8] mt-6 mb-2">Resources</div>
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => navigate({ page: "landing" })}
              className="w-full h-9 px-2.5 rounded-[8px] flex items-center gap-2.5 text-[13px] text-[#9fb0c9] hover:text-[#f2f5fa] hover:bg-[#0d1320] t-ui cursor-pointer"
            >
              <Home className="w-4 h-4 text-[#7d8fa8]" strokeWidth={1.5} />
              <span>Landing page</span>
            </button>
            <button
              type="button"
              onClick={() => navigate({ page: "docs", docId: "introduction" })}
              className="w-full h-9 px-2.5 rounded-[8px] flex items-center gap-2.5 text-[13px] text-[#9fb0c9] hover:text-[#f2f5fa] hover:bg-[#0d1320] t-ui cursor-pointer"
            >
              <BookOpen className="w-4 h-4 text-[#7d8fa8]" strokeWidth={1.5} />
              <span>Documentation</span>
            </button>
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-[rgba(226,234,248,0.09)] space-y-3">
          <div className="px-2 space-y-1 text-[13px]">
            <div className={`font-mono ${proverStatusTone}`}>{proverStatusLabel}</div>
            {!prover.online && (
              <div className="flex items-center gap-1.5 text-[13px] font-mono text-[#7d8fa8]">
                <Terminal className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
                <span className="truncate">latent serve</span>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleConnect}
            className="w-full h-9 px-3 rounded-[8px] flex items-center justify-between text-[13px] bg-[#141d2e] hover:bg-[#1b273d] text-[#f2f5fa] hairline t-ui cursor-pointer"
          >
            <span className="flex items-center gap-2 truncate">
              <Wallet className="w-4 h-4 text-[#9fb0c9] shrink-0" strokeWidth={1.5} />
              <span className="truncate font-mono">
                {account ? truncateHex(account.address, 8, 5) : "Connect Adena"}
              </span>
            </span>
            <span className="text-[13px] text-[#7d8fa8]">{account ? "Onyx" : "Local"}</span>
          </button>

          {walletErr && (
            <div className="px-2 text-[13px] text-[#9fb0c9] leading-snug">{walletErr}</div>
          )}
        </div>
      </aside>

      {/* Main fluid workspace */}
      <main className="flex-1 min-w-0">
        <div className="max-w-[1360px] mx-auto px-6 md:px-10 py-8">
          {tab === "overview" && (
            <OverviewView
              prover={prover}
              onNavigate={(nextTab) => navigate({ page: "studio", tab: nextTab })}
            />
          )}
          {tab === "signal" && (
            <SignalView prover={prover} account={account} onConnectWallet={handleConnect} />
          )}
          {tab === "pool" && (
            <PoolView prover={prover} account={account} onConnectWallet={handleConnect} />
          )}
          {tab === "vk2gno" && <VK2GnoView prover={prover} />}
        </div>
      </main>
    </div>
  );
}

export default App;
