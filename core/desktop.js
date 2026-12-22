// The frog's computer: a 360 x 240 pixel desktop it can tap with its tongue. State in, pixels and zones out, no clock
// and no randomness, so the same taps always give the same screen.
import { glyph, widthOf } from './font.js';
import { LIMIT, fits, usd } from './limits.js';

export const W = 360, H = 240;
export const CHAINS = ['solana', 'base', 'ethereum', 'arbitrum'];
export const CHAIN = { solana: 'Solana', base: 'Base', ethereum: 'Ethereum', arbitrum: 'Arbitrum' };
/** The other side of its trip. It only crosses between these two. */
export const other = (c) => (c === 'solana' ? 'base' : 'solana');
/** The colours on the screen, and how bright each looks to the frog (0..1). */
export const PALETTE = ['#0c1a15', '#f7f6f0', '#d3dbd5', '#98a8a0', '#4b5e56', '#0b4a37', '#0f5642', '#f2c14e', '#b5852a', '#2f9e74', '#cfe9dc', '#e8ebe3', '#9945ff', '#14f195', '#0052ff', '#d6453d', '#213147', '#28a0f0', '#19b9c9', '#6c7bd9'];
export const LIGHT = PALETTE.map((h) => { const n = parseInt(h.slice(1), 16); return Math.round((0.3 * (n >> 16) + 0.55 * ((n >> 8) & 255) + 0.15 * (n & 255)) / 2.55) / 100; });
const [INK, PAPER, PALE, GREY, DARK, SKY, SKY2, EYE, GOLD, GREEN, MINT, SHADE, VIOLET, SOLG, BLUE, RED, NAVY, ARB, TEAL, ETH] = PALETTE.keys();
const ROWS = ['QWERTYUIOP', 'ASDFGHJKL<', 'ZXCVBNM'];
export const APPS = ['browser', 'wallet', 'notes', 'flies', 'bin'];
const TITLES = { browser: 'Browser', wallet: 'Wallet', notes: 'Notes', flies: 'Flies', bin: 'Bin' };
export const PAGES = [['bridge', 'Bridge'], ['news', 'Frog news'], ['rain', 'Weather'], ['ponds', 'Ponds near me']];
/** Routes for practice, when nobody has asked the bridges. Real runs carry the quotes they were given. */
export const SAMPLE = [{ name: 'Relay', gets: 9.98, fee: 0.02, secs: 3 }, { name: 'deBridge', gets: 9.7, fee: 0.3, secs: 4 }, { name: 'LI.FI', gets: 9.96, fee: 0.04, secs: 5 }];

export const fresh = (more = {}) => ({ app: null, page: 'home', picker: null, from: null, to: null, amount: 0, route: -1, box: null, crossed: null, notes: '', flies: 0x3fffffff, test: true, funds: 'solana', balance: 10, routes: SAMPLE, ...more });
/** Everything on the form is what the wallet will sign. */
export const ready = (s) => s.from === s.funds && s.to === other(s.funds) && s.amount > 0 && fits(s.routes[s.route]);

/** How many perfect taps are left until the money has crossed. Training pays a fly when this goes down. */
export function left(s) {
  if (s.crossed) return 0;
  const form = (v) => {
    const pick = (right, open) => (open ? 1 : right ? 0 : 2); // open the list and choose, or just choose when it is open
    let n = 2; // Cross, Approve
    n += pick(v.from === v.funds, v.picker === 'from') + pick(v.to === other(v.funds), v.picker === 'to') + pick(fits(v.routes[v.route]), v.picker === 'route');
    if (!(v.amount > 0)) n += 1; // Max
    return n;
  };
  if (s.box?.kind === 'error') return 1 + left({ ...s, box: null });
  if (s.box?.kind === 'sign') return ready(s) ? 1 : 1 + left({ ...s, box: null });
  if (s.box?.kind === 'sending') return 0;
  const way = s.page === 'bridge' ? 0 : s.page === 'home' ? 1 : 2;
  return form(s) + way + (s.app === 'browser' ? 0 : 1);
}

