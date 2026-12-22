// The frog's body, in centimetres on a 120 x 80 cm screen lying flat. It sits, turns, crouches and hops, and it taps
// with its tongue: out, touch, back in. 60 steps a second.
import { atan2, clamp, cos, ease, hyp, lerp, sin, wrap } from './num.js';

export const CM = 3; // screen pixels in a centimetre
const REACH = 12, HOP = 17, MOUTH = 2.8, BACK = 8;

export class Frog {
  constructor(x = 22, y = 64, heading = -0.6) {
    Object.assign(this, { x, y, heading, z: 0, mode: 'look', wait: 70, aim: null, hit: null, stand: null, pause: 30, ext: 0, crouch: 0, jump: null, speed: 0, hops: 0 });
  }
  mouth() { return { x: this.x + cos(this.heading) * MOUTH, y: this.y + sin(this.heading) * MOUTH }; }
  /** Go for a point (screen pixels) and tap `hit` with the tongue, or only turn to it (`stay`) or hop over when `hit` is null. */
  seek(aim, hit, pause, stay = false) {
    const tx = aim.x / CM, ty = aim.y / CM, m = this.mouth();
    this.aim = { x: tx, y: ty }; this.hit = hit && { x: hit.x / CM, y: hit.y / CM }; this.pause = pause;
    if ((hit && hyp(tx - m.x, ty - m.y) <= REACH) || (!hit && stay)) this.stand = null; // close enough, or just looking
    else { const dx = tx - this.x, dy = ty - this.y, d = hyp(dx, dy) || 1, back = hit ? BACK : 0; this.stand = { x: clamp(tx - (dx / d) * back, -8, 128), y: clamp(ty - (dy / d) * back, -5, 88) }; }
    this.mode = 'turn'; this.wait = 600;
  }
  /** Where the tip of the tongue is over the screen, in pixels. With the tongue in, that is the mouth. */
  tip() {
    const m = this.mouth();
    if (!this.hit || !this.ext) return { x: m.x * CM, y: m.y * CM };
    const k = ease(this.ext); return { x: lerp(m.x, this.hit.x, k) * CM, y: lerp(m.y, this.hit.y, k) * CM };
  }
  /** How far the tongue is out, in centimetres. */
  tongue() { if (!this.hit || !this.ext) return 0; const m = this.mouth(); return hyp(this.hit.x - m.x, this.hit.y - m.y) * ease(this.ext); }
  /** One sixtieth of a second. Returns 'contact' when the tongue lands, 'ready' when it has finished looking. */
  tick() {
    this.wait -= 1;
    if (this.mode === 'turn') {
      if (this.stand && hyp(this.stand.x - this.x, this.stand.y - this.y) < 0.6) this.stand = null;
      const t = this.stand || this.aim;
      if (hyp(t.x - this.x, t.y - this.y) < 1) { this.mode = this.hit ? 'aim' : 'look'; this.wait = this.pause; return null; }
      const turn = wrap(atan2(t.y - this.y, t.x - this.x) - this.heading);
      this.heading = wrap(this.heading + clamp(turn, -0.12, 0.12));
      if ((turn < 0.04 && turn > -0.04) || this.wait < 0) {
        if (this.stand) {
          const dx = this.stand.x - this.x, dy = this.stand.y - this.y, d = hyp(dx, dy), step = d < HOP ? d : d / Math.ceil(d / HOP);
          this.jump = { x0: this.x, y0: this.y, x1: this.x + (dx / d) * step, y1: this.y + (dy / d) * step, k: 0, n: Math.round(12 + step * 0.75), h: 1.4 + step * 0.24 };
          this.mode = 'crouch'; this.wait = 7;
        } else { this.mode = this.hit ? 'aim' : 'look'; this.wait = this.pause; }
      }
      return null;
    }
    if (this.mode === 'crouch') { this.crouch = clamp(this.crouch + 0.15, 0, 1); if (this.wait <= 0) { this.mode = 'air'; this.hops += 1; } return null; }
    if (this.mode === 'air') {
      const j = this.jump; j.k += 1; const k = j.k / j.n;
      this.x = lerp(j.x0, j.x1, k); this.y = lerp(j.y0, j.y1, k); this.z = 4 * j.h * k * (1 - k);
      this.crouch = k < 0.3 ? 1 - k * 6.6 : k > 0.75 ? -1 + (k - 0.75) * 4 : -1; // legs stretch out, then fold for landing
      this.speed = (hyp(j.x1 - j.x0, j.y1 - j.y0) / j.n) * 60;
      if (j.k >= j.n) { this.z = 0; this.speed = 0; this.crouch = 0.7; this.mode = 'land'; this.wait = 6; }
      return null;
    }
    if (this.mode === 'land') { this.crouch *= 0.75; if (this.wait <= 0) { this.crouch = 0; this.mode = 'turn'; this.wait = 600; } return null; }
    if (this.mode === 'aim') { if (this.wait <= 0) { this.mode = 'flick'; this.wait = 5; } return null; }
    if (this.mode === 'flick') { this.ext = 1 - this.wait / 5; if (this.wait <= 0) { this.ext = 1; this.mode = 'reel'; this.wait = 9; return 'contact'; } return null; }
    if (this.mode === 'reel') { this.ext = this.wait / 9; if (this.wait <= 0) { this.ext = 0; this.hit = null; this.mode = 'look'; this.wait = this.pause; } return null; }
    return this.wait <= 0 ? 'ready' : null;
  }
}
