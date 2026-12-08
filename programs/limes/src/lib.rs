use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, Transfer};
use limes_math::{
    check_knockout, compute_corridor, compute_exit_payout, compute_max_profit, KnockoutStatus,
    Side as MathSide, BPS_SCALE, PROB_SCALE,
};

declare_id!("88MpmVcFb66Dq3V49Nk33mNwvrzVp5bWXsoDxkDvWtqc");

#[program]
pub mod limes {
    use super::*;

    /// Initialize the protocol LP Vault PDA with risk parameters.
    pub fn init_vault(
        ctx: Context<InitVault>,
        max_utilization_bps: u16,
        trade_fee_bps: u16,
    ) -> Result<()> {
        require!(
            max_utilization_bps > 0 && max_utilization_bps <= BPS_SCALE as u16,
            LimesError::InvalidConfig
        );
        require!(trade_fee_bps <= 500, LimesError::InvalidConfig);

        let vault = &mut ctx.accounts.vault;
        vault.authority = ctx.accounts.authority.key();
        vault.usdc_mint = ctx.accounts.usdc_mint.key();
        vault.vault_token_account = ctx.accounts.vault_token_account.key();
        vault.lp_total_assets = 0;
        vault.lp_total_shares = 0;
        vault.total_reserved_profit = 0;
        vault.total_fees_collected = 0;
        vault.max_utilization_bps = max_utilization_bps;
        vault.trade_fee_bps = trade_fee_bps;
        vault.bump = ctx.bumps.vault;
        Ok(())
    }

    /// Deposit USDC into the LP Vault to back corridor payouts and earn trading fees.
    pub fn deposit_lp(ctx: Context<DepositLp>, amount: u64) -> Result<()> {
        require!(amount > 0, LimesError::InvalidAmount);

        let vault = &mut ctx.accounts.vault;
        let shares = if vault.lp_total_shares == 0 || vault.lp_total_assets == 0 {
            amount
        } else {
            ((amount as u128)
                .checked_mul(vault.lp_total_shares as u128)
                .ok_or(LimesError::MathOverflow)?
                / (vault.lp_total_assets as u128)) as u64
        };
        require!(shares > 0, LimesError::InvalidAmount);

        token::transfer(
            CpiContext::new(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.lp_usdc_account.to_account_info(),
                    to: ctx.accounts.vault_token_account.to_account_info(),
                    authority: ctx.accounts.lp_provider.to_account_info(),
                },
            ),
            amount,
        )?;

        vault.lp_total_assets = vault
            .lp_total_assets
            .checked_add(amount)
            .ok_or(LimesError::MathOverflow)?;
        vault.lp_total_shares = vault
            .lp_total_shares
            .checked_add(shares)
            .ok_or(LimesError::MathOverflow)?;

        let lp_account = &mut ctx.accounts.lp_position;
        if lp_account.owner == Pubkey::default() {
            lp_account.owner = ctx.accounts.lp_provider.key();
            lp_account.bump = ctx.bumps.lp_position;
        }
        lp_account.shares = lp_account
            .shares
            .checked_add(shares)
            .ok_or(LimesError::MathOverflow)?;

