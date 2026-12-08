"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, ShieldCheck } from "lucide-react";
import { computeCorridor, computeMaxProfit } from "@/lib/limesMath";

interface DemoScene {
  id: number;
  tab: string;
  eyebrow: string;
  headline: string;
  narration: string;
  path: number[];
  highlight: "setup" | "target" | "upside" | "risk" | "calc";
}

const SCENES: DemoScene[] = [
  {
    id: 0,
    tab: "01 Challenge",
    eyebrow: "The $1,000 Trading Challenge",
    headline: "Same $1,000. Same 50¢ → 60¢ thesis.",
    narration:
      "You believe YES odds will rise from 50¢ to 60¢. On Polymarket you lock all $1,000. On LIMES you commit just $200 at 5x—keeping $800 free in USDC while holding the exact same $1,000 directional exposure.",
    path: [0.5, 0.5, 0.505, 0.498, 0.5],
    highlight: "setup",
  },
  {
    id: 1,
    tab: "02 50¢ → 60¢",
    eyebrow: "Capital Efficiency in Action",
    headline: "Same +$200 profit. 80% less committed capital.",
    narration:
      "As YES odds climb from 50¢ to 60¢, Polymarket earns +$200 (+20% on $1,000). LIMES hits its 60¢ corridor cap and earns the exact same +$200 (+100% on $200 collateral)—with $800 never put at risk.",
    path: [0.5, 0.515, 0.535, 0.55, 0.575, 0.59, 0.6],
    highlight: "target",
  },
  {
    id: 2,
    tab: "03 Beyond 60¢",
    eyebrow: "Honest Trade-Off: The Profit Cap",
    headline: "Polymarket keeps running. LIMES caps at 60¢.",
    narration:
      "If odds keep surging to 70¢, 80¢, or 100¢, Polymarket spot keeps compounding up to +$1,000. LIMES auto-settles at its 60¢ profit cap (+$200). Own the outcome on Polymarket; trade the move on LIMES.",
    path: [0.5, 0.55, 0.6, 0.68, 0.76, 0.85, 1.0],
    highlight: "upside",
  },
  {
    id: 3,
    tab: "04 Risk & 40¢",
    eyebrow: "Predefined Corridor & Zero Bad Debt",
    headline: "Touch 40¢ and you're knocked out. Never insolvent.",
    narration:
      "At 5x from 50¢, your corridor is 40¢–60¢. Touching 40¢ settles your $200 collateral to $0—even if the event later recovers. Even on an instant crash to 0¢, your $800 stays safe and protocol bad debt is $0.00.",
    path: [0.5, 0.48, 0.45, 0.42, 0.4, 0.22, 0.0],
    highlight: "risk",
  },
  {
    id: 4,
    tab: "05 Calculator",
    eyebrow: "Interactive Live Comparison",
    headline: "Test your own collateral, target, and leverage.",
    narration:
      "Dial any collateral amount, entry probability, target probability, and LIMES leverage to see the exact corridor bounds and side-by-side Polymarket (1x) vs. LIMES (capital × leverage) payoff.",
    path: [0.5, 0.53, 0.56, 0.6],
    highlight: "calc",
  },
];

const PAYOFF_TABLE = [
  { odds: "55¢", poly: "+$100", limes: "+$100" },
  { odds: "60¢", poly: "+$200", limes: "+$200 (Cap)" },
  { odds: "70¢", poly: "+$400", limes: "+$200 (Cap)" },
  { odds: "80¢", poly: "+$600", limes: "+$200 (Cap)" },
  { odds: "100¢", poly: "+$1,000", limes: "+$200 (Cap)" },
];

