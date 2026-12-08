#![no_std]

#[cfg(test)]
extern crate std;

/// Probability fixed-point scale: 1.00 = 1_000_000 (1 bps = 100)
pub const PROB_SCALE: u64 = 1_000_000;
/// Leverage fixed-point scale: 1.0x = 10_000, 10.0x = 100_000
pub const LEV_SCALE: u64 = 10_000;
/// Fee basis points scale: 100% = 10_000, 0.50% = 50
pub const BPS_SCALE: u64 = 10_000;

/// Minimum allowed entry probability: 5% (50_000)
pub const MIN_ENTRY_PROB: u64 = 50_000;
/// Maximum allowed entry probability: 95% (950_000)
pub const MAX_ENTRY_PROB: u64 = 950_000;
/// Minimum leverage: 1.0x
pub const MIN_LEVERAGE: u64 = 10_000;
/// Maximum leverage: 10.0x
pub const MAX_LEVERAGE: u64 = 100_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Side {
    Long,
    Short,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum KnockoutStatus {
    Active,
    KnockedOutLoss,
    KnockedOutWin,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum MathError {
    InvalidEntryProb,
    InvalidCurrentProb,
    InvalidLeverage,
    InvalidCollateral,
    InvalidLambda,
    InvalidFeeBps,
    MathOverflow,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct CorridorBounds {
    pub p_down: u64,
    pub p_up: u64,
    pub width: u64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ExitQuote {
    pub status: KnockoutStatus,
    pub v_linear: u64,
    pub v_jump: u64,
    pub gross_payout: u64,
    pub fee: u64,
    pub net_payout: u64,
    pub max_total_payout: u64,
}

/// Computes the Martingale-Fair asymmetric corridor [p_down, p_up] for entry probability p0
/// and leverage L (scaled by LEV_SCALE = 10_000):
///
///   p_down = p0 * (1 - 1/L)
///   p_up   = 1 - (1 - p0) * (1 - 1/L)
///
/// Guarantees:
///   - width = p_up - p_down ~= PROB_SCALE / (L / LEV_SCALE)
///   - At L = 1x: p_down = 0, p_up = 1_000_000
///   - Fair martingale EV = 0 under both continuous diffusion and instant binary jump
pub fn compute_corridor(entry_prob: u64, leverage: u64) -> Result<CorridorBounds, MathError> {
    if !(MIN_ENTRY_PROB..=MAX_ENTRY_PROB).contains(&entry_prob) {
        return Err(MathError::InvalidEntryProb);
    }
    if !(MIN_LEVERAGE..=MAX_LEVERAGE).contains(&leverage) {
        return Err(MathError::InvalidLeverage);
    }

    let p0 = entry_prob as u128;
    let lev = leverage as u128;
    let lev_minus_1 = (leverage - LEV_SCALE) as u128;
    let one = PROB_SCALE as u128;

    let p_down = (p0.checked_mul(lev_minus_1).ok_or(MathError::MathOverflow)?) / lev;
    let upper_margin = ((one - p0)
        .checked_mul(lev_minus_1)
        .ok_or(MathError::MathOverflow)?)
        / lev;
    let p_up = one - upper_margin;

    let p_down_u64 = p_down as u64;
    let p_up_u64 = p_up as u64;
    let width = p_up_u64.saturating_sub(p_down_u64);

    if width == 0 {
        return Err(MathError::MathOverflow);
    }

    Ok(CorridorBounds {
        p_down: p_down_u64,
        p_up: p_up_u64,
        width,
    })
}

/// Computes the exact maximum profit the LP vault must reserve for a position.
/// Total maximum payout to trader is `collateral + max_profit`.
///
///   Long:  max_profit = floor(C * (1 - p0) / p0)
///   Short: max_profit = floor(C * p0 / (1 - p0))
pub fn compute_max_profit(
    side: Side,
    collateral: u64,
    entry_prob: u64,
) -> Result<u64, MathError> {
    if collateral == 0 {
        return Err(MathError::InvalidCollateral);
    }
    if !(MIN_ENTRY_PROB..=MAX_ENTRY_PROB).contains(&entry_prob) {
        return Err(MathError::InvalidEntryProb);
    }

    let c = collateral as u128;
    let p0 = entry_prob as u128;
    let one = PROB_SCALE as u128;

    let max_profit = match side {
        Side::Long => c.checked_mul(one - p0).ok_or(MathError::MathOverflow)? / p0,
        Side::Short => c.checked_mul(p0).ok_or(MathError::MathOverflow)? / (one - p0),
    };

    u64::try_from(max_profit).map_err(|_| MathError::MathOverflow)
}

/// Checks whether the current oracle probability has breached either knock-out barrier.
pub fn check_knockout(
    side: Side,
    p_down: u64,
    p_up: u64,
    current_prob: u64,
) -> KnockoutStatus {
    match side {
        Side::Long => {
            if current_prob <= p_down {
                KnockoutStatus::KnockedOutLoss
            } else if current_prob >= p_up {
                KnockoutStatus::KnockedOutWin
            } else {
                KnockoutStatus::Active
            }
        }
        Side::Short => {
            if current_prob >= p_up {
                KnockoutStatus::KnockedOutLoss
            } else if current_prob <= p_down {
                KnockoutStatus::KnockedOutWin
            } else {
                KnockoutStatus::Active
            }
        }
    }
}

/// Computes the exact payout for closing or settling a corridor position at `current_prob`.
///
/// - If knocked out on loss barrier: payout = 0 (bad debt = 0 unconditionally).
/// - If knocked out on win barrier:  gross payout = collateral + max_profit (pre-reserved in vault).
/// - If active inside corridor:      regime-blended mark
///     V_exit = (1 - lambda) * V_linear + lambda * V_jump
///   which is exact at entry (V_exit(p0) == collateral) for all lambda in [0, 1].
pub fn compute_exit_payout(
    side: Side,
    collateral: u64,
    entry_prob: u64,
    leverage: u64,
    current_prob: u64,
    lambda: u64,
    fee_bps: u16,
) -> Result<ExitQuote, MathError> {
    if current_prob > PROB_SCALE {
        return Err(MathError::InvalidCurrentProb);
    }
    if lambda > PROB_SCALE {
        return Err(MathError::InvalidLambda);
    }
    if fee_bps as u64 > BPS_SCALE {
        return Err(MathError::InvalidFeeBps);
    }

    let bounds = compute_corridor(entry_prob, leverage)?;
    let max_profit = compute_max_profit(side, collateral, entry_prob)?;
    let max_total_payout = collateral
        .checked_add(max_profit)
        .ok_or(MathError::MathOverflow)?;

    let status = check_knockout(side, bounds.p_down, bounds.p_up, current_prob);

    match status {
        KnockoutStatus::KnockedOutLoss => Ok(ExitQuote {
            status,
            v_linear: 0,
            v_jump: 0,
            gross_payout: 0,
            fee: 0,
            net_payout: 0,
            max_total_payout,
        }),
        KnockoutStatus::KnockedOutWin => {
            let fee = ((max_profit as u128) * (fee_bps as u128) / (BPS_SCALE as u128)) as u64;
            let net_payout = max_total_payout.saturating_sub(fee);
            Ok(ExitQuote {
                status,
                v_linear: max_total_payout,
                v_jump: max_total_payout,
                gross_payout: max_total_payout,
                fee,
                net_payout,
                max_total_payout,
            })
        }
        KnockoutStatus::Active => {
            let col = collateral as u128;
            let max_prof = max_profit as u128;
            let max_tot = max_total_payout as u128;
            let one = PROB_SCALE as u128;

            // Piecewise-exact linear interpolation anchored at (entry_prob -> collateral),
            // eliminating fixed-point corridor truncation drift at entry.
            let v_linear = match side {
                Side::Long => {
                    if current_prob >= entry_prob {
                        let num = (current_prob - entry_prob) as u128;
                        let den = (bounds.p_up - entry_prob) as u128;
                        col.checked_add(
                            max_prof.checked_mul(num).ok_or(MathError::MathOverflow)? / den,
                        )
                        .ok_or(MathError::MathOverflow)?
                    } else {
                        let num = (current_prob - bounds.p_down) as u128;
                        let den = (entry_prob - bounds.p_down) as u128;
                        col.checked_mul(num).ok_or(MathError::MathOverflow)? / den
                    }
                }
                Side::Short => {
                    if current_prob <= entry_prob {
                        let num = (entry_prob - current_prob) as u128;
                        let den = (entry_prob - bounds.p_down) as u128;
                        col.checked_add(
                            max_prof.checked_mul(num).ok_or(MathError::MathOverflow)? / den,
                        )
                        .ok_or(MathError::MathOverflow)?
                    } else {
                        let num = (bounds.p_up - current_prob) as u128;
                        let den = (bounds.p_up - entry_prob) as u128;
                        col.checked_mul(num).ok_or(MathError::MathOverflow)? / den
                    }
                }
            };

            let v_jump = match side {
                Side::Long => {
                    (max_tot
                        .checked_mul(current_prob as u128)
                        .ok_or(MathError::MathOverflow)?)
                        / one
                }
                Side::Short => {
                    (max_tot
                        .checked_mul((PROB_SCALE - current_prob) as u128)
                        .ok_or(MathError::MathOverflow)?)
                        / one
                }
            };

            let lam = lambda as u128;
            let blended = (v_linear
                .checked_mul(one - lam)
                .ok_or(MathError::MathOverflow)?
                .checked_add(v_jump.checked_mul(lam).ok_or(MathError::MathOverflow)?)
                .ok_or(MathError::MathOverflow)?)
                / one;

            let gross_payout = (blended.min(max_tot)) as u64;
            let fee = ((gross_payout as u128) * (fee_bps as u128) / (BPS_SCALE as u128)) as u64;
            let net_payout = gross_payout.saturating_sub(fee);

            Ok(ExitQuote {
                status,
                v_linear: v_linear.min(max_tot) as u64,
                v_jump: v_jump.min(max_tot) as u64,
                gross_payout,
                fee,
                net_payout,
                max_total_payout,
            })
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Simple deterministic xorshift64 PRNG for reproducible fuzzing without external deps
    struct Rng(u64);
    impl Rng {
        fn next(&mut self) -> u64 {
            let mut x = self.0;
            x ^= x << 13;
            x ^= x >> 7;
            x ^= x << 17;
            self.0 = x;
            x
        }
        fn range(&mut self, lo: u64, hi: u64) -> u64 {
            lo + (self.next() % (hi - lo + 1))
        }
    }

    #[test]
    fn test_1x_reduces_to_standard_binary_share() {
        for &p0 in &[100_000, 250_000, 500_000, 800_000, 900_000] {
            let c = compute_corridor(p0, 10_000).unwrap();
            assert_eq!(c.p_down, 0);
            assert_eq!(c.p_up, PROB_SCALE);
            assert_eq!(c.width, PROB_SCALE);
        }
    }

    #[test]
    fn test_5x_corridor_exact_examples() {
        // p0 = 0.50, L = 5x -> [0.40, 0.60], width = 0.20
        let c50 = compute_corridor(500_000, 50_000).unwrap();
        assert_eq!(c50.p_down, 400_000);
        assert_eq!(c50.p_up, 600_000);
        assert_eq!(c50.width, 200_000);

        // p0 = 0.80, L = 5x -> [0.64, 0.84], width = 0.20
        let c80 = compute_corridor(800_000, 50_000).unwrap();
        assert_eq!(c80.p_down, 640_000);
        assert_eq!(c80.p_up, 840_000);
        assert_eq!(c80.width, 200_000);
    }

    #[test]
    fn test_entry_price_is_exact_for_all_lambda() {
        let collateral = 100_000_000; // $100 USDC
        for &side in &[Side::Long, Side::Short] {
            for &p0 in &[200_000, 500_000, 800_000] {
                for &lev in &[10_000, 30_000, 50_000, 100_000] {
                    for &lambda in &[0, 250_000, 500_000, 1_000_000] {
                        let q =
                            compute_exit_payout(side, collateral, p0, lev, p0, lambda, 0).unwrap();
                        assert_eq!(q.status, KnockoutStatus::Active);
                        // Within 2 micro-USDC rounding error
                        let diff = q.gross_payout.abs_diff(collateral);
                        assert!(
                            diff <= 2,
                            "Entry mismatch: side={:?} p0={} lev={} lambda={} gross={} col={}",
                            side,
                            p0,
                            lev,
                            lambda,
                            q.gross_payout,
                            collateral
                        );
                    }
                }
            }
        }
    }

    #[test]
    fn test_martingale_fairness_on_instant_binary_jump() {
        // Under an instant jump to 1 (prob p0) or 0 (prob 1 - p0),
        // E[payout] must equal collateral (zero free-lunch skew exploit).
        let collateral = 1_000_000_000u64; // $1,000
        for &side in &[Side::Long, Side::Short] {
            for &p0 in &[150_000u64, 300_000, 500_000, 750_000, 850_000] {
                for &lev in &[10_000u64, 20_000, 50_000, 100_000] {
                    let q_yes =
                        compute_exit_payout(side, collateral, p0, lev, PROB_SCALE, 500_000, 0)
                            .unwrap();
                    let q_no =
                        compute_exit_payout(side, collateral, p0, lev, 0, 500_000, 0).unwrap();

                    let p_yes = p0 as f64 / PROB_SCALE as f64;
                    let expected_payout =
                        p_yes * (q_yes.gross_payout as f64) + (1.0 - p_yes) * (q_no.gross_payout as f64);
                    let rel_err = (expected_payout - collateral as f64).abs() / (collateral as f64);
                    assert!(
                        rel_err < 1e-6,
                        "Martingale violation: side={:?} p0={} lev={} ev={} col={}",
                        side,
                        p0,
                        lev,
                        expected_payout,
                        collateral
                    );
                }
            }
        }
    }

    #[test]
    fn test_fuzz_2000_random_positions_unconditional_zero_bad_debt() {
        // Simulate 2,000 randomized positions + vault solvency tracking under
        // extreme jumps (0, 1, random shocks) and continuous paths.
        let mut rng = Rng(0xDEADBEEF_CAFEBABE);
        let mut vault_lp_assets: u128 = 500_000_000_000; // $500,000 LP TVL
        let mut total_reserved: u128 = 0;

        for _ in 0..2000 {
            let side = if rng.next() % 2 == 0 {
                Side::Long
            } else {
                Side::Short
            };
            let p0 = rng.range(MIN_ENTRY_PROB, MAX_ENTRY_PROB);
            let lev = rng.range(MIN_LEVERAGE, MAX_LEVERAGE);
            let collateral = rng.range(1_000_000, 5_000_000_000); // $1 to $5,000
            let lambda = rng.range(0, PROB_SCALE);
            let fee_bps = rng.range(0, 100) as u16;

            let max_profit = compute_max_profit(side, collateral, p0).unwrap();
            let max_total = collateral + max_profit;

            // Vault reserves max_profit at open
            if total_reserved + (max_profit as u128) > vault_lp_assets {
                continue;
            }
            total_reserved += max_profit as u128;
            let vault_cash = vault_lp_assets + (collateral as u128);

            // Pick a brutal exit price: 33% instant 0, 33% instant 1, 34% random
            let current_prob = match rng.next() % 3 {
                0 => 0,
                1 => PROB_SCALE,
                _ => rng.range(0, PROB_SCALE),
            };

            let quote =
                compute_exit_payout(side, collateral, p0, lev, current_prob, lambda, fee_bps)
                    .unwrap();

            // Unconditional solvency invariants:
            assert!(quote.gross_payout <= max_total);
            assert!(quote.net_payout <= quote.gross_payout);
            assert!(quote.net_payout as u128 <= vault_cash);

            // Update vault after settlement
            total_reserved -= max_profit as u128;
            vault_lp_assets = vault_cash - (quote.net_payout as u128);
            assert!(vault_lp_assets >= total_reserved);
        }
    }
}