/* ---------------------------------------------------------------- drawing: pixels, the shapes an eye can pick out, and the zones that do something */
export class Screen {
  constructor() { this.px = new Uint8Array(W * H); this.shapes = []; this.zones = []; }
  rect(x, y, w, h, c) {
    const x0 = Math.max(0, x), x1 = Math.min(W, x + w), y1 = Math.min(H, y + h);
    for (let j = Math.max(0, y); j < y1; j += 1) this.px.fill(c, j * W + x0, j * W + x1);
  }
  frame(x, y, w, h, c) { this.rect(x, y, w, 1, c); this.rect(x, y + h - 1, w, 1, c); this.rect(x, y, 1, h, c); this.rect(x + w - 1, y, 1, h, c); }
  /** Something that stands out from what is behind it. Being a shape says nothing about whether tapping it works. */
  shape(x, y, w, h, label) { this.shapes.push({ x: x + w / 2, y: y + h / 2, w, h, label }); }
  zone(x, y, w, h, act, label) { this.zones.push({ x, y, w, h, act, label }); }
  text(str, x, y, c = INK, scale = 1, seen = true) {
    let at = x;
    for (const ch of str) {
      const g = glyph(ch);
      for (let i = 0; i < g.length; i += 1) for (let j = 0; j < 8; j += 1) if ((g[i] >> j) & 1) this.rect(at + i * scale, y + j * scale, scale, scale, c);
      at += (g.length + 1) * scale;
    }
    if (seen && str.length > 1) this.shape(x, y, widthOf(str, scale), 7 * scale, `the words "${str}"`);
  }
  centre(str, x, y, w, c, scale = 1, seen = false) { this.text(str, x + ((w - widthOf(str, scale)) >> 1), y, c, scale, seen); }
  /** An opaque panel hides the shapes beneath it; its own zone covers the ones that were there. */
  panel(x, y, w, h, c = PAPER) {
    this.shapes = this.shapes.filter((s) => s.x < x || s.x > x + w || s.y < y || s.y > y + h);
    this.rect(x + 2, y + 2, w, h, INK); this.rect(x, y, w, h, c); this.frame(x, y, w, h, INK);
    this.zone(x, y, w, h, null, 'an empty part of the window');
  }
  button(str, x, y, w, h, act, { fill = PAPER, ink = INK, scale = 1, label = `the ${str} button` } = {}) {
    this.rect(x + 1, y + 1, w, h, INK); this.rect(x, y, w, h, fill); this.frame(x, y, w, h, INK);
    this.centre(str, x, y + ((h - 7 * scale) >> 1), w, ink, scale);
    this.shape(x, y, w, h, label); this.zone(x, y, w, h, act, label);
  }
  /** A chain's mark, drawn square at any size from 10 pixels up. */
  mark(c, x, y, n) {
    const u = n / 24, r = (a, b, w, h, k) => this.rect(x + Math.round(a * u), y + Math.round(b * u), Math.max(1, Math.round(w * u)), Math.max(1, Math.round(h * u)), k);
    if (c === 'solana') { r(0, 0, 24, 24, INK); for (const [b, k, d] of [[4, SOLG, 1], [10, TEAL, -1], [16, VIOLET, 1]]) for (let i = 0; i < 4; i += 1) r(4 + (d > 0 ? 3 - i : i) * 0.75, b + i, 16, 1, k); }
    if (c === 'base') { r(1, 1, 22, 22, BLUE); r(0, 3, 24, 18, BLUE); r(3, 0, 18, 24, BLUE); }
    if (c === 'ethereum') { r(0, 0, 24, 24, PAPER); for (let i = 0; i < 9; i += 1) { r(12 - i, 2 + i, i * 2 + 1, 1.2, i < 5 ? ETH : DARK); r(12 - (8 - i), 13 + i, (8 - i) * 2 + 1, 1.2, i < 2 ? DARK : ETH); } }
    if (c === 'arbitrum') { r(2, 0, 20, 24, NAVY); r(0, 4, 24, 16, NAVY); r(7, 5, 3, 14, ARB); r(14, 5, 3, 14, PAPER); r(9, 5, 6, 3, ARB); }
  }
}

