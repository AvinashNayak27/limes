"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowDownRight,
  ArrowLeft,
  ArrowUpRight,
  Flame,
  RefreshCw,
  Zap,
} from "lucide-react";
import { CorridorChart } from "@/components/CorridorChart";
import { fmtUsd, useLimes } from "@/context/LimesContext";
import {
  computeCorridor,
  computeExitPayout,
  computeMaxProfit,
  Side,
  TRADE_FEE_BPS,
} from "@/lib/limesMath";

export default function EventTradePage() {
  const params = useParams<{ slug: string }>();
  const {
    markets,
    usdcBalance,
    positions,
    openPosition,
    closePositionEarly,
    applyOracleShock,
    updateMarketLambda,
  } = useLimes();

  const market = useMemo(
    () => markets.find((m) => m.slug === params.slug) ?? markets[0] ?? null,
    [markets, params.slug]
  );

  const [side, setSide] = useState<Side>("long");
  const [collateralInput, setCollateralInput] = useState<string>("500");
  const [leverage, setLeverage] = useState<number>(5);
  const [feedback, setFeedback] = useState<string | null>(null);

  const collateralNum = Math.max(0, Number(collateralInput) || 0);
  const prob = market?.yesProb ?? 0.5;
  const bounds = useMemo(() => computeCorridor(prob, leverage), [prob, leverage]);
  const maxProfit = useMemo(
    () => (collateralNum > 0 ? computeMaxProfit(side, collateralNum, prob) : 0),
    [side, collateralNum, prob]
  );

  const marketPositions = useMemo(
    () => (market ? positions.filter((p) => p.marketId === market.id) : []),
    [positions, market]
  );

  if (!market) {
    return (
      <div className="rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-8 text-sm text-[var(--muted-fg)]">
        Loading event market...
      </div>
    );
  }

  const onSubmit = () => {
    const res = openPosition(market, side, collateralNum, leverage);
    if (!res.ok) {
      setFeedback(res.error ?? "Order rejected");
    } else {
      setFeedback(`Opened ${leverage.toFixed(1)}x ${side.toUpperCase()} corridor.`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/markets"
          className="inline-flex items-center gap-1.5 text-xs text-[var(--muted-fg)] transition hover:text-[var(--fg)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Markets
        </Link>
        <span className="eyebrow rounded-[6px] border border-[var(--border)] px-2 py-0.5 text-[10px] text-[var(--muted-fg)]">
          {market.category} · {market.source}
        </span>
      </div>

      {/* Polymarket 2-Column Event Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 8 cols: Header + Chart + Jump Stress Lab + Open Corridors */}
        <div className="space-y-5 lg:col-span-8">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <h1 className="font-editorial text-3xl font-normal leading-tight md:text-4xl">
                {market.question}
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-3 font-mono-label text-xs text-[var(--muted-fg)]">
                <span>Vol ${(market.volumeUsd / 1e6).toFixed(1)}M</span>
                <span>·</span>
                <span>Jump Weight λ = {market.lambda.toFixed(2)}</span>
              </div>
            </div>
            <div className="shrink-0 font-mono-label sm:text-right">
              <div className="text-3xl font-semibold text-[var(--fg)]">
                {(market.yesProb * 100).toFixed(1)}¢
              </div>
              <div className="text-xs text-[var(--muted-fg)]">
                NO {((1 - market.yesProb) * 100).toFixed(1)}¢
              </div>
            </div>
          </div>

          <CorridorChart
            history={market.history}
            currentProb={market.yesProb}
            pDown={bounds.pDown}
            pUp={bounds.pUp}
            side={side}
            leverage={leverage}
          />

          {/* Jump-to-Resolution Stress Simulator */}
          <div className="rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="eyebrow flex items-center gap-2 text-[var(--fg)]">
                <span className="pulse-dot" />
                Jump-to-Resolution Solvency Lab
              </div>
              <div className="flex items-center gap-2 font-mono-label text-xs text-[var(--muted-fg)]">
                <span>λ:</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={market.lambda}
                  onChange={(e) => updateMarketLambda(market.id, Number(e.target.value))}
                  className="w-24"
                />
                <span className="w-8 text-[var(--fg)]">{market.lambda.toFixed(2)}</span>
              </div>
            </div>
            <p className="mt-1.5 text-xs text-[var(--muted-fg)]">
              Simulate an instant binary resolution jump on this market. Every breached corridor
              auto-settles with <span className="font-mono-label text-[var(--accent-mint)]">$0.00</span>{" "}
              protocol bad debt.
            </p>
            <div className="mt-3.5 flex flex-wrap gap-2">
              <button
                onClick={() =>
                  applyOracleShock(
                    market.id,
                    Math.max(0.01, market.yesProb - 0.2),
                    "ORACLE -20¢"
                  )
                }
                className="inline-flex items-center gap-1 rounded-full border border-[#f05252]/35 bg-[#f05252]/10 px-3 py-1.5 font-mono-label text-xs font-medium text-[#f05252] transition hover:bg-[#f05252]/20"
              >
                -20¢
              </button>
              <button
                onClick={() =>
                  applyOracleShock(
                    market.id,
                    Math.max(0.01, market.yesProb - 0.1),
                    "ORACLE -10¢"
                  )
                }
                className="inline-flex items-center gap-1 rounded-full border border-[#f05252]/35 bg-[#f05252]/10 px-3 py-1.5 font-mono-label text-xs font-medium text-[#f05252] transition hover:bg-[#f05252]/20"
              >
                -10¢
              </button>
              <button
                onClick={() =>
                  applyOracleShock(
                    market.id,
                    Math.min(0.99, market.yesProb + 0.1),
                    "ORACLE +10¢"
                  )
                }
                className="inline-flex items-center gap-1 rounded-full border border-[#34d0b4]/35 bg-[#34d0b4]/10 px-3 py-1.5 font-mono-label text-xs font-medium text-[#34d0b4] transition hover:bg-[#34d0b4]/20"
              >
                +10¢
              </button>
              <button
                onClick={() =>
                  applyOracleShock(
                    market.id,
                    Math.min(0.99, market.yesProb + 0.2),
                    "ORACLE +20¢"
                  )
                }
                className="inline-flex items-center gap-1 rounded-full border border-[#34d0b4]/35 bg-[#34d0b4]/10 px-3 py-1.5 font-mono-label text-xs font-medium text-[#34d0b4] transition hover:bg-[#34d0b4]/20"
              >
                +20¢
              </button>
              <button
                onClick={() => applyOracleShock(market.id, 0, "CRASH 0¢ & RESOLVE NO")}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#f05252]/50 bg-[#f05252]/15 px-3.5 py-1.5 text-xs font-medium text-[#f05252] transition hover:bg-[#f05252]/25"
              >
                <ArrowDownRight className="h-3.5 w-3.5" />
                Crash → 0¢ &amp; Resolve
              </button>
              <button
                onClick={() => applyOracleShock(market.id, 1, "SPIKE 100¢ & RESOLVE YES")}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#34d0b4]/50 bg-[#34d0b4]/15 px-3.5 py-1.5 text-xs font-medium text-[#34d0b4] transition hover:bg-[#34d0b4]/25"
              >
                <ArrowUpRight className="h-3.5 w-3.5" />
                Spike → 100¢ &amp; Resolve
              </button>
              <button
                onClick={() => applyOracleShock(market.id, 0.52, "RESET ODDS")}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] px-3.5 py-1.5 text-xs text-[var(--muted-fg)] transition hover:text-[var(--fg)]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reset 52¢
              </button>
            </div>
          </div>

          {/* Positions on this Market */}
          <div className="rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-4">
            <div className="eyebrow mb-3 text-[var(--muted-fg)]">
              Your Corridors on This Event ({marketPositions.length})
            </div>
            {marketPositions.length === 0 ? (
              <p className="text-xs text-[var(--muted-fg)]">
                No positions on this market yet. Open a 1x–10x corridor in the trade ticket.
              </p>
            ) : (
              <div className="space-y-2">
                {marketPositions.map((p) => {
                  const quote = computeExitPayout(
                    p.side,
                    p.collateral,
                    p.entryProb,
                    p.leverage,
                    p.status === "open" ? market.yesProb : (p.exitProb ?? market.yesProb),
                    market.lambda,
                    TRADE_FEE_BPS
                  );
                  const val = p.status === "open" ? quote.netPayout : (p.netPayout ?? 0);
                  const pnl = val - p.collateral;
                  return (
                    <div
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[var(--border)] bg-[var(--bg)] p-3 font-mono-label text-xs"
                    >
                      <div>
                        <span
                          className={
                            p.side === "long" ? "text-[var(--accent-mint)]" : "text-[var(--accent-red)]"
                          }
                        >
                          {p.side.toUpperCase()} {p.leverage.toFixed(1)}x
                        </span>
                        <span className="ml-2 text-[var(--muted-fg)]">
                          {fmtUsd(p.collateral)} · [{(p.pDown * 100).toFixed(1)}¢,{" "}
                          {(p.pUp * 100).toFixed(1)}¢]
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className={pnl >= 0 ? "text-[var(--accent-mint)]" : "text-[var(--accent-red)]"}>
                          {fmtUsd(val)} ({pnl >= 0 ? "+" : ""}
                          {fmtUsd(pnl)})
                        </span>
                        {p.status === "open" ? (
                          <button
                            onClick={() => closePositionEarly(p.id)}
                            className="rounded-full bg-[var(--primary)] px-3 py-1 text-[11px] font-medium text-[var(--primary-fg)]"
                          >
                            Close
                          </button>
                        ) : (
                          <span className="rounded-full border border-[var(--border)] px-2.5 py-0.5 text-[10px] uppercase text-[var(--muted-fg)]">
                            {p.status.replaceAll("_", " ")}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right 4 cols: Sticky Polymarket-Style Order Ticket */}
        <div className="lg:col-span-4">
          <div className="sticky top-20 rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="mb-4 flex items-center justify-between">
              <span className="eyebrow text-[var(--muted-fg)]">Corridor Ticket</span>
              <span className="inline-flex items-center gap-1 font-mono-label text-[11px] text-[var(--accent-mint)]">
                <Flame className="h-3 w-3" /> $0 Bad Debt
              </span>
            </div>

            {/* Long / Short Toggle */}
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setSide("long")}
                className={`rounded-[10px] border py-2.5 font-mono-label text-xs font-medium transition ${
                  side === "long"
                    ? "border-[#34d0b4]/50 bg-[#34d0b4]/15 text-[#34d0b4]"
                    : "border-[var(--border)] text-[var(--muted-fg)] hover:text-[var(--fg)]"
                }`}
              >
                Long Yes · {(prob * 100).toFixed(0)}¢
              </button>
              <button
                onClick={() => setSide("short")}
                className={`rounded-[10px] border py-2.5 font-mono-label text-xs font-medium transition ${
                  side === "short"
                    ? "border-[#f05252]/50 bg-[#f05252]/15 text-[#f05252]"
                    : "border-[var(--border)] text-[var(--muted-fg)] hover:text-[var(--fg)]"
                }`}
              >
                Short Yes · {((1 - prob) * 100).toFixed(0)}¢
              </button>
            </div>

            {/* Collateral Input + Quick Chips */}
            <div className="mt-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-[var(--muted-fg)]">
                <span>Amount (USDC)</span>
                <span className="font-mono-label">Avail {fmtUsd(usdcBalance)}</span>
              </div>
              <input
                type="number"
                min={1}
                step={50}
                value={collateralInput}
                onChange={(e) => setCollateralInput(e.target.value)}
                className="w-full rounded-[10px] border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 font-mono-label text-base text-[var(--fg)] focus:border-[var(--border-strong)] focus:outline-none"
              />
              <div className="grid grid-cols-4 gap-1.5 font-mono-label text-[11px]">
                {[100, 250, 500, 1000].map((amt) => (
                  <button
                    key={amt}
                    onClick={() => setCollateralInput(String(amt))}
                    className="rounded-[6px] border border-[var(--border)] py-1 text-[var(--muted-fg)] transition hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                  >
                    ${amt}
                  </button>
                ))}
              </div>
            </div>

            {/* Leverage Slider */}
            <div className="mt-5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--muted-fg)]">Leverage</span>
                <span className="font-mono-label text-sm font-semibold text-[var(--fg)]">
                  {leverage.toFixed(1)}x
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                step={0.5}
                value={leverage}
                onChange={(e) => setLeverage(Number(e.target.value))}
                className="w-full"
              />
              <div className="flex justify-between font-mono-label text-[10px] text-[var(--muted-fg)]">
                <span>1x Spot</span>
                <span>5x</span>
                <span>10x Max</span>
              </div>
            </div>

            {/* Corridor Summary */}
            <div className="mt-5 space-y-2 rounded-[12px] border border-[var(--border)] bg-[var(--bg)] p-3.5 font-mono-label text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--muted-fg)]">Knock-Out Loss</span>
                <span className="text-[var(--accent-red)]">
                  {((side === "long" ? bounds.pDown : bounds.pUp) * 100).toFixed(1)}¢ (-100%)
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--muted-fg)]">Cap Take-Profit</span>
                <span className="text-[var(--accent-mint)]">
                  {((side === "long" ? bounds.pUp : bounds.pDown) * 100).toFixed(1)}¢ (+
                  {collateralNum > 0 ? ((maxProfit / collateralNum) * 100).toFixed(0) : 0}%)
                </span>
              </div>
              <div className="flex justify-between border-t border-[var(--border)] pt-2">
                <span className="text-[var(--muted-fg)]">Vault Reserve Lock</span>
                <span>{fmtUsd(maxProfit)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--muted-fg)]">Martingale Jump EV</span>
                <span className="text-[var(--accent-mint)]">0.00%</span>
              </div>
            </div>

            {feedback && (
              <div className="mt-3 rounded-[8px] border border-[var(--border)] bg-[var(--surface-raised)] px-3 py-2 text-xs text-[var(--fg)]">
                {feedback}
              </div>
            )}

            {/* Flat Primary Pill CTA (Ridge STYLE.md) */}
            <button
              onClick={onSubmit}
              className="mt-4 w-full rounded-full bg-[var(--primary)] py-3 text-sm font-medium text-[var(--primary-fg)] transition hover:opacity-90"
            >
              Open {leverage.toFixed(1)}x {side === "long" ? "Long Yes" : "Short Yes"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