function fmtSignedUsd(n: number): string {
  const sign = n > 0 ? "+" : n < 0 ? "-" : "";
  return `${sign}$${Math.abs(n).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function LimesComparisonDemo() {
  const [step, setStep] = useState<number>(0);
  const [playing, setPlaying] = useState<boolean>(true);
  const [frameIdx, setFrameIdx] = useState<number>(0);

  // Interactive calculator state (Scene 5)
  const [capital, setCapital] = useState<number>(1000);
  const [entryCents, setEntryCents] = useState<number>(50);
  const [targetCents, setTargetCents] = useState<number>(60);
  const [calcLev, setCalcLev] = useState<number>(5);

  const scene = SCENES[step];

  // Reset animation progress when scene changes
  useEffect(() => {
    setFrameIdx(0);
  }, [step]);

  // Animate probability frames within active scene
  useEffect(() => {
    if (!playing || scene.highlight === "calc") return;
    const interval = setInterval(() => {
      setFrameIdx((prev) => {
        if (prev < scene.path.length - 1) return prev + 1;
        return prev;
      });
    }, 520);
    return () => clearInterval(interval);
  }, [playing, scene]);

  // Auto-advance scenes when playing
  useEffect(() => {
    if (!playing || scene.highlight === "calc") return;
    if (frameIdx < scene.path.length - 1) return;
    const timer = setTimeout(() => {
      setStep((s) => (s < 3 ? s + 1 : 0));
    }, 2800);
    return () => clearTimeout(timer);
  }, [playing, frameIdx, scene]);

  // Keyboard arrow navigation (BitRepo demo UX)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === "ArrowRight") {
        setPlaying(false);
        setStep((s) => Math.min(SCENES.length - 1, s + 1));
      } else if (e.key === "ArrowLeft") {
        setPlaying(false);
        setStep((s) => Math.max(0, s - 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const currentProb = scene.path[Math.min(frameIdx, scene.path.length - 1)] ?? 0.5;
  const visiblePath = scene.path.slice(0, Math.max(1, frameIdx + 1));

  // Illustrative $1,000 challenge live PnL for scenes 0..3 (50c entry, 5x, $200 collateral, [40c, 60c])
  const polyPnl = (1000 / 0.5) * (currentProb - 0.5);
  const limesKnockedLoss = currentProb <= 0.4;
  const limesKnockedWin = currentProb >= 0.6;
  const limesPnl = limesKnockedLoss
    ? -200
    : limesKnockedWin
      ? 200
      : (200 / 0.1) * (currentProb - 0.5);

  // Interactive calculator math (Scene 4): deploys full `capital` as collateral -> `capital * L` exposure
  const calc = useMemo(() => {
    const p0 = Math.min(0.95, Math.max(0.05, entryCents / 100));
    const pT = Math.min(1, Math.max(0, targetCents / 100));
    const L = Math.min(10, Math.max(1, calcLev));
    const bounds = computeCorridor(p0, L);
    const limesCollateral = capital;
    const limesExposure = capital * L;
    const maxProfit = computeMaxProfit("long", limesCollateral, p0);

    const polyShares = capital / p0;
    const polyProfit = polyShares * (pT - p0);

    let limesProfit: number;
    let limesStatus = "Inside corridor";
    if (pT <= bounds.pDown + 1e-9) {
      limesProfit = -limesCollateral;
      limesStatus = "Knocked out (loss)";
    } else if (pT >= bounds.pUp - 1e-9) {
      limesProfit = maxProfit;
      limesStatus = "Profit cap reached";
    } else if (pT >= p0) {
      limesProfit = (maxProfit * (pT - p0)) / (bounds.pUp - p0);
    } else {
      limesProfit = -limesCollateral * ((p0 - pT) / (p0 - bounds.pDown));
    }

    return {
      bounds,
      limesCollateral,
      limesExposure,
      polyProfit,
      limesProfit,
      limesStatus,
    };
  }, [capital, entryCents, targetCents, calcLev]);

  // SVG chart helper for scenes 0..3
  const svgW = 540;
  const svgH = 210;
  const padL = 38;
  const padR = 54;
  const padT = 16;
  const padB = 18;
  const innerW = svgW - padL - padR;
  const innerH = svgH - padT - padB;
  const yOf = (p: number) => padT + (1 - Math.min(1, Math.max(0, p))) * innerH;
  const xOf = (i: number) =>
    padL + (scene.path.length <= 1 ? innerW : (i / (scene.path.length - 1)) * innerW);

  const lineD = visiblePath
    .map((p, i) => `${i === 0 ? "M" : "L"} ${xOf(i).toFixed(1)} ${yOf(p).toFixed(1)}`)
    .join(" ");

  return (
    <section className="border-t border-white/[0.08] bg-[#0f0f0f] py-16 md:py-24">
      <div className="mx-auto max-w-[1352px] px-5 md:px-8">
        {/* Section Header + Core Marketing Positioning */}
        <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <div className="eyebrow mb-2.5 flex items-center gap-2 text-[#a8a8a8]">
              <span className="pulse-dot" />
              Interactive Walkthrough · The $1,000 Challenge
            </div>
            <h2 className="font-editorial text-4xl font-normal leading-tight text-white md:text-5xl">
              Polymarket lets you own the outcome.{" "}
              <span className="italic">LIMES lets you trade the movement.</span>
            </h2>
          </div>

          <div className="flex items-center gap-2 font-mono-label text-xs text-[#a8a8a8]">
            <span className="hidden sm:inline">← → to step</span>
            <button
              onClick={() => setPlaying((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.14] px-3.5 py-1.5 text-white transition hover:border-white/35"
            >
              {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {playing ? "Pause" : "Auto-Play"}
            </button>
          </div>
        </div>

        {/* BitRepo-style Frosted Interactive Deck */}
        <div className="overflow-hidden rounded-[20px] border border-white/[0.09] bg-white/[0.02] backdrop-blur-[20px]">
          {/* Stepper Bar */}
          <div className="flex items-center justify-between gap-2 overflow-x-auto border-b border-white/[0.08] px-4 py-3">
            <div className="flex gap-1.5">
              {SCENES.map((s) => {
                const active = s.id === step;
                return (
                  <button
                    key={s.id}
                    onClick={() => {
                      setPlaying(false);
                      setStep(s.id);
                    }}
                    className={`shrink-0 rounded-full px-3.5 py-1.5 font-mono-label text-[11px] transition ${
                      active
                        ? "bg-white font-medium text-black"
                        : "text-[#a8a8a8] hover:bg-white/[0.05] hover:text-white"
                    }`}
                  >
                    {s.tab}
                  </button>
                );
              })}
            </div>
            <span className="hidden shrink-0 font-mono-label text-[11px] text-[#a8a8a8] md:inline">
              {step + 1} of {SCENES.length}
            </span>
          </div>

          {/* Animated Stage */}
          <div className="grid grid-cols-1 gap-8 p-5 md:p-8 lg:grid-cols-12">
            {/* Left Narration & Story Controls */}
            <div className="flex flex-col justify-between space-y-6 lg:col-span-5">
              <div>
                <div className="eyebrow text-[#f47920]">{scene.eyebrow}</div>
                <h3 className="font-editorial mt-2 text-3xl font-normal leading-tight text-white md:text-4xl">
                  {scene.headline}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-[#a8a8a8] md:text-[15px]">
                  {scene.narration}
                </p>

                {/* Step 3 Payoff Table */}
                {scene.highlight === "upside" && (
                  <div className="mt-5 overflow-hidden rounded-[12px] border border-white/[0.08] bg-[#141414]">
                    <table className="w-full text-left font-mono-label text-xs">
                      <thead>
                        <tr className="border-b border-white/[0.08] text-[10px] uppercase text-[#a8a8a8]">
                          <th className="px-3 py-2">YES Odds</th>
                          <th className="px-3 py-2">Polymarket ($1k)</th>
                          <th className="px-3 py-2 text-[#34d0b4]">LIMES ($200 · 5x)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06]">
                        {PAYOFF_TABLE.map((row) => (
                          <tr key={row.odds}>
                            <td className="px-3 py-1.5 text-white">{row.odds}</td>
                            <td className="px-3 py-1.5 text-[#a8a8a8]">{row.poly}</td>
                            <td className="px-3 py-1.5 text-[#34d0b4]">{row.limes}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Prev / Next Controls */}
              <div className="flex items-center justify-between border-t border-white/[0.08] pt-4">
                <button
                  onClick={() => {
                    setPlaying(false);
                    setStep((s) => Math.max(0, s - 1));
                  }}
                  disabled={step === 0}
                  className="inline-flex items-center gap-1 rounded-full border border-white/[0.12] px-4 py-1.5 text-xs text-white transition hover:border-white/30 disabled:opacity-30"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Back
                </button>
                <div className="flex gap-1.5">
                  {SCENES.map((s) => (
                    <span
                      key={s.id}
                      className={`h-1.5 rounded-full transition-all ${
                        s.id === step ? "w-6 bg-white" : "w-1.5 bg-white/20"
                      }`}
                    />
                  ))}
                </div>
                <button
                  onClick={() => {
                    setPlaying(false);
                    setStep((s) => (s + 1) % SCENES.length);
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-white px-4 py-1.5 text-xs font-medium text-black transition hover:bg-neutral-200"
                >
                  {step === SCENES.length - 1 ? "Restart" : "Next"}
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Right Animated Visual Stage OR Interactive Mini-Calculator */}
            <div className="lg:col-span-7">
              {scene.highlight !== "calc" ? (
                <div className="space-y-4">
                  {/* Live Animated SVG Corridor Chart */}
                  <div className="rounded-[14px] border border-white/[0.08] bg-[#141414] p-4">
                    <div className="mb-2 flex items-center justify-between font-mono-label text-[11px]">
                      <span className="text-[#a8a8a8]">
                        LIMES 5x Corridor: <span className="text-white">[40¢, 60¢]</span>
                      </span>
                      <span className="rounded-full bg-[#0090ff]/20 px-2.5 py-0.5 font-semibold text-[#0090ff]">
                        Live Odds: {(currentProb * 100).toFixed(0)}¢
                      </span>
                    </div>

                    <svg viewBox={`0 0 ${svgW} ${svgH}`} className="h-auto w-full select-none">
                      {[0, 0.25, 0.4, 0.5, 0.6, 0.75, 1].map((t) => {
                        const y = yOf(t);
                        const isCap = t === 0.6;
                        const isKo = t === 0.4;
                        return (
                          <g key={t}>
                            <line
                              x1={padL}
                              y1={y}
                              x2={svgW - padR}
                              y2={y}
                              stroke={isCap ? "#34d0b4" : isKo ? "#f05252" : "#ffffff"}
                              strokeOpacity={isCap || isKo ? 0.65 : 0.08}
                              strokeDasharray={isCap || isKo ? "5 3" : "2 4"}
                              strokeWidth={isCap || isKo ? 1.4 : 1}
                            />
                            <text
                              x={padL - 8}
                              y={y + 3.5}
                              textAnchor="end"
                              fill={isCap ? "#34d0b4" : isKo ? "#f05252" : "#777777"}
                              className="font-mono-label text-[10px]"
                            >
                              {Math.round(t * 100)}¢
                            </text>
                          </g>
                        );
                      })}

                      {/* Shaded [40c, 60c] Corridor */}
                      <rect
                        x={padL}
                        y={yOf(0.6)}
                        width={innerW}
                        height={yOf(0.4) - yOf(0.6)}
                        fill="rgba(52, 208, 180, 0.1)"
                      />
                      <text
                        x={svgW - padR + 6}
                        y={yOf(0.6) + 3.5}
                        fill="#34d0b4"
                        className="font-mono-label text-[10px]"
                      >
                        CAP 60¢
                      </text>
                      <text
                        x={svgW - padR + 6}
                        y={yOf(0.4) + 3.5}
                        fill="#f05252"
                        className="font-mono-label text-[10px]"
                      >
                        KO 40¢
                      </text>

                      {/* Animated Path */}
                      <path
                        d={lineD}
                        fill="none"
                        stroke="#0090ff"
                        strokeWidth={2.4}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <circle
                        cx={xOf(visiblePath.length - 1)}
                        cy={yOf(currentProb)}
                        r={5}
                        fill="#0090ff"
                        stroke="#141414"
                        strokeWidth={2}
                      />
                    </svg>
                  </div>

                  {/* Side-by-Side Live Scoreboard */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {/* Polymarket Card */}
                    <div className="rounded-[14px] border border-white/[0.08] bg-[#141414] p-4">
                      <div className="flex items-center justify-between">
                        <span className="eyebrow text-[#a8a8a8]">Polymarket (Spot 1x)</span>
                        <span className="font-mono-label text-[11px] text-[#a8a8a8]">
                          $1,000 Locked
                        </span>
                      </div>
                      <div
                        className={`mt-2 font-mono-label text-2xl font-semibold ${
                          polyPnl > 0
                            ? "text-[#34d0b4]"
                            : polyPnl < 0
                              ? "text-[#f05252]"
                              : "text-white"
                        }`}
                      >
                        {fmtSignedUsd(polyPnl)}
                      </div>
                      <div className="mt-1 font-mono-label text-[11px] text-[#a8a8a8]">
                        2,000 YES shares · Free cash: $0
                      </div>
                    </div>

                    {/* LIMES Card */}
                    <div className="rounded-[14px] border border-[#34d0b4]/35 bg-[#141414] p-4">
                      <div className="flex items-center justify-between">
                        <span className="eyebrow text-[#34d0b4]">LIMES (5x Corridor)</span>
                        <span className="font-mono-label text-[11px] text-white">
                          $200 Locked · $800 Free
                        </span>
                      </div>
                      <div
                        className={`mt-2 font-mono-label text-2xl font-semibold ${
                          limesPnl > 0
                            ? "text-[#34d0b4]"
                            : limesPnl < 0
                              ? "text-[#f05252]"
                              : "text-white"
                        }`}
                      >
                        {fmtSignedUsd(limesPnl)}
                      </div>
                      <div className="mt-1 flex items-center justify-between font-mono-label text-[11px] text-[#a8a8a8]">
                        <span>
                          {limesKnockedWin
                            ? "Settled at 60¢ Cap"
                            : limesKnockedLoss
                              ? "Knocked Out at 40¢"
                              : "Active inside [40¢, 60¢]"}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[#34d0b4]">
                          <ShieldCheck className="h-3 w-3" /> $0 BD
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                /* Step 5: Interactive Side-by-Side Comparison Calculator */
                <div className="space-y-4 rounded-[14px] border border-white/[0.08] bg-[#141414] p-5">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="eyebrow text-[#a8a8a8]">Available Capital ($)</label>
                      <input
                        type="number"
                        min={100}
                        step={100}
                        value={capital}
                        onChange={(e) => setCapital(Math.max(100, Number(e.target.value) || 100))}
                        className="mt-1.5 w-full rounded-[8px] border border-white/[0.12] bg-[#0f0d0d] px-3 py-2 font-mono-label text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="eyebrow text-[#a8a8a8]">
                        LIMES Leverage ({calcLev.toFixed(1)}x)
                      </label>
                      <input
                        type="range"
                        min={1}
                        max={10}
                        step={0.5}
                        value={calcLev}
                        onChange={(e) => setCalcLev(Number(e.target.value))}
                        className="mt-3 w-full"
                      />
                    </div>
                    <div>
                      <label className="eyebrow text-[#a8a8a8]">Entry Odds ({entryCents}¢)</label>
                      <input
                        type="range"
                        min={10}
                        max={90}
                        step={1}
                        value={entryCents}
                        onChange={(e) => setEntryCents(Number(e.target.value))}
                        className="mt-2 w-full"
                      />
                    </div>
                    <div>
                      <label className="eyebrow text-[#a8a8a8]">Target Odds ({targetCents}¢)</label>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={targetCents}
                        onChange={(e) => setTargetCents(Number(e.target.value))}
                        className="mt-2 w-full"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 border-t border-white/[0.08] pt-4 sm:grid-cols-2">
                    <div className="rounded-[12px] border border-white/[0.08] bg-[#0f0d0d] p-4">
                      <div className="eyebrow text-[#a8a8a8]">Polymarket (Spot 1x)</div>
                      <div
                        className={`mt-1.5 font-mono-label text-2xl font-semibold ${
                          calc.polyProfit >= 0 ? "text-[#34d0b4]" : "text-[#f05252]"
                        }`}
                      >
                        {fmtSignedUsd(calc.polyProfit)}
                      </div>
                      <div className="mt-1 font-mono-label text-[11px] text-[#a8a8a8]">
                        Collateral: ${capital.toLocaleString()} · Exposure: $
                        {capital.toLocaleString()}
                      </div>
                    </div>

                    <div className="rounded-[12px] border border-[#34d0b4]/35 bg-[#0f0d0d] p-4">
                      <div className="eyebrow text-[#34d0b4]">LIMES ({calcLev.toFixed(1)}x)</div>
                      <div
                        className={`mt-1.5 font-mono-label text-2xl font-semibold ${
                          calc.limesProfit >= 0 ? "text-[#34d0b4]" : "text-[#f05252]"
                        }`}
                      >
                        {fmtSignedUsd(calc.limesProfit)}
                      </div>
                      <div className="mt-1 font-mono-label text-[11px] text-[#a8a8a8]">
                        Collateral: ${calc.limesCollateral.toLocaleString()} · Exposure: $
                        {calc.limesExposure.toLocaleString()} · {calc.limesStatus}
                      </div>
                    </div>
                  </div>

                  <div className="font-mono-label text-[11px] text-[#a8a8a8]">
                    Corridor: {(calc.bounds.pDown * 100).toFixed(1)}¢ knock-out to{" "}
                    {(calc.bounds.pUp * 100).toFixed(1)}¢ cap. Simplified illustrative long payoff
                    before fees.
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