function icon(s, app, x, y) {
  const r = (a, b, w, h, c) => s.rect(x + a, y + b, w, h, c);
  if (app === 'browser') { r(1, 2, 26, 20, PAPER); r(1, 2, 26, 5, EYE); r(3, 4, 2, 1, INK); r(6, 4, 2, 1, INK); r(5, 11, 18, 2, GREY); r(5, 15, 12, 2, GREY); s.frame(x + 1, y + 2, 26, 20, INK); }
  if (app === 'wallet') { r(1, 4, 26, 18, GREEN); r(17, 10, 10, 7, PAPER); r(20, 12, 3, 3, INK); r(3, 7, 22, 1, INK); s.frame(x + 1, y + 4, 26, 18, INK); }
  if (app === 'notes') { r(4, 1, 20, 22, SHADE); for (let i = 0; i < 4; i += 1) r(7, 6 + i * 4, i === 3 ? 8 : 14, 1, DARK); s.frame(x + 4, y + 1, 20, 22, INK); }
  if (app === 'flies') { r(3, 12, 22, 9, SHADE); s.frame(x + 3, y + 12, 22, 9, INK); for (const [a, b] of [[6, 5], [13, 2], [19, 7]]) { r(a, b + 1, 3, 2, INK); r(a - 1, b, 2, 1, PALE); r(a + 2, b, 2, 1, PALE); } }
  if (app === 'bin') { r(6, 6, 16, 16, PALE); r(4, 4, 20, 2, INK); r(11, 2, 6, 2, INK); for (const a of [10, 14, 18]) r(a, 9, 1, 10, DARK); s.frame(x + 6, y + 6, 16, 16, INK); }
}

/** The wallpaper: rain on the pond, in two greens. */
const WALL = new Uint8Array(W * H);
for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) WALL[y * W + x] = ((x * 7 + y * 13) % 16) * H < y * 14 && ((x + y) & 1) === 0 ? SKY2 : SKY;

