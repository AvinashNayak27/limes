import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  createMint,
  getOrCreateAssociatedTokenAccount,
  mintTo,
} from "@solana/spl-token";

const PROGRAM_ID = new PublicKey("88MpmVcFb66Dq3V49Nk33mNwvrzVp5bWXsoDxkDvWtqc");
const RPC_URL = process.env.SOLANA_RPC_URL ?? "https://api.devnet.solana.com";

function anchorDiscriminator(name: string): Buffer {
  return crypto.createHash("sha256").update(`global:${name}`).digest().subarray(0, 8);
}

function u64Le(n: bigint | number): Buffer {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64LE(BigInt(n), 0);
  return buf;
}

function i64Le(n: bigint | number): Buffer {
  const buf = Buffer.alloc(8);
  buf.writeBigInt64LE(BigInt(n), 0);
  return buf;
}

function u16Le(n: number): Buffer {
  const buf = Buffer.alloc(2);
  buf.writeUInt16LE(n, 0);
  return buf;
}

function encodeTitle64(title: string): Buffer {
  const buf = Buffer.alloc(64);
  buf.write(title.slice(0, 64), "utf8");
  return buf;
}

const INITIAL_MARKETS = [
  { id: 1, slug: "sol-above-300", title: "Will SOL trade above $300 before end of quarter?", prob: 520_000, lambda: 420_000 },
  { id: 2, slug: "fed-rate-cut-fomc", title: "Will the Fed cut rates by 25+ bps at the next FOMC?", prob: 680_000, lambda: 630_000 },
  { id: 3, slug: "btc-150k-june", title: "Will Bitcoin reach $150,000 before June?", prob: 360_000, lambda: 210_000 },
  { id: 4, slug: "sol-staking-etf-2b", title: "Will a Spot Solana Staking ETF surpass $2B AUM?", prob: 790_000, lambda: 500_000 },
];

async function main() {
  const keypairPath = process.env.SOLANA_KEYPAIR ?? path.join(os.homedir(), ".config/solana/id.json");
  const secret = JSON.parse(fs.readFileSync(keypairPath, "utf8")) as number[];
  const payer = Keypair.fromSecretKey(Uint8Array.from(secret));
  const connection = new Connection(RPC_URL, "confirmed");

  console.log("Deployer:", payer.publicKey.toBase58());
  const bal = await connection.getBalance(payer.publicKey);
  console.log("Devnet SOL Balance:", (bal / 1e9).toFixed(4), "SOL");
  if (bal < 0.1 * 1e9) {
    throw new Error("Insufficient Devnet SOL. Fund deployer wallet before bootstrapping.");
  }

  // 1. Create Devnet Mock USDC Mint (6 decimals)
  console.log("Creating Mock USDC SPL Mint...");
  const usdcMint = await createMint(connection, payer, payer.publicKey, null, 6);
  console.log("Mock USDC Mint:", usdcMint.toBase58());

  // 2. Mint 500,000 Mock USDC to deployer
  const deployerAta = await getOrCreateAssociatedTokenAccount(
    connection,
    payer,
    usdcMint,
    payer.publicKey
  );
  await mintTo(connection, payer, usdcMint, deployerAta.address, payer, 500_000_000_000n);
  console.log("Minted 500,000 Mock USDC to deployer ATA:", deployerAta.address.toBase58());

  // 3. Derive Vault PDAs and call init_vault(8000, 50)
  const [vaultPda] = PublicKey.findProgramAddressSync([Buffer.from("vault")], PROGRAM_ID);
  const [vaultTokenPda] = PublicKey.findProgramAddressSync([Buffer.from("vault_usdc")], PROGRAM_ID);
  const [lpPositionPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("lp"), payer.publicKey.toBuffer()],
    PROGRAM_ID
  );

  const initVaultIx = new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: payer.publicKey, isSigner: true, isWritable: true },
      { pubkey: usdcMint, isSigner: false, isWritable: false },
      { pubkey: vaultPda, isSigner: false, isWritable: true },
      { pubkey: vaultTokenPda, isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
    ],
    data: Buffer.concat([anchorDiscriminator("init_vault"), u16Le(8000), u16Le(50)]),
  });

  const initSig = await sendAndConfirmTransaction(connection, new Transaction().add(initVaultIx), [
    payer,
  ]);
  console.log("init_vault tx:", initSig);

  // 4. Deposit 250,000 Mock USDC into LP Vault
  const depositLpIx = new TransactionInstruction({
    programId: PROGRAM_ID,
    keys: [
      { pubkey: payer.publicKey, isSigner: true, isWritable: true },
      { pubkey: vaultPda, isSigner: false, isWritable: true },
      { pubkey: vaultTokenPda, isSigner: false, isWritable: true },
      { pubkey: deployerAta.address, isSigner: false, isWritable: true },
      { pubkey: lpPositionPda, isSigner: false, isWritable: true },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
    ],
    data: Buffer.concat([anchorDiscriminator("deposit_lp"), u64Le(250_000_000_000n)]),
  });
  const depSig = await sendAndConfirmTransaction(connection, new Transaction().add(depositLpIx), [
    payer,
  ]);
  console.log("deposit_lp tx:", depSig);

  // 5. Create initial Market PDAs on Devnet
  const marketConfigs: Record<string, { marketId: number; marketPda: string }> = {};
  const resolveTs = Math.floor(Date.now() / 1000) + 30 * 86400;

  for (const m of INITIAL_MARKETS) {
    const [marketPda] = PublicKey.findProgramAddressSync(
      [Buffer.from("market"), u64Le(m.id)],
      PROGRAM_ID
    );
    const createMarketIx = new TransactionInstruction({
      programId: PROGRAM_ID,
      keys: [
        { pubkey: payer.publicKey, isSigner: true, isWritable: true },
        { pubkey: vaultPda, isSigner: false, isWritable: false },
        { pubkey: marketPda, isSigner: false, isWritable: true },
        { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      ],
      data: Buffer.concat([
        anchorDiscriminator("create_market"),
        u64Le(m.id),
        encodeTitle64(m.title),
        u64Le(m.prob),
        u64Le(m.lambda),
        i64Le(resolveTs),
        i64Le(86_400),
      ]),
    });
    const mSig = await sendAndConfirmTransaction(
      connection,
      new Transaction().add(createMarketIx),
      [payer]
    );
    console.log(`create_market(${m.slug}) tx:`, mSig);
    marketConfigs[m.slug] = { marketId: m.id, marketPda: marketPda.toBase58() };
  }

  // 6. Write live devnetConfig.json for Next.js frontend
  const config = {
    cluster: "devnet",
    rpcUrl: RPC_URL,
    deployed: true,
    programId: PROGRAM_ID.toBase58(),
    usdcMint: usdcMint.toBase58(),
    vaultPda: vaultPda.toBase58(),
    vaultTokenAccount: vaultTokenPda.toBase58(),
    markets: marketConfigs,
    initVaultTx: initSig,
    depositLpTx: depSig,
  };

  const outPath = path.resolve(process.cwd(), "../app/src/lib/devnetConfig.json");
  fs.writeFileSync(outPath, JSON.stringify(config, null, 2));
  console.log("Wrote Devnet config to:", outPath);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
