// One crossing attempt: the frog, its computer, real quotes and its own wallet.
//   node cross/cross.mjs --practice [--fast] [--as <solana address>,<base address>]
//       real quotes and the real bridge transaction, tried on the chain for free and never sent. Nothing is published.
//       --as checks the transaction as if another wallet (one that holds USDC) were the frog's. --from solana|base picks the leg.
//   node cross/cross.mjs --live --yes-real-usdc
//       the real thing, with keys/solana.json and keys/base.key. Moves the frog's USDC to the other chain, waits for it
//       to arrive, and adds the attempt to data/trips/ (stamp or not). Set VC_LOGIN and VC_SCOPE to publish the site after.
//
// What makes the recording evidence and not a story:
//   1. The seed is a Solana blockhash taken as the run starts, so the run cannot have been worked out beforehand.
//   2. Every entry in the log carries the hash of the one before it.
//   3. A crossing from Solana carries the log's hash at the tap that signed it, in a memo.
//   4. The arrival is read from the other chain: a USDC transfer into the frog's own address, after the start.
//   5. Anyone can run the seed again and get the same taps (web: "Check it", or npm test).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Brain } from '../core/brain.js';
import { LIMIT, fits, usd } from '../core/limits.js';
import { plain, quote } from '../core/quotes.mjs';
import { HZ, VERSION, World, verify } from '../core/world.js';
import { holdings, rpc } from './chains.mjs';
import { arrival, loadKeys, mark, send } from './exec.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), args = process.argv, has = (k) => args.includes(`--${k}`), flag = (k) => (has(k) ? args[args.indexOf(`--${k}`) + 1] : null);
const die = (m) => { console.error(m); process.exit(1); }, live = has('live'), fast = has('fast') && !live;
if (live === has('practice')) die('Say --practice or --live.');
if (live && !has('yes-real-usdc')) die('A live crossing moves real USDC and cannot be undone. Add --yes-real-usdc.');
const mine = JSON.parse(readFileSync(join(ROOT, 'data', 'wallet.json'))), as = flag('as')?.split(','), frog = as ? { solana: as[0], base: as[1] } : mine;
if (live && as) die('--as is for practice only.');
const keys = live ? loadKeys(readFileSync(join(ROOT, 'keys', 'solana.json'), 'utf8'), readFileSync(join(ROOT, 'keys', 'base.key'), 'utf8')) : null;
if (live && (keys.solana.publicKey.toBase58() !== mine.solana)) die('keys/solana.json is not the wallet in data/wallet.json.');
const brain = Brain.load(JSON.parse(readFileSync(join(ROOT, 'data', 'brain.json')))), TRIPS = join(ROOT, 'data', 'trips'), LIST = join(TRIPS, 'list.json');
const list = existsSync(LIST) ? JSON.parse(readFileSync(LIST)) : [], attempt = list.length + 1;

/* ---------------------------------------------------------------- where its money is, and what the bridges would charge */
const h = await holdings(frog), from = !live && flag('from') ? flag('from') : h.base.usdc > h.solana.usdc ? 'base' : 'solana', to = from === 'solana' ? 'base' : 'solana', balance = Math.floor(h[from].usdc * 100) / 100;
console.log(`USDC: ${h.solana.usdc} on Solana, ${h.base.usdc} on Base. Gas: ${h.solana.sol} SOL, ${h.base.eth} ETH.`);
if (balance < 1) die('The frog has less than 1 USDC on either chain. Fund it first.');
if (from === 'solana' && h.solana.sol < 0.004) die('It needs at least 0.004 SOL on Solana for fees.');
if (from === 'base' && h.base.eth < 0.00003) die('It needs at least 0.00003 ETH on Base for gas.');
const amount = Math.min(balance, LIMIT.most), q = await quote(from, amount, frog);
for (const r of q.routes) console.log(`  ${r.name.padEnd(9)} gets ${usd(r.gets)}  fee ${usd(r.fee)}  ${fits(r) ? 'inside the limit' : 'OVER the limit'}`);
if (q.missing.length) console.log(`  not quoted: ${q.missing.join('; ')}`);
if (!q.routes.some(fits)) die('No route inside its limit right now. Try later.');

/* ---------------------------------------------------------------- the start: a block nobody could have guessed */
const { value: first, context } = await rpc('solana', 'getLatestBlockhash', [{ commitment: 'finalized' }]);
const seed = `${first.blockhash}:${mine.solana}:${attempt}`, desk = { test: !live, funds: from, balance, routes: plain(q.routes) };
const world = new World({ brain, seed, desk });
const run = { version: VERSION, test: !live, seed, block: { hash: first.blockhash, slot: context.slot }, brain: brain.hash, start: world.start, startedAt: new Date().toISOString(), hz: HZ, funds: from, balance, routes: desk.routes, from, to, attempt, answers: [], events: world.events, ticks: 0, hash: '' };

