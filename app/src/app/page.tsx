"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { LimesComparisonDemo } from "@/components/LimesComparisonDemo";

function LimesMark() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" className="shrink-0">
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.6" />
      <path d="M5 9.2H19" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2 2" />
      <path d="M5 14.8H19" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2 2" />
      <circle cx="12" cy="12" r="2.2" fill="#f47920" />
    </svg>
  );
}

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#0f0d0d] text-white">
      {/* Floating Frosted-Glass Nav (Saakshyam style) */}
      <header className="fixed inset-x-0 top-0 z-30 border-b border-white/[0.08] bg-[#0f0d0d]/55 backdrop-blur-[20px]">
        <div className="border-b border-white/[0.08] bg-[#161311]/90 px-4 py-1.5 text-center font-mono-label text-[11px] text-[#e5e5e3]/90">
          <span className="text-[#f66a34]">DEVNET MODE</span> · Not real markets (Mock USDC) · Want
          to beta test the mainnet version? DM on{" "}
          <a
            href="https://x.com/Avinashnayak27"
            target="_blank"
            rel="noreferrer"
            className="text-white underline decoration-white/40 underline-offset-2 transition hover:text-[#f66a34]"
          >
            X.com/Avinashnayak27
          </a>
        </div>
        <div className="mx-auto flex h-16 max-w-[1248px] items-center justify-between px-6 md:px-10">
          <Link href="/" className="flex items-center gap-2 text-white">
            <LimesMark />
            <span className="text-[17px] font-medium tracking-[-0.03em]">limes.</span>
          </Link>

          <nav className="hidden items-center gap-8 text-[13px] text-[#e5e5e3]/80 md:flex">
            <a href="#demo" className="transition hover:text-white">
              The $1k challenge
            </a>
            <a href="#how-it-works" className="transition hover:text-white">
              From Polymarket
            </a>
            <a href="#compare" className="transition hover:text-white">
              Why LIMES
            </a>
            <a href="#risks" className="transition hover:text-white">
              Risks
            </a>
          </nav>

          <div className="flex items-center gap-3">
            <Link
              href="/markets"
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2 text-[13px] font-medium text-[#0f0d0d] transition hover:bg-[#e5e5e3]"
            >
              Launch app
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* BAND 1 (DARK): Full-Viewport Saakshyam Editorial Hero over /landscape.webp */}
      <section className="relative flex min-h-[92vh] flex-col justify-between overflow-hidden bg-[#0f0d0d] pt-28 pb-12 md:pt-36">
        <img
          src="/landscape.webp"
          alt="Misty twilight alpine mountains and dark reflective lake"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "linear-gradient(180deg, rgba(15,13,13,0.42) 0%, rgba(15,13,13,0.28) 45%, rgba(15,13,13,0.72) 82%, #0f0d0d 100%)",
          }}
        />

        <div className="relative mx-auto w-full max-w-[1248px] px-6 md:px-10">
          <div className="max-w-3xl">
            <div className="eyebrow mb-6 flex items-center gap-3 text-[#e5e5e3]">
              <span className="pulse-dot" />
              MORE CAPITAL VELOCITY. ZERO BAD DEBT.
            </div>

            <h1 className="font-editorial text-[54px] font-light leading-[1.02] text-white sm:text-[72px] md:text-[86px]">
              Own the outcome.
              <br />
              <span className="italic">Trade the movement.</span>
            </h1>

            <p className="mt-7 max-w-lg text-[16px] leading-[1.65] text-[#e5e5e3]/85 md:text-[17px]">
              1x–10x leveraged prediction perps on Solana. Every position runs inside a
              Martingale-Fair knock-out corridor backed 1:1 by pre-reserved LP liquidity.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-5">
              <Link
                href="/markets"
                className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-[14px] font-medium text-[#0f0d0d] transition hover:bg-[#e5e5e3]"
              >
                Explore live markets
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>

        {/* Bottom Editorial Status Strip (Saakshyam style) */}
        <div className="relative mx-auto mt-16 w-full max-w-[1248px] px-6 md:px-10">
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/[0.12] pt-5 font-mono-label text-[10px] tracking-[0.095em] uppercase text-[#e5e5e3]/75">
            <div className="flex flex-wrap items-center gap-4">
              <span>BUILT ON SOLANA</span>
              <span className="text-white/25">·</span>
              <span>DEVNET LIVE · $0.00 BAD DEBT</span>
            </div>
            <a href="#demo" className="text-white transition hover:text-[#f66a34]">
              ↓ THE $1,000 CHALLENGE
            </a>
          </div>
        </div>
      </section>

      {/* BAND 2 (DARK): BitRepo-Inspired Animated Walkthrough & Interactive Calculator */}
      <div id="demo">
        <LimesComparisonDemo />
      </div>

      {/* BAND 3 (LIGHT — Ridge STYLE.md dark->light editorial rhythm): Switching from Polymarket + Comparison */}
      <section id="how-it-works" className="bg-white py-20 text-black md:py-24">
        <div className="mx-auto max-w-[1352px] space-y-16 px-5 md:px-8">
          <div className="space-y-8">
            <div className="max-w-2xl">
              <div className="eyebrow mb-3 flex items-center gap-2 text-[#555555]">
                <span className="pulse-dot" />
                Switching From Polymarket
              </div>
              <h2 className="font-editorial text-4xl font-normal leading-tight md:text-5xl">
                Same 0¢–100¢ odds. <span className="italic">10x</span> faster capital velocity.
              </h2>
              <p className="mt-3 text-base text-[#555555]">
                If you already trade on Polymarket or Kalshi, there is zero new language to learn—just
                native Solana USDC, instant exit, and jump-safe leverage.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              <div className="rounded-[16px] border border-black/10 bg-[#f9f9f9] p-6">
                <div className="font-mono-label text-xs text-[#f47920]">01 / PICK</div>
                <h3 className="mt-3 text-lg font-medium">Choose any live event</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#555555]">
                  Browse live Polymarket odds across Crypto, Macro, Politics, and Tech. At{" "}
                  <span className="font-mono-label text-black">1x</span> leverage, your corridor is{" "}
                  <span className="font-mono-label text-black">[0¢, 100¢]</span>—identical to a spot
                  YES/NO share.
                </p>
              </div>
              <div className="rounded-[16px] border border-black/10 bg-[#f9f9f9] p-6">
                <div className="font-mono-label text-xs text-[#f47920]">02 / DIAL</div>
                <h3 className="mt-3 text-lg font-medium">Set your corridor leverage</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#555555]">
                  Slide from <span className="font-mono-label text-black">1x</span> to{" "}
                  <span className="font-mono-label text-black">10x</span>. Capture the full spot
                  payout in a <span className="font-mono-label text-black">1/L</span> probability
                  move without waiting months for resolution.
                </p>
              </div>
              <div className="rounded-[16px] border border-black/10 bg-[#f9f9f9] p-6">
                <div className="font-mono-label text-xs text-[#f47920]">03 / EXIT</div>
                <h3 className="mt-3 text-lg font-medium">Close anytime in USDC</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#555555]">
                  Exit early in one tap at the regime-blended mark{" "}
                  <span className="font-mono-label text-black">V_exit</span>, or let Solana&apos;s
                  permissionless keeper auto-settle if either barrier triggers.
                </p>
              </div>
            </div>
          </div>

          {/* Why Choose LIMES Table */}
          <div id="compare" className="space-y-6">
            <div className="max-w-2xl">
              <div className="eyebrow mb-3 flex items-center gap-2 text-[#555555]">
                <span className="pulse-dot" />
                Why Choose LIMES
              </div>
              <h2 className="font-editorial text-4xl font-normal leading-tight">
                Engineered for binary jumps where standard perps fail.
              </h2>
            </div>

            <div className="overflow-x-auto rounded-[16px] border border-black/10 bg-white">
              <table className="w-full text-left text-xs md:text-sm">
                <thead>
                  <tr className="border-b border-black/10 bg-[#f9f9f9] font-mono-label text-[11px] uppercase text-[#555555]">
                    <th className="px-5 py-4">Capability</th>
                    <th className="px-5 py-4">Polymarket (Spot)</th>
                    <th className="px-5 py-4">Standard Perp DEX</th>
                    <th className="px-5 py-4 text-black">LIMES (Corridor Perp)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/10">
                  <tr>
                    <td className="px-5 py-3.5 font-medium">Leverage</td>
                    <td className="px-5 py-3.5 font-mono-label text-[#555555]">1x only</td>
                    <td className="px-5 py-3.5 font-mono-label text-[#555555]">5x–20x (unsafe)</td>
                    <td className="px-5 py-3.5 font-mono-label font-medium text-[#1d765f]">
                      1x–10x (jump-safe)
                    </td>
                  </tr>
                  <tr>
                    <td className="px-5 py-3.5 font-medium">Instant 50¢ → 0¢ Jump</td>
                    <td className="px-5 py-3.5 text-[#555555]">Lose 100% of stake</td>
                    <td className="px-5 py-3.5 text-[#b91c1c]">Insolvent / ADL bad debt</td>
                    <td className="px-5 py-3.5 font-mono-label font-medium text-[#1d765f]">
                      $0.00 bad debt (pre-reserved)
                    </td>
                  </tr>
                  <tr>
                    <td className="px-5 py-3.5 font-medium">Capital Lockup</td>
                    <td className="px-5 py-3.5 text-[#555555]">Locked or thin exit book</td>
                    <td className="px-5 py-3.5 text-[#555555]">Instant exit</td>
                    <td className="px-5 py-3.5 font-medium text-black">Instant USDC exit</td>
                  </tr>
                  <tr>
                    <td className="px-5 py-3.5 font-medium">Skew / Jump Fairness</td>
                    <td className="px-5 py-3.5 text-[#555555]">Fair (1x)</td>
                    <td className="px-5 py-3.5 text-[#555555]">Broken on [0, 1] jumps</td>
                    <td className="px-5 py-3.5 font-mono-label font-medium text-[#1d765f]">
                      Martingale EV = 0.00%
                    </td>
                  </tr>
                  <tr>
                    <td className="px-5 py-3.5 font-medium">Settlement Rail</td>
                    <td className="px-5 py-3.5 text-[#555555]">Polygon (bridge needed)</td>
                    <td className="px-5 py-3.5 text-[#555555]">Varies</td>
                    <td className="px-5 py-3.5 font-medium text-black">Native Solana (400ms)</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      {/* BAND 4 (LIGHT COOL SURFACE #FBFDFF): Honest Risks & Trade-Offs */}
      <section id="risks" className="border-t border-black/10 bg-[#fbfdff] py-20 text-black">
        <div className="mx-auto max-w-[1352px] space-y-8 px-5 md:px-8">
          <div className="max-w-2xl">
            <div className="eyebrow mb-3 flex items-center gap-2 text-[#555555]">
              <span className="pulse-dot" />
              Risks &amp; Trade-Offs
            </div>
            <h2 className="font-editorial text-4xl font-normal leading-tight">
              Radical clarity. Know the mechanics before you trade.
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="rounded-[16px] border border-black/10 bg-white p-6">
              <div className="eyebrow text-[#b91c1c]">01 · Knock-Out Path Dependency</div>
              <p className="mt-2.5 text-sm leading-relaxed text-[#555555]">
                Unlike spot Polymarket shares that you can hold through a drawdown until resolution,
                a leveraged corridor is <strong className="text-black">path-dependent</strong>. If
                the odds touch your knock-out barrier (<span className="font-mono-label">p_down</span>{" "}
                for Long, <span className="font-mono-label">p_up</span> for Short), your position
                settles to $0 immediately—even if the event later resolves in your favor.
              </p>
            </div>
            <div className="rounded-[16px] border border-black/10 bg-white p-6">
              <div className="eyebrow text-[#f47920]">02 · Capped Upside Barrier</div>
              <p className="mt-2.5 text-sm leading-relaxed text-[#555555]">
                To guarantee unconditional LP vault solvency with zero ADL, profit caps at the
                opposite corridor boundary. You earn the exact same percentage ROI as a 1x spot
                share, compressed into a <span className="font-mono-label">1/L</span> probability move.
              </p>
            </div>
            <div className="rounded-[16px] border border-black/10 bg-white p-6">
              <div className="eyebrow text-black">03 · Early-Exit Jump Blending (λ)</div>
              <p className="mt-2.5 text-sm leading-relaxed text-[#555555]">
                <span className="font-mono-label text-black">λ</span> is a 0-to-1 dial between{" "}
                <strong className="text-black">plenty of time left</strong> (smooth odds) and{" "}
                <strong className="text-black">buzzer beater</strong> (instant 0¢/100¢ jump). Early
                exits settle at{" "}
                <span className="font-mono-label text-black">V_exit = (1 - λ)V_lin + λV_jump</span>{" "}
                so nobody can free-roll the LP vault right before resolution.
              </p>
            </div>
            <div className="rounded-[16px] border border-black/10 bg-white p-6">
              <div className="eyebrow text-[#555555]">04 · Devnet Prototype &amp; Oracle Risk</div>
              <p className="mt-2.5 text-sm leading-relaxed text-[#555555]">
                LIMES is a Solana hackathon build running on Devnet / Sandbox with{" "}
                <strong className="text-black">Mock USDC (zero real money)</strong>. The Anchor
                smart contract is unaudited, and external Polymarket API feeds carry oracle latency
                risk.
              </p>
            </div>
          </div>

          {/* ELI5 Lambda Callout: The Basketball Game Analogy */}
          <div className="rounded-[20px] border border-black/10 bg-white p-6 md:p-8">
            <div className="eyebrow mb-2 flex items-center gap-2 text-[#555555]">
              <span className="pulse-dot" />
              Why λ Exists · The Basketball Game Analogy
            </div>
            <h3 className="font-editorial text-3xl font-normal leading-tight text-black">
              Cashing out in Q1 is not the same as cashing out at the buzzer.
            </h3>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#555555]">
              Suppose you bet <strong className="text-black">$100</strong> on a{" "}
              <span className="font-mono-label text-black">5x</span> corridor (
              <span className="font-mono-label text-black">[40¢, 60¢]</span>, max payout{" "}
              <strong className="text-black">$200</strong>) on a game tied at{" "}
              <span className="font-mono-label text-black">50¢</span>, and odds tick up to{" "}
              <span className="font-mono-label text-black">55¢</span>:
            </p>

            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-[14px] border border-black/10 bg-[#f9f9f9] p-5">
                <div className="flex items-center justify-between font-mono-label text-xs">
                  <span className="font-medium text-black">Q1 · 40 MINUTES LEFT</span>
                  <span className="rounded-full bg-black px-2.5 py-0.5 text-[10px] text-white">
                    λ = 0.10
                  </span>
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-[#555555]">
                  Odds drift smoothly point by point. Your team is genuinely halfway to your 60¢
                  target (linear value <strong className="text-black">$150</strong>, jump value{" "}
                  <strong className="text-black">$110</strong>).
                </p>
                <div className="mt-3 font-mono-label text-xs text-[#1d765f]">
                  Early cash-out: 90% × $150 + 10% × $110 = <strong>$146.00</strong>
                </div>
              </div>

              <div className="rounded-[14px] border border-black/10 bg-[#f9f9f9] p-5">
                <div className="flex items-center justify-between font-mono-label text-xs">
                  <span className="font-medium text-black">BUZZER BEATER · 5 SECONDS LEFT</span>
                  <span className="rounded-full bg-[#f66a34] px-2.5 py-0.5 text-[10px] text-white">
                    λ = 0.90
                  </span>
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-[#555555]">
                  The last shot is in the air—in 5 seconds it jumps straight to 100¢ ($200) or 0¢
                  ($0). At 55¢ odds, fair coin-flip value is{" "}
                  <strong className="text-black">$110</strong>, not $150.
                </p>
                <div className="mt-3 font-mono-label text-xs text-black">
                  Early cash-out: 10% × $150 + 90% × $110 = <strong>$114.00</strong>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* BAND 5 (LIGHT): Closing Editorial CTA */}
      <section className="border-t border-black/10 bg-white py-24 text-center text-black">
        <div className="mx-auto max-w-2xl px-5">
          <div className="eyebrow mb-3 inline-flex items-center gap-2 text-[#555555]">
            <span className="pulse-dot" />
            Zero Real Money Required
          </div>
          <h2 className="font-editorial text-5xl font-normal leading-tight md:text-6xl">
            Mint $10,000 Mock USDC and try to break the vault.
          </h2>
          <p className="mt-4 text-base text-[#555555]">
            Open 10x Long &amp; Short corridors on live Polymarket odds, then trigger an instant 0¢
            or 100¢ jump in our Stress Lab.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/markets"
              className="inline-flex items-center gap-2 rounded-full bg-[#131313] px-7 py-3.5 text-sm font-medium text-white transition hover:bg-black"
            >
              Launch LIMES Terminal
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/vault"
              className="inline-flex items-center gap-2 rounded-full border border-black/15 px-7 py-3.5 text-sm font-medium text-black transition hover:border-black/40"
            >
              <ShieldCheck className="h-4 w-4" />
              Inspect LP Solvency
            </Link>
          </div>
        </div>
      </section>

      {/* Dark Editorial Footer */}
      <footer className="border-t border-white/[0.08] bg-[#0f0d0d] py-10 text-white">
        <div className="mx-auto flex max-w-[1352px] flex-col items-center justify-between gap-4 px-5 text-xs text-[#a8a8a8] sm:flex-row md:px-8">
          <div className="flex items-center gap-2.5 text-white">
            <LimesMark />
            <span className="font-medium tracking-[0.16em]">LIMES</span>
            <span className="font-mono-label text-[11px] text-[#a8a8a8]">
              · Solana Perps &amp; Prediction Markets
            </span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/markets" className="hover:text-white">
              Markets
            </Link>
            <Link href="/portfolio" className="hover:text-white">
              Portfolio
            </Link>
            <Link href="/vault" className="hover:text-white">
              LP Vault
            </Link>
            <Link href="/activity" className="hover:text-white">
              Activity
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
