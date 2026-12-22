// The page: one frog, seen three ways (in 3D, on its screen, in its log), and where its money really is.
import { Brain } from '../../core/brain.js';
import { CHAIN, H, PALETTE, W, left } from '../../core/desktop.js';
import { LIMIT, fits, usd } from '../../core/limits.js';
import { HZ, World, again as remake, verify } from '../../core/world.js';
import { BRAND } from './config.js';
import { stage } from './stage.js';
import { makeFrog } from './frog3d.js';
import { curve, options, record, tower } from './panels.js';
import { balances } from './chain.js';
import { reveal, replay } from './reveal.js';

const $ = (id) => document.getElementById(id), el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const num = (n) => n.toLocaleString('en-GB'), short = (s, a = 4, b = 4) => (s && s.length > a + b + 1 ? `${s.slice(0, a)}…${s.slice(-b)}` : s);
const clockOf = (t) => { const s = t / HZ; return `${String(Math.floor(s / 60)).padStart(2, '0')}:${(s % 60).toFixed(1).padStart(4, '0')}`; };
reveal();
const get = async (f) => { const r = await fetch(`/data/${f}`); if (!r.ok) throw new Error(`${f} ${r.status}`); return r.json(); };
const txLink = (chain, hash) => (chain === 'base' ? `https://basescan.org/tx/${hash}` : `https://solscan.io/tx/${hash}`);

const [brainFile, training, trips, state] = await Promise.all([get('brain.json'), get('training.json'), get('trips.json'), get('state.json')]);
const brain = Brain.load(brainFile), stamps = trips.filter((t) => t.arrived), crossed = stamps.length > 0, lastStamp = stamps.at(-1);

/* ---------------------------------------------------------------- live: the same frog for everyone, from a seed everyone can read */
const SITTING = 600; // seconds
const liveFrom = crossed ? Date.parse(lastStamp.endedAt) : Date.UTC(2026, 11, 1), liveKey = crossed ? lastStamp.source : 'practice';
const liveNow = () => { const s = Math.max(0, (Date.now() - liveFrom) / 1000); return { n: Math.floor(s / SITTING), t: Math.floor((s % SITTING) * HZ) }; };
const liveDesk = { test: true, funds: state.funds, balance: state.balance, routes: state.routes };
function sitting(n) {
  const w = new World({ brain, seed: `${liveKey}:${n}`, heat: 0.26, desk: liveDesk });
  w.onsign = ({ t }) => w.answers.set(t + 90, { t: t + 90, ok: false, why: 'The wallet is switched off here.' });
  return w;
}

let mode = 'live', world, paused = false, carry = 0, last = performance.now(), liveN = -1, shown = { events: -1, drawn: -1, thought: null };
let tape = null; // the recording the second tab plays
function begin(m, t = 0) {
  mode = m; carry = 0; shown = { events: -1, drawn: -1, thought: null };
  if (m === 'run') { world = remake(tape, brain); while (world.t < t) world.tick(); } else { const n = liveNow().n; liveN = n; world = sitting(n); }
  document.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
  $('caption').textContent = m === 'live' ? 'A frog with a browser and somewhere to be. It looks at the screen, picks something and taps it with its tongue.' : tape.arrived ? `${CHAIN[tape.from]} to ${CHAIN[tape.to]}, at the speed it happened. ${tape.taps} taps.` : `Attempt ${tape.attempt}, which did not arrive. It stays in the record.`;
  $('again').hidden = m === 'live'; $('pause').hidden = m === 'live'; $('clock').hidden = m === 'live';
  $('foot').textContent = m === 'live' ? 'Practice, worked out in your browser with no server in between. Its wallet is switched off here. Real crossings are signed on its own computer and shown in its passport.' : `Attempt ${tape.attempt}, from Solana block ${num(tape.block.slot)}. Recorded ${new Date(tape.startedAt).toUTCString()}.`;
  document.querySelector('.tabs').hidden = !tape; if (tape) document.querySelector('[data-mode=run]').textContent = `Attempt ${tape.attempt}`;
  hold(false); frog3d?.jump();
}
function hold(on) { paused = on; const b = $('pause'); b.querySelector('span').textContent = on ? 'Play' : 'Pause'; b.querySelector('use').setAttribute('href', on ? '#i-play' : '#i-pause'); }

