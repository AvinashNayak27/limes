"use client";

import React from "react";
import { ArrowUpRight } from "lucide-react";
import { useLimes } from "@/context/LimesContext";
import { DEVNET_CONFIG, explorerAddressUrl, explorerTxUrl } from "@/lib/solanaClient";

export default function ActivityPage() {
  const { logs } = useLimes();

  return (
    <div className="space-y-6">
      <section className="flex flex-col justify-between gap-3 border-b border-[var(--border)] pb-5 sm:flex-row sm:items-end">
        <div>
          <div className="eyebrow mb-2 flex items-center gap-2 text-[var(--muted-fg)]">
            <span className="pulse-dot" />
            Live Audit Stream
          </div>
          <h1 className="font-editorial text-4xl font-normal">Protocol Activity &amp; Crank Log</h1>
        </div>
        <a
          href={explorerAddressUrl(DEVNET_CONFIG.programId)}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] px-3.5 py-1.5 font-mono-label text-[11px] text-[var(--muted-fg)] transition hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
        >
          Program {DEVNET_CONFIG.programId.slice(0, 6)}…{DEVNET_CONFIG.programId.slice(-4)}
          <ArrowUpRight className="h-3.5 w-3.5" />
        </a>
      </section>

      <section className="rounded-[16px] border border-[var(--border)] bg-[var(--surface)] p-4 md:p-5">
        <div className="space-y-2 font-mono-label text-xs">
          {logs.map((l) => (
            <div
              key={l.id}
              className="flex flex-col gap-1 rounded-[10px] border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <span
                className={
                  l.tone === "win"
                    ? "text-[var(--accent-mint)]"
                    : l.tone === "loss"
                      ? "text-[var(--accent-red)]"
                      : l.tone === "shock"
                        ? "text-[var(--accent-orange-bright)]"
                        : "text-[var(--fg)]"
                }
              >
                {l.message}
              </span>
              <div className="flex shrink-0 items-center gap-3">
                {l.txSig && (
                  <a
                    href={explorerTxUrl(l.txSig)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-[#0090ff] hover:underline"
                  >
                    View on Orb <ArrowUpRight className="h-3 w-3" />
                  </a>
                )}
                <span className="text-[11px] text-[var(--muted-fg)]">{l.ts}</span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