/** Draw a state. Returns the screen with its pixels, shapes and zones. */
export function draw(s, scr = new Screen()) {
  scr.shapes = []; scr.zones = [];
  scr.px.set(WALL);
  scr.zone(0, 0, W, H, null, 'the wallpaper');
  scr.rect(0, 0, W, 12, PAPER); scr.rect(0, 12, W, 1, INK);
  const note = s.crossed ? `Crossed to ${CHAIN[s.funds]}` : s.test ? 'practice' : `USDC on ${CHAIN[s.funds]}`;
  scr.text('Pond', 6, 3, INK, 1); scr.text(note, W - 6 - widthOf(note), 3, DARK);
  APPS.forEach((app, i) => {
    const y = 18 + i * 44;
    icon(scr, app, 12, y);
    scr.centre(TITLES[app], 2, y + 26, 48, PAPER, 1);
    scr.shape(12, y, 28, 24, `the ${TITLES[app]} icon`); scr.zone(4, y - 2, 44, 38, ['open', app], `the ${TITLES[app]} icon`);
  });
  if (s.app) {
    scr.panel(54, 18, 300, 218);
    scr.rect(55, 19, 298, 14, PALE); scr.rect(55, 33, 298, 1, INK);
    scr.text(TITLES[s.app], 60, 22, INK);
    scr.button('x', 334, 19, 19, 14, ['close'], { label: 'the close button' });
    ({ browser, wallet, notes, flies, bin })[s.app](scr, s);
  }
  if (s.picker === 'from' || s.picker === 'to') chains(scr, s);
  if (s.picker === 'route') routes(scr, s);
  if (s.box) {
    const stop = s.box.kind === 'error';
    scr.panel(84, 64, 240, 120);
    scr.rect(85, 65, 238, 14, stop ? EYE : MINT); scr.rect(85, 79, 238, 1, INK);
    scr.text(stop ? 'Stopped' : 'Wallet', 91, 68, INK);
    if (s.box.kind === 'sign') {
      const r = s.routes[s.route];
      scr.text(s.test ? 'Practice. No real USDC.' : 'This uses real USDC.', 94, 86, DARK);
      scr.text(`Send ${usd(s.amount)} USDC`, 94, 100, INK, 2);
      scr.mark(s.from, 94, 120, 12); scr.text('>', 111, 122, DARK); scr.mark(s.to, 120, 120, 12); scr.text(`${CHAIN[s.from]} to ${CHAIN[s.to]}`, 138, 122, INK);
      scr.text(`${r.name}, fee ${usd(r.fee)}`, 94, 136, DARK);
      scr.button('Reject', 94, 150, 100, 26, ['reject']);
      scr.button('Approve', 218, 150, 100, 26, ['approve'], { fill: GREEN, ink: PAPER });
    } else if (s.box.kind === 'sending') { scr.text('Signed.', 94, 92, INK, 2); scr.text(`Waiting for it to arrive on ${CHAIN[s.to]}`, 94, 116, DARK); scr.mark(s.from, 94, 134, 16); scr.mark(s.to, 300, 134, 16); for (let i = 0; i < 9; i += 1) scr.rect(118 + i * 20, 141, 8, 2, GREY); }
    else { s.box.lines.forEach((l, i) => scr.text(l, 94, 90 + i * 12, INK)); scr.button('OK', 164, 146, 80, 26, ['ok']); }
  }
  return scr;
}