/* ---------------------------------------------------------------- its screen */
const small = document.createElement('canvas'); small.width = W; small.height = H;
const sx = small.getContext('2d'), image = sx.createImageData(W, H), out32 = new Uint32Array(image.data.buffer), colours = Uint32Array.from(PALETTE, (h) => { const n = parseInt(h.slice(1), 16); return (255 << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16); });
const view = $('screen'), vx = view.getContext('2d'), K = view.width / W;
function paint() { const px = world.scr.px; for (let i = 0; i < px.length; i += 1) out32[i] = colours[px[i]]; sx.putImageData(image, 0, 0); }
function screen() {
  vx.imageSmoothingEnabled = false; vx.drawImage(small, 0, 0, view.width, view.height);
  for (const m of world.marks) { const age = (world.t - m.t) / HZ; if (age > 2.4) continue; const r = 3 + Math.min(1, age * 3) * 7; vx.globalAlpha = Math.max(0, 1 - age / 2.4); vx.lineWidth = K * 1.4; vx.strokeStyle = m.did ? PALETTE[8] : PALETTE[4]; vx.beginPath(); vx.arc(m.x * K, m.y * K, r * K, 0, 7); vx.stroke(); vx.globalAlpha = 1; }
  const f = world.frog; if (f.hit && f.ext > 0) { const m = f.mouth(), tip = f.tip(); vx.lineCap = 'round'; vx.strokeStyle = '#e8707a'; vx.lineWidth = K * 2.2; vx.beginPath(); vx.moveTo(m.x * 3 * K, m.y * 3 * K); vx.lineTo(tip.x * K, tip.y * K); vx.stroke(); vx.fillStyle = '#e8707a'; vx.beginPath(); vx.arc(tip.x * K, tip.y * K, K * 2.4, 0, 7); vx.fill(); }
}
const markEl = $('beak'), desk = $('desk');
function pointer() { const f = world.frog, m = f.mouth(), w = desk.clientWidth, h = desk.clientHeight, bw = markEl.offsetWidth, bh = markEl.offsetHeight, tip = f.tip(), flip = Math.cos(f.heading) < 0; markEl.style.transform = `translate(${((m.x * 3) / W) * w - bw * (flip ? 0.08 : 0.92)}px,${((m.y * 3) / H) * h - bh * 0.53}px) translateY(${(-f.z * 0.9).toFixed(1)}px) scaleX(${flip ? -1 : 1})`; $('coords').textContent = `x ${String(Math.round(tip.x)).padStart(3)}  y ${String(Math.round(tip.y)).padStart(3)}`; }