        emit!(LpDeposited {
            provider: ctx.accounts.lp_provider.key(),
            amount,
            shares,
            lp_total_assets: vault.lp_total_assets,
        });
        Ok(())
    }

    /// Withdraw USDC from the LP Vault. Reverts if withdrawal would violate the
    /// unconditional solvency invariant: lp_total_assets >= total_reserved_profit.
    pub fn withdraw_lp(ctx: Context<WithdrawLp>, shares: u64) -> Result<()> {
        require!(shares > 0, LimesError::InvalidAmount);
        let lp_account = &mut ctx.accounts.lp_position;
        require!(lp_account.shares >= shares, LimesError::InsufficientLpShares);

        let vault = &mut ctx.accounts.vault;
        let amount = ((shares as u128)
            .checked_mul(vault.lp_total_assets as u128)
            .ok_or(LimesError::MathOverflow)?
            / (vault.lp_total_shares as u128)) as u64;
        require!(amount > 0, LimesError::InvalidAmount);

        let remaining_assets = vault
            .lp_total_assets
            .checked_sub(amount)
            .ok_or(LimesError::MathOverflow)?;
        require!(
            remaining_assets >= vault.total_reserved_profit,
            LimesError::SolvencyInvariantViolation
        );

        let seeds: &[&[u8]] = &[b"vault", &[vault.bump]];
        let signer = &[seeds];
        token::transfer(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.vault_token_account.to_account_info(),
                    to: ctx.accounts.lp_usdc_account.to_account_info(),
                    authority: vault.to_account_info(),
                },
                signer,
            ),
            amount,
        )?;

        vault.lp_total_assets = remaining_assets;
        vault.lp_total_shares = vault
            .lp_total_shares
            .checked_sub(shares)
            .ok_or(LimesError::MathOverflow)?;
        lp_account.shares = lp_account
            .shares
            .checked_sub(shares)
            .ok_or(LimesError::MathOverflow)?;

        emit!(LpWithdrawn {
            provider: ctx.accounts.lp_provider.key(),
            amount,
            shares,
            lp_total_assets: vault.lp_total_assets,
        });
        Ok(())
    }

    /// Register a new prediction market backed by live probability oracle feeds.
    pub fn create_market(
        ctx: Context<CreateMarket>,
        market_id: u64,
        title: [u8; 64],
        initial_prob: u64,
        lambda_jump_weight: u64,
        resolve_ts: i64,
        max_staleness_secs: i64,
    ) -> Result<()> {
        require!(initial_prob <= PROB_SCALE, LimesError::InvalidProbability);
        require!(lambda_jump_weight <= PROB_SCALE, LimesError::InvalidLambda);
        require!(max_staleness_secs > 0, LimesError::InvalidConfig);

        let now = Clock::get()?.unix_timestamp;
        let market = &mut ctx.accounts.market;
        market.market_id = market_id;
        market.title = title;
        market.oracle_authority = ctx.accounts.authority.key();
        market.current_prob = initial_prob;
        market.lambda_jump_weight = lambda_jump_weight;
        market.last_oracle_ts = now;
        market.max_staleness_secs = max_staleness_secs;
        market.resolve_ts = resolve_ts;
        market.open_long_reserved = 0;
        market.open_short_reserved = 0;
        market.status = MarketStatus::Active;
        market.bump = ctx.bumps.market;
        Ok(())
    }

    /// Crank live Polymarket/Kalshi probability and dynamic jump-weight lambda on-chain.
    pub fn update_oracle(
        ctx: Context<UpdateOracle>,
        new_prob: u64,
        new_lambda: u64,
    ) -> Result<()> {
        require!(new_prob <= PROB_SCALE, LimesError::InvalidProbability);
        require!(new_lambda <= PROB_SCALE, LimesError::InvalidLambda);

        let market = &mut ctx.accounts.market;
        market.current_prob = new_prob;
        market.lambda_jump_weight = new_lambda;
        market.last_oracle_ts = Clock::get()?.unix_timestamp;

        if new_prob == PROB_SCALE {
            market.status = MarketStatus::ResolvedYes;
        } else if new_prob == 0 {
            market.status = MarketStatus::ResolvedNo;
        } else {
            market.status = MarketStatus::Active;
        }

        emit!(OracleUpdated {
            market: market.key(),
            prob: new_prob,
            lambda: new_lambda,
            ts: market.last_oracle_ts,
        });
        Ok(())
    }

    /// Open an isolated, jump-safe leveraged corridor position (1x - 10x).
    /// Atomically reserves exact `max_profit` from the LP Vault so bad debt is impossible.
    pub fn open_position(
        ctx: Context<OpenPosition>,
        position_id: u64,
        side: Side,
        collateral: u64,
        leverage: u64,
    ) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let market = &mut ctx.accounts.market;
        require!(market.status == MarketStatus::Active, LimesError::MarketNotActive);
        require!(
            now.saturating_sub(market.last_oracle_ts) <= market.max_staleness_secs,
            LimesError::StaleOracle
        );

        let math_side: MathSide = side.into();
        let bounds = compute_corridor(market.current_prob, leverage)
            .map_err(|_| LimesError::MathInvalidInput)?;
        let max_profit = compute_max_profit(math_side, collateral, market.current_prob)
            .map_err(|_| LimesError::MathInvalidInput)?;

        let vault = &mut ctx.accounts.vault;
        let new_reserved = vault
            .total_reserved_profit
            .checked_add(max_profit)
            .ok_or(LimesError::MathOverflow)?;

        // Enforce utilization cap AND unconditional solvency invariant
        let max_reservable = ((vault.lp_total_assets as u128)
            .checked_mul(vault.max_utilization_bps as u128)
            .ok_or(LimesError::MathOverflow)?
            / (BPS_SCALE as u128)) as u64;
        require!(
            new_reserved <= max_reservable && new_reserved <= vault.lp_total_assets,
            LimesError::InsufficientVaultLiquidity
        );

        // Transfer trader's isolated collateral into the Vault
        token::transfer(
            CpiContext::new(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.trader_usdc_account.to_account_info(),
                    to: ctx.accounts.vault_token_account.to_account_info(),
                    authority: ctx.accounts.trader.to_account_info(),
                },
            ),
            collateral,
        )?;

        vault.total_reserved_profit = new_reserved;
        match side {
            Side::Long => {
                market.open_long_reserved = market
                    .open_long_reserved
                    .checked_add(max_profit)
                    .ok_or(LimesError::MathOverflow)?;
            }
            Side::Short => {
                market.open_short_reserved = market
                    .open_short_reserved
                    .checked_add(max_profit)
                    .ok_or(LimesError::MathOverflow)?;
            }
        }

        let pos = &mut ctx.accounts.position;
        pos.owner = ctx.accounts.trader.key();
        pos.market = market.key();
        pos.position_id = position_id;
        pos.side = side;
        pos.collateral = collateral;
        pos.leverage = leverage;
        pos.entry_prob = market.current_prob;
        pos.p_down = bounds.p_down;
        pos.p_up = bounds.p_up;
        pos.reserved_profit = max_profit;
        pos.opened_at = now;
        pos.is_open = true;
        pos.bump = ctx.bumps.position;

        emit!(PositionOpened {
            owner: pos.owner,
            market: pos.market,
            position_id,
            side,
            collateral,
            leverage,
            entry_prob: pos.entry_prob,
            p_down: pos.p_down,
            p_up: pos.p_up,
            reserved_profit: max_profit,
        });
        Ok(())
    }

    /// Close an active position early at the regime-blended mark V_exit = (1-λ)V_lin + λV_jump.
    pub fn close_position(ctx: Context<ClosePosition>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let market = &mut ctx.accounts.market;
        require!(
            now.saturating_sub(market.last_oracle_ts) <= market.max_staleness_secs,
            LimesError::StaleOracle
        );

        let pos = &mut ctx.accounts.position;
        require!(pos.is_open, LimesError::PositionClosed);

        let vault = &mut ctx.accounts.vault;
        let quote = compute_exit_payout(
            pos.side.into(),
            pos.collateral,
            pos.entry_prob,
            pos.leverage,
            market.current_prob,
            market.lambda_jump_weight,
            vault.trade_fee_bps,
        )
        .map_err(|_| LimesError::MathInvalidInput)?;

        settle_position_internal(
            vault,
            market,
            pos,
            quote.net_payout,
            quote.fee,
            &ctx.accounts.vault_token_account,
            &ctx.accounts.trader_usdc_account,
            &ctx.accounts.token_program,
        )?;

        emit!(PositionSettled {
            owner: pos.owner,
            market: pos.market,
            position_id: pos.position_id,
            exit_prob: market.current_prob,
            net_payout: quote.net_payout,
            fee: quote.fee,
            knocked_out: quote.status != KnockoutStatus::Active,
        });
        Ok(())
    }

    /// Permissionless knock-out crank: anyone can settle a position once `current_prob`
    /// breaches either `p_down` or `p_up`. Guarantees $0.00 bad debt on instant 0/1 jumps.
    pub fn knockout_position(ctx: Context<KnockoutPosition>) -> Result<()> {
        let market = &mut ctx.accounts.market;
        let pos = &mut ctx.accounts.position;
        require!(pos.is_open, LimesError::PositionClosed);

        let status = check_knockout(pos.side.into(), pos.p_down, pos.p_up, market.current_prob);
        require!(status != KnockoutStatus::Active, LimesError::NotKnockedOut);

        let vault = &mut ctx.accounts.vault;
        let quote = compute_exit_payout(
            pos.side.into(),
            pos.collateral,
            pos.entry_prob,
            pos.leverage,
            market.current_prob,
            market.lambda_jump_weight,
            vault.trade_fee_bps,
        )
        .map_err(|_| LimesError::MathInvalidInput)?;

        settle_position_internal(
            vault,
            market,
            pos,
            quote.net_payout,
            quote.fee,
            &ctx.accounts.vault_token_account,
            &ctx.accounts.owner_usdc_account,
            &ctx.accounts.token_program,
        )?;

        emit!(PositionSettled {
            owner: pos.owner,
            market: pos.market,
            position_id: pos.position_id,
            exit_prob: market.current_prob,
            net_payout: quote.net_payout,
            fee: quote.fee,
            knocked_out: true,
        });
        Ok(())
    }
}