function keyboard(scr) {
  ROWS.forEach((row, j) => [...row].forEach((ch, i) => {
    const x = 60 + i * 29, y = 144 + j * 30, back = ch === '<', label = back ? 'the backspace key' : `the ${ch} key`;
    scr.rect(x + 1, y + 1, 27, 28, INK); scr.rect(x, y, 27, 28, back ? PALE : PAPER); scr.frame(x, y, 27, 28, INK);
    if (back) { scr.rect(x + 8, y + 13, 12, 3, INK); for (let k = 0; k < 5; k += 1) scr.rect(x + 8 + k, y + 14 - k, 1, 1 + 2 * k, INK); } else scr.centre(ch, x, y + 7, 27, INK, 2);
    scr.shape(x, y, 27, 28, label); scr.zone(x, y, 28, 29, back ? ['back'] : ['key', ch], label);
  }));
  scr.button('Clear', 264, 204, 85, 28, ['clear'], { fill: PALE, scale: 2, label: 'the Clear key' });
}
const STORIES = {
  news: ['Frog news', ['Rain expected all week', 'Pond reopens after cleaning', 'Lily pad prices hold']],
  rain: ['Weather', ['Rain', 'Then more rain', 'Lovely']],
  ponds: ['Ponds near me', ['Village pond, 300 m, busy', 'Garden pond, 40 m, fish', 'Puddle, 2 m, new']],
};
function tile(scr, i, x, y) {
  const r = (a, b, w, h, c) => scr.rect(x + a, y + b, w, h, c), f = (a, b, w, h) => scr.frame(x + a, y + b, w, h, INK);
  if (i === 0) { r(44, 34, 50, 4, INK); for (let k = 0; k < 7; k += 1) { const h = [3, 7, 10, 11, 10, 7, 3][k]; r(48 + k * 6, 34 - h, 5, 2, PAPER); r(48 + k * 6, 36 - h, 1, h, INK); } r(40, 38, 58, 3, GREEN); }
  if (i === 1) { r(50, 14, 38, 26, SHADE); f(50, 14, 38, 26); r(54, 18, 30, 3, INK); for (let k = 0; k < 4; k += 1) r(54, 24 + k * 4, 13 + (k % 2) * 4, 1, DARK); r(74, 24, 10, 12, GREY); }
  if (i === 2) { r(56, 18, 28, 12, PALE); r(62, 12, 14, 8, PALE); for (let k = 0; k < 5; k += 1) r(57 + k * 6, 33 + (k % 2) * 3, 1, 5, BLUE); }
  if (i === 3) { r(48, 22, 42, 14, SKY); r(52, 19, 34, 3, SKY); f(48, 19, 42, 17); r(60, 25, 8, 4, GREEN); r(74, 28, 6, 3, GREEN); }
}
function browser(scr, s) {
  scr.rect(55, 34, 298, 15, SHADE); scr.rect(55, 49, 298, 1, INK);
  scr.text(`pond://${s.page}`, 96, 38, DARK);
  if (s.page !== 'home') scr.button('Home', 57, 35, 34, 13, ['home'], { label: 'the Home button' });
  else PAGES.forEach(([page, title], i) => {
    const x = 62 + (i % 2) * 146, y = 58 + (i >> 1) * 88;
    scr.rect(x + 1, y + 1, 138, 80, INK); scr.rect(x, y, 138, 80, i ? PAPER : EYE); scr.frame(x, y, 138, 80, INK);
    tile(scr, i, x, y); scr.centre(title, x, y + 56, 138, INK, 1);
    scr.shape(x, y, 138, 80, `the ${title} tile`); scr.zone(x, y, 138, 80, ['go', page], `the ${title} tile`);
  });
  const story = STORIES[s.page];
  if (story) { scr.text(story[0], 66, 60, INK, 2); story[1].forEach((l, i) => { scr.rect(66, 86 + i * 30, 276, 1, PALE); scr.text(l, 66, 96 + i * 30, DARK); }); }
  if (s.page !== 'bridge') return;
  if (s.crossed) {
    const c = s.crossed;
    scr.mark(c.from, 66, 60, 28); scr.text('>', 100, 70, DARK, 2); scr.mark(c.to, 116, 60, 28);
    scr.text('Crossed.', 156, 60, INK, 2); scr.text(`${c.route}, ${s.test ? 'practice' : 'verified on both chains'}`, 156, 80, DARK);
    scr.rect(66, 100, 276, 1, PALE);
    scr.text(`${usd(c.sent)} USDC left ${CHAIN[c.from]}`, 66, 110, DARK); scr.text(`${usd(c.got)} USDC arrived on ${CHAIN[c.to]}`, 66, 124, INK);
    scr.rect(250, 140, 88, 34, PAPER); scr.frame(250, 140, 88, 34, GOLD); scr.frame(252, 142, 84, 30, GOLD); scr.centre('STAMPED', 250, 148, 88, GOLD, 1); scr.centre(CHAIN[c.to].toUpperCase(), 250, 160, 88, GOLD, 1);
    scr.shape(250, 140, 88, 34, 'the stamp');
    scr.button('Close', 66, 150, 100, 26, ['close'], { label: 'the Close button' });
    return;
  }
  const side = (who, c, x) => {
    scr.text(who === 'from' ? 'From' : 'To', x, 54, DARK);
    scr.rect(x + 1, y0 + 1, 128, 30, INK); scr.rect(x, y0, 128, 30, PAPER); scr.frame(x, y0, 128, 30, INK);
    if (c) { scr.mark(c, x + 6, y0 + 5, 20); scr.text(CHAIN[c], x + 32, y0 + 11, INK, 1, false); } else scr.text('Choose', x + 10, y0 + 11, GREY, 1, false);
    scr.text('v', x + 116, y0 + 11, DARK, 1, false);
    const label = `the ${who === 'from' ? 'From' : 'To'} button`; scr.shape(x, y0, 128, 30, label); scr.zone(x, y0, 128, 30, [who], label);
  };
  const y0 = 64; side('from', s.from, 62); scr.text('>', 198, 72, DARK, 2); side('to', s.to, 214);
  scr.text('USDC', 62, 102, DARK);
  scr.rect(62, 112, 196, 24, PAPER); scr.frame(62, 112, 196, 24, INK); if (s.amount > 0) scr.text(usd(s.amount), 68, 117, INK, 2, false); else scr.text('0.00', 68, 117, PALE, 2, false);
  scr.shape(62, 112, 196, 24, 'the amount');
  scr.button('Max', 266, 112, 76, 24, ['max'], { fill: PALE });
  scr.mark(s.funds, 62, 142, 10); scr.text(`It has ${usd(s.balance)} USDC on ${CHAIN[s.funds]}`, 77, 143, DARK);
  scr.text('Route', 62, 160, DARK);
  const r = s.routes[s.route];
  scr.rect(63, 171, 180, 30, INK); scr.rect(62, 170, 180, 30, PAPER); scr.frame(62, 170, 180, 30, INK);
  if (r) { scr.text(r.name, 70, 181, INK, 1, false); scr.text(`fee ${usd(r.fee)}`, 150, 181, fits(r) ? DARK : RED, 1, false); } else scr.text('Compare routes', 70, 181, GREY, 1, false);
  scr.shape(62, 170, 180, 30, 'the Route button'); scr.zone(62, 170, 180, 30, ['routes'], 'the Route button');
  scr.button('CROSS', 252, 164, 90, 36, ['cross'], { fill: EYE, scale: 2, label: 'the Cross button' });
  scr.rect(62, 210, 280, 1, PALE); scr.text(`Its limit: a fee up to ${usd(LIMIT.fee)} a crossing`, 62, 218, GREY, 1, false);
}
function chains(scr, s) {
  const to = s.picker === 'to';
  scr.panel(62, 50, 284, 150);
  scr.rect(63, 51, 282, 16, to ? EYE : MINT); scr.rect(63, 67, 282, 1, INK);
  scr.text(to ? 'To where?' : 'From where?', 70, 55, INK);
  CHAINS.forEach((c, i) => {
    const x = 72 + i * 68, y = 76, same = to && c === s.from;
    scr.rect(x, y, 60, 60, same ? SHADE : PAPER); scr.frame(x, y, 60, 60, INK); scr.mark(c, x + 14, y + 7, 32); scr.centre(CHAIN[c], x, y + 46, 60, same ? GREY : INK, 1);
    if (same) for (let k = 0; k < 60; k += 3) scr.rect(x + k, y + 30, 2, 1, GREY);
    if (c === s.funds) { scr.rect(x, y + 64, 60, 12, GREEN); scr.centre(usd(s.balance), x, y + 66, 60, PAPER, 1); }
    scr.shape(x, y, 60, 60, `the ${CHAIN[c]} card`); scr.zone(x - 2, y - 2, 64, 80, ['chain', c], `the ${CHAIN[c]} card`);
  });
  scr.button('Cancel', 272, 172, 66, 20, ['unpick']);
}
function routes(scr, s) {
  scr.panel(62, 50, 284, 150);
  scr.rect(63, 51, 282, 16, PALE); scr.rect(63, 67, 282, 1, INK);
  scr.text(s.amount > 0 ? `Routes for ${usd(s.amount)} USDC` : 'Routes', 70, 55, INK);
  if (!s.routes.length) scr.text('No routes right now.', 72, 90, DARK);
  s.routes.slice(0, 3).forEach((r, i) => {
    const x = 70 + i * 92, y = 74, ok = fits(r);
    scr.rect(x, y, 84, 92, PAPER); scr.frame(x, y, 84, 92, INK);
    scr.centre(r.name, x, y + 5, 84, INK, 1); scr.centre(`gets ${usd(r.gets)}`, x, y + 17, 84, DARK, 1); scr.centre(`fee ${usd(r.fee)}`, x, y + 27, 84, DARK, 1);
    scr.rect(x + 1, y + 38, 82, 22, ok ? GREEN : RED); scr.centre(ok ? 'OK' : 'OVER', x, y + 42, 84, PAPER, 2);
    scr.centre(`about ${r.secs} s`, x, y + 66, 84, GREY, 1);
    scr.shape(x, y, 84, 92, `the ${r.name} route`); scr.zone(x, y, 84, 92, ['route', i], `the ${r.name} route`);
  });
  scr.button('Cancel', 272, 174, 66, 20, ['unpick']);
}
function wallet(scr, s) {
  scr.text('Wallet', 66, 46, INK, 2);
  scr.text('Signs one thing: its USDC crossing', 66, 70, DARK); scr.text('between Solana and Base, inside its limit.', 66, 82, DARK);
  scr.rect(66, 100, 276, 1, PALE); scr.mark(s.funds, 66, 110, 12); scr.text(`${usd(s.balance)} USDC on ${CHAIN[s.funds]}`, 84, 112, INK);
  scr.text(s.test ? 'Practice. Nothing real is signed.' : 'Real USDC.', 66, 130, DARK);
}
function notes(scr, s) {
  for (let i = 0; i < 4; i += 1) { scr.rect(62, 60 + i * 22, 284, 1, PALE); scr.text(s.notes.slice(i * 22, i * 22 + 22), 64, 43 + i * 22, INK, 2, false); }
  scr.shape(62, 40, 284, 88, 'the page in Notes'); keyboard(scr);
}
export const fly = (i) => [78 + (i % 6) * 50 + ((i * 37) % 19) - 9, 58 + Math.floor(i / 6) * 36 + ((i * 53) % 15) - 7];
function flies(scr, s) {
  for (let i = 0; i < 30; i += 1) if ((s.flies >> i) & 1) {
    const [x, y] = fly(i);
    scr.rect(x - 2, y - 1, 5, 3, INK); scr.rect(x - 5, y - 3, 3, 2, PALE); scr.rect(x + 3, y - 3, 3, 2, PALE); scr.rect(x - 4, y - 4, 2, 1, GREY); scr.rect(x + 3, y - 4, 2, 1, GREY);
    scr.shape(x - 7, y - 6, 14, 12, 'a fly'); scr.zone(x - 9, y - 8, 18, 16, ['eat', i], 'a fly');
  }
  if (!s.flies) scr.text('No flies left', 66, 48, DARK);
}
function bin(scr) { scr.text('Empty', 66, 46, INK, 2); scr.text('Nothing in here. It checked.', 66, 70, DARK); }

