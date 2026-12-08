"use client";

import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { MarketCategory, MarketFeedItem } from "@/app/api/markets/route";
import {
  checkKnockout,
  computeCorridor,
  computeExitPayout,
  computeMaxProfit,
  MAX_UTILIZATION_BPS,
  Side,
  TRADE_FEE_BPS,
} from "@/lib/limesMath";
import {
  DEVNET_CONFIG,
  fetchDevnetMarketPrices,
  fetchDevnetUsdcBalance,
  fetchDevnetUserPositions,
  fetchDevnetVaultState,
  getInjectedWallet,
  sendClosePositionTx,
  sendDepositLpTx,
  sendOpenPositionTx,
} from "@/lib/solanaClient";

export interface PositionRecord {
  id: number;
  marketId: string;
  marketSlug: string;
  marketQuestion: string;
  side: Side;
  collateral: number;
  leverage: number;
  entryProb: number;
  pDown: number;
  pUp: number;
  reservedProfit: number;
  status: "open" | "closed_early" | "knocked_out_win" | "knocked_out_loss";
  exitProb?: number;
  netPayout?: number;
  feePaid?: number;
  settleTxSig?: string;
  openedAt: string;
}

export interface EventLog {
  id: number;
  ts: string;
  message: string;
  tone: "info" | "win" | "loss" | "shock";
  txSig?: string;
}

interface LimesContextValue {
  markets: MarketFeedItem[];
  loadingMarkets: boolean;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  activeCategory: "All" | MarketCategory;
  setActiveCategory: (c: "All" | MarketCategory) => void;
  theme: "dark" | "light";
  toggleTheme: () => void;
  walletAddr: string | null;
  isLiveWallet: boolean;
  connectWallet: () => Promise<void>;
  disconnectWallet: () => Promise<void>;
  usdcBalance: number;
  refreshBalance: () => Promise<void>;
  faucetPending: boolean;
  mintMockUsdc: () => Promise<void>;
  latestTx: { label: string; sig: string } | null;
  dismissLatestTx: () => void;
  lpTotalAssets: number;
  lpUserShares: number;
  lpTotalShares: number;
  vaultTokenBalance: number;
  refreshVaultState: () => Promise<void>;
  totalFeesCollected: number;
  totalReservedProfit: number;
  utilizationPct: number;
  solvencyRatioPct: number;
  positions: PositionRecord[];
  openPositions: PositionRecord[];
  logs: EventLog[];
  openPosition: (
    market: MarketFeedItem,
    side: Side,
    collateral: number,
    leverage: number
  ) => { ok: boolean; error?: string };
  closePositionEarly: (posId: number) => void;
  applyOracleShock: (marketId: string, targetProb: number, label: string) => void;
  updateMarketLambda: (marketId: string, lambda: number) => void;
  depositLp: (amount: number) => boolean;
  withdrawLp: () => boolean;
}

const LimesContext = createContext<LimesContextValue | null>(null);

