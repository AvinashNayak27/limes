import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextResponse } from "next/server";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { getOrCreateAssociatedTokenAccount, mintTo } from "@solana/spl-token";
import devnetConfig from "@/lib/devnetConfig.json";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { recipient?: string; amount?: number };
    if (!body.recipient) {
      return NextResponse.json({ error: "Missing recipient wallet address" }, { status: 400 });
    }
    if (!devnetConfig.deployed || !devnetConfig.usdcMint) {
      return NextResponse.json({
        mode: "sandbox",
        minted: body.amount ?? 10_000,
        message: "Program not yet deployed to Devnet; credited in Sandbox Mode.",
      });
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
    const mint = new PublicKey(devnetConfig.usdcMint);
    const recipient = new PublicKey(body.recipient);

    const ata = await getOrCreateAssociatedTokenAccount(connection, authority, mint, recipient);
    const amountUsdc = Math.min(50_000, Math.max(100, Number(body.amount ?? 10_000)));
    const sig = await mintTo(
      connection,
      authority,
      mint,
      ata.address,
      authority,
      BigInt(Math.round(amountUsdc * 1_000_000))
    );

    return NextResponse.json({
      mode: "devnet",
      minted: amountUsdc,
      ata: ata.address.toBase58(),
      signature: sig,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Faucet failed" },
      { status: 500 }
    );
  }
}
