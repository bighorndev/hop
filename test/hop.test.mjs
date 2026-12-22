// npm test
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { Brain } from '../core/brain.js';
import { SAMPLE, answered, draw, fresh, left, peck } from '../core/desktop.js';
import { LIMIT, fits } from '../core/limits.js';
import { sha256 } from '../core/num.js';
import { VERSION, World, verify } from '../core/world.js';

const at = (f) => new URL(`../data/${f}`, import.meta.url);
const read = (f) => JSON.parse(readFileSync(at(f)));
const brain = Brain.load(read('brain.json'));
/** Tap the middle of the thing with this label. */
const press = (s, label) => { const scr = draw(s), q = scr.shapes.findLast((z) => z.label === label); assert.ok(q, `no ${label} on the screen`); return peck(s, scr, q.x, q.y); };
const ROUTES = [{ name: 'Relay', gets: 9.98, fee: 0.02, secs: 3 }, { name: 'deBridge', gets: 8.8, fee: 1.2, secs: 9 }];
/** Fill in the bridge page and press Approve. */
function cross({ funds = 'solana', from = funds, to = from === 'solana' ? 'base' : 'solana', route = 'Relay', amount } = {}) {
  let s = fresh({ app: 'browser', page: 'bridge', funds, balance: 10, routes: ROUTES });
  for (const label of ['the From button', `the ${from[0].toUpperCase()}${from.slice(1)} card`, 'the To button', `the ${to[0].toUpperCase()}${to.slice(1)} card`, 'the Max button', 'the Route button', `the ${route} route`, 'the Cross button']) { if (label === 'the Cross button' && amount) s = { ...s, amount }; s = press(s, label).s; }
  return press(s, 'the Approve button');
}

/** A short practice life: the frog taps until it signs, the chains say no, and it goes on a while. */
function practice(seed) {
  const w = new World({ brain, seed, desk: { test: true, funds: 'solana', balance: 10, routes: SAMPLE } });
  let signed = null; w.onsign = (e) => { signed = e; };
  const answers = [];
  for (let i = 0; i < 60 * 60 * 5 && !answers.length; i += 1) { w.tick(); if (signed && !answers.length) { const a = { t: w.t + 30, ok: false, why: 'Practice: nothing was sent.' }; answers.push(a); w.answers.set(a.t, a); } }
  for (let i = 0; i < 400; i += 1) w.tick();
  return { version: VERSION, test: true, seed, brain: brain.hash, start: w.start, funds: 'solana', balance: 10, routes: SAMPLE, answers, events: w.events, ticks: w.t, hash: w.hash, taps: w.n, signed };
}

test('our sha256 is sha256', () => { for (const s of ['', 'frog', 'é'.repeat(200)]) assert.equal(sha256(s), createHash('sha256').update(s).digest('hex')); });

test('the trained frog gets to Approve, and its life replays tap for tap', () => {
  const run = practice('test:1');
  assert.ok(run.signed, 'it never signed'); assert.equal(run.signed.from, 'solana'); assert.equal(run.signed.to, 'base'); assert.ok(fits(run.signed.route));
  assert.deepEqual(verify(run, brain), { ok: true, taps: run.taps, entries: run.events.length, hash: run.hash });
  const moved = structuredClone(run); moved.events[2].x += 0.1; assert.equal(verify(moved, brain).ok, false);
  const dropped = structuredClone(run); dropped.events.splice(3, 1); assert.equal(verify(dropped, brain).ok, false);
  assert.equal(verify({ ...run, seed: `${run.seed}x` }, brain).ok, false);
  assert.equal(verify({ ...run, balance: 11 }, brain).ok, false, 'a different starting balance is a different life');
  assert.equal(verify({ ...run, answers: [{ ...run.answers[0], why: 'other' }] }, brain).ok, false, 'a different chain answer is noticed');
});

test('the same seed gives the same life, another seed another one', () => {
  const live = (seed) => { const w = new World({ brain, seed }); for (let i = 0; i < 1800; i += 1) w.tick(); return w.hash; };
  assert.equal(live('a'), live('a')); assert.notEqual(live('a'), live('b'));
});

test('the wallet signs its own USDC to the other chain, inside the limit, and nothing else', () => {
  const ok = cross(); assert.equal(ok.sign, true);
  assert.equal(cross({ funds: 'base' }).sign, true);
  assert.throws(() => cross({ from: 'base' }), /no the Approve button/, 'Max finds nothing on Base, so the page refuses before the wallet opens');
  const wrong = cross({ from: 'base', amount: 10 }); assert.ok(!wrong.sign); assert.match(wrong.did, /USDC is not on Base/);
  const far = cross({ to: 'ethereum' }); assert.ok(!far.sign); assert.match(far.did, /refused to go to Ethereum/);
  const dear = cross({ route: 'deBridge' }); assert.ok(!dear.sign); assert.match(dear.did, /deBridge: over the limit/);
  const s = answered(ok.s, { ok: true, signature: 'x', arrival: 'y', got: 9.97 });
  assert.equal(s.funds, 'base'); assert.equal(s.balance, 9.97); assert.equal(left(s), 0);
});

test('the limit is small and fits checks it', () => {
  assert.ok(LIMIT.fee <= 0.25 && LIMIT.most <= 20);
  assert.equal(fits({ fee: LIMIT.fee, gets: 1 }), true); assert.equal(fits({ fee: LIMIT.fee + 0.01, gets: 1 }), false); assert.equal(fits({ fee: 0, gets: 0 }), false); assert.equal(fits(undefined), false);
});

const trips = existsSync(at('trips')) ? readdirSync(at('trips')).filter((f) => /^attempt-\d+\.json$/.test(f)) : [];
for (const f of trips) {
  const run = read(`trips/${f}`);
  test(`${f} replays, tap for tap`, () => assert.equal(verify(run, brain).ok, true));
  if (run.tx?.memo) test(`${f}: the memo names the tap that signed and the log's hash at that tap`, () => {
    const e = run.events.find((x) => x.sign); assert.equal(run.tx.memo, `${run.version} tap ${e.n} log ${e.hash}`);
  });
}
