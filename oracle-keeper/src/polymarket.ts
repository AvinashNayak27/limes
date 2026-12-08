export interface LivePredictionMarket {
  id: string;
  question: string;
  slug: string;
  yesProb: number; // 0..1
  volumeUsd: number;
  endDateIso: string;
  lambdaJumpWeight: number; // 0.10..0.90
  source: "polymarket" | "fallback";
}

const FALLBACK_MARKETS: LivePredictionMarket[] = [
  {
    id: "pm-fed-cut",
    question: "Will the Fed cut rates at the next FOMC meeting?",
    slug: "fed-rate-cut-next-fomc",
    yesProb: 0.64,
    volumeUsd: 42_800_000,
    endDateIso: new Date(Date.now() + 14 * 86400_000).toISOString(),
    lambdaJumpWeight: 0.32,
    source: "fallback",
  },
  {
    id: "pm-sol-300",
    question: "Will SOL trade above $300 before end of quarter?",
    slug: "sol-above-300-eoq",
    yesProb: 0.48,
    volumeUsd: 18_450_000,
    endDateIso: new Date(Date.now() + 25 * 86400_000).toISOString(),
    lambdaJumpWeight: 0.22,
    source: "fallback",
  },
  {
    id: "pm-btc-150k",
    question: "Will Bitcoin reach $150,000 this year?",
    slug: "btc-150k-this-year",
    yesProb: 0.37,
    volumeUsd: 65_100_000,
    endDateIso: new Date(Date.now() + 21 * 86400_000).toISOString(),
    lambdaJumpWeight: 0.25,
    source: "fallback",
  },
];

/**
 * Computes the jump-risk weight lambda in [0.10, 0.90] from time remaining until resolution.
 * Far from expiry (>30d): lambda -> 0.10 (continuous diffusion dominates).
 * Near expiry (<24h): lambda -> 0.90 (binary jump-to-resolution dominates).
 */
export function computeLambdaFromExpiry(endDateIso: string, nowMs = Date.now()): number {
  const endMs = Date.parse(endDateIso);
  if (!Number.isFinite(endMs)) return 0.25;
  const remainingDays = Math.max(0, (endMs - nowMs) / 86_400_000);
  const windowDays = 30;
  const raw = 1 - Math.min(1, remainingDays / windowDays);
  return Math.round((0.1 + 0.8 * raw) * 1000) / 1000;
}

export async function fetchLivePolymarkets(limit = 8): Promise<LivePredictionMarket[]> {
  try {
    const url = `https://gamma-api.polymarket.com/markets?active=true&closed=false&order=volume&ascending=false&limit=${limit * 2}`;
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const raw = (await res.json()) as Array<{
      id?: string;
      question?: string;
      slug?: string;
      outcomePrices?: string;
      volumeNum?: number;
      endDate?: string;
    }>;

    const parsed: LivePredictionMarket[] = [];
    for (const m of raw) {
      if (!m.question || !m.outcomePrices) continue;
      let prices: number[] = [];
      try {
        const arr = JSON.parse(m.outcomePrices);
        if (Array.isArray(arr)) prices = arr.map((x) => Number(x));
      } catch {
        continue;
      }
      const yesProb = prices[0];
      if (!Number.isFinite(yesProb) || yesProb < 0.06 || yesProb > 0.94) continue;

      const endDateIso = m.endDate ?? new Date(Date.now() + 14 * 86400_000).toISOString();
      parsed.push({
        id: String(m.id ?? m.slug ?? parsed.length),
        question: m.question,
        slug: m.slug ?? String(m.id ?? parsed.length),
        yesProb: Math.round(yesProb * 10000) / 10000,
        volumeUsd: Number(m.volumeNum ?? 0),
        endDateIso,
        lambdaJumpWeight: computeLambdaFromExpiry(endDateIso),
        source: "polymarket",
      });
      if (parsed.length >= limit) break;
    }

    return parsed.length > 0 ? parsed : FALLBACK_MARKETS;
  } catch {
    return FALLBACK_MARKETS;
  }
}
