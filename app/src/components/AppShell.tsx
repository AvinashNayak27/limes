"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  ArrowUpRight,
  Bitcoin,
  Briefcase,
  Coins,
  Cpu,
  Flame,
  Globe,
  Landmark,
  LogOut,
  Moon,
  Search,
  ShieldCheck,
  Sun,
  TrendingUp,
  Trophy,
  Wallet,
  X,
} from "lucide-react";
import { fmtUsd, useLimes } from "@/context/LimesContext";
import { explorerTxUrl } from "@/lib/solanaClient";
import type { MarketCategory } from "@/app/api/markets/route";

const CATEGORIES: Array<{ label: "All" | MarketCategory; icon: React.ElementType }> = [
  { label: "All", icon: Flame },
  { label: "Crypto", icon: Bitcoin },
  { label: "Macro", icon: Landmark },
  { label: "Politics", icon: Globe },
  { label: "Tech", icon: Cpu },
  { label: "Sports", icon: Trophy },
];

function LimesMark() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" className="shrink-0">
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.6" />
      <path d="M5 9.2H19" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2 2" />
      <path d="M5 14.8H19" stroke="currentColor" strokeWidth="1.5" strokeDasharray="2 2" />
      <circle cx="12" cy="12" r="2.2" fill="var(--accent-orange-bright)" />
    </svg>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    markets,
    searchQuery,
    setSearchQuery,
    activeCategory,
    setActiveCategory,
    theme,
    toggleTheme,
    walletAddr,
    connectWallet,
    disconnectWallet,
    usdcBalance,
    faucetPending,
    mintMockUsdc,
    latestTx,
    dismissLatestTx,
    openPositions,
  } = useLimes();

  // Dedicated editorial landing page renders without the trading sidebar / bottom bar
  if (pathname === "/") {
    return <>{children}</>;
  }

  const defaultEventHref = markets[0] ? `/event/${markets[0].slug}` : "/event/sol-above-300";

  const navItems = [
    { href: "/markets", label: "Markets", icon: TrendingUp, match: (p: string) => p.startsWith("/markets") },
    {
      href: defaultEventHref,
      label: "Trade",
      icon: Flame,
      match: (p: string) => p.startsWith("/event"),
    },
    {
      href: "/portfolio",
      label: "Portfolio",
      icon: Briefcase,
      badge: openPositions.length > 0 ? openPositions.length : undefined,
      match: (p: string) => p.startsWith("/portfolio"),
    },
    {
      href: "/vault",
      label: "LP Vault",
      icon: ShieldCheck,
      match: (p: string) => p.startsWith("/vault"),
    },
    {
      href: "/activity",
      label: "Activity",
      icon: Activity,
      match: (p: string) => p.startsWith("/activity"),
    },
  ];

  const mobileTabs = navItems.slice(0, 4);

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--fg)]">
      {/* Desktop Left Sidebar (Polymarket-inspired layout + Ridge editorial chrome) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-[var(--border)] bg-[var(--surface)] lg:flex">
        <div className="flex h-16 items-center justify-between border-b border-[var(--border)] px-5">
          <Link href="/" className="flex items-center gap-2.5">
            <LimesMark />
            <span className="text-base font-medium tracking-[0.14em]">LIMES</span>
          </Link>
          <button
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="rounded-full border border-[var(--border)] p-1.5 text-[var(--muted-fg)] transition hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
          >
            {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </div>

        <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
          <div>
            <div className="eyebrow mb-2 flex items-center gap-2 px-2.5 text-[var(--muted-fg)]">
              <span className="pulse-dot" />
              Navigation
            </div>
            <div className="space-y-0.5">
              {navItems.map((item) => {
                const active = item.match(pathname);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    className={`flex items-center justify-between rounded-[10px] px-3 py-2 text-sm transition ${
                      active
                        ? "bg-[var(--surface-raised)] font-medium text-[var(--fg)]"
                        : "text-[var(--muted-fg)] hover:bg-[var(--surface-raised)]/60 hover:text-[var(--fg)]"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </span>
                    {item.badge !== undefined && (
                      <span className="font-mono-label rounded-full bg-[var(--accent-mint)]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-mint)]">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>

          <div>
            <div className="eyebrow mb-2 px-2.5 text-[var(--muted-fg)]">Topics</div>
            <div className="space-y-0.5">
              {CATEGORIES.map((cat) => {
                const Icon = cat.icon;
                const selected = pathname.startsWith("/markets") && activeCategory === cat.label;
                return (
                  <button
                    key={cat.label}
                    onClick={() => {
                      setActiveCategory(cat.label);
                      if (!pathname.startsWith("/markets")) router.push("/markets");
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-[10px] px-3 py-1.5 text-left text-sm transition ${
                      selected
                        ? "bg-[var(--surface-raised)] font-medium text-[var(--fg)]"
                        : "text-[var(--muted-fg)] hover:bg-[var(--surface-raised)]/60 hover:text-[var(--fg)]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {cat.label === "All" ? "Trending" : cat.label}
                  </button>
                );
              })}
            </div>
          </div>
        </nav>

        <div className="border-t border-[var(--border)] p-4">
          <div className="rounded-[12px] border border-[var(--border)] bg-[var(--frame-card-bg)] p-3">
            <div className="eyebrow flex items-center justify-between text-[var(--muted-fg)]">
              <span>Solana Devnet</span>
              <span className="text-[var(--accent-mint)]">SOLVENT</span>
            </div>
            <div className="mt-1.5 font-mono-label text-xs text-[var(--muted-fg)]">
              Bad Debt: <span className="font-semibold text-[var(--fg)]">$0.00</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="lg:pl-60">
        {/* Top Frosted Glass Header */}
        <header className="glass-chrome sticky top-0 z-20 border-b border-[var(--border)]">
          <div className="border-b border-[var(--border)] bg-[var(--surface-raised)]/80 px-4 py-1.5 text-center font-mono-label text-[11px] text-[var(--muted-fg)]">
            <span className="font-medium text-[#f66a34]">DEVNET MODE</span> · Not real markets
            (Mock USDC) · Want to beta test the mainnet version? DM on{" "}
            <a
              href="https://x.com/Avinashnayak27"
              target="_blank"
              rel="noreferrer"
              className="text-[var(--fg)] underline underline-offset-2 transition hover:text-[#f66a34]"
            >
              X.com/Avinashnayak27
            </a>
          </div>
          <div className="mx-auto flex h-16 max-w-[1352px] items-center justify-between gap-3 px-4 md:px-6">
            {/* Mobile Brand */}
            <Link href="/" className="flex items-center gap-2 lg:hidden">
              <LimesMark />
              <span className="text-sm font-medium tracking-[0.14em]">LIMES</span>
            </Link>

            {/* Polymarket-style Global Search */}
            <div className="relative hidden max-w-md flex-1 md:block">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted-fg)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (!pathname.startsWith("/markets")) router.push("/markets");
                }}
                placeholder="Search prediction markets (SOL, Fed, BTC...)"
                className="w-full rounded-full border border-[var(--border)] bg-[var(--surface-raised)]/60 py-2 pl-10 pr-4 text-sm text-[var(--fg)] placeholder:text-[var(--muted-fg)] focus:border-[var(--border-strong)] focus:outline-none"
              />
            </div>

            {/* Right Controls: Mock USDC + Faucet + Wallet Pill CTA */}
            <div className="flex items-center gap-2">
              <div className="hidden rounded-full border border-[var(--border)] bg-[var(--surface-raised)]/60 px-3 py-1.5 font-mono-label text-xs sm:block">
                <span className="text-[var(--muted-fg)]">USDC </span>
                <span className="font-medium text-[var(--fg)]">{fmtUsd(usdcBalance)}</span>
              </div>
              <button
                onClick={mintMockUsdc}
                disabled={faucetPending}
                className="flex items-center gap-1.5 rounded-full border border-[var(--border)] px-3 py-1.5 text-xs font-medium text-[var(--fg)] transition hover:border-[var(--border-strong)] hover:bg-[var(--surface-raised)] disabled:opacity-50"
              >
                <Coins className="h-3.5 w-3.5 text-[var(--accent-orange-bright)]" />
                <span className="hidden sm:inline">
                  {faucetPending ? "Dripping…" : "+$10k Faucet"}
                </span>
                <span className="sm:hidden">{faucetPending ? "…" : "+$10k"}</span>
              </button>
              <button
                onClick={toggleTheme}
                aria-label="Toggle theme"
                className="rounded-full border border-[var(--border)] p-2 text-[var(--muted-fg)] lg:hidden"
              >
                {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              </button>
              {walletAddr ? (
                <button
                  onClick={disconnectWallet}
                  title="Disconnect wallet"
                  className="flex items-center gap-1.5 rounded-full bg-[var(--primary)] px-3.5 py-1.5 font-mono-label text-xs font-medium text-[var(--primary-fg)] transition hover:opacity-90"
                >
                  <Wallet className="h-3.5 w-3.5" />
                  {`${walletAddr.slice(0, 4)}…${walletAddr.slice(-4)}`}
                  <LogOut className="h-3 w-3 opacity-70" />
                </button>
              ) : (
                <button
                  onClick={connectWallet}
                  className="flex items-center gap-1.5 rounded-full bg-[var(--primary)] px-4 py-1.5 text-xs font-medium text-[var(--primary-fg)] transition hover:opacity-90"
                >
                  <Wallet className="h-3.5 w-3.5" />
                  Connect
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Page Body (extra bottom padding on mobile for bottom nav bar) */}
        <main className="mx-auto max-w-[1352px] px-4 pb-24 pt-6 md:px-6 lg:pb-12">
          {children}
        </main>
      </div>

      {/* Floating Devnet Transaction Toast -> Orb Explorer */}
      {latestTx && (
        <div className="glass-chrome fixed bottom-20 right-4 z-40 max-w-sm rounded-[14px] border border-[var(--border-strong)] p-3.5 text-xs lg:bottom-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="eyebrow text-[var(--accent-mint)]">Solana Devnet Confirmed</div>
              <div className="mt-1 text-[var(--fg)]">{latestTx.label}</div>
              <a
                href={explorerTxUrl(latestTx.sig)}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-flex items-center gap-1 font-mono-label text-[11px] text-[#0090ff] hover:underline"
              >
                View tx on Orb ({latestTx.sig.slice(0, 8)}…)
                <ArrowUpRight className="h-3 w-3" />
              </a>
            </div>
            <button
              onClick={dismissLatestTx}
              aria-label="Dismiss"
              className="rounded-full p-1 text-[var(--muted-fg)] hover:text-[var(--fg)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation Bar (Frosted Glass) */}
      <nav className="glass-chrome fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] lg:hidden">
        <div className="grid grid-cols-4 px-2 py-2">
          {mobileTabs.map((tab) => {
            const active = tab.match(pathname);
            const Icon = tab.icon;
            return (
              <Link
                key={tab.label}
                href={tab.href}
                className={`relative flex flex-col items-center justify-center gap-1 rounded-[10px] py-1.5 text-[11px] transition ${
                  active ? "font-medium text-[var(--fg)]" : "text-[var(--muted-fg)]"
                }`}
              >
                <div className="relative">
                  <Icon className="h-4 w-4" />
                  {tab.badge !== undefined && (
                    <span className="absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent-orange-bright)] px-1 font-mono-label text-[9px] font-bold text-black">
                      {tab.badge}
                    </span>
                  )}
                </div>
                <span>{tab.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