/* ---------------------------------------------------------------- the wallet: its USDC, Solana and Base only, inside the limit, checked again */
let busy = false, reply = null, sentOnce = false;
async function sign({ n, hash, amount: amt, route }) {
  if (sentOnce) throw new Error('This attempt has already sent its crossing.');
  const fresh = await quote(from, amt, frog, route.name), r = fresh.routes[0];
  if (!r) throw new Error(`${route.name} did not quote again.`);
  if (!fits(r)) throw new Error(`The fee moved to ${usd(r.fee)}, over its limit.`);
  const memo = `${VERSION} tap ${n} log ${hash}`, at = await mark();
  console.log(`\n${route.name}: ${usd(amt)} USDC ${from} to ${to}, fee ${usd(r.fee)}`);
  const s = await send({ name: r.name, raw: r.raw, from, frog, units: Math.round(amt * 1e6), memo: from === 'solana' ? memo : null, keys, dry: !live, ethPrice: fresh.prices.eth });
  if (s.dry) throw Object.assign(new Error('Practice: checked and not sent.'), { practice: true });
  sentOnce = true; run.tx = { source: s.source, memo: s.memo, request: s.request || null, tap: n };
  writeFileSync(join(TRIPS, `attempt-${attempt}.sent.json`), JSON.stringify({ ...run.tx, sentAt: new Date().toISOString() })); // kept even if this stops right here
  console.log('waiting for it to arrive…');
  const a = await arrival({ to, frog, after: at });
  if (!a) throw new Error('Not arrived after 20 minutes.');
  run.tx.arrival = a.arrival; run.sent = amt; run.got = a.got; run.route = r.name;
  return { ok: true, signature: s.source, arrival: a.arrival, got: a.got };
}
world.onsign = (e) => { busy = true; sign(e).then((r) => { reply = r; }, (err) => { console.error(err.message, (err.logs || []).slice(-6).join('\n')); reply = { ok: false, why: err.practice ? 'Practice: nothing was sent.' : err.message.slice(0, 60) }; if (!sentOnce) busy = false; }); };

/* ---------------------------------------------------------------- time: sixty steps a second, as it happens */
mkdirSync(TRIPS, { recursive: true });
console.log(`\nattempt ${attempt}\nseed ${seed}\nbrain ${brain.hash}\n`);
const stamp = (t) => { const s = t / HZ; return `${String(Math.floor(s / 60)).padStart(2, '0')}:${(s % 60).toFixed(2).padStart(5, '0')}`; };
let shown = 0, end = Infinity; const began = performance.now(), MOST = 15 * 60 * HZ;
while (world.t < end && (world.t < MOST || busy)) {
  const due = fast ? world.t + (world.waiting ? 3 : 240) : Math.floor(((performance.now() - began) / 1000) * HZ);
  while (world.t < due && world.t < end) {
    if (reply) { const a = { t: world.t + 1, ...reply }; reply = null; run.answers.push(a); world.answers.set(a.t, a); end = a.ok || sentOnce || !live ? a.t + 5 * HZ : Infinity; }
    world.tick();
  }
  for (; shown < world.events.length; shown += 1) { const e = world.events[shown]; console.log(e.kind === 'tap' ? `${stamp(e.t)}  ${String(e.n).padStart(3)}  (${e.x}, ${e.y})  ${e.did || `nothing, it hit ${e.on}`}` : `${stamp(e.t)}  chains: ${e.ok ? `arrived, ${e.got} USDC` : e.why}`); }
  await new Promise((ok) => setTimeout(ok, fast && !world.waiting ? 0 : 30));
}
Object.assign(run, { ticks: world.t, hash: world.hash, endedAt: new Date().toISOString(), taps: world.n, arrived: world.crossed });
if (!run.arrived) run.why = run.answers.at(-1)?.why || (world.t >= MOST ? 'Gave up after 15 minutes' : 'Stopped');
const check = verify(JSON.parse(JSON.stringify(run)), brain);
console.log(`\n${run.arrived ? `Arrived: ${run.got} USDC on ${to}` : `Did not arrive: ${run.why}`} after ${world.n} taps. Replayed from the seed: ${check.ok ? 'every tap matches' : check.why}`);
if (!check.ok) die('The recording does not replay. Not saved.');
if (!live) { writeFileSync(join(ROOT, 'data', 'practice.json'), JSON.stringify(run)); console.log('Practice saved to data/practice.json (not published).'); process.exit(0); }

/* ---------------------------------------------------------------- the record: stamp or not, it goes in */
const file = `attempt-${attempt}.json`; writeFileSync(join(TRIPS, file), JSON.stringify(run));
list.push({ file, attempt, from, to, arrived: run.arrived, sent: run.sent ?? null, got: run.got ?? null, spent: run.arrived ? Math.round((run.sent - run.got) * 1e6) / 1e6 : 0, route: run.route || null, taps: run.taps, why: run.why || null, tx: run.tx || null, startedAt: run.startedAt, endedAt: run.endedAt });
writeFileSync(LIST, JSON.stringify(list, null, 1));
console.log(`Saved data/trips/${file}.`);
if (process.env.VC_LOGIN && process.env.VC_SCOPE) { const b = spawnSync(process.execPath, [join(ROOT, 'scripts', 'build.mjs'), '--send'], { stdio: 'inherit', env: process.env }); if (b.status !== 0) die('Saved, but the site was not published. Run node scripts/build.mjs --send.'); }
