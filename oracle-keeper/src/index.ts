import { fetchLivePolymarkets } from "./polymarket.js";

const POLL_INTERVAL_MS = Number(process.env.POLL_INTERVAL_MS ?? 10_000);
const ONCE = process.argv.includes("--once");

async function tick() {
  const markets = await fetchLivePolymarkets(6);
  const ts = new Date().toISOString();
  console.log(`\n[LIMES Keeper @ ${ts}] Synced ${markets.length} live markets (${markets[0]?.source}):`);
  for (const m of markets) {
    const probScaled = Math.round(m.yesProb * 1_000_000);
    const lamScaled = Math.round(m.lambdaJumpWeight * 1_000_000);
    console.log(
      `  • ${(m.yesProb * 100).toFixed(1)}¢ (p=${probScaled}, λ=${lamScaled}) | $${(
        m.volumeUsd / 1e6
      ).toFixed(1)}M vol | ${m.question}`
    );
  }
}

async function main() {
  await tick();
  if (ONCE) return;
  setInterval(() => {
    tick().catch((err) => console.error("[LIMES Keeper] tick error:", err));
  }, POLL_INTERVAL_MS);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
