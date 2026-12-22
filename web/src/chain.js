// Where its money is, read straight from the two chains by your browser. Public nodes, no keys.
const USDC = { solana: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', base: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913' };
const NODES = { solana: ['https://solana-rpc.publicnode.com', 'https://api.mainnet-beta.solana.com'], base: ['https://base-rpc.publicnode.com', 'https://mainnet.base.org'] };
async function call(chain, method, params) {
  let last;
  for (const url of NODES[chain]) {
    try { const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(9000) }); const j = await r.json(); if (j.error) throw new Error(j.error.message); return j.result; } catch (e) { last = e; }
  }
  throw last;
}
export async function balances({ solana, base, usdc }) {
  const [lamports, tok, wei, raw] = await Promise.all([
    call('solana', 'getBalance', [solana]), call('solana', 'getAccountInfo', [usdc, { encoding: 'base64' }]),
    call('base', 'eth_getBalance', [base, 'latest']), call('base', 'eth_call', [{ to: USDC.base, data: `0x70a08231${base.slice(2).toLowerCase().padStart(64, '0')}` }, 'latest']),
  ]);
  let sol = 0; if (tok.value) { const b = atob(tok.value.data[0]); for (let i = 7; i >= 0; i -= 1) sol = sol * 256 + b.charCodeAt(64 + i); sol /= 1e6; } // a token account keeps its amount at byte 64
  return { solana: { sol: lamports.value / 1e9, usdc: sol }, base: { eth: Number(BigInt(wei)) / 1e18, usdc: Number(BigInt(raw === '0x' ? 0 : raw)) / 1e6 } };
}
