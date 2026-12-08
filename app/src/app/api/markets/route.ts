import { NextResponse } from "next/server";
import { Connection, PublicKey } from "@solana/web3.js";
import devnetConfig from "@/lib/devnetConfig.json";

export type MarketCategory = "Crypto" | "Macro" | "Politics" | "Tech" | "Sports";

export interface MarketFeedItem {
  id: string;
  question: string;
  slug: string;
  category: MarketCategory;
  yesProb: number;
  volumeUsd: number;
  endDateIso: string;
  lambda: number;
  source: "devnet";
  marketPda: string;
  history: number[];
}

function generateHistory(currentProb: number, seed: number): number[] {
  const pts: number[] = [];
  let p = Math.min(0.92, Math.max(0.08, currentProb + ((seed % 7) - 3) * 0.02));
  let s = seed * 9301 + 49297;
  for (let i = 0; i < 36; i++) {
    s = (s * 9301 + 49297) % 233280;
    const rnd = s / 233280 - 0.5;
    const pull = (currentProb - p) * 0.16;
    p = Math.min(0.95, Math.max(0.05, p + pull + rnd * 0.022));
    pts.push(Math.round(p * 1000) / 1000);
  }
  pts[pts.length - 1] = currentProb;
  return pts;
}

const LIVE_DEVNET_MARKETS: Array<{
  id: string;
  slug: string;
  question: string;
  category: MarketCategory;
  defaultProb: number;
  defaultLambda: number;
  volumeUsd: number;
  daysLeft: number;
  seed: number;
}> = [
  {
    id: "sol-300",
    slug: "sol-above-300",
    question: "Will SOL trade above $300 before end of quarter?",
    category: "Crypto",
    defaultProb: 0.52,
    defaultLambda: 0.42,
    volumeUsd: 24_800_000,
    daysLeft: 18,
    seed: 11,
  },
  {
    id: "fed-cut",
    slug: "fed-rate-cut-fomc",
    question: "Will the Fed cut rates by 25+ bps at the next FOMC?",
    category: "Macro",
    defaultProb: 0.68,
    defaultLambda: 0.63,
    volumeUsd: 58_200_000,
    daysLeft: 10,
    seed: 29,
  },
  {
    id: "btc-150k",
    slug: "btc-150k-june",
    question: "Will Bitcoin reach $150,000 before June?",
    category: "Crypto",
    defaultProb: 0.36,
    defaultLambda: 0.21,
    volumeUsd: 71_400_000,
    daysLeft: 26,
    seed: 47,
  },
  {
    id: "sol-etf",
    slug: "sol-staking-etf-2b",
    question: "Will a Spot Solana Staking ETF surpass $2B AUM?",
    category: "Crypto",
    defaultProb: 0.79,
    defaultLambda: 0.5,
    volumeUsd: 16_900_000,
    daysLeft: 15,
    seed: 61,
  },
];

export const dynamic = "force-dynamic";

export async function GET() {
  const deployedMarkets = devnetConfig.markets as Record<
    string,
    { marketId: number; marketPda: string }
  >;

  const liveOnly = LIVE_DEVNET_MARKETS.filter((m) => Boolean(deployedMarkets[m.slug]));

  let onChainAccounts: Array<Buffer | null> = liveOnly.map(() => null);
  try {
    const connection = new Connection(devnetConfig.rpcUrl, "confirmed");
    const pubkeys = liveOnly.map((m) => new PublicKey(deployedMarkets[m.slug].marketPda));
    const infos = await connection.getMultipleAccountsInfo(pubkeys, "confirmed");
    onChainAccounts = infos.map((info) => (info?.data ? Buffer.from(info.data) : null));
  } catch {
    // Fallback to default seeded probs if RPC temporarily unreachable
  }

  const markets: MarketFeedItem[] = liveOnly.map((m, idx) => {
    let yesProb = m.defaultProb;
    let lambda = m.defaultLambda;
    const data = onChainAccounts[idx];
    if (data && data.length >= 128) {
      const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
      yesProb = Math.round((Number(view.getBigUint64(112, true)) / 1_000_000) * 1000) / 1000;
      lambda = Math.round((Number(view.getBigUint64(120, true)) / 1_000_000) * 100) / 100;
    }

    return {
      id: m.id,
      question: m.question,
      slug: m.slug,
      category: m.category,
      yesProb,
      volumeUsd: m.volumeUsd,
      endDateIso: new Date(Date.now() + m.daysLeft * 86400_000).toISOString(),
      lambda,
      source: "devnet",
      marketPda: deployedMarkets[m.slug].marketPda,
      history: generateHistory(yesProb, m.seed),
    };
  });

  return NextResponse.json({ markets });
}