/* ---------------------------------------------------------------- the words around it */
const STEPS = ['Open the browser', 'Open the bridge', 'Open From', 'Pick where the money is', 'Open To', 'Pick the other side', 'Max', 'Open the routes', 'Pick a route inside its limit', 'Press Cross', 'Sign'];
$('steps').append(...STEPS.map((s) => { const li = el('li'); li.append(el('span', '', s)); return li; }));
const steps = [...$('steps').children];
const link = (href, text) => { const a = el('a', '', text); a.href = href; a.target = '_blank'; a.rel = 'noopener'; return a; };
const said = (e) => (e.kind === 'chain' ? (e.ok ? `Arrived on ${CHAIN[world.desk.funds]}: ${usd(e.got)} USDC` : `It did not go through: ${e.why}`) : e.did || `Nothing. It hit ${e.on}`);
function words() {
  const ev = world.events;
  if (ev.length !== shown.events) {
    shown.events = ev.length;
    $('log').replaceChildren(...ev.slice(-9).reverse().map((e) => {
      const li = el('li', e.kind === 'tap' && !e.did ? 'miss' : ''), text = el('span', '', said(e)); li.append(el('time', '', clockOf(e.t)), text, el('code', '', e.kind === 'tap' ? `${Math.round(e.x)}, ${Math.round(e.y)}` : ''));
      if (e.kind === 'chain' && e.ok && mode === 'run') text.append(' · ', link(txLink(tape.from, e.signature), 'left'), ' · ', link(txLink(tape.to, e.arrival), 'arrived')); return li;
    }));
    if (!ev.length) $('log').append(el('li', 'miss', 'No taps yet'));
    const miss = ev.filter((e) => e.kind === 'tap' && !e.did).length, n = world.n;
    $('wasted').textContent = n ? `${n} tap${n === 1 ? '' : 's'}, ${miss} for nothing` : '';
    $('n-count').textContent = num(n); $('n-count-label').textContent = mode === 'live' ? 'Taps this sitting' : 'Taps';
    const togo = left(world.desk), done = STEPS.length - Math.min(STEPS.length, togo); steps.forEach((li, i) => { li.className = i < done ? 'done' : i === done && !world.crossed ? 'now' : ''; });
    $('now').textContent = !ev.length ? 'Looking at the screen' : world.waiting ? 'Signed. Waiting for it to arrive' : said(ev.at(-1));
  }
  $('clock').textContent = clockOf(world.t);
  const f = world.frog, doing = world.waiting ? 'Waiting' : { turn: f.stand ? 'Turning' : 'Looking', crouch: 'Crouching', air: 'Hopping', land: 'Landing', aim: 'Taking aim', flick: 'Tapping', reel: 'Tapping', look: 'Looking' }[f.mode], end = mode === 'run' && world.t >= tape.ticks;
  $('doing').textContent = end ? 'Run complete' : paused ? 'Paused' : doing; $('doing').className = end || paused ? '' : 'on';
  $('n-speed').textContent = f.speed.toFixed(0); $('n-beak').textContent = f.tongue().toFixed(1);
}

/* ---------------------------------------------------------------- one frame */
let frog3d = null;
const dotsA = tower($('dots-a'), $('bars-a'), 64), dotsB = tower($('dots-b'), $('bars-b'), 48);
$('net-size').textContent = `${num(training.weights)} weights`;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.25, (now - last) / 1000); last = now;
  if (document.hidden) return;
  if (mode === 'live') {
    const l = liveNow(); if (l.n !== liveN) begin('live');
    const stop = performance.now() + 10; while (world.t < l.t && performance.now() < stop) world.tick();
    if (l.t - world.t > HZ) { $('doing').textContent = 'Catching up'; return; }
  } else if (!paused) { carry += dt * HZ; while (carry >= 1) { carry -= 1; if (world.t < tape.ticks) world.tick(); } }
  if (!document.querySelector('[data-page=desktop]').hidden) {
    const fresh = world.drawn !== shown.drawn; if (fresh) { shown.drawn = world.drawn; paint(); }
    screen(); pointer(); words(); frog3d?.draw(world, dt, fresh);
    if (world.thought !== shown.thought && world.thought) { shown.thought = world.thought; dotsA(world.thought.screen, world.thought.join); dotsB(world.thought.eye, world.thought.match); options($('options'), world, colours); }
    record($('record'), world, $('rate'));
  } else if (mode === 'live') liveProof();
}

