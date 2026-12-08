import {
  Connection,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import { getAssociatedTokenAddressSync, TOKEN_PROGRAM_ID } from "@solana/spl-token";
import devnetConfig from "@/lib/devnetConfig.json";
import type { Side } from "@/lib/limesMath";

export const DEVNET_CONFIG = devnetConfig as {
  cluster: string;
  rpcUrl: string;
  deployed: boolean;
  programId: string;
  usdcMint: string;
  vaultPda: string;
  vaultTokenAccount: string;
  markets: Record<string, { marketId: number; marketPda: string }>;
  initVaultTx: string;
  depositLpTx: string;
};

export function explorerTxUrl(sig: string): string {
  return `https://orbmarkets.io/tx/${sig}?cluster=devnet`;
}

export function explorerAddressUrl(addr: string): string {
  return `https://orbmarkets.io/address/${addr}?cluster=devnet`;
}

export interface OnChainVaultState {
  lpTotalAssets: number;
  lpTotalShares: number;
  totalReservedProfit: number;
  totalFeesCollected: number;
  vaultTokenBalance: number;
}

export async function fetchDevnetVaultState(): Promise<OnChainVaultState | null> {
  if (!DEVNET_CONFIG.deployed || !DEVNET_CONFIG.vaultPda) return null;
  try {
    const connection = new Connection(DEVNET_CONFIG.rpcUrl, "confirmed");
    const vaultPda = new PublicKey(DEVNET_CONFIG.vaultPda);
    const vaultToken = new PublicKey(DEVNET_CONFIG.vaultTokenAccount);

    const [acct, tokenBal] = await Promise.all([
      connection.getAccountInfo(vaultPda, "confirmed"),
      connection.getTokenAccountBalance(vaultToken, "confirmed").catch(() => null),
    ]);
    if (!acct || acct.data.length < 141) return null;

    const view = new DataView(acct.data.buffer, acct.data.byteOffset, acct.data.byteLength);
    const lpTotalAssets = Number(view.getBigUint64(104, true)) / 1_000_000;
    const lpTotalShares = Number(view.getBigUint64(112, true)) / 1_000_000;
    const totalReservedProfit = Number(view.getBigUint64(120, true)) / 1_000_000;
    const totalFeesCollected = Number(view.getBigUint64(128, true)) / 1_000_000;
    const vaultTokenBalance = Number(tokenBal?.value.uiAmount ?? lpTotalAssets);

    return {
      lpTotalAssets,
      lpTotalShares,
      totalReservedProfit,
      totalFeesCollected,
      vaultTokenBalance,
    };
  } catch {
    return null;
  }
}

export interface OnChainMarketPrice {
  slug: string;
  yesProb: number;
  lambda: number;
  status: "active" | "resolved_yes" | "resolved_no";
}

export async function fetchDevnetMarketPrices(): Promise<Record<string, OnChainMarketPrice>> {
  if (!DEVNET_CONFIG.deployed) return {};
  const entries = Object.entries(DEVNET_CONFIG.markets);
  if (entries.length === 0) return {};
  try {
    const connection = new Connection(DEVNET_CONFIG.rpcUrl, "confirmed");
    const pubkeys = entries.map(([, m]) => new PublicKey(m.marketPda));
    const infos = await connection.getMultipleAccountsInfo(pubkeys, "confirmed");
    const out: Record<string, OnChainMarketPrice> = {};
    entries.forEach(([slug], idx) => {
      const data = infos[idx]?.data;
      if (!data || data.length < 161) return;
      const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
      const yesProb = Math.round((Number(view.getBigUint64(112, true)) / 1_000_000) * 1000) / 1000;
      const lambda = Math.round((Number(view.getBigUint64(120, true)) / 1_000_000) * 100) / 100;
      const statusByte = data[160];
      const status =
        statusByte === 1 ? "resolved_yes" : statusByte === 2 ? "resolved_no" : "active";
      out[slug] = { slug, yesProb, lambda, status };
    });
    return out;
  } catch {
    return {};
  }
}

export interface OnChainUserPosition {
  pda: string;
  marketPda: string;
  marketSlug: string;
  positionId: number;
  side: Side;
  collateral: number;
  leverage: number;
  entryProb: number;
  pDown: number;
  pUp: number;
  reservedProfit: number;
  openedAtTs: number;
  isOpen: boolean;
  status: "open" | "closed_early" | "knocked_out_win" | "knocked_out_loss";
  exitProb?: number;
  netPayout?: number;
  settleTxSig?: string;
}

export async function fetchDevnetUserPositions(
  ownerBase58: string
): Promise<OnChainUserPosition[]> {
  if (!DEVNET_CONFIG.deployed) return [];
  try {
    const connection = new Connection(DEVNET_CONFIG.rpcUrl, "confirmed");
    const programId = new PublicKey(DEVNET_CONFIG.programId);
    const accts = await connection.getProgramAccounts(programId, {
      commitment: "confirmed",
      filters: [
        { dataSize: 139 },
        { memcmp: { offset: 8, bytes: ownerBase58 } },
      ],
    });

    const pdaToSlug: Record<string, string> = {};
    for (const [slug, m] of Object.entries(DEVNET_CONFIG.markets)) {
      pdaToSlug[m.marketPda] = slug;
    }

    const list: OnChainUserPosition[] = await Promise.all(
      accts.map(async ({ pubkey, account }) => {
        const d = account.data;
        const v = new DataView(d.buffer, d.byteOffset, d.byteLength);
        const marketPda = new PublicKey(d.subarray(40, 72)).toBase58();
        const isOpen = d[137] === 1;

        let status: OnChainUserPosition["status"] = isOpen ? "open" : "closed_early";
        let exitProb: number | undefined;
        let netPayout: number | undefined;
        let settleTxSig: string | undefined;

        if (!isOpen) {
          try {
            const sigs = await connection.getSignaturesForAddress(pubkey, { limit: 3 });
            if (sigs.length > 0) {
              settleTxSig = sigs[0].signature;
              const tx = await connection.getParsedTransaction(settleTxSig, {
                maxSupportedTransactionVersion: 0,
              });
              const logs = tx?.meta?.logMessages ?? [];
              const isKo = logs.some((l) => l.includes("Instruction: KnockoutPosition"));
              const pre =
                tx?.meta?.preTokenBalances?.find(
                  (b) => b.owner === ownerBase58 && b.mint === DEVNET_CONFIG.usdcMint
                )?.uiTokenAmount?.uiAmount ?? 0;
              const post =
                tx?.meta?.postTokenBalances?.find(
                  (b) => b.owner === ownerBase58 && b.mint === DEVNET_CONFIG.usdcMint
                )?.uiTokenAmount?.uiAmount ?? 0;
              netPayout = Math.max(0, Math.round((post - pre) * 1_000_000) / 1_000_000);
              status = isKo
                ? netPayout > 0
                  ? "knocked_out_win"
                  : "knocked_out_loss"
                : "closed_early";

              // Decode exact on-chain exit_prob from Anchor PositionSettled event log
              for (const line of logs) {
                if (!line.startsWith("Program data: ")) continue;
                try {
                  const raw = Buffer.from(line.slice("Program data: ".length), "base64");
                  if (raw.length === 105) {
                    const ev = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
                    exitProb = Number(ev.getBigUint64(80, true)) / 1_000_000;
                    break;
                  }
                } catch {
                  // ignore non-event logs
                }
              }
            }
          } catch {
            // Keep fallback closed_early if RPC history lookup fails
          }
        }

        return {
          pda: pubkey.toBase58(),
          marketPda,
          marketSlug: pdaToSlug[marketPda] ?? "sol-above-300",
          positionId: Number(v.getBigUint64(72, true)),
          side: d[80] === 0 ? "long" : "short",
          collateral: Number(v.getBigUint64(81, true)) / 1_000_000,
          leverage: Number(v.getBigUint64(89, true)) / 10_000,
          entryProb: Number(v.getBigUint64(97, true)) / 1_000_000,
          pDown: Number(v.getBigUint64(105, true)) / 1_000_000,
          pUp: Number(v.getBigUint64(113, true)) / 1_000_000,
          reservedProfit: Number(v.getBigUint64(121, true)) / 1_000_000,
          openedAtTs: Number(v.getBigInt64(129, true)),
          isOpen,
          status,
          exitProb,
          netPayout,
          settleTxSig,
        };
      })
    );

    return list.sort((a, b) => b.openedAtTs - a.openedAtTs);
  } catch {
    return [];
  }
}

export async function fetchDevnetUsdcBalance(ownerBase58: string): Promise<number> {
  if (!DEVNET_CONFIG.deployed || !DEVNET_CONFIG.usdcMint) return 0;
  try {
    const connection = new Connection(DEVNET_CONFIG.rpcUrl, "confirmed");
    const owner = new PublicKey(ownerBase58);
    const mint = new PublicKey(DEVNET_CONFIG.usdcMint);
    const ata = getAssociatedTokenAddressSync(mint, owner);
    const info = await connection.getTokenAccountBalance(ata, "confirmed");
    return Number(info.value.uiAmount ?? 0);
  } catch {
    return 0;
  }
}

async function anchorDiscriminator(name: string): Promise<Uint8Array> {
  const encoded = new TextEncoder().encode(`global:${name}`);
  const hash = await crypto.subtle.digest("SHA-256", encoded);
  return new Uint8Array(hash).slice(0, 8);
}

function u64ToLeBytes(n: bigint | number): Uint8Array {
  const buf = new ArrayBuffer(8);
  new DataView(buf).setBigUint64(0, BigInt(n), true);
  return new Uint8Array(buf);
}

function concatBytes(...arrays: Uint8Array[]): Buffer {
  const total = arrays.reduce((sum, a) => sum + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return Buffer.from(out);
}

export interface BrowserSolanaWallet {
  publicKey?: { toString: () => string; toBase58?: () => string };
  signAndSendTransaction?: (
    tx: Transaction
  ) => Promise<{ signature: string } | string>;
  signTransaction?: (tx: Transaction) => Promise<Transaction>;
}

export function getInjectedWallet(): BrowserSolanaWallet | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    solflare?: BrowserSolanaWallet & { isConnected?: boolean };
    solana?: BrowserSolanaWallet & { isConnected?: boolean };
  };
  if (w.solflare?.publicKey) return w.solflare;
  if (w.solana?.publicKey) return w.solana;
  return null;
}

