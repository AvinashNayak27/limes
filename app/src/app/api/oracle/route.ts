import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  Connection,
  Keypair,
  PublicKey,
  Transaction,
  TransactionInstruction,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import { getAssociatedTokenAddressSync, TOKEN_PROGRAM_ID } from "@solana/spl-token";
import devnetConfig from "@/lib/devnetConfig.json";

function anchorDiscriminator(name: string): Buffer {
  return crypto.createHash("sha256").update(`global:${name}`).digest().subarray(0, 8);
}

function u64Le(n: bigint | number): Buffer {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64LE(BigInt(n), 0);
  return buf;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      marketSlug?: string;
      newProb?: number; // 0..1
      newLambda?: number; // 0..1
      knockoutTargets?: Array<{ owner: string; positionId: number }>;
    };

    if (!body.marketSlug || body.newProb === undefined) {
      return NextResponse.json({ error: "Missing marketSlug or newProb" }, { status: 400 });
    }

    const markets = devnetConfig.markets as Record<string, { marketId: number; marketPda: string }>;
    const mkt = markets[body.marketSlug];
    if (!devnetConfig.deployed || !mkt) {
      return NextResponse.json({ mode: "sandbox", message: "Market not deployed on Devnet" });
    }

    const secret = process.env.SOLANA_KEYPAIR_JSON
      ? (JSON.parse(process.env.SOLANA_KEYPAIR_JSON) as number[])
      : (JSON.parse(
          fs.readFileSync(
            process.env.SOLANA_KEYPAIR ?? path.join(os.homedir(), ".config/solana/id.json"),
            "utf8"
          )
        ) as number[]);
    const authority = Keypair.fromSecretKey(Uint8Array.from(secret));
    const connection = new Connection(devnetConfig.rpcUrl, "confirmed");
    const programId = new PublicKey(devnetConfig.programId);
    const marketPda = new PublicKey(mkt.marketPda);

    // Exact 0..=1_000_000 so Crash -> 0c and Spike -> 100c settle 1x positions too
    // and flip on-chain MarketStatus to ResolvedNo / ResolvedYes.
    const onChainProb = Math.round(Math.min(1, Math.max(0, body.newProb)) * 1_000_000);
    const onChainLambda = Math.round(
      Math.min(1, Math.max(0, body.newLambda ?? 0.4)) * 1_000_000
    );

    const updateIx = new TransactionInstruction({
      programId,
      keys: [
        { pubkey: authority.publicKey, isSigner: true, isWritable: false },
        { pubkey: marketPda, isSigner: false, isWritable: true },
      ],
      data: Buffer.concat([
        anchorDiscriminator("update_oracle"),
        u64Le(onChainProb),
        u64Le(onChainLambda),
      ]),
    });

    const oracleSig = await sendAndConfirmTransaction(
      connection,
      new Transaction().add(updateIx),
      [authority]
    );

    // Run permissionless knockout_position cranks for any breached Devnet positions
    const knockoutSigs: Array<{ positionId: number; signature: string }> = [];
    if (Array.isArray(body.knockoutTargets) && body.knockoutTargets.length > 0) {
      const vaultPda = new PublicKey(devnetConfig.vaultPda);
      const vaultToken = new PublicKey(devnetConfig.vaultTokenAccount);
      const usdcMint = new PublicKey(devnetConfig.usdcMint);

      for (const target of body.knockoutTargets) {
        try {
          const ownerPk = new PublicKey(target.owner);
          const ownerAta = getAssociatedTokenAddressSync(usdcMint, ownerPk);
          const [positionPda] = PublicKey.findProgramAddressSync(
            [Buffer.from("position"), marketPda.toBuffer(), ownerPk.toBuffer(), u64Le(target.positionId)],
            programId
          );

          const koIx = new TransactionInstruction({
            programId,
            keys: [
              { pubkey: authority.publicKey, isSigner: true, isWritable: false },
              { pubkey: vaultPda, isSigner: false, isWritable: true },
              { pubkey: vaultToken, isSigner: false, isWritable: true },
              { pubkey: ownerAta, isSigner: false, isWritable: true },
              { pubkey: marketPda, isSigner: false, isWritable: true },
              { pubkey: positionPda, isSigner: false, isWritable: true },
              { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false },
            ],
            data: anchorDiscriminator("knockout_position"),
          });

          const koSig = await sendAndConfirmTransaction(
            connection,
            new Transaction().add(koIx),
            [authority]
          );
          knockoutSigs.push({ positionId: target.positionId, signature: koSig });
        } catch {
          // Position may not exist on-chain (e.g. opened in sandbox mode)
        }
      }
    }

    return NextResponse.json({
      mode: "devnet",
      oracleSig,
      knockoutSigs,
      onChainProb,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Oracle crank failed" },
      { status: 500 }
    );
  }
}
