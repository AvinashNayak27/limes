"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { fmtUsd, useLimes } from "@/context/LimesContext";
import { computeExitPayout, TRADE_FEE_BPS } from "@/lib/limesMath";
import { explorerTxUrl } from "@/lib/solanaClient";

export default function PortfolioPage() {
  const { markets, usdcBalance, positions, openPositions, closePositionEarly } = useLimes();

  const openEquity = openPositions.reduce((sum, p) => {
    const mkt = markets.find((m) => m.id === p.marketId);
    const quote = computeExitPayout(
      p.side,
      p.collateral,
      p.entryProb,
      p.leverage,
      mkt?.yesProb ?? p.entryProb,
      mkt?.lambda ?? 0.3,
      TRADE_FEE_BPS
    );
    return sum + quote.netPayout;
  }, 0);

  const realizedPnl = positions
    .filter((p) => p.status !== "open")
    .reduce((sum, p) => sum + ((p.netPayout ?? 0) - p.collateral), 0);

  return (
    <div className="space-y-6">
      <section className="border-b border-[var(--border)] pb-5">
        <div className="eyebrow mb-2 flex items-center gap-2 text-[var(--muted-fg)]">
          <span className="pulse-dot" />
          Live Solana Devnet Account
        </div>
        <h1 className="font-editorial text-4xl font-normal">Portfolio &amp; Corridors</h1>
      </section>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="eyebrow text-[var(--muted-fg)]">Total Account Value</div>
          <div className="mt-1.5 font-mono-label text-2xl font-semibold">
            {fmtUsd(usdcBalance + openEquity)}
          </div>
        </div>
        <div className="rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="eyebrow text-[var(--muted-fg)]">Available Mock USDC</div>
          <div className="mt-1.5 font-mono-label text-2xl font-semibold">{fmtUsd(usdcBalance)}</div>
        </div>
        <div className="rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="eyebrow text-[var(--muted-fg)]">Open Corridor Equity</div>
          <div className="mt-1.5 font-mono-label text-2xl font-semibold text-[var(--accent-mint)]">
            {fmtUsd(openEquity)}
          </div>
        </div>
        <div className="rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="eyebrow text-[var(--muted-fg)]">Realized PnL</div>
          <div
            className={`mt-1.5 font-mono-label text-2xl font-semibold ${
              realizedPnl >= 0 ? "text-[var(--accent-mint)]" : "text-[var(--accent-red)]"
            }`}
          >
            {realizedPnl >= 0 ? "+" : "-"}
            {fmtUsd(Math.abs(realizedPnl))}
          </div>
        </div>
      </section>

      <section className="rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-4 md:p-5">
        <div className="eyebrow mb-4 text-[var(--muted-fg)]">
          Positions ({openPositions.length} Open / {positions.length} Total)
        </div>
        {positions.length === 0 ? (
          <div className="py-10 text-center text-sm text-[var(--muted-fg)]">
            No positions yet.{" "}
            <Link href="/markets" className="text-[var(--fg)] underline">
              Explore markets
            </Link>{" "}
            to open a 1x–10x corridor.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono-label text-xs">
              <thead>
                <tr className="border-b border-[var(--border)] text-[10px] uppercase text-[var(--muted-fg)]">
                  <th className="pb-2.5 pr-4">Side</th>
                  <th className="pb-2.5 pr-4">Event</th>
                  <th className="pb-2.5 pr-4">Collateral</th>
                  <th className="pb-2.5 pr-4">Open → Close</th>
                  <th className="pb-2.5 pr-4">Corridor</th>
                  <th className="pb-2.5 pr-4">Opened At</th>
                  <th className="pb-2.5 pr-4">Payout (PnL)</th>
                  <th className="pb-2.5 text-right">Status / Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {positions.map((p) => {
                  const mkt = markets.find((m) => m.id === p.marketId);
                  const closeProb =
                    p.status === "open" ? (mkt?.yesProb ?? p.entryProb) : p.exitProb;
                  const quote = computeExitPayout(
                    p.side,
                    p.collateral,
                    p.entryProb,
                    p.leverage,
                    closeProb ?? p.entryProb,
                    mkt?.lambda ?? 0.3,
                    TRADE_FEE_BPS
                  );
                  const val = p.status === "open" ? quote.netPayout : (p.netPayout ?? 0);
                  const pnl = val - p.collateral;

                  return (
                    <tr key={p.id}>
                      <td className="py-3 pr-4">
                        <span
                          className={
                            p.side === "long"
                              ? "text-[var(--accent-mint)]"
                              : "text-[var(--accent-red)]"
                          }
                        >
                          {p.side.toUpperCase()} {p.leverage.toFixed(1)}x
                        </span>
                      </td>
                      <td className="max-w-[200px] truncate py-3 pr-4 font-sans text-sm">
                        <Link href={`/event/${p.marketSlug}`} className="hover:underline">
                          {p.marketQuestion}
                        </Link>
                      </td>
                      <td className="py-3 pr-4">{fmtUsd(p.collateral)}</td>
                      <td className="py-3 pr-4">
                        <span>{(p.entryProb * 100).toFixed(1)}¢</span>
                        <span className="mx-1 text-[var(--muted-fg)]">→</span>
                        <span className={p.status === "open" ? "text-[#0090ff]" : "text-[var(--fg)]"}>
                          {closeProb !== undefined ? `${(closeProb * 100).toFixed(1)}¢` : "—"}
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-[var(--muted-fg)]">
                        [{(p.pDown * 100).toFixed(1)}¢, {(p.pUp * 100).toFixed(1)}¢]
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4 text-[var(--muted-fg)]">
                        {p.openedAt}
                      </td>
                      <td className="py-3 pr-4">
                        <span>{fmtUsd(val)} </span>
                        <span
                          className={
                            pnl >= 0 ? "text-[var(--accent-mint)]" : "text-[var(--accent-red)]"
                          }
                        >
                          ({pnl >= 0 ? "+" : "-"}
                          {fmtUsd(Math.abs(pnl))})
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        {p.status === "open" ? (
                          <button
                            onClick={() => closePositionEarly(p.id)}
                            className="rounded-full bg-[var(--primary)] px-3 py-1 text-[11px] font-medium text-[var(--primary-fg)]"
                          >
                            Close Early
                          </button>
                        ) : (
                          <div className="inline-flex items-center gap-2">
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-[10px] uppercase ${
                                p.status === "knocked_out_win"
                                  ? "border-[#34d0b4]/40 bg-[#34d0b4]/10 text-[#34d0b4]"
                                  : p.status === "knocked_out_loss"
                                    ? "border-[#f05252]/40 bg-[#f05252]/10 text-[#f05252]"
                                    : "border-[var(--border)] text-[var(--muted-fg)]"
                              }`}
                            >
                              {p.status.replaceAll("_", " ")}
                            </span>
                            {p.settleTxSig && (
                              <a
                                href={explorerTxUrl(p.settleTxSig)}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-0.5 text-[11px] text-[#0090ff] hover:underline"
                              >
                                Orb <ArrowUpRight className="h-3 w-3" />
                              </a>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
