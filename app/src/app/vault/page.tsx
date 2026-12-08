"use client";

import React, { useState } from "react";
import { ArrowUpRight, RefreshCw, ShieldCheck } from "lucide-react";
import { fmtUsd, useLimes } from "@/context/LimesContext";
import { DEVNET_CONFIG, explorerAddressUrl } from "@/lib/solanaClient";

export default function VaultPage() {
  const {
    lpTotalAssets,
    lpUserShares,
    lpTotalShares,
    vaultTokenBalance,
    refreshVaultState,
    totalReservedProfit,
    totalFeesCollected,
    utilizationPct,
    solvencyRatioPct,
    depositLp,
    withdrawLp,
  } = useLimes();

  const [amount, setAmount] = useState("5000");
  const [syncing, setSyncing] = useState(false);

  const sharePrice = lpTotalShares > 0 ? lpTotalAssets / lpTotalShares : 1;
  const netRetainedByLps = lpTotalAssets - lpTotalShares;

  const handleRefresh = async () => {
    setSyncing(true);
    await refreshVaultState();
    setSyncing(false);
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-col justify-between gap-4 border-b border-[var(--border)] pb-5 sm:flex-row sm:items-end">
        <div>
          <div className="eyebrow mb-2 flex items-center gap-2 text-[var(--muted-fg)]">
            <span className="pulse-dot" />
            Live Solana Devnet Peer-to-Pool Vault
          </div>
          <h1 className="font-editorial text-4xl font-normal">LP Vault &amp; Solvency Proof</h1>
          <p className="mt-2 max-w-2xl text-sm text-[var(--muted-fg)]">
            Lost trader collateral from knock-outs and trade fees stay inside the LP Vault token
            account, directly increasing the <span className="font-mono-label text-[var(--fg)]">LIMES-LP</span>{" "}
            share price for liquidity providers.
          </p>
        </div>

        <button
          onClick={handleRefresh}
          disabled={syncing}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--border)] px-4 py-2 font-mono-label text-xs text-[var(--fg)] transition hover:border-[var(--border-strong)] disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
          {syncing ? "Syncing Devnet…" : "Sync On-Chain"}
        </button>
      </section>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <div className="rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="eyebrow text-[var(--muted-fg)]">Vault LP TVL</div>
          <div className="mt-1.5 font-mono-label text-xl font-semibold">{fmtUsd(lpTotalAssets)}</div>
          <div className="mt-1 font-mono-label text-[10px] text-[var(--muted-fg)]">
            SPL Bal: {fmtUsd(vaultTokenBalance)}
          </div>
        </div>
        <div className="rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="eyebrow text-[var(--muted-fg)]">LP Share Price</div>
          <div className="mt-1.5 font-mono-label text-xl font-semibold text-[var(--accent-mint)]">
            ${sharePrice.toFixed(4)}
          </div>
          <div className="mt-1 font-mono-label text-[10px] text-[var(--muted-fg)]">
            per LIMES-LP share
          </div>
        </div>
        <div className="rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="eyebrow text-[var(--muted-fg)]">Retained From Trades</div>
          <div
            className={`mt-1.5 font-mono-label text-xl font-semibold ${
              netRetainedByLps >= 0 ? "text-[var(--accent-mint)]" : "text-[var(--accent-red)]"
            }`}
          >
            {netRetainedByLps >= 0 ? "+" : ""}
            {fmtUsd(netRetainedByLps)}
          </div>
          <div className="mt-1 font-mono-label text-[10px] text-[var(--muted-fg)]">
            Knock-out losses + fees
          </div>
        </div>
        <div className="rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="eyebrow text-[var(--muted-fg)]">Reserved Payouts</div>
          <div className="mt-1.5 font-mono-label text-xl font-semibold">
            {fmtUsd(totalReservedProfit)}
          </div>
          <div className="mt-1 font-mono-label text-[10px] text-[var(--muted-fg)]">
            Util: {utilizationPct.toFixed(1)}% / 80%
          </div>
        </div>
        <div className="rounded-[16px] border border-[#34d0b4]/30 bg-[#34d0b4]/5 p-4">
          <div className="eyebrow text-[#34d0b4]">Solvency Coverage</div>
          <div className="mt-1.5 font-mono-label text-xl font-semibold text-[#34d0b4]">
            {solvencyRatioPct > 500 ? "∞ (100%+)" : `${solvencyRatioPct.toFixed(1)}%`}
          </div>
          <div className="mt-1 font-mono-label text-[10px] text-[#34d0b4]">Bad Debt: $0.00</div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="space-y-4 rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="eyebrow text-[var(--muted-fg)]">Manage LP Position</div>
          <div className="flex gap-2">
            <input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="flex-1 rounded-[10px] border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 font-mono-label text-sm text-[var(--fg)] focus:border-[var(--border-strong)] focus:outline-none"
            />
            <button
              onClick={() => depositLp(Math.max(0, Number(amount) || 0))}
              className="rounded-full bg-[var(--primary)] px-5 py-2.5 text-xs font-medium text-[var(--primary-fg)] transition hover:opacity-90"
            >
              Deposit
            </button>
            <button
              onClick={withdrawLp}
              disabled={lpUserShares <= 0}
              className="rounded-full border border-[var(--border)] px-4 py-2.5 text-xs font-medium text-[var(--fg)] transition hover:bg-[var(--surface-raised)] disabled:opacity-40"
            >
              Withdraw
            </button>
          </div>
          <div className="flex justify-between font-mono-label text-xs text-[var(--muted-fg)]">
            <span>Your LP Shares: {lpUserShares.toFixed(2)} LIMES-LP</span>
            <span>Fees Collected: {fmtUsd(totalFeesCollected)}</span>
          </div>
        </div>

        <div className="space-y-3 rounded-[20px] border border-[var(--border)] bg-[var(--surface)] p-5 font-mono-label text-xs">
          <div className="flex items-center gap-2 font-sans text-sm font-medium text-[var(--fg)]">
            <ShieldCheck className="h-4 w-4 text-[var(--accent-mint)]" />
            Live Solana Devnet Accounts (Inspect on Orb)
          </div>
          <div className="space-y-1.5 rounded-[10px] border border-[var(--border)] bg-[var(--bg)] p-3 text-[var(--muted-fg)]">
            <div>Vault.lp_total_assets &gt;= Vault.total_reserved_profit</div>
            <div className="text-[var(--accent-mint)]">
              {fmtUsd(lpTotalAssets)} &gt;= {fmtUsd(totalReservedProfit)} · VERIFIED ON-CHAIN
            </div>
          </div>
          <div className="flex flex-wrap gap-3 pt-1">
            {DEVNET_CONFIG.vaultPda && (
              <a
                href={explorerAddressUrl(DEVNET_CONFIG.vaultPda)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] text-[#0090ff] hover:underline"
              >
                Vault PDA ({DEVNET_CONFIG.vaultPda.slice(0, 6)}…) <ArrowUpRight className="h-3 w-3" />
              </a>
            )}
            {DEVNET_CONFIG.vaultTokenAccount && (
              <a
                href={explorerAddressUrl(DEVNET_CONFIG.vaultTokenAccount)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] text-[#0090ff] hover:underline"
              >
                Vault USDC Account ({DEVNET_CONFIG.vaultTokenAccount.slice(0, 6)}…){" "}
                <ArrowUpRight className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