#[allow(clippy::too_many_arguments)]
fn settle_position_internal<'info>(
    vault: &mut Account<'info, Vault>,
    market: &mut Account<'info, Market>,
    pos: &mut Account<'info, Position>,
    net_payout: u64,
    fee: u64,
    vault_token_account: &Account<'info, TokenAccount>,
    recipient_usdc_account: &Account<'info, TokenAccount>,
    token_program: &Program<'info, Token>,
) -> Result<()> {
    let max_total = pos
        .collateral
        .checked_add(pos.reserved_profit)
        .ok_or(LimesError::MathOverflow)?;
    require!(net_payout <= max_total, LimesError::SolvencyInvariantViolation);

    // Release reserved LP profit
    vault.total_reserved_profit = vault
        .total_reserved_profit
        .saturating_sub(pos.reserved_profit);
    match pos.side {
        Side::Long => {
            market.open_long_reserved = market
                .open_long_reserved
                .saturating_sub(pos.reserved_profit);
        }
        Side::Short => {
            market.open_short_reserved = market
                .open_short_reserved
                .saturating_sub(pos.reserved_profit);
        }
    }

    // Update LP pool assets: LP receives trader collateral minus net_payout (includes fees)
    let total_pool_before = (vault.lp_total_assets as u128)
        .checked_add(pos.collateral as u128)
        .ok_or(LimesError::MathOverflow)?;
    let new_lp_assets = total_pool_before
        .checked_sub(net_payout as u128)
        .ok_or(LimesError::SolvencyInvariantViolation)?;
    vault.lp_total_assets = u64::try_from(new_lp_assets).map_err(|_| LimesError::MathOverflow)?;
    vault.total_fees_collected = vault.total_fees_collected.saturating_add(fee);

    // Unconditional solvency check after every settlement
    require!(
        vault.lp_total_assets >= vault.total_reserved_profit,
        LimesError::SolvencyInvariantViolation
    );

    if net_payout > 0 {
        let seeds: &[&[u8]] = &[b"vault", &[vault.bump]];
        let signer = &[seeds];
        token::transfer(
            CpiContext::new_with_signer(
                token_program.to_account_info(),
                Transfer {
                    from: vault_token_account.to_account_info(),
                    to: recipient_usdc_account.to_account_info(),
                    authority: vault.to_account_info(),
                },
                signer,
            ),
            net_payout,
        )?;
    }

    pos.is_open = false;
    Ok(())
}

