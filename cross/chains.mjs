// Plain JSON-RPC to Solana and Base, with a fallback node for each. Used by the build and by the crossing.
import { PublicKey } from '@solana/web3.js';
import { USDC } from '../core/quotes.mjs';

const TOKEN = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'), ATA = new PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL');
/** The frog's USDC account on Solana: one address, worked out from its wallet. */
export const usdcAccount = (owner) => PublicKey.findProgramAddressSync([new PublicKey(owner).toBuffer(), TOKEN.toBuffer(), new PublicKey(USDC.solana).toBuffer()], ATA)[0].toBase58();

export const NODES = { solana: ['https://solana-rpc.publicnode.com', 'https://api.mainnet-beta.solana.com'], base: ['https://base-rpc.publicnode.com', 'https://mainnet.base.org'] };
export async function rpc(chain, method, params) {
  let last;
  for (const url of NODES[chain]) {
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(20_000) });
      const j = await r.json(); if (j.error) throw Object.assign(new Error(j.error.message), { rpc: j.error }); return j.result;
    } catch (e) { last = e; if (e.rpc && !/personal token|rate|limit/i.test(e.message)) throw e; }
  }
  throw last;
}
/** What the frog holds on both chains, read now. */
export async function holdings({ solana, base }) {
  const ata = usdcAccount(solana), [lamports, tok, wei, raw] = await Promise.all([
    rpc('solana', 'getBalance', [solana, { commitment: 'confirmed' }]), rpc('solana', 'getAccountInfo', [ata, { encoding: 'base64', commitment: 'confirmed' }]),
    rpc('base', 'eth_getBalance', [base, 'latest']), rpc('base', 'eth_call', [{ to: USDC.base, data: `0x70a08231${base.slice(2).toLowerCase().padStart(64, '0')}` }, 'latest']),
  ]);
  const usdc = tok.value ? Buffer.from(tok.value.data[0], 'base64').readBigUInt64LE(64) : 0n; // a token account keeps its amount at byte 64
  return { solana: { lamports: BigInt(lamports.value), sol: lamports.value / 1e9, units: usdc, usdc: Number(usdc) / 1e6, account: ata }, base: { wei: BigInt(wei), eth: Number(BigInt(wei)) / 1e18, units: BigInt(raw === '0x' ? 0 : raw), usdc: Number(BigInt(raw === '0x' ? 0 : raw)) / 1e6 } };
}
