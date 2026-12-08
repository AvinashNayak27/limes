"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { ArrowUpRight, Search, ShieldCheck } from "lucide-react";
import { fmtUsd, useLimes } from "@/context/LimesContext";
import type { MarketCategory } from "@/app/api/markets/route";

const FILTER_PILLS: Array<"All" | MarketCategory> = [
  "All",
  "Crypto",
  "Macro",
  "Politics",
  "Tech",
  "Sports",
];

function MiniSparkline({ data }: { data: number[] }) {
  const w = 88;
  const h = 28;
  const min = Math.min(...data, 0.05);
  const max = Math.max(...data, 0.95);
  const span = Math.max(0.05, max - min);
  const d = data
    .map((p, i) => {
      const x = (i / Math.max(1, data.length - 1)) * w;
      const y = h - ((p - min) / span) * (h - 4) - 2;
      return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="shrink-0">
      <path d={d} fill="none" stroke="#0090ff" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export default function MarketsPage() {
  const {
    markets,
    loadingMarkets,
    searchQuery,
    setSearchQuery,
    activeCategory,
    setActiveCategory,
    lpTotalAssets,
    totalReservedProfit,
    openPositions,
  } = useLimes();

  const filtered = useMemo(() => {
    return markets.filter((m) => {
      const catOk = activeCategory === "All" || m.category === activeCategory;
      const qOk =
        !searchQuery.trim() ||
        m.question.toLowerCase().includes(searchQuery.trim().toLowerCase()) ||
        m.category.toLowerCase().includes(searchQuery.trim().toLowerCase());
      return catOk && qOk;
    });
  }, [markets, activeCategory, searchQuery]);

  return (
    <div className="space-y-6">
      <section className="flex flex-col justify-between gap-4 border-b border-[var(--border)] pb-5 md:flex-row md:items-end">
        <div>
          <div className="eyebrow mb-1.5 flex items-center gap-2 text-[var(--muted-fg)]">
            <span className="pulse-dot" />
            Live Prediction Markets
          </div>
          <h1 className="font-editorial text-3xl font-normal md:text-4xl">
            Explore Corridors
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-4 font-mono-label text-xs">
          <div>
            <div className="text-[10px] uppercase text-[var(--muted-fg)]">Vault TVL</div>
            <div className="mt-0.5 text-sm font-medium">{fmtUsd(lpTotalAssets)}</div>
          </div>
          <div className="h-7 w-px bg-[var(--border)]" />
          <div>
            <div className="text-[10px] uppercase text-[var(--muted-fg)]">Locked Reserves</div>
            <div className="mt-0.5 text-sm font-medium">{fmtUsd(totalReservedProfit)}</div>
          </div>
          <div className="h-7 w-px bg-[var(--border)]" />
          <div>
            <div className="text-[10px] uppercase text-[var(--muted-fg)]">Bad Debt</div>
            <div className="mt-0.5 text-sm font-medium text-[var(--accent-mint)]">$0.00</div>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <div className="relative md:hidden">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted-fg)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search markets..."
            className="w-full rounded-full border border-[var(--border)] bg-[var(--surface)] py-2 pl-10 pr-4 text-sm text-[var(--fg)] placeholder:text-[var(--muted-fg)] focus:border-[var(--border-strong)] focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {FILTER_PILLS.map((pill) => {
              const active = activeCategory === pill;
              return (
                <button
                  key={pill}
                  onClick={() => setActiveCategory(pill)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                    active
                      ? "bg-[var(--primary)] text-[var(--primary-fg)]"
                      : "border border-[var(--border)] text-[var(--muted-fg)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                  }`}
                >
                  {pill === "All" ? "Trending" : pill}
                </button>
              );
            })}
          </div>
          {openPositions.length > 0 && (
            <Link
              href="/portfolio"
              className="hidden shrink-0 items-center gap-1.5 rounded-full border border-[var(--border)] px-3 py-1.5 font-mono-label text-xs text-[var(--accent-mint)] hover:border-[var(--border-strong)] sm:flex"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {openPositions.length} Open
            </Link>
          )}
        </div>
      </section>

      {loadingMarkets ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="h-48 animate-pulse rounded-[16px] border border-[var(--border)] bg-[var(--surface)]"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-10 text-center text-sm text-[var(--muted-fg)]">
          No markets match &ldquo;{searchQuery}&rdquo;. Try another filter.
        </div>
      ) : (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((m) => {
            const yesCents = (m.yesProb * 100).toFixed(0);
            const noCents = ((1 - m.yesProb) * 100).toFixed(0);
            return (
              <Link
                key={m.id}
                href={`/event/${m.slug}`}
                className="group flex flex-col justify-between rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-4 transition hover:border-[var(--border-strong)] hover:bg-[var(--surface-raised)]/50"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="eyebrow rounded-[6px] border border-[var(--border)] px-2 py-0.5 text-[10px] text-[var(--muted-fg)]">
                      {m.category}
                    </span>
                    <span className="font-mono-label text-[11px] text-[var(--muted-fg)]">
                      Up to 10x
                    </span>
                  </div>

                  <div className="mt-3 flex items-start justify-between gap-3">
                    <h2 className="line-clamp-2 text-[15px] font-medium leading-snug text-[var(--fg)] group-hover:underline">
                      {m.question}
                    </h2>
                    <div className="shrink-0 text-right font-mono-label">
                      <div className="text-lg font-semibold text-[var(--fg)]">{yesCents}%</div>
                      <div className="text-[10px] text-[var(--muted-fg)]">chance</div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 space-y-3">
                  <div className="grid grid-cols-2 gap-2 font-mono-label text-xs">
                    <div className="flex items-center justify-between rounded-[8px] border border-[#34d0b4]/25 bg-[#34d0b4]/10 px-3 py-2 text-[#34d0b4]">
                      <span>Long Yes</span>
                      <span className="font-semibold">{yesCents}¢</span>
                    </div>
                    <div className="flex items-center justify-between rounded-[8px] border border-[#f05252]/25 bg-[#f05252]/10 px-3 py-2 text-[#f05252]">
                      <span>Short Yes</span>
                      <span className="font-semibold">{noCents}¢</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-[var(--border)] pt-2.5 text-[11px] text-[var(--muted-fg)]">
                    <div className="flex items-center gap-2 font-mono-label">
                      <span>${(m.volumeUsd / 1e6).toFixed(1)}M Vol</span>
                      <span>·</span>
                      <span>λ {m.lambda.toFixed(2)}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <MiniSparkline data={m.history} />
                      <ArrowUpRight className="h-3.5 w-3.5 opacity-60 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
                    </div>
                  </div>
                </div>
              </Link>
            );
          })}
        </section>
      )}
    </div>
  );
}