// ---------- Accounts ----------

#[derive(Accounts)]
pub struct InitVault<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    pub usdc_mint: Account<'info, Mint>,
    #[account(
        init,
        payer = authority,
        space = 8 + Vault::INIT_SPACE,
        seeds = [b"vault"],
        bump
    )]
    pub vault: Account<'info, Vault>,
    #[account(
        init,
        payer = authority,
        token::mint = usdc_mint,
        token::authority = vault,
        seeds = [b"vault_usdc"],
        bump
    )]
    pub vault_token_account: Account<'info, TokenAccount>,
    pub system_program: Program<'info, System>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct DepositLp<'info> {
    #[account(mut)]
    pub lp_provider: Signer<'info>,
    #[account(mut, seeds = [b"vault"], bump = vault.bump)]
    pub vault: Account<'info, Vault>,
    #[account(mut, address = vault.vault_token_account)]
    pub vault_token_account: Account<'info, TokenAccount>,
    #[account(mut, token::mint = vault.usdc_mint, token::authority = lp_provider)]
    pub lp_usdc_account: Account<'info, TokenAccount>,
    #[account(
        init_if_needed,
        payer = lp_provider,
        space = 8 + LpPosition::INIT_SPACE,
        seeds = [b"lp", lp_provider.key().as_ref()],
        bump
    )]
    pub lp_position: Account<'info, LpPosition>,
    pub system_program: Program<'info, System>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct WithdrawLp<'info> {
    #[account(mut)]
    pub lp_provider: Signer<'info>,
    #[account(mut, seeds = [b"vault"], bump = vault.bump)]
    pub vault: Account<'info, Vault>,
    #[account(mut, address = vault.vault_token_account)]
    pub vault_token_account: Account<'info, TokenAccount>,
    #[account(mut, token::mint = vault.usdc_mint, token::authority = lp_provider)]
    pub lp_usdc_account: Account<'info, TokenAccount>,
    #[account(
        mut,
        seeds = [b"lp", lp_provider.key().as_ref()],
        bump = lp_position.bump,
        constraint = lp_position.owner == lp_provider.key() @ LimesError::Unauthorized
    )]
    pub lp_position: Account<'info, LpPosition>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
