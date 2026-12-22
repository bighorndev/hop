// Turns a chosen quote into transactions, checks what each one would take from the frog's wallet, and sends them.
// The check does not trust the bridge: every transaction is tried on the chain first (simulated), and the wallet's own
// balances before and after are compared with the limit. Anything that would take more, or touch something else, is
// refused before it is signed.
import { ComputeBudgetProgram, Connection, Keypair, PublicKey, TransactionInstruction, TransactionMessage, VersionedTransaction } from '@solana/web3.js';
import { createWalletClient, decodeFunctionData, encodeFunctionData, http, parseAbi } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { base as BASE } from 'viem/chains';
import { LIMIT } from '../core/limits.js';
import { USDC } from '../core/quotes.mjs';
import { NODES, rpc, usdcAccount } from './chains.mjs';

const MEMO = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'), ERC20 = parseAbi(['function approve(address spender, uint256 amount) returns (bool)']);
const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef', APPROVAL = '0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925', NATIVE = '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee';
const topicAddr = (t) => `0x${t.slice(26)}`.toLowerCase(), same = (a, b) => a.toLowerCase() === b.toLowerCase();
export const conn = new Connection(NODES.solana[0], 'confirmed');

/* ---------------------------------------------------------------- Solana */
/** The transaction a bridge wants signed on Solana, as an unsigned VersionedTransaction. */
async function solanaTx(name, raw, frog, memo) {
  if (name === 'Relay') {
    const step = raw.steps.find((s) => s.kind === 'transaction'), data = step.items[0].data, ixs = [ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 20_000 })];
    for (const i of data.instructions) ixs.push(new TransactionInstruction({ programId: new PublicKey(i.programId), keys: i.keys.map((k) => ({ pubkey: new PublicKey(k.pubkey), isSigner: k.isSigner, isWritable: k.isWritable })), data: Buffer.from(i.data, 'hex') }));
    if (memo) ixs.push(new TransactionInstruction({ programId: MEMO, keys: [{ pubkey: new PublicKey(frog), isSigner: true, isWritable: false }], data: Buffer.from(memo) }));
    const tables = (await Promise.all((data.addressLookupTableAddresses || []).map((a) => conn.getAddressLookupTable(new PublicKey(a))))).map((r) => r.value).filter(Boolean);
    const { blockhash } = await conn.getLatestBlockhash('confirmed');
    return { tx: new VersionedTransaction(new TransactionMessage({ payerKey: new PublicKey(frog), recentBlockhash: blockhash, instructions: ixs }).compileToV0Message(tables)), memo: memo || null, request: raw.steps[0]?.requestId || raw.requestId };
  }
  if (name === 'deBridge') return { tx: VersionedTransaction.deserialize(Buffer.from(raw.tx.data.replace(/^0x/, ''), 'hex')), memo: null, request: raw.orderId };
  if (name === 'LI.FI') return { tx: VersionedTransaction.deserialize(Buffer.from(raw.transactionRequest.data, 'base64')), memo: null, request: raw.id };
  throw new Error(`No way to send ${name} from Solana`);
}
/** Try it on the chain for free and compare the frog's SOL and USDC before and after. */
export async function checkSolana(tx, frog, units) {
  const ata = usdcAccount(frog), before = await rpc('solana', 'getMultipleAccounts', [[frog, ata], { encoding: 'base64', commitment: 'confirmed' }]);
  const sim = await conn.simulateTransaction(tx, { sigVerify: false, replaceRecentBlockhash: true, commitment: 'confirmed', accounts: { encoding: 'base64', addresses: [frog, ata] } });
  if (sim.value.err) return { ok: false, why: `The chain would refuse it: ${JSON.stringify(sim.value.err)}`, logs: sim.value.logs };
  const [w0, a0] = before.value, [w1, a1] = sim.value.accounts, amount = (a) => (a ? Buffer.from(a.data[0], 'base64').readBigUInt64LE(64) : 0n);
  const sol = BigInt(w0?.lamports || 0) - BigInt(w1?.lamports || 0), usdc = amount(a0) - amount(a1);
  if (!a1) return { ok: false, why: 'It would close the frog’s USDC account.' };
  const d = Buffer.from(a1.data[0], 'base64');
  if (new PublicKey(d.subarray(32, 64)).toBase58() !== frog) return { ok: false, why: 'It would hand the USDC account to someone else.' };
  if (d.readUInt32LE(72) !== 0) return { ok: false, why: 'It would let someone else spend from the USDC account.' };
  if (usdc > BigInt(units)) return { ok: false, why: `It would take ${Number(usdc) / 1e6} USDC, more than ${Number(units) / 1e6}.` };
  if (sol > BigInt(Math.round(LIMIT.sol * 1e9))) return { ok: false, why: `It would use ${Number(sol) / 1e9} SOL, over its ${LIMIT.sol} SOL limit.` };
  if (w1 && w1.owner !== '11111111111111111111111111111111') return { ok: false, why: 'It would change who owns the wallet.' };
  return { ok: true, usdc, sol, units: sim.value.unitsConsumed };
}

