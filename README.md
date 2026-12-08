# LIMES — Jump-Safe Leveraged Prediction Perps on Solana

> **Polymarket lets you own the outcome. LIMES lets you trade the probability movement.**

**LIMES** *(Latin: līmes — "boundary, corridor, frontier")* is a Solana perpetuals protocol purpose-built for `[0, 1]` prediction market probabilities. Traders access **1x–10x leverage** on live event odds in native Solana USDC with **unconditional `$0.00` protocol bad debt**—even under instantaneous `50¢ → 0¢` or `50¢ → 100¢` binary resolution jumps.

---

## Live Solana Devnet Deployment

| Resource | Address / Link |
| --- | --- |
| **Program ID** | [`88MpmVcFb66Dq3V49Nk33mNwvrzVp5bWXsoDxkDvWtqc`](https://orbmarkets.io/address/88MpmVcFb66Dq3V49Nk33mNwvrzVp5bWXsoDxkDvWtqc?cluster=devnet) |
| **Mock USDC SPL Mint** | [`BTxGeJWXjcviu19gKHTJ5mDixpsSaicKakzNwxTNPMG1`](https://orbmarkets.io/address/BTxGeJWXjcviu19gKHTJ5mDixpsSaicKakzNwxTNPMG1?cluster=devnet) |
| **LP Vault PDA** | [`F2k9...`](https://orbmarkets.io/address/88MpmVcFb66Dq3V49Nk33mNwvrzVp5bWXsoDxkDvWtqc?cluster=devnet) (`app/src/lib/devnetConfig.json`) |
| **Live Markets** | `sol-above-300`, `fed-rate-cut-fomc`, `btc-150k-june`, `sol-staking-etf-2b` |

---

## The Core Mechanism: Martingale-Fair Corridor Perps

Standard perp DEXs go insolvent on prediction markets because binary outcomes jump instantaneously from `50¢` to `0¢` or `100¢`, blowing past liquidators. Naive symmetric corridors `[p₀ - d, p₀ + d]` break when `p₀ ≠ 50¢` due to jump-skew arbitrage.

LIMES bounds every leveraged position (`L ∈ [1x, 10x]`, entry `p₀ ∈ [5¢, 95¢]`) to an **asymmetric Martingale-Fair knock-out corridor**:

```text
p_down = p0 * (1 - 1 / L)
p_up   = 1 - (1 - p0) * (1 - 1 / L)
width  = p_up - p_down = 1 / L
```

### Proven Properties (`crates/limes-math`)
1. **Exact 1x Equivalence:** At `L = 1x`, `[p_down, p_up] = [0, 1]` — identical to a spot binary share.
2. **Unconditional Zero Bad Debt:** At open, the LP Vault atomically reserves each position's exact `max_profit` (`C·(1-p₀)/p₀` for Long, `C·p₀/(1-p₀)` for Short) and enforces `Vault.lp_total_assets >= Vault.total_reserved_profit` on every instruction.
3. **Martingale-Fair Under Diffusion AND Instant Jumps:** Expected value is `0.00%` under both continuous Brownian diffusion (Optional Stopping Theorem) and instantaneous `{0, 1}` resolution jumps—eliminating skew farming at `p₀ ≠ 50¢`.
4. **Regime-Blended Early Exit:** Closing early inside the corridor settles at `V_exit = (1 - λ)·V_linear + λ·V_jump`, where jump-weight `λ ∈ [0, 1]` rises near resolution to prevent American-option jump-timing arbitrage against LPs.
5. **LP Value Accrual:** Lost collateral from knock-outs and trade fees remain in `vault_token_account`, directly increasing the `LIMES-LP` share price.

---

## Repository Layout

```text
├── crates/limes-math/     # Zero-dependency fixed-point Rust math + 2,000+ fuzz solvency tests
├── programs/limes/        # Solana Anchor program (Vault, LpPosition, Market, Position PDAs)
├── oracle-keeper/         # TypeScript Polymarket API poller & Devnet bootstrapper
├── app/                   # Next.js editorial landing page, $1k Challenge animation,
│                          # Polymarket-style trading terminal, Portfolio, LP Vault & Jump Lab
└── plan.md                # Master PRD & Sub-PRDs
```

---

## Running Locally & Testing (Zero Real Money)

```bash
# 1. Run Rust unit + 2,000 randomized jump-diffusion solvency fuzz tests
cargo test --workspace

# 2. Start the Next.js trading terminal & landing page
pnpm --dir app install
pnpm --dir app dev
```

Connect Phantom or Solflare on **Solana Devnet**, click **`+$10k Faucet`** to mint free Devnet Mock USDC SPL tokens, open a `1x–10x` corridor on `/event/sol-above-300`, and test the live **Jump-to-Resolution Solvency Lab** (`±10¢`, `±20¢`, `Crash → 0¢ & Resolve`, `Spike → 100¢ & Resolve`, `Reset 52¢`).

For Vercel deployment of `/api/faucet` and `/api/oracle`, set `SOLANA_KEYPAIR_JSON` in environment variables to the Devnet deployer keypair array.

---

## Roadmap Beyond Hackathon
- **Decentralized Oracles:** Replace the Devnet demo cranker with Switchboard On-Demand / zkTLS-attested Polymarket CLOB midpoints.
- **Skew-Based Funding:** Use the on-chain `open_long_reserved` / `open_short_reserved` counters already tracked in `Market` to dynamically price directional LP inventory skew.
- **Third-Party Audit:** Formal verification and audit prior to Mainnet launch.