#[instruction(market_id: u64)]
pub struct CreateMarket<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(
        seeds = [b"vault"],
        bump = vault.bump,
        constraint = vault.authority == authority.key() @ LimesError::Unauthorized
    )]
    pub vault: Account<'info, Vault>,
    #[account(
        init,
        payer = authority,
        space = 8 + Market::INIT_SPACE,
        seeds = [b"market", market_id.to_le_bytes().as_ref()],
        bump
    )]
    pub market: Account<'info, Market>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct UpdateOracle<'info> {
    pub oracle_authority: Signer<'info>,
    #[account(
        mut,
        seeds = [b"market", market.market_id.to_le_bytes().as_ref()],
        bump = market.bump,
        constraint = market.oracle_authority == oracle_authority.key() @ LimesError::Unauthorized
    )]
    pub market: Account<'info, Market>,
}

#[derive(Accounts)]
#[instruction(position_id: u64)]
pub struct OpenPosition<'info> {
    #[account(mut)]
    pub trader: Signer<'info>,
    #[account(mut, seeds = [b"vault"], bump = vault.bump)]
    pub vault: Account<'info, Vault>,
    #[account(mut, address = vault.vault_token_account)]
    pub vault_token_account: Account<'info, TokenAccount>,
    #[account(mut, token::mint = vault.usdc_mint, token::authority = trader)]
    pub trader_usdc_account: Account<'info, TokenAccount>,
    #[account(
        mut,
        seeds = [b"market", market.market_id.to_le_bytes().as_ref()],
        bump = market.bump
    )]
    pub market: Account<'info, Market>,
    #[account(
        init,
        payer = trader,
        space = 8 + Position::INIT_SPACE,
        seeds = [b"position", market.key().as_ref(), trader.key().as_ref(), position_id.to_le_bytes().as_ref()],
        bump
    )]
    pub position: Account<'info, Position>,
    pub system_program: Program<'info, System>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct ClosePosition<'info> {
    #[account(mut)]
    pub trader: Signer<'info>,
    #[account(mut, seeds = [b"vault"], bump = vault.bump)]
    pub vault: Account<'info, Vault>,
    #[account(mut, address = vault.vault_token_account)]
    pub vault_token_account: Account<'info, TokenAccount>,
    #[account(mut, token::mint = vault.usdc_mint, token::authority = trader)]
    pub trader_usdc_account: Account<'info, TokenAccount>,
    #[account(
        mut,
        seeds = [b"market", market.market_id.to_le_bytes().as_ref()],
        bump = market.bump
    )]
    pub market: Account<'info, Market>,
    #[account(
        mut,
        seeds = [b"position", market.key().as_ref(), trader.key().as_ref(), position.position_id.to_le_bytes().as_ref()],
        bump = position.bump,
        constraint = position.owner == trader.key() @ LimesError::Unauthorized,
        constraint = position.market == market.key() @ LimesError::InvalidMarket
    )]
    pub position: Account<'info, Position>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct KnockoutPosition<'info> {
    /// Permissionless cranker — anyone can settle a knocked-out corridor.
    pub cranker: Signer<'info>,
    #[account(mut, seeds = [b"vault"], bump = vault.bump)]
    pub vault: Account<'info, Vault>,
    #[account(mut, address = vault.vault_token_account)]
    pub vault_token_account: Account<'info, TokenAccount>,
    #[account(mut, token::mint = vault.usdc_mint, token::authority = position.owner)]
    pub owner_usdc_account: Account<'info, TokenAccount>,
    #[account(
        mut,
        seeds = [b"market", market.market_id.to_le_bytes().as_ref()],
        bump = market.bump
    )]
    pub market: Account<'info, Market>,
    #[account(
        mut,
        seeds = [b"position", market.key().as_ref(), position.owner.as_ref(), position.position_id.to_le_bytes().as_ref()],
        bump = position.bump,
        constraint = position.market == market.key() @ LimesError::InvalidMarket
    )]
    pub position: Account<'info, Position>,
    pub token_program: Program<'info, Token>,
}