export function fmtUsd(n: number): string {
  return `$${n.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function LimesProvider({ children }: { children: React.ReactNode }) {
  const [markets, setMarkets] = useState<MarketFeedItem[]>([]);
  const [loadingMarkets, setLoadingMarkets] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<"All" | MarketCategory>("All");
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  const [walletAddr, setWalletAddr] = useState<string | null>(null);
  const [isLiveWallet, setIsLiveWallet] = useState<boolean>(false);
  const [usdcBalance, setUsdcBalance] = useState<number>(0);
  const [faucetPending, setFaucetPending] = useState<boolean>(false);
  const [latestTx, setLatestTx] = useState<{ label: string; sig: string } | null>(null);

  const [lpTotalAssets, setLpTotalAssets] = useState<number>(250_000);
  const [lpUserShares, setLpUserShares] = useState<number>(0);
  const [lpTotalShares, setLpTotalShares] = useState<number>(250_000);
  const [vaultTokenBalance, setVaultTokenBalance] = useState<number>(250_000);
  const [onChainReserved, setOnChainReserved] = useState<number>(0);
  const [totalFeesCollected, setTotalFeesCollected] = useState<number>(0);

  const [positions, setPositions] = useState<PositionRecord[]>([]);
  const [logs, setLogs] = useState<EventLog[]>([
    {
      id: 1,
      ts: new Date().toLocaleTimeString(),
      message: "LIMES Vault initialized · $250,000 Mock USDC TVL · Solvency Invariant Active ($0.00 Bad Debt).",
      tone: "info",
    },
  ]);

  const pushLog = (message: string, tone: EventLog["tone"] = "info", txSig?: string) => {
    setLogs((prev) => [
      { id: Date.now() + Math.random(), ts: new Date().toLocaleTimeString(), message, tone, txSig },
      ...prev.slice(0, 30),
    ]);
    if (txSig) {
      setLatestTx({ label: message, sig: txSig });
    }
  };

  const dismissLatestTx = () => setLatestTx(null);

  const SLUG_TO_META: Record<string, { id: string; question: string }> = {
    "sol-above-300": {
      id: "sol-300",
      question: "Will SOL trade above $300 before end of quarter?",
    },
    "fed-rate-cut-fomc": {
      id: "fed-cut",
      question: "Will the Fed cut rates by 25+ bps at the next FOMC?",
    },
    "btc-150k-june": {
      id: "btc-150k",
      question: "Will Bitcoin reach $150,000 before June?",
    },
    "sol-staking-etf-2b": {
      id: "sol-etf",
      question: "Will a Spot Solana Staking ETF surpass $2B AUM?",
    },
  };

  const syncUserPositions = async (addr: string) => {
    const onChain = await fetchDevnetUserPositions(addr);
    setPositions((prev) => {
      const prevById = new Map(prev.map((p) => [p.id, p]));
      return onChain.map((o) => {
        const existing = prevById.get(o.positionId);
        const meta = SLUG_TO_META[o.marketSlug] ?? {
          id: o.marketSlug,
          question: o.marketSlug,
        };
        return {
          id: o.positionId,
          marketId: meta.id,
          marketSlug: o.marketSlug,
          marketQuestion: meta.question,
          side: o.side,
          collateral: o.collateral,
          leverage: o.leverage,
          entryProb: o.entryProb,
          pDown: o.pDown,
          pUp: o.pUp,
          reservedProfit: o.reservedProfit,
          status: o.status,
          exitProb: o.exitProb ?? existing?.exitProb,
          netPayout: o.netPayout ?? existing?.netPayout,
          feePaid: existing?.feePaid,
          settleTxSig: o.settleTxSig ?? existing?.settleTxSig,
          openedAt: new Date(o.openedAtTs * 1000).toLocaleString("en-US", {
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
          }),
        };
      });
    });
  };

  const syncLiveBalance = async (addr: string) => {
    const [bal] = await Promise.all([fetchDevnetUsdcBalance(addr), syncUserPositions(addr)]);
    setUsdcBalance(bal);
  };

  const refreshVaultState = async () => {
    const state = await fetchDevnetVaultState();
    if (!state) return;
    setLpTotalAssets(state.lpTotalAssets);
    setLpTotalShares(state.lpTotalShares);
    setOnChainReserved(state.totalReservedProfit);
    setTotalFeesCollected(state.totalFeesCollected);
    setVaultTokenBalance(state.vaultTokenBalance);
  };

  const syncOnChainMarkets = async () => {
    const livePrices = await fetchDevnetMarketPrices();
    if (Object.keys(livePrices).length === 0) return;
    setMarkets((prev) =>
      prev.map((m) => {
        const onChain = livePrices[m.slug];
        if (!onChain) return m;
        const changed = Math.abs(onChain.yesProb - m.yesProb) > 1e-6;
        return {
          ...m,
          yesProb: onChain.yesProb,
          lambda: onChain.lambda,
          history: changed ? [...m.history.slice(-39), onChain.yesProb] : m.history,
        };
      })
    );
  };

  useEffect(() => {
    refreshVaultState().catch(() => {});
    const timer = setInterval(() => {
      syncOnChainMarkets().catch(() => {});
    }, 6000);
    return () => clearInterval(timer);
  }, []);

  const refreshBalance = async () => {
    if (walletAddr && isLiveWallet) {
      await syncLiveBalance(walletAddr);
    }
    await refreshVaultState();
  };

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  // Persistent wallet auto-reconnect on page refresh
  useEffect(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem("limes_wallet_provider") : null;
    if (!saved) return;

    const tryReconnect = async () => {
      const w = window as unknown as {
        solflare?: {
          connect: () => Promise<void>;
          disconnect?: () => Promise<void>;
          publicKey?: { toString: () => string };
        };
        solana?: {
          connect: (opts?: { onlyIfTrusted?: boolean }) => Promise<{ publicKey: { toString: () => string } }>;
          disconnect?: () => Promise<void>;
          publicKey?: { toString: () => string };
        };
      };
      try {
        if (saved === "solflare" && w.solflare) {
          await w.solflare.connect();
          const pk = w.solflare.publicKey?.toString();
          if (pk) {
            setWalletAddr(pk);
            setIsLiveWallet(true);
            await syncLiveBalance(pk);
            return;
          }
        }
        if (saved === "phantom" && w.solana) {
          const res = await w.solana.connect({ onlyIfTrusted: true });
          const pk = res.publicKey.toString();
          setWalletAddr(pk);
          setIsLiveWallet(true);
          await syncLiveBalance(pk);
          return;
        }
      } catch {
        // Silent reconnect failed (e.g. wallet locked)
      }
    };

    const timer = setTimeout(tryReconnect, 250);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/markets")
      .then((r) => r.json())
      .then((data: { markets: MarketFeedItem[] }) => {
        if (!active) return;
        setMarkets(data.markets);
      })
      .finally(() => {
        if (active) setLoadingMarkets(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const toggleTheme = () => setTheme((t) => (t === "dark" ? "light" : "dark"));

  const openPositions = useMemo(
    () => positions.filter((p) => p.status === "open"),
    [positions]
  );

  const totalReservedProfit = useMemo(() => {
    const localReserved = openPositions.reduce((acc, p) => acc + p.reservedProfit, 0);
    return Math.max(localReserved, onChainReserved);
  }, [openPositions, onChainReserved]);

  const utilizationPct = lpTotalAssets > 0 ? (totalReservedProfit / lpTotalAssets) * 100 : 0;
  const solvencyRatioPct =
    totalReservedProfit > 0 ? (lpTotalAssets / totalReservedProfit) * 100 : 999;

  const connectWallet = async () => {
    const w = window as unknown as {
      solflare?: { connect: () => Promise<void>; publicKey?: { toString: () => string } };
      solana?: { connect: () => Promise<{ publicKey: { toString: () => string } }> };
    };
    try {
      if (w.solflare) {
        await w.solflare.connect();
        const pk = w.solflare.publicKey?.toString();
        if (pk) {
          localStorage.setItem("limes_wallet_provider", "solflare");
          setWalletAddr(pk);
          setIsLiveWallet(true);
          await syncLiveBalance(pk);
          pushLog(`Connected Solflare ${pk.slice(0, 4)}...${pk.slice(-4)} (Solana Devnet)`, "info");
          return;
        }
      }
      if (w.solana) {
        const res = await w.solana.connect();
        const pk = res.publicKey.toString();
        localStorage.setItem("limes_wallet_provider", "phantom");
        setWalletAddr(pk);
        setIsLiveWallet(true);
        await syncLiveBalance(pk);
        pushLog(`Connected Phantom ${pk.slice(0, 4)}...${pk.slice(-4)} (Solana Devnet)`, "info");
        return;
      }
    } catch {
      // Fall through to sandbox wallet if user has no browser wallet
    }
    const sandbox = "7xL1mEs9DemoWa11etDevnet9999";
    setWalletAddr(sandbox);
    setIsLiveWallet(false);
    pushLog("Connected Sandbox Wallet (install Phantom or Solflare for live Devnet txs).", "info");
  };

  const disconnectWallet = async () => {
    const w = window as unknown as {
      solflare?: { disconnect?: () => Promise<void> };
      solana?: { disconnect?: () => Promise<void> };
    };
    try {
      await w.solflare?.disconnect?.();
      await w.solana?.disconnect?.();
    } catch {
      // ignore
    }
    localStorage.removeItem("limes_wallet_provider");
    setWalletAddr(null);
    setIsLiveWallet(false);
    setUsdcBalance(0);
    pushLog("Disconnected wallet.", "info");
  };

  const mintMockUsdc = async () => {
    const wallet = getInjectedWallet();
    if (wallet?.publicKey && DEVNET_CONFIG.deployed) {
      setFaucetPending(true);
      try {
        const res = await fetch("/api/faucet", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ recipient: wallet.publicKey.toString(), amount: 10_000 }),
        });
        const data = (await res.json()) as { signature?: string; error?: string; minted?: number };
        if (data.signature) {
          await syncLiveBalance(wallet.publicKey.toString());
          pushLog(
            `Devnet Faucet dripped +$${(data.minted ?? 10_000).toLocaleString()} Mock USDC`,
            "win",
            data.signature
          );
        } else {
          pushLog(`Faucet error: ${data.error ?? "Failed to mint on Devnet"}`, "loss");
        }
      } catch (err) {
        pushLog(
          `Faucet error: ${err instanceof Error ? err.message : "Network error"}`,
          "loss"
        );
      } finally {
        setFaucetPending(false);
      }
    } else {
      setUsdcBalance((b) => b + 10_000);
      pushLog("Sandbox Faucet credited +$10,000.00 (connect Phantom/Solflare for live Devnet drip).", "info");
    }
  };

  const openPosition = (
    market: MarketFeedItem,
    side: Side,
    collateral: number,
    leverage: number
  ): { ok: boolean; error?: string } => {
    if (market.yesProb <= 0.05 || market.yesProb >= 0.95) {
      const msg = "Market is at resolution boundary (<5¢ or >95¢). Reset odds to trade.";
      pushLog(msg, "loss");
      return { ok: false, error: msg };
    }
    if (collateral <= 0 || collateral > usdcBalance) {
      const msg = "Insufficient Mock USDC balance. Tap +$10k Faucet to mint test funds.";
      pushLog(msg, "loss");
      return { ok: false, error: msg };
    }
    const maxProfit = computeMaxProfit(side, collateral, market.yesProb);
    const maxReservable = (lpTotalAssets * MAX_UTILIZATION_BPS) / 10_000;
    if (totalReservedProfit + maxProfit > maxReservable) {
      const msg = "Vault 80% utilization cap reached. Deposit LP USDC or reduce size.";
      pushLog(msg, "loss");
      return { ok: false, error: msg };
    }

    const bounds = computeCorridor(market.yesProb, leverage);
    // Use unique millisecond timestamp as u64 position_id so PDAs never collide across refreshes
    const uniquePosId = Date.now();
    const pos: PositionRecord = {
      id: uniquePosId,
      marketId: market.id,
      marketSlug: market.slug,
      marketQuestion: market.question,
      side,
      collateral,
      leverage,
      entryProb: market.yesProb,
      pDown: bounds.pDown,
      pUp: bounds.pUp,
      reservedProfit: maxProfit,
      status: "open",
      openedAt: new Date().toLocaleTimeString(),
    };

    if (!isLiveWallet) setUsdcBalance((b) => b - collateral);
    setPositions((prev) => [pos, ...prev]);
    pushLog(
      `Opened #${pos.id} ${side.toUpperCase()} ${leverage.toFixed(1)}x (${fmtUsd(collateral)}) @ ${(
        market.yesProb * 100
      ).toFixed(1)}¢ · Corridor [${(bounds.pDown * 100).toFixed(1)}¢, ${(bounds.pUp * 100).toFixed(
        1
      )}¢]`,
      "info"
    );

    // Fire real Solana Devnet transaction if wallet is connected and program is deployed
    const wallet = getInjectedWallet();
    if (wallet && DEVNET_CONFIG.deployed && DEVNET_CONFIG.markets[market.slug]) {
      sendOpenPositionTx({
        wallet,
        marketSlug: market.slug,
        positionId: pos.id,
        side,
        collateralUsdc: collateral,
        leverage,
      })
        .then(async (sig) => {
          if (wallet.publicKey) await syncLiveBalance(wallet.publicKey.toString());
          await refreshVaultState();
          pushLog(
            `[DEVNET] open_position #${pos.id} confirmed`,
            "win",
            sig
          );
        })
        .catch((err) =>
          pushLog(
            `[DEVNET] open_position #${pos.id} wallet prompt skipped/failed: ${
              err instanceof Error ? err.message : "unknown"
            }`,
            "info"
          )
        );
    }
    return { ok: true };
  };

  const closePositionEarly = (posId: number) => {
    const pos = positions.find((p) => p.id === posId && p.status === "open");
    if (!pos) return;
    const market = markets.find((m) => m.id === pos.marketId);
    if (!market) return;

    const quote = computeExitPayout(
      pos.side,
      pos.collateral,
      pos.entryProb,
      pos.leverage,
      market.yesProb,
      market.lambda,
      TRADE_FEE_BPS
    );

    setUsdcBalance((b) => b + quote.netPayout);
    setLpTotalAssets((tvl) => tvl + pos.collateral - quote.netPayout);
    setTotalFeesCollected((f) => f + quote.fee);
    setPositions((prev) =>
      prev.map((p) =>
        p.id === posId
          ? {
              ...p,
              status: "closed_early",
              exitProb: market.yesProb,
              netPayout: quote.netPayout,
              feePaid: quote.fee,
            }
          : p
      )
    );
    pushLog(
      `Closed #${pos.id} early @ ${(market.yesProb * 100).toFixed(1)}¢ · V_exit ${fmtUsd(
        quote.netPayout
      )} (${quote.pnl >= 0 ? "+" : ""}${fmtUsd(quote.pnl)})`,
      quote.pnl >= 0 ? "win" : "loss"
    );

    const wallet = getInjectedWallet();
    if (wallet && DEVNET_CONFIG.deployed && DEVNET_CONFIG.markets[pos.marketSlug]) {
      sendClosePositionTx({
        wallet,
        marketSlug: pos.marketSlug,
        positionId: pos.id,
      })
        .then(async (sig) => {
          if (wallet.publicKey) await syncLiveBalance(wallet.publicKey.toString());
          await refreshVaultState();
          pushLog(`[DEVNET CONFIRMED] close_position #${pos.id} settled on-chain.`, "win", sig);
        })
        .catch(() => {});
    }
  };

  const applyOracleShock = (marketId: string, targetProb: number, label: string) => {
    const market = markets.find((m) => m.id === marketId);
    if (!market) return;
    const clamped = Math.min(1, Math.max(0, Math.round(targetProb * 1000) / 1000));

    setMarkets((prev) =>
      prev.map((m) =>
        m.id === marketId
          ? { ...m, yesProb: clamped, history: [...m.history.slice(-39), clamped] }
          : m
      )
    );

    let totalPayout = 0;
    let totalLpDelta = 0;
    let totalFees = 0;
    let wins = 0;
    let losses = 0;

    setPositions((prev) =>
      prev.map((p) => {
        if (p.status !== "open" || p.marketId !== marketId) return p;
        const ko = checkKnockout(p.side, p.pDown, p.pUp, clamped);
        if (ko === "active") return p;

        const quote = computeExitPayout(
          p.side,
          p.collateral,
          p.entryProb,
          p.leverage,
          clamped,
          market.lambda,
          TRADE_FEE_BPS
        );
        totalPayout += quote.netPayout;
        totalLpDelta += p.collateral - quote.netPayout;
        totalFees += quote.fee;
        if (ko === "knocked_out_win") wins += 1;
        else losses += 1;

        return {
          ...p,
          status: ko,
          exitProb: clamped,
          netPayout: quote.netPayout,
          feePaid: quote.fee,
        };
      })
    );

    const breachedTargets: Array<{ owner: string; positionId: number }> = [];
    if (walletAddr && isLiveWallet) {
      for (const p of positions) {
        if (p.status !== "open" || p.marketId !== marketId) continue;
        if (checkKnockout(p.side, p.pDown, p.pUp, clamped) !== "active") {
          breachedTargets.push({ owner: walletAddr, positionId: p.id });
        }
      }
    }

    if (totalPayout > 0 && !isLiveWallet) setUsdcBalance((b) => b + totalPayout);
    if (totalLpDelta !== 0) setLpTotalAssets((tvl) => tvl + totalLpDelta);
    if (totalFees > 0) setTotalFeesCollected((f) => f + totalFees);

    pushLog(
      `[ORACLE] ${label} → ${(clamped * 100).toFixed(1)}¢ · Knock-outs: ${wins} WIN, ${losses} LOSS · Bad Debt $0.00`,
      "shock"
    );

    // Execute live Solana Devnet update_oracle + permissionless knockout_position cranks
    if (DEVNET_CONFIG.deployed && DEVNET_CONFIG.markets[market.slug]) {
      fetch("/api/oracle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          marketSlug: market.slug,
          newProb: clamped,
          newLambda: market.lambda,
          knockoutTargets: breachedTargets,
        }),
      })
        .then((r) => r.json())
        .then(
          async (data: {
            oracleSig?: string;
            knockoutSigs?: Array<{ positionId: number; signature: string }>;
          }) => {
            if (data.oracleSig) {
              pushLog(
                `[DEVNET ORACLE] ${label} (${(clamped * 100).toFixed(1)}¢) confirmed on-chain`,
                "shock",
                data.oracleSig
              );
            }
            if (Array.isArray(data.knockoutSigs)) {
              for (const ko of data.knockoutSigs) {
                pushLog(
                  `[DEVNET KNOCK-OUT] Position #${ko.positionId} settled on-chain ($0.00 Bad Debt)`,
                  "win",
                  ko.signature
                );
              }
            }
            if (walletAddr && isLiveWallet) {
              await syncLiveBalance(walletAddr);
            }
            await Promise.all([refreshVaultState(), syncOnChainMarkets()]);
          }
        )
        .catch(() => {});
    }
  };

  const updateMarketLambda = (marketId: string, lambda: number) => {
    setMarkets((prev) => prev.map((m) => (m.id === marketId ? { ...m, lambda } : m)));
  };

  const depositLp = (amount: number): boolean => {
    if (amount <= 0 || amount > usdcBalance) {
      pushLog("Insufficient Mock USDC for LP deposit.", "loss");
      return false;
    }
    const shares = lpTotalAssets > 0 ? (amount * lpTotalShares) / lpTotalAssets : amount;
    setUsdcBalance((b) => b - amount);
    setLpTotalAssets((tvl) => tvl + amount);
    setLpTotalShares((s) => s + shares);
    setLpUserShares((s) => s + shares);
    pushLog(`LP Vault deposit +${fmtUsd(amount)} Mock USDC.`, "win");
    const wallet = getInjectedWallet();
    if (wallet && DEVNET_CONFIG.deployed) {
      sendDepositLpTx({ wallet, amountUsdc: amount })
        .then((sig) =>
          pushLog(`[DEVNET CONFIRMED] deposit_lp ${fmtUsd(amount)} on Solana Devnet.`, "win", sig)
        )
        .catch(() => {});
    }
    return true;
  };

  const withdrawLp = (): boolean => {
    if (lpUserShares <= 0) return false;
    const assets = (lpUserShares * lpTotalAssets) / lpTotalShares;
    if (lpTotalAssets - assets < totalReservedProfit) {
      pushLog("Solvency Guard blocked withdrawal: LP collateral is backing open corridors.", "loss");
      return false;
    }
    setUsdcBalance((b) => b + assets);
    setLpTotalAssets((tvl) => tvl - assets);
    setLpTotalShares((s) => s - lpUserShares);
    setLpUserShares(0);
    pushLog(`LP Vault withdrawal ${fmtUsd(assets)} Mock USDC.`, "info");
    return true;
  };

  return (
    <LimesContext.Provider
      value={{
        markets,
        loadingMarkets,
        searchQuery,
        setSearchQuery,
        activeCategory,
        setActiveCategory,
        theme,
        toggleTheme,
        walletAddr,
        isLiveWallet,
        connectWallet,
        disconnectWallet,
        usdcBalance,
        refreshBalance,
        faucetPending,
        mintMockUsdc,
        latestTx,
        dismissLatestTx,
        lpTotalAssets,
        lpUserShares,
        lpTotalShares,
        vaultTokenBalance,
        refreshVaultState,
        totalFeesCollected,
        totalReservedProfit,
        utilizationPct,
        solvencyRatioPct,
        positions,
        openPositions,
        logs,
        openPosition,
        closePositionEarly,
        applyOracleShock,
        updateMarketLambda,
        depositLp,
        withdrawLp,
      }}
    >
      {children}
    </LimesContext.Provider>
  );
}

export function useLimes() {
  const ctx = useContext(LimesContext);
  if (!ctx) throw new Error("useLimes must be used inside LimesProvider");
  return ctx;
}
