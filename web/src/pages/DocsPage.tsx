import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Search } from "lucide-react";
import { DEPLOYER_NS, DOC_GROUPS, DOC_PAGES, type DocPageData } from "../data/docsContent";
import { CodeBlock } from "../components/CodeBlock";
import { LatentMark } from "../components/LatentMark";

interface DocsPageProps {
  activeDocId: string;
  onSelectDoc: (id: string) => void;
  onOpenLanding: () => void;
  onOpenStudio: (tab?: "overview" | "signal" | "pool" | "vk2gno") => void;
}

export function DocsPage({
  activeDocId,
  onSelectDoc,
  onOpenLanding,
  onOpenStudio,
}: DocsPageProps) {
  const [query, setQuery] = useState("");

  const filteredPages = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return DOC_PAGES;
    return DOC_PAGES.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.summary.toLowerCase().includes(q) ||
        p.group.toLowerCase().includes(q)
    );
  }, [query]);

  const currentIndex = Math.max(
    0,
    DOC_PAGES.findIndex((p) => p.id === activeDocId)
  );
  const current: DocPageData = DOC_PAGES[currentIndex] || DOC_PAGES[0];
  const prevPage = currentIndex > 0 ? DOC_PAGES[currentIndex - 1] : null;
  const nextPage = currentIndex < DOC_PAGES.length - 1 ? DOC_PAGES[currentIndex + 1] : null;

  const headings = current.blocks.filter((b) => b.type === "heading" && b.title);

  return (
    <div className="min-h-screen bg-[#070b12] text-[#f2f5fa] flex flex-col">
      {/* Compact single-line header */}
      <header className="sticky top-0 z-30 border-b border-[rgba(226,234,248,0.09)] bg-[#070b12]/95 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto h-14 px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 whitespace-nowrap">
            <button
              type="button"
              onClick={onOpenLanding}
              className="flex items-center gap-2.5 cursor-pointer"
            >
              <LatentMark className="w-5 h-5 shrink-0" />
              <span className="text-[18px] font-semibold tracking-[-0.02em] text-[#f2f5fa]">
                Latent
              </span>
            </button>
            <span className="text-[14px] text-[#7d8fa8]">/ Documentation</span>
          </div>

          <div className="flex items-center gap-6 whitespace-nowrap">
            <button
              type="button"
              onClick={onOpenLanding}
              className="text-[14px] text-[#9fb0c9] hover:text-[#f2f5fa] t-ui cursor-pointer"
            >
              Home
            </button>
            <a
              href={`https://onyx.testnets.gno.land/r/${DEPLOYER_NS}/latent/signal`}
              target="_blank"
              rel="noreferrer"
              className="hidden sm:inline-flex items-center gap-1 text-[14px] text-[#9fb0c9] hover:text-[#f2f5fa] t-ui"
            >
              Onyx realms
              <ArrowUpRight className="w-3.5 h-3.5 text-[#7d8fa8]" strokeWidth={1.5} />
            </a>
            <button
              type="button"
              onClick={() => onOpenStudio("overview")}
              className="px-3.5 py-1.5 rounded-[8px] text-[13px] font-medium bg-[#f2f5fa] text-[#070b12] hover:bg-[#dce4f0] t-ui cursor-pointer"
            >
              Open Studio
            </button>
          </div>
        </div>
      </header>

      {/* Opens directly into documentation content */}
      <div className="flex-1 max-w-[1440px] w-full mx-auto flex flex-col md:flex-row">
        {/* Left navigation — sticky below header on desktop */}
        <aside className="w-full md:w-[272px] shrink-0 md:sticky md:top-14 md:h-[calc(100vh-3.5rem)] md:overflow-y-auto border-b md:border-b-0 md:border-r border-[rgba(226,234,248,0.09)] p-5 space-y-6">
          <div className="relative">
            <Search
              className="w-4 h-4 text-[#7d8fa8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              strokeWidth={1.5}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter documentation"
              className="w-full h-9 pl-9 pr-3 rounded-[8px] bg-[#0d1320] hairline text-[13px] text-[#f2f5fa] placeholder:text-[#7d8fa8] focus:outline-none focus:border-[#4c9aff]"
            />
          </div>

          <nav className="space-y-6">
            {DOC_GROUPS.map((group) => {
              const items = filteredPages.filter((p) => p.group === group);
              if (items.length === 0) return null;
              return (
                <div key={group}>
                  <div className="px-2.5 text-[13px] font-medium text-[#7d8fa8] mb-1.5">{group}</div>
                  <div className="space-y-0.5">
                    {items.map((page) => {
                      const active = page.id === current.id;
                      return (
                        <button
                          key={page.id}
                          type="button"
                          onClick={() => onSelectDoc(page.id)}
                          className={`w-full py-1.5 px-2.5 rounded-[7px] text-left text-[13px] t-ui cursor-pointer ${
                            active
                              ? "bg-[#141d2e] text-[#f2f5fa] font-medium"
                              : "text-[#9fb0c9] hover:text-[#f2f5fa] hover:bg-[#0d1320]"
                          }`}
                        >
                          {page.title}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </nav>
        </aside>

        {/* Main reading column (strict 3-size body discipline: 28px / 15px / 13px) */}
        <article className="flex-1 min-w-0 px-6 md:px-12 py-8 md:py-10 max-w-[820px]">
          <h1 className="text-[28px] leading-[1.2] font-semibold tracking-[-0.025em] text-[#f2f5fa]">
            {current.title}
          </h1>
          <p className="mt-3 text-[15px] leading-[1.65] text-[#9fb0c9] max-w-[65ch] pb-6 border-b border-[rgba(226,234,248,0.09)]">
            {current.summary}
          </p>

          <div className="mt-8 space-y-6">
            {current.blocks.map((block, idx) => {
              if (block.type === "heading") {
                return (
                  <h2
                    key={idx}
                    id={`sec-${idx}`}
                    className="pt-4 text-[15px] font-semibold text-[#f2f5fa]"
                  >
                    {block.title}
                  </h2>
                );
              }
              if (block.type === "paragraph") {
                return (
                  <p key={idx} className="text-[15px] leading-[1.65] text-[#c3d0e4] max-w-[65ch]">
                    {block.text}
                  </p>
                );
              }
              if (block.type === "code" && block.code) {
                return (
                  <CodeBlock key={idx} code={block.code} label={block.label} lang={block.lang} />
                );
              }
              if (block.type === "list" && block.items) {
                return (
                  <ul
                    key={idx}
                    className="space-y-2.5 pl-5 list-disc marker:text-[#4c9aff] max-w-[65ch]"
                  >
                    {block.items.map((item, i) => (
                      <li key={i} className="text-[15px] leading-[1.65] text-[#c3d0e4]">
                        {item}
                      </li>
                    ))}
                  </ul>
                );
              }
              if (block.type === "table" && block.headers && block.rows) {
                return (
                  <div
                    key={idx}
                    className="rounded-[10px] bg-[#0d1320] hairline overflow-x-auto max-w-full"
                  >
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[rgba(226,234,248,0.09)] text-[13px] text-[#7d8fa8]">
                          {block.headers.map((h) => (
                            <th key={h} className="py-2.5 px-4 font-medium whitespace-nowrap">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[rgba(226,234,248,0.06)] text-[13px]">
                        {block.rows.map((row, rIdx) => (
                          <tr key={rIdx} className="hover:bg-[#141d2e]/60 t-ui">
                            {row.map((cell, cIdx) => {
                              const isShortToken = cIdx === 0 || cell.length <= 22;
                              return (
                                <td
                                  key={cIdx}
                                  className={`py-2.5 px-4 align-top tabular-nums ${
                                    isShortToken ? "whitespace-nowrap" : "min-w-[200px]"
                                  } ${
                                    cIdx === 0
                                      ? "font-mono text-[#f2f5fa]"
                                      : cIdx === row.length - 1 && cell.includes(" ")
                                        ? "text-[#9fb0c9]"
                                        : "font-mono text-[#9fb0c9]"
                                  }`}
                                >
                                  {cell}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              }
              if (block.type === "callout") {
                const borderStyle =
                  block.tone === "accent"
                    ? "border-l-2 border-l-[#4c9aff] bg-[#0d1320]"
                    : block.tone === "verified"
                      ? "border-l-2 border-l-[#44b883] bg-[#0d1320]"
                      : "border-l-2 border-l-[#7d8fa8] bg-[#0d1320]";
                return (
                  <div key={idx} className={`py-4 px-5 rounded-r-[8px] ${borderStyle}`}>
                    {block.title && (
                      <div className="text-[15px] font-medium text-[#f2f5fa] mb-1">
                        {block.title}
                      </div>
                    )}
                    <p className="text-[15px] leading-[1.65] text-[#9fb0c9] max-w-[62ch]">
                      {block.text}
                    </p>
                  </div>
                );
              }
              return null;
            })}
          </div>

          {/* Prev / Next navigation */}
          <div className="mt-12 pt-6 border-t border-[rgba(226,234,248,0.09)] flex items-center justify-between gap-4">
            {prevPage ? (
              <button
                type="button"
                onClick={() => onSelectDoc(prevPage.id)}
                className="text-left group cursor-pointer"
              >
                <div className="inline-flex items-center gap-1.5 text-[13px] text-[#7d8fa8] group-hover:text-[#9fb0c9] t-ui">
                  <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.5} />
                  Previous
                </div>
                <div className="text-[15px] font-medium text-[#f2f5fa] group-hover:text-[#66b2ff] t-ui mt-0.5">
                  {prevPage.title}
                </div>
              </button>
            ) : (
              <div />
            )}

            {nextPage ? (
              <button
                type="button"
                onClick={() => onSelectDoc(nextPage.id)}
                className="text-right group cursor-pointer"
              >
                <div className="inline-flex items-center gap-1.5 text-[13px] text-[#7d8fa8] group-hover:text-[#9fb0c9] t-ui">
                  Next
                  <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
                </div>
                <div className="text-[15px] font-medium text-[#f2f5fa] group-hover:text-[#66b2ff] t-ui mt-0.5">
                  {nextPage.title}
                </div>
              </button>
            ) : (
              <div />
            )}
          </div>
        </article>

        {/* Right outline */}
        <aside className="hidden xl:block w-[240px] shrink-0 py-10 px-5">
          <div className="sticky top-20 space-y-6">
            {headings.length > 0 && (
              <div>
                <div className="text-[13px] font-medium text-[#7d8fa8] mb-3">On this page</div>
                <ul className="space-y-2 border-l border-[rgba(226,234,248,0.09)] pl-3">
                  {current.blocks.map((b, i) =>
                    b.type === "heading" && b.title ? (
                      <li key={i}>
                        <a
                          href={`#sec-${i}`}
                          className="text-[13px] text-[#9fb0c9] hover:text-[#f2f5fa] t-ui block leading-snug"
                        >
                          {b.title}
                        </a>
                      </li>
                    ) : null
                  )}
                </ul>
              </div>
            )}

            <div className="pt-6 border-t border-[rgba(226,234,248,0.09)] space-y-2.5">
              <div className="text-[13px] font-medium text-[#f2f5fa]">Interactive prover</div>
              <p className="text-[13px] leading-[1.55] text-[#7d8fa8]">
                Generate live BN254 Groth16 proofs and test Adena transactions in Studio.
              </p>
              <button
                type="button"
                onClick={() =>
                  onOpenStudio(
                    current.id === "pool-realm"
                      ? "pool"
                      : current.id === "cli"
                        ? "vk2gno"
                        : "signal"
                  )
                }
                className="text-[13px] font-medium text-[#66b2ff] hover:text-[#f2f5fa] t-ui cursor-pointer"
              >
                Open in Studio
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