// ---------- State ----------

#[account]
#[derive(InitSpace)]
pub struct Vault {
    pub authority: Pubkey,
    pub usdc_mint: Pubkey,
    pub vault_token_account: Pubkey,
    pub lp_total_assets: u64,
    pub lp_total_shares: u64,
    pub total_reserved_profit: u64,
    pub total_fees_collected: u64,
    pub max_utilization_bps: u16,
    pub trade_fee_bps: u16,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct LpPosition {
    pub owner: Pubkey,
    pub shares: u64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Market {
    pub market_id: u64,
    pub title: [u8; 64],
    pub oracle_authority: Pubkey,
    pub current_prob: u64,
    pub lambda_jump_weight: u64,
    pub last_oracle_ts: i64,
    pub max_staleness_secs: i64,
    pub resolve_ts: i64,
    pub open_long_reserved: u64,
    pub open_short_reserved: u64,
    pub status: MarketStatus,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct Position {
    pub owner: Pubkey,
    pub market: Pubkey,
    pub position_id: u64,
    pub side: Side,
    pub collateral: u64,
    pub leverage: u64,
    pub entry_prob: u64,
    pub p_down: u64,
    pub p_up: u64,
    pub reserved_profit: u64,
    pub opened_at: i64,
    pub is_open: bool,
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum Side {
    Long,
    Short,
}

impl From<Side> for MathSide {
    fn from(s: Side) -> Self {
        match s {
            Side::Long => MathSide::Long,
            Side::Short => MathSide::Short,
        }
    }
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum MarketStatus {
    Active,
    ResolvedYes,
    ResolvedNo,
}

// ---------- Events ----------

#[event]
pub struct LpDeposited {
    pub provider: Pubkey,
    pub amount: u64,
    pub shares: u64,
    pub lp_total_assets: u64,
}

#[event]
pub struct LpWithdrawn {
    pub provider: Pubkey,
    pub amount: u64,
    pub shares: u64,
    pub lp_total_assets: u64,
}

#[event]
pub struct OracleUpdated {
    pub market: Pubkey,
    pub prob: u64,
    pub lambda: u64,
    pub ts: i64,
}

#[event]
pub struct PositionOpened {
    pub owner: Pubkey,
    pub market: Pubkey,
    pub position_id: u64,
    pub side: Side,
    pub collateral: u64,
    pub leverage: u64,
    pub entry_prob: u64,
    pub p_down: u64,
    pub p_up: u64,
    pub reserved_profit: u64,
}

#[event]
pub struct PositionSettled {
    pub owner: Pubkey,
    pub market: Pubkey,
    pub position_id: u64,
    pub exit_prob: u64,
    pub net_payout: u64,
    pub fee: u64,
    pub knocked_out: bool,
}

// ---------- Errors ----------

#[error_code]
pub enum LimesError {
    #[msg("Unauthorized signer")]
    Unauthorized,
    #[msg("Invalid configuration parameter")]
    InvalidConfig,
    #[msg("Invalid amount")]
    InvalidAmount,
    #[msg("Invalid probability (must be 0..=1_000_000)")]
    InvalidProbability,
    #[msg("Invalid lambda jump weight (must be 0..=1_000_000)")]
    InvalidLambda,
    #[msg("Invalid corridor math input")]
    MathInvalidInput,
    #[msg("Arithmetic overflow")]
    MathOverflow,
    #[msg("Market is not active")]
    MarketNotActive,
    #[msg("Oracle price is stale")]
    StaleOracle,
    #[msg("Insufficient LP vault liquidity for max payout reservation")]
    InsufficientVaultLiquidity,
    #[msg("Insufficient LP shares")]
    InsufficientLpShares,
    #[msg("Operation would violate unconditional vault solvency invariant")]
    SolvencyInvariantViolation,
    #[msg("Position is already closed")]
    PositionClosed,
    #[msg("Position has not breached either knock-out barrier")]
    NotKnockedOut,
    #[msg("Position does not belong to this market")]
    InvalidMarket,
}