/* ---------------------------------------------------------------- proof */
const fact = (k, v) => { const d = el('div'), dd = el('dd'); d.append(el('dt', '', k), dd); dd.append(v); return d; };
document.querySelectorAll('[data-when]').forEach((n) => { n.hidden = n.dataset.when !== (crossed ? 'launched' : 'live'); });
const line = (e, go) => {
  const li = el('li', e.sign ? 'sign' : e.kind === 'tap' && !e.did ? 'miss' : ''), cell = el('div'), b = el(go ? 'button' : 'span', '', said(e)); if (go) { b.type = 'button'; b.addEventListener('click', go); }
  cell.append(b); li.append(el('time', '', clockOf(e.t)), el('span', 'n', e.n ?? ''), cell, el('code', '', e.hash.slice(0, 10))); return [li, cell];
};
let listed = [-1, -1];
/** The proof page in live mode: the sitting that is on now, line by line as it happens. */
function liveProof() {
  const ev = world.events; if (listed[0] === liveN && listed[1] === ev.length) return;
  const add = listed[0] === liveN ? ev.slice(listed[1]) : ev; if (listed[0] !== liveN) { $('history').replaceChildren(); $('verdict').hidden = true; } listed = [liveN, ev.length];
  $('history').prepend(...add.map((e) => line(e)[0]).reverse());
  $('facts').replaceChildren(...[['Sitting', `Number ${num(liveN + 1)}, started ${new Date(liveFrom + liveN * SITTING * 1000).toUTCString()}`], ['Seed', world.seed], ['Taps', `${world.n}, ${ev.filter((e) => e.kind === 'tap' && !e.did).length} for nothing`], ['Brain', brain.hash], ['Last line', world.hash]].map(([k, v]) => fact(k, v)));
}
/** Work this sitting out again from its seed, up to now. */
function checkLive() { const w = sitting(liveN), t = world.t, hash = world.hash; while (w.t < t) w.tick(); return w.hash === hash ? { ok: true, taps: w.n, hash } : { ok: false, why: 'It came out different.' }; }
function showRecord(r) {
  $('run-name').textContent = `Attempt ${r.attempt}`; $('history').replaceChildren(); $('verdict').hidden = true;
  $('facts').replaceChildren(...[
    ['Result', r.arrived ? `Arrived on ${CHAIN[r.to]}` : r.why || 'Did not arrive'], ['Started', new Date(r.startedAt).toUTCString()], ['Length', `${clockOf(r.ticks)}, ${r.taps} taps, ${r.events.filter((e) => e.kind === 'tap' && !e.did).length} for nothing`],
    ['Start block', `${r.block.hash}, slot ${num(r.block.slot)}`], ['Brain', r.brain], ['Last line', r.hash],
    ...(r.tx ? [['Left', link(txLink(r.from, r.tx.source), r.tx.source)], ['Arrived', r.tx.arrival ? link(txLink(r.to, r.tx.arrival), r.tx.arrival) : 'not yet'], ['Memo', r.tx.memo || 'none (Base has no memo)']] : []),
  ].map(([k, v]) => fact(k, v)));
  $('history').append(...r.events.map((e) => line(e, () => { tape = r; begin('run', Math.max(0, e.t - 2 * HZ)); location.hash = '#computer'; })[0]));
}
$('check').addEventListener('click', async () => {
  const v = $('verdict'); v.hidden = false; v.className = 'verdict'; v.textContent = 'Running it again from the seed…'; $('check').disabled = true; await new Promise((ok) => setTimeout(ok, 60));
  const at = performance.now(), r = mode === 'run' ? verify(tape, brain) : checkLive(); v.classList.toggle('bad', !r.ok);
  v.textContent = r.ok ? `It matches. Your browser worked out all ${r.taps} taps from the seed in ${((performance.now() - at) / 1000).toFixed(1)} s and ended on the same fingerprint, ${r.hash.slice(0, 16)}…` : `It does not match. ${r.why}`; $('check').disabled = false;
});
$('export').addEventListener('click', () => { const a = el('a'), what = mode === 'run' ? tape : { version: 'hop-1', seed: world.seed, brain: brain.hash, ticks: world.t, events: world.events, hash: world.hash }; a.href = URL.createObjectURL(new Blob([JSON.stringify(what, null, 1)], { type: 'application/json' })); a.download = mode === 'run' ? `hop-attempt-${tape.attempt}.json` : `hop-sitting-${liveN + 1}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); });
$('how-train').textContent = `It started with random weights and tapped at random. Whenever a tap brought a crossing one step closer, it got a fly. Any other tap got nothing. B. F. Skinner called this shaping, and he used it on pigeons. Practice started from thousands of half-finished screens, both ways round, with 16 tries at each. Ours took ${num(training.taps)} taps and ${num(training.flies)} flies.`;
curve($('curve'), training); $('curve-note').textContent = `Taps from an empty desktop to a crossing, tested as it learned. A perfect crossing takes 11. The finished frog takes ${training.final.median} on a typical try and ${training.final.worst} at worst, over ${training.final.tries} tries.`;
$('how-limit').textContent = `The wallet signs one thing: a USDC crossing between Solana and Base, from the chain the money is on, at most ${LIMIT.most} USDC, on a route whose fee is at most ${usd(LIMIT.fee)} USDC. If the form says anything else, the wallet refuses and the frog has to fix it. The script that signs checks the same rule again against a fresh quote, and tries the transaction on the chain for free before sending it.`;

/* ---------------------------------------------------------------- the trip: the map, the wallet, the next quote */
const PLACES = { solana: [118, 128], base: [530, 132] };
function place(chain) { const [x, y] = PLACES[chain]; $('pin').setAttribute('transform', `translate(${x} ${y})`); const m = $('map'), pin = $('frog-pin'); pin.style.left = `${(x / 640) * 100}%`; pin.style.top = `${((y - 34) / 300) * 100}%`; m.dataset.at = chain; }
place(state.funds);
const wf = $('wallet-facts'), row = (k, v, cls = '') => { const d = el('div', cls), dd = el('dd'); d.append(el('dt', '', k), dd); if (v instanceof Node) dd.append(v); else dd.textContent = v; return d; };
function facts(b) {
  const spent = trips.reduce((a, t) => a + (t.spent || 0), 0), w = state.wallets || {};
  wf.replaceChildren(
    row('USDC on Solana', b ? usd(b.solana.usdc) : '…', b && b.solana.usdc >= 1 ? 'here' : ''), row('USDC on Base', b ? usd(b.base.usdc) : '…', b && b.base.usdc >= 1 ? 'here' : ''),
    row('Gas', b ? `${b.solana.sol.toFixed(4)} SOL · ${b.base.eth.toFixed(5)} ETH` : '…'), row('Spent on fees', `${usd(spent)} USDC over ${trips.filter((t) => t.tx).length} crossing${trips.filter((t) => t.tx).length === 1 ? '' : 's'}`),
    row('Its wallets', (() => { const s = el('span'); if (w.solana) s.append(link(`https://solscan.io/account/${w.solana}`, `Solana ${short(w.solana)}`)); if (w.base) s.append(' · ', link(`https://basescan.org/address/${w.base}`, `Base ${short(w.base)}`)); if (!w.solana) s.textContent = 'Not set yet'; return s; })()),
  );
}
facts(null);
if (state.wallets?.solana) balances(state.wallets).then((b) => { facts(b); if (b.solana.usdc >= 1 || b.base.usdc >= 1) place(b.base.usdc > b.solana.usdc ? 'base' : 'solana'); $('trip-when').textContent = 'read from the chains just now'; }).catch(() => { $('trip-when').textContent = 'the chains did not answer'; });
if (state.routes?.length) {
  $('next').hidden = false;
  $('next-line').textContent = `${CHAIN[state.funds]} to ${CHAIN[state.funds === 'solana' ? 'base' : 'solana']}, ${usd(Math.min(state.balance, LIMIT.most))} USDC. Quotes from ${new Date(state.quotedAt).toUTCString()}${state.sample ? ', for a sample 10 USDC' : ''}.`;
  $('routes').replaceChildren(...state.routes.map((r) => { const li = el('li', fits(r) ? 'ok' : 'over'); li.append(el('b', '', r.name), el('span', '', `gets ${usd(r.gets)}`), el('span', '', `fee ${usd(r.fee)}`), el('em', '', fits(r) ? 'inside its limit' : 'over its limit')); return li; }));
  $('limit-line').textContent = `Its limit is a fee of ${usd(LIMIT.fee)} USDC a crossing and ${LIMIT.most} USDC moved at a time. The wallet refuses anything over it.`;
}