/** One tap at a point. Returns the next state, what was under the tongue and what happened (did: null means nothing). */
export function peck(s, scr, x, y) {
  let z = null;
  for (let i = scr.zones.length - 1; i >= 0 && !z; i -= 1) { const q = scr.zones[i]; if (x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h) z = q; }
  const on = z ? z.label : 'past the edge of the screen', no = { s, on, did: null };
  if (!z?.act) return no;
  const [act, v] = z.act, go = (more, did) => ({ s: { ...s, ...more }, on, did });
  const say = (...lines) => ({ box: { kind: 'error', lines } });
  if (s.box && !['approve', 'reject', 'ok'].includes(act)) return no; // a dialog holds everything else
  if (s.picker && !['chain', 'route', 'unpick'].includes(act)) return no;
  switch (act) {
    case 'open': return s.app === v ? no : go({ app: v, ...(v === 'flies' && !s.flies ? { flies: 0x3fffffff } : {}) }, `Opened ${TITLES[v]}`);
    case 'close': return go({ app: null }, `Closed ${TITLES[s.app]}`);
    case 'home': return go({ page: 'home' }, 'Went back to the start page');
    case 'go': return go({ page: v }, `Opened ${PAGES.find((p) => p[0] === v)[1]}`);
    case 'from': return go({ picker: 'from' }, 'Opened the From list');
    case 'to': return go({ picker: 'to' }, 'Opened the To list');
    case 'routes': return s.routes.length ? go({ picker: 'route' }, 'Opened the routes') : go(say('No routes right now.'), 'No routes to compare');
    case 'chain':
      if (s.picker === 'from') return go({ picker: null, from: v, ...(v !== s.from ? { amount: 0 } : {}), ...(s.to === v ? { to: null } : {}) }, `Chose to cross from ${CHAIN[v]}`);
      return v === s.from ? no : go({ picker: null, to: v }, `Chose to cross to ${CHAIN[v]}`);
    case 'route': return go({ picker: null, route: v }, `Chose the ${s.routes[v].name} route, fee ${usd(s.routes[v].fee)}`);
    case 'unpick': return go({ picker: null }, 'Closed the list');
    case 'max': {
      if (!s.from) return no;
      const amount = s.from === s.funds ? Math.min(s.balance, LIMIT.most) : 0;
      return amount === s.amount ? no : go({ amount }, amount ? `Set the amount to ${usd(amount)} USDC` : `Pressed Max: no USDC on ${CHAIN[s.from]}`);
    }
    case 'cross':
      if (!s.from) return go(say('Choose where to cross from.'), 'Cross refused: no From');
      if (!s.to) return go(say('Choose where to cross to.'), 'Cross refused: no To');
      if (!(s.amount > 0)) return go(say(`No amount yet.`), 'Cross refused: no amount');
      if (s.route < 0) return go(say('Choose a route first.'), 'Cross refused: no route');
      return go({ box: { kind: 'sign' } }, 'Pressed Cross. The wallet opened');
    case 'reject': return go({ box: null }, 'Rejected the crossing');
    case 'approve': // the wallet's own rule, not the page's: its USDC, Solana and Base only, inside its limit
      if (s.from !== s.funds) return go(say('The wallet will not sign that.', `Its USDC is on ${CHAIN[s.funds]}.`), `Wallet refused: the USDC is not on ${CHAIN[s.from]}`);
      if (s.to !== other(s.funds)) return go(say('The wallet will not sign that.', 'It only crosses between Solana and Base.'), `Wallet refused to go to ${CHAIN[s.to]}`);
      if (!fits(s.routes[s.route])) return go(say('The wallet will not sign that.', `That fee is over its ${usd(LIMIT.fee)} limit.`), `Wallet refused ${s.routes[s.route].name}: over the limit`);
      return { ...go({ box: { kind: 'sending' } }, 'Approved the crossing'), sign: true };
    case 'ok': return go({ box: null }, 'Closed the message');
    case 'eat': return go({ flies: s.flies & ~(1 << v) }, 'Ate a fly');
    case 'key': return go({ notes: (s.notes.length >= 88 ? '' : s.notes) + v }, `Typed ${v}`);
    case 'back': return s.notes ? go({ notes: s.notes.slice(0, -1) }, 'Rubbed out a letter') : no;
    case 'clear': return s.notes ? go({ notes: '' }, 'Cleared the note') : no;
    default: return no;
  }
}
/** What the chains say back after a signature: it arrived, or it did not. */
export const answered = (s, r) => (r.ok
  ? { ...s, box: null, app: 'browser', page: 'bridge', picker: null, crossed: { from: s.from, to: s.to, sent: s.amount, got: r.got ?? s.routes[s.route].gets, route: s.routes[s.route].name }, funds: s.to, balance: r.got ?? s.routes[s.route].gets, amount: 0 }
  : { ...s, box: { kind: 'error', lines: ['The crossing did not go through.', String(r.why || 'A chain refused it.').slice(0, 38)] } });