async function signAndSendDevnet(
  wallet: BrowserSolanaWallet,
  ix: TransactionInstruction
): Promise<string> {
  const connection = new Connection(DEVNET_CONFIG.rpcUrl, "confirmed");
  const feePayer = new PublicKey(wallet.publicKey!.toString());
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
  const tx = new Transaction({ feePayer, blockhash, lastValidBlockHeight }).add(ix);

  let sig: string;
  if (wallet.signAndSendTransaction) {
    const res = await wallet.signAndSendTransaction(tx);
    sig = typeof res === "string" ? res : res.signature;
  } else if (wallet.signTransaction) {
    const signed = await wallet.signTransaction(tx);
    sig = await connection.sendRawTransaction(signed.serialize());
  } else {
    throw new Error("Wallet does not support transaction signing");
  }

  await connection.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, "confirmed");
  return sig;
}

export async function sendOpenPositionTx(params: {
  wallet: BrowserSolanaWallet;
  marketSlug: string;
  positionId: number;
  side: Side;
  collateralUsdc: number;
  leverage: number;
}): Promise<string> {
  if (!DEVNET_CONFIG.deployed || !DEVNET_CONFIG.usdcMint) {
    throw new Error("Devnet program not yet bootstrapped");
  }
  const mkt = DEVNET_CONFIG.markets[params.marketSlug];
  if (!mkt) {
    throw new Error("Market not registered on Devnet");
  }

  const programId = new PublicKey(DEVNET_CONFIG.programId);
  const trader = new PublicKey(params.wallet.publicKey!.toString());
  const usdcMint = new PublicKey(DEVNET_CONFIG.usdcMint);
  const vaultPda = new PublicKey(DEVNET_CONFIG.vaultPda);
  const vaultToken = new PublicKey(DEVNET_CONFIG.vaultTokenAccount);
  const marketPda = new PublicKey(mkt.marketPda);
  const traderAta = getAssociatedTokenAddressSync(usdcMint, trader);

  const [positionPda] = PublicKey.findProgramAddressSync(
    [
      Buffer.from("position"),
      marketPda.toBuffer(),
      trader.toBuffer(),
      Buffer.from(u64ToLeBytes(params.positionId)),
    ],
    programId
  );

  const disc = await anchorDiscriminator("open_position");
  const sideByte = new Uint8Array([params.side === "long" ? 0 : 1]);
  const collateralMicro = Math.round(params.collateralUsdc * 1_000_000);
  const levScaled = Math.round(params.leverage * 10_000);

  const ix = new TransactionInstruction({
    programId,
    keys: [
      { pubkey: trader, isSigner: true, isWritable: true },
      { pubkey: vaultPda, isSigner: false, isWritable: true },
      { pubkey: vaultToken, isSigner: false, isWritable: true },
      { pubkey: traderAta, isSigner: false, isWritable: true },
      { pubkey: marketPda, isSigner: false, isWritable: true },
      { pubkey: positionPda, isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
    ],
    data: concatBytes(
      disc,
      u64ToLeBytes(params.positionId),
      sideByte,
      u64ToLeBytes(collateralMicro),
      u64ToLeBytes(levScaled)
    ),
  });

  return signAndSendDevnet(params.wallet, ix);
}

export async function sendClosePositionTx(params: {
  wallet: BrowserSolanaWallet;
  marketSlug: string;
  positionId: number;
}): Promise<string> {
  if (!DEVNET_CONFIG.deployed || !DEVNET_CONFIG.usdcMint) {
    throw new Error("Devnet program not yet bootstrapped");
  }
  const mkt = DEVNET_CONFIG.markets[params.marketSlug];
  if (!mkt) {
    throw new Error("Market not registered on Devnet");
  }

  const programId = new PublicKey(DEVNET_CONFIG.programId);
  const trader = new PublicKey(params.wallet.publicKey!.toString());
  const usdcMint = new PublicKey(DEVNET_CONFIG.usdcMint);
  const vaultPda = new PublicKey(DEVNET_CONFIG.vaultPda);
  const vaultToken = new PublicKey(DEVNET_CONFIG.vaultTokenAccount);
  const marketPda = new PublicKey(mkt.marketPda);
  const traderAta = getAssociatedTokenAddressSync(usdcMint, trader);

  const [positionPda] = PublicKey.findProgramAddressSync(
    [
      Buffer.from("position"),
      marketPda.toBuffer(),
      trader.toBuffer(),
      Buffer.from(u64ToLeBytes(params.positionId)),
    ],
    programId
  );

  const disc = await anchorDiscriminator("close_position");
  const ix = new TransactionInstruction({
    programId,
    keys: [
      { pubkey: trader, isSigner: true, isWritable: true },
      { pubkey: vaultPda, isSigner: false, isWritable: true },
      { pubkey: vaultToken, isSigner: false, isWritable: true },
      { pubkey: traderAta, isSigner: false, isWritable: true },
      { pubkey: marketPda, isSigner: false, isWritable: true },
      { pubkey: positionPda, isSigner: false, isWritable: true },
      { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
    ],
    data: Buffer.from(disc),
  });

  return signAndSendDevnet(params.wallet, ix);
}

export async function sendDepositLpTx(params: {
  wallet: BrowserSolanaWallet;
  amountUsdc: number;
}): Promise<string> {
  if (!DEVNET_CONFIG.deployed || !DEVNET_CONFIG.usdcMint) {
    throw new Error("Devnet program not yet bootstrapped");
  }

  const programId = new PublicKey(DEVNET_CONFIG.programId);
  const provider = new PublicKey(params.wallet.publicKey!.toString());
  const usdcMint = new PublicKey(DEVNET_CONFIG.usdcMint);
  const vaultPda = new PublicKey(DEVNET_CONFIG.vaultPda);
  const vaultToken = new PublicKey(DEVNET_CONFIG.vaultTokenAccount);
  const providerAta = getAssociatedTokenAddressSync(usdcMint, provider);
  const [lpPositionPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("lp"), provider.toBuffer()],
    programId
  );

  const disc = await anchorDiscriminator("deposit_lp");
  const amountMicro = Math.round(params.amountUsdc * 1_000_000);

  const ix = new TransactionInstruction({
    programId,
    keys: [
      { pubkey: provider, isSigner: true, isWritable: true },
      { pubkey: vaultPda, isSigner: false, isWritable: true },
      { pubkey: vaultToken, isSigner: false, isWritable: true },
      { pubkey: providerAta, isSigner: false, isWritable: true },
      { pubkey: lpPositionPda, isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
    ],
    data: concatBytes(disc, u64ToLeBytes(amountMicro)),
  });

  return signAndSendDevnet(params.wallet, ix);
}