/* ---------------------------------------------------------------- Base */
/** The calls a bridge wants made on Base, in order. Approvals are for the exact amount, never unlimited. */
function baseCalls(name, raw, frog, units) {
  const approve = (spender) => ({ to: USDC.base, data: encodeFunctionData({ abi: ERC20, functionName: 'approve', args: [spender, BigInt(units)] }), value: 0n, approve: spender });
  if (name === 'Relay') return raw.steps.filter((s) => s.kind === 'transaction').flatMap((s) => s.items.map((i) => ({ to: i.data.to, data: i.data.data, value: BigInt(i.data.value || 0), ...(s.id === 'approve' ? { approve: true } : {}) })));
  if (name === 'deBridge') return [approve(raw.tx.to), { to: raw.tx.to, data: raw.tx.data, value: BigInt(raw.tx.value || 0) }];
  if (name === 'LI.FI') return [approve(raw.estimate.approvalAddress), { to: raw.transactionRequest.to, data: raw.transactionRequest.data, value: BigInt(raw.transactionRequest.value || 0) }];
  throw new Error(`No way to send ${name} from Base`);
}
/** Try one call on Base for free and add up what would leave the frog's address. */
export async function checkBase(call, frog, units, ethPrice) {
  if (call.approve) {
    if (!same(call.to, USDC.base)) return { ok: false, why: 'The approval is not for USDC.' };
    const { functionName, args } = decodeFunctionData({ abi: ERC20, data: call.data });
    if (functionName !== 'approve' || args[1] > BigInt(units)) return { ok: false, why: 'The approval is for more than this crossing.' };
    return { ok: true };
  }
  const [r] = await rpc('base', 'eth_simulateV1', [{ blockStateCalls: [{ calls: [{ from: frog, to: call.to, data: call.data, value: `0x${call.value.toString(16)}` }] }], traceTransfers: true, validation: false }, 'latest']);
  const c = r.calls[0]; if (c.status !== '0x1') return { ok: false, why: `The chain would refuse it: ${c.error?.message || 'reverted'}` };
  let usdc = 0n, wei = 0n;
  for (const l of c.logs) {
    if (l.topics[0] === TRANSFER && l.topics.length === 3 && topicAddr(l.topics[1]) === frog.toLowerCase()) { if (same(l.address, NATIVE)) wei += BigInt(l.data); else if (same(l.address, USDC.base)) usdc += BigInt(l.data); else return { ok: false, why: `It would move another token (${l.address}).` }; }
    if (l.topics[0] === APPROVAL && topicAddr(l.topics[1]) === frog.toLowerCase() && !(same(l.address, USDC.base) && BigInt(l.data) <= BigInt(units))) return { ok: false, why: 'It would approve someone to spend more.' }; // an allowance going down is fine
  }
  if (usdc > BigInt(units)) return { ok: false, why: `It would take ${Number(usdc) / 1e6} USDC, more than ${Number(units) / 1e6}.` };
  if ((Number(wei) / 1e18) * ethPrice > LIMIT.fee) return { ok: false, why: `It would send ${Number(wei) / 1e18} ETH, over its limit.` };
  return { ok: true, usdc, wei, gas: BigInt(c.gasUsed) };
}

/**
 * Check and (unless `dry`) send the source side of a crossing. Returns { source, memo, request } or throws with the reason.
 * keys: { solana: Keypair, base: hex } when live.
 */
