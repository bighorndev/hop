// One sitting at the computer, without the hopping: look, choose, tap, and note whether a fly came.
import { changed, glance, look, odds } from '../core/brain.js';
import { H, W, answered, draw, fresh, left, other, peck } from '../core/desktop.js';
import { fits } from '../core/limits.js';
import { hyp } from '../core/num.js';

export const CAP = 200; // a test stops here and counts as not finished
const NAMES = ['Relay', 'deBridge', 'LI.FI', 'Mayan', 'Across', 'Wormhole'];
const cents = (v) => Math.round(v * 100) / 100;
/** One leg of the trip, as the routes might come back: where the money is, how much, and one to three quotes. */
export function leg(rng) {
  const funds = rng.next() < 0.5 ? 'solana' : 'base', balance = cents(rng.range(2, 20)), n = 1 + Math.floor(rng.next() * 3), names = [...NAMES];
  for (let i = names.length - 1; i > 0; i -= 1) { const j = Math.floor(rng.next() * (i + 1)); [names[i], names[j]] = [names[j], names[i]]; }
  const routes = names.slice(0, n).map((name) => { const fee = cents(rng.next() < 0.5 ? rng.range(0.01, 0.24) : rng.range(0.27, 0.9)); return { name, fee, gets: cents(Math.min(balance, 20) - fee), secs: 2 + Math.floor(rng.next() * 60) }; });
  if (!routes.some(fits)) { const r = routes[Math.floor(rng.next() * n)]; r.fee = cents(rng.range(0.01, 0.2)); r.gets = cents(Math.min(balance, 20) - r.fee); }
  return { funds, balance, routes, to: other(funds) };
}
export class Sitting {
  constructor(desk, rng) { this.rng = rng; this.desk = fresh(desk); this.scr = draw(this.desk); this.old = this.scr.px.slice(); this.at = { x: W / 2, y: H / 2 }; this.missed = []; this.tip = { x: 90, y: 180 }; this.taps = 0; if (desk.page) this.at = changed(draw(prior(this.desk, rng)).px, this.scr.px) || this.at; }
  /** On to the next screen, with the eye on what changed. */
  go(desk, x, y) { this.tip = { x, y }; this.desk = desk; this.old.set(this.scr.px); draw(desk, this.scr); const c = changed(this.old, this.scr.px); if (c) { this.at = c; this.missed = []; } }
  peck(mind, heat) {
    const { rng, scr, tip } = this, shapes = scr.shapes;
    const stale = shapes.map((s) => Math.min(3, this.missed.filter((q) => Math.abs(q.x - s.x) <= s.w / 2 + 2 && Math.abs(q.y - s.y) <= s.h / 2 + 2).length) / 3), far = shapes.map((s) => hyp(s.x - tip.x, s.y - tip.y) / W);
    const p = odds(mind.judge(scr.px, this.at, shapes, stale, far).worth, heat);
    let r = rng.next(), k = 0; while (k < p.length - 1 && r >= p[k]) { r -= p[k]; k += 1; }
    const s = shapes[k], e = { view: look(scr.px, this.at), patch: glance(scr.px, s), stale: stale[k], far: far[k], label: s.label }, spread = rng.next() < 0.04 ? 13 : 2.4;
    const x = s.x + rng.range(-0.12, 0.12) * s.w + rng.bell() * spread, y = s.y + rng.range(-0.12, 0.12) * s.h + rng.bell() * spread;
    const before = left(this.desk), out = peck(this.desk, scr, x, y);
    this.taps += 1; this.tip = { x, y };
    if (out.did) this.go(out.sign ? answered(out.s, { ok: true }) : out.s, x, y); else this.missed.push({ x, y });
    e.r = before > left(this.desk) ? 1 : 0; // a fly or no fly, never a punishment
    return e;
  }
}
/** The screen as it was one tap before a state, so the eye starts where something just changed. */
const prior = (d) => (d.box ? { ...d, box: null } : d.picker ? { ...d, picker: null } : d.app === 'browser' && d.page === 'bridge' ? (d.route >= 0 ? { ...d, route: -1, picker: 'route' } : d.to ? { ...d, to: null, picker: 'to' } : d.from ? { ...d, from: null, picker: 'from' } : { ...d, page: 'home' }) : { ...d, app: null });
