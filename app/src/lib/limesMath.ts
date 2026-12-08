export type Side = "long" | "short";
export type KnockoutStatus = "active" | "knocked_out_loss" | "knocked_out_win";

export const PROB_SCALE = 1_000_000;
export const LEV_SCALE = 10_000;
export const BPS_SCALE = 10_000;
export const TRADE_FEE_BPS = 50; // 0.50%
export const MAX_UTILIZATION_BPS = 8000; // 80%

export interface CorridorBounds {
  pDown: number; // 0..1
  pUp: number; // 0..1
  width: number; // 1/L
}

export interface ExitQuote {
  status: KnockoutStatus;
  vLinear: number;
  vJump: number;
  grossPayout: number;
  fee: number;
  netPayout: number;
  maxTotalPayout: number;
  pnl: number;
  roePct: number;
}

/**
 * Exact TypeScript mirror of crates/limes-math/src/lib.rs:
 *   p_down = p0 * (1 - 1/L)
 *   p_up   = 1 - (1 - p0) * (1 - 1/L)
 *   width  = 1 / L
 */
export function computeCorridor(entryProb: number, leverage: number): CorridorBounds {
  const p0 = Math.min(0.95, Math.max(0.05, entryProb));
  const L = Math.min(10, Math.max(1, leverage));
  const pDown = p0 * (1 - 1 / L);
  const pUp = 1 - (1 - p0) * (1 - 1 / L);
  return {
    pDown,
    pUp,
    width: pUp - pDown,
  };
}

/**
 * Exact max profit the LP vault must reserve at open:
 *   Long:  C * (1 - p0) / p0
 *   Short: C * p0 / (1 - p0)
 */
export function computeMaxProfit(side: Side, collateral: number, entryProb: number): number {
  const p0 = Math.min(0.95, Math.max(0.05, entryProb));
  if (side === "long") {
    return (collateral * (1 - p0)) / p0;
  }
  return (collateral * p0) / (1 - p0);
}

export function checkKnockout(
  side: Side,
  pDown: number,
  pUp: number,
  currentProb: number
): KnockoutStatus {
  if (side === "long") {
    if (currentProb <= pDown + 1e-9) return "knocked_out_loss";
    if (currentProb >= pUp - 1e-9) return "knocked_out_win";
    return "active";
  }
  if (currentProb >= pUp - 1e-9) return "knocked_out_loss";
  if (currentProb <= pDown + 1e-9) return "knocked_out_win";
  return "active";
}

/**
 * Regime-blended early exit & knock-out settlement mirror of crates/limes-math:
 *   V_exit = (1 - lambda) * V_linear + lambda * V_jump
 */
export function computeExitPayout(
  side: Side,
  collateral: number,
  entryProb: number,
  leverage: number,
  currentProb: number,
  lambda: number,
  feeBps = TRADE_FEE_BPS
): ExitQuote {
  const bounds = computeCorridor(entryProb, leverage);
  const maxProfit = computeMaxProfit(side, collateral, entryProb);
  const maxTotalPayout = collateral + maxProfit;
  const status = checkKnockout(side, bounds.pDown, bounds.pUp, currentProb);

  if (status === "knocked_out_loss") {
    return {
      status,
      vLinear: 0,
      vJump: 0,
      grossPayout: 0,
      fee: 0,
      netPayout: 0,
      maxTotalPayout,
      pnl: -collateral,
      roePct: -100,
    };
  }

  if (status === "knocked_out_win") {
    const fee = (maxProfit * feeBps) / BPS_SCALE;
    const netPayout = Math.max(0, maxTotalPayout - fee);
    const pnl = netPayout - collateral;
    return {
      status,
      vLinear: maxTotalPayout,
      vJump: maxTotalPayout,
      grossPayout: maxTotalPayout,
      fee,
      netPayout,
      maxTotalPayout,
      pnl,
      roePct: (pnl / collateral) * 100,
    };
  }

  let vLinear: number;
  if (side === "long") {
    vLinear =
      currentProb >= entryProb
        ? collateral + (maxProfit * (currentProb - entryProb)) / (bounds.pUp - entryProb)
        : (collateral * (currentProb - bounds.pDown)) / (entryProb - bounds.pDown);
  } else {
    vLinear =
      currentProb <= entryProb
        ? collateral + (maxProfit * (entryProb - currentProb)) / (entryProb - bounds.pDown)
        : (collateral * (bounds.pUp - currentProb)) / (bounds.pUp - entryProb);
  }

  const vJump =
    side === "long" ? maxTotalPayout * currentProb : maxTotalPayout * (1 - currentProb);

  const lam = Math.min(1, Math.max(0, lambda));
  const grossPayout = Math.min(maxTotalPayout, Math.max(0, (1 - lam) * vLinear + lam * vJump));
  const fee = (grossPayout * feeBps) / BPS_SCALE;
  const netPayout = Math.max(0, grossPayout - fee);
  const pnl = netPayout - collateral;

  return {
    status,
    vLinear,
    vJump,
    grossPayout,
    fee,
    netPayout,
    maxTotalPayout,
    pnl,
    roePct: (pnl / collateral) * 100,
  };
}