export async function send({ name, raw, from, frog, units, memo, keys, dry, ethPrice, say = console.log }) {
  if (from === 'solana') {
    const { tx, memo: m, request } = await solanaTx(name, raw, frog.solana, memo);
    const c = await checkSolana(tx, frog.solana, units); if (!c.ok) throw Object.assign(new Error(c.why), { logs: c.logs });
    say(`checked: ${Number(c.usdc) / 1e6} USDC and ${Number(c.sol) / 1e9} SOL would leave the wallet`);
    if (dry) return { dry: true, memo: m, request };
    const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash('confirmed'); tx.message.recentBlockhash = blockhash; tx.sign([keys.solana]);
    const sig = await conn.sendRawTransaction(tx.serialize(), { skipPreflight: false, maxRetries: 5 });
    say(`sent ${sig}`);
    const st = await conn.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, 'confirmed'); if (st.value.err) throw new Error(`The chain refused it: ${JSON.stringify(st.value.err)}`);
    return { source: sig, memo: m, request };
  }
  const calls = baseCalls(name, raw, frog.base, units), account = keys?.base ? privateKeyToAccount(keys.base) : null;
  const client = account && createWalletClient({ account, chain: BASE, transport: http(NODES.base[0]) });
  let last = null;
  for (const call of calls) {
    if (call.approve) { const now = BigInt(await rpc('base', 'eth_call', [{ to: USDC.base, data: `0xdd62ed3e${frog.base.slice(2).toLowerCase().padStart(64, '0')}${(call.approve === true ? decodeFunctionData({ abi: ERC20, data: call.data }).args[0] : call.approve).slice(2).toLowerCase().padStart(64, '0')}` }, 'latest'])); if (now >= BigInt(units)) { say('approval already in place'); continue; } }
    const c = await checkBase(call, frog.base, units, ethPrice); if (!c.ok) throw new Error(c.why);
    say(call.approve ? `checked: an approval for exactly ${Number(units) / 1e6} USDC` : `checked: ${Number(c.usdc) / 1e6} USDC and ${Number(c.wei) / 1e18} ETH would leave the wallet`);
    if (dry) { if (call.approve) { say('(practice stops before the approval: the next call needs it on chain)'); return { dry: true }; } continue; }
    const hash = await client.sendTransaction({ to: call.to, data: call.data, value: call.value });
    say(`sent ${hash}`);
    const rc = await (async () => { for (let i = 0; i < 90; i += 1) { const x = await rpc('base', 'eth_getTransactionReceipt', [hash]).catch(() => null); if (x) return x; await new Promise((ok) => setTimeout(ok, 2000)); } return null; })();
    if (!rc || rc.status !== '0x1') throw new Error(`Base did not confirm ${hash}`);
    const gas = BigInt(rc.gasUsed) * BigInt(rc.effectiveGasPrice); if (Number(gas) / 1e18 > LIMIT.eth) say(`note: gas was ${Number(gas) / 1e18} ETH, over the usual ${LIMIT.eth}`);
    last = hash;
  }
  return { source: last, memo: null, request: null, dry: !!dry };
}

/** Wait for the USDC to land in the frog's wallet on the other chain. Returns { arrival, got } or null after `ms`. */
export async function arrival({ to, frog, after, ms = 20 * 60_000, say = console.log }) {
  const end = Date.now() + ms;
  if (to === 'base') {
    const start = BigInt(after.block);
    while (Date.now() < end) {
      const logs = await rpc('base', 'eth_getLogs', [{ address: USDC.base, topics: [TRANSFER, null, `0x${frog.base.slice(2).toLowerCase().padStart(64, '0')}`], fromBlock: `0x${start.toString(16)}`, toBlock: 'latest' }]).catch(() => []);
      if (logs.length) { const l = logs[0]; return { arrival: l.transactionHash, got: Number(BigInt(l.data)) / 1e6 }; }
      await new Promise((ok) => setTimeout(ok, 5000));
    }
    return null;
  }
  const ata = usdcAccount(frog.solana);
  while (Date.now() < end) {
    const sigs = await rpc('solana', 'getSignaturesForAddress', [ata, { limit: 10, commitment: 'confirmed' }]).catch(() => []);
    for (const s of sigs.filter((x) => !x.err && x.blockTime >= after.time - 5)) {
      const t = await rpc('solana', 'getTransaction', [s.signature, { encoding: 'jsonParsed', commitment: 'confirmed', maxSupportedTransactionVersion: 1 }]).catch(() => null); if (!t) continue;
      const bal = (list) => (list || []).filter((b) => b.owner === frog.solana && b.mint === USDC.solana).reduce((a, b) => a + BigInt(b.uiTokenAmount.amount), 0n);
      const got = bal(t.meta.postTokenBalances) - bal(t.meta.preTokenBalances); if (got > 0n) return { arrival: s.signature, got: Number(got) / 1e6 };
    }
    await new Promise((ok) => setTimeout(ok, 5000));
  }
  return null;
}
/** Where each chain is now, so arrival only counts what comes after. */
export async function mark() { const [block, slot] = await Promise.all([rpc('base', 'eth_blockNumber', []), rpc('solana', 'getSlot', [{ commitment: 'confirmed' }])]); return { block: Number(BigInt(block)), slot, time: Math.floor(Date.now() / 1000) }; }
export const loadKeys = (solanaJson, baseHex) => ({ solana: Keypair.fromSecretKey(Uint8Array.from(JSON.parse(solanaJson))), base: baseHex.trim() });