/* ---------------------------------------------------------------- its passport */
$('pass-n').textContent = `${stamps.length} stamp${stamps.length === 1 ? '' : 's'}, ${trips.length - stamps.length} failed`;
if (!trips.length) $('stamps').append(el('li', 'empty', 'No stamps yet. Its first crossing is Solana to Base.'));
$('stamps').append(...[...trips].reverse().map((t) => {
  const li = el('li', t.arrived ? 'stamp' : 'failed'), b = el('button', 'action', 'Watch'), head = el('h3', '', t.arrived ? `${CHAIN[t.from]} to ${CHAIN[t.to]}` : `Attempt ${t.attempt}: did not arrive`), links = el('div', 'stamp-links');
  b.type = 'button'; b.addEventListener('click', async () => { b.disabled = true; try { tape = await get(`trips/${t.file}`); begin('run'); $('computer').scrollIntoView(); } finally { b.disabled = false; } });
  links.append(b); if (t.tx?.source) links.append(link(txLink(t.from, t.tx.source), 'Left')); if (t.tx?.arrival) links.append(link(txLink(t.to, t.tx.arrival), 'Arrived'));
  const ink = el('div', 'ink'); ink.append(el('span', '', t.arrived ? 'ARRIVED' : 'NOT ARRIVED'), el('span', '', new Date(t.endedAt).toISOString().slice(0, 10)), el('span', '', (t.arrived ? CHAIN[t.to] : CHAIN[t.from]).toUpperCase()));
  const text = el('div'); text.append(head, el('p', '', t.arrived ? `${usd(t.sent)} USDC left, ${usd(t.got)} arrived, via ${t.route}. ${t.taps} taps, attempt ${t.attempt}.` : `${t.why}. ${t.taps} taps.`), links); li.append(ink, text); return li;
}));

