// Real quotes for one leg of the trip, from bridges that carry USDC between Solana and Base. No keys needed.
// fee = USDC that leaves minus USDC that arrives, plus any fixed fee the bridge takes in SOL or ETH, in dollars.
// Gas is not in the fee: it is paid in SOL or ETH and has its own limit.
export const USDC = { solana: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', base: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913' };
const ID = { relay: { solana: 792703809, base: 8453 }, debridge: { solana: 7565164, base: 8453 }, lifi: { solana: 'SOL', base: 'BAS' } };
const cents = (v) => Math.round(v * 100) / 100;
const json = async (url, init) => { const r = await fetch(url, { ...init, signal: AbortSignal.timeout(25_000) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.message || j.errorMessage || `${r.status}`); return j; };

/** Dollar prices of SOL and ETH, for fixed fees taken in them. */
export async function prices() {
  const one = async (s) => Number((await json(`https://api.coinbase.com/v2/prices/${s}-USD/spot`)).data.amount);
  const [sol, eth] = await Promise.all([one('SOL'), one('ETH')]); return { sol, eth };
}
async function relay(from, to, units, who) {
  const j = await json('https://api.relay.link/quote', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ user: who[from], recipient: who[to], originChainId: ID.relay[from], destinationChainId: ID.relay[to], originCurrency: USDC[from], destinationCurrency: USDC[to], tradeType: 'EXACT_INPUT', amount: String(units) }) });
  return { gets: Number(j.details.currencyOut.amount) / 1e6, native: 0, secs: Number(j.details.timeEstimate) || 5, raw: j };
}
async function debridge(from, to, units, who, px) {
  const q = new URLSearchParams({ srcChainId: ID.debridge[from], srcChainTokenIn: USDC[from], srcChainTokenInAmount: String(units), dstChainId: ID.debridge[to], dstChainTokenOut: USDC[to], dstChainTokenOutAmount: 'auto', dstChainTokenOutRecipient: who[to], srcChainOrderAuthorityAddress: who[from], dstChainOrderAuthorityAddress: who[to], prependOperatingExpenses: 'false' });
  const j = await json(`https://dln.debridge.finance/v1.0/dln/order/create-tx?${q}`), fix = Number(j.fixFee || 0);
  return { gets: Number(j.estimation.dstChainTokenOut.recommendedAmount) / 1e6, native: from === 'solana' ? (fix / 1e9) * px.sol : (fix / 1e18) * px.eth, secs: Number(j.order?.approximateFulfillmentDelay) || 10, raw: j };
}
async function lifi(from, to, units, who) {
  const q = new URLSearchParams({ fromChain: ID.lifi[from], toChain: ID.lifi[to], fromToken: USDC[from], toToken: USDC[to], fromAmount: String(units), fromAddress: who[from], toAddress: who[to], slippage: '0.005' });
  const j = await json(`https://li.quest/v1/quote?${q}`), extra = (j.estimate.feeCosts || []).filter((f) => !f.included).reduce((a, f) => a + Number(f.amountUSD || 0), 0);
  return { gets: Number(j.estimate.toAmount) / 1e6, native: extra, secs: Number(j.estimate.executionDuration) || 10, raw: j };
}
export const BRIDGES = { Relay: relay, deBridge: debridge, 'LI.FI': lifi };

/**
 * Quotes for moving `amount` USDC from `from` to the other chain. `who` holds the two addresses ({ solana, base }).
 * Each route: { name, gets, fee, secs, raw }. A bridge that does not answer is left out and noted in `missing`.
 */
export async function quote(from, amount, who, only = null) {
  const to = from === 'solana' ? 'base' : 'solana', units = Math.floor(amount * 1e6), px = await prices();
  const names = only ? [only] : Object.keys(BRIDGES), missing = [];
  const got = await Promise.all(names.map(async (name) => {
    try { const r = await BRIDGES[name](from, to, units, who, px); return { name, gets: cents(r.gets), fee: cents(units / 1e6 - r.gets + r.native), secs: Math.max(1, Math.round(r.secs)), raw: r.raw }; } catch (e) { missing.push(`${name}: ${e.message}`); return null; }
  }));
  return { from, to, amount: units / 1e6, routes: got.filter(Boolean), missing, prices: px, at: new Date().toISOString() };
}
/** Routes as the frog's page shows them: no raw data. */
export const plain = (routes) => routes.map(({ name, gets, fee, secs }) => ({ name, gets, fee, secs }));