/* ---------------------------------------------------------------- pages, theme, links */
const NAMES = { desktop: 'desktop', computer: 'desktop', how: 'how', proof: 'proof' };
function page() {
  const h = location.hash.slice(1), name = NAMES[h] || 'desktop';
  document.querySelectorAll('[data-page]').forEach((s) => { const was = s.hidden; s.hidden = s.dataset.page !== name; if (was && !s.hidden) replay(s); });
  document.querySelectorAll('.mast nav a').forEach((a) => (a.hash === `#${name}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  if (name === 'proof' && mode === 'run') showRecord(tape); else if (name === 'proof') { listed = [-1, -1]; $('run-name').textContent = 'This sitting'; }
  if (h === 'computer') $('computer').scrollIntoView(); else window.scrollTo(0, 0);
}
addEventListener('hashchange', page);
const themed = () => { const light = document.documentElement.dataset.theme === 'light'; $('theme').querySelector('use').setAttribute('href', light ? '#i-moon' : '#i-sun'); $('theme').setAttribute('aria-label', light ? 'Switch to the dark page' : 'Switch to the light page'); document.querySelector('meta[name=theme-color]').content = light ? '#f2f4ec' : '#28321f'; };
$('theme').addEventListener('click', () => { const r = document.documentElement; r.dataset.theme = r.dataset.theme === 'light' ? 'dark' : 'light'; try { localStorage.setItem('hop-theme', r.dataset.theme); } catch { /* private mode */ } themed(); });
$('pause').addEventListener('click', () => { if (world.t >= tape.ticks) begin('run'); else hold(!paused); });
$('again').addEventListener('click', () => begin('run'));
document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => begin(b.dataset.mode)));
if (BRAND.ca) { const b = $('ca'); b.hidden = false; b.querySelector('b').textContent = short(BRAND.ca); b.setAttribute('aria-label', `Copy the contract address ${BRAND.ca}`); b.addEventListener('click', async () => { await navigator.clipboard.writeText(BRAND.ca).catch(() => {}); const t = b.querySelector('span'); t.textContent = 'Copied'; setTimeout(() => { t.textContent = 'CA'; }, 1400); }); }
for (const id of ['source', 'source2']) if (BRAND.github) { $(id).hidden = false; $(id).href = BRAND.github; }
if (BRAND.x) { $('x').hidden = false; $('x').href = BRAND.x; }
if (crossed) { const n = $('notice'); n.hidden = false; n.append(`Last crossing: ${CHAIN[lastStamp.from]} to ${CHAIN[lastStamp.to]}, ${usd(lastStamp.got)} USDC arrived. `, link(txLink(lastStamp.from, lastStamp.tx.source), 'Left'), ' · ', link(txLink(lastStamp.to, lastStamp.tx.arrival), 'Arrived')); }

page(); begin('live'); themed(); requestAnimationFrame(frame);
setTimeout(() => { // the frog is built after the page is usable
  try { const f = makeFrog(); frog3d = stage($('stage'), f, small); frog3d.jump(); $('stage-note').hidden = true; }
  catch (e) { console.warn('No 3D here:', e.message); $('stage-note').textContent = 'This browser cannot draw the 3D view. Its computer still works.'; }
}, 30);
window.hop = { get world() { return world; }, trips, verify: (r) => verify(r, brain) };
