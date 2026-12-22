// Screenshots of the local site for review: node scripts/shots.mjs [out dir] [path...]
// env: W, H (viewport), FULL=1 (whole page), WAIT (ms), SCROLL (px), DPR
import { open, SITE } from './browser.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const out = process.argv[2] || 'shots', paths = process.argv.slice(3).length ? process.argv.slice(3) : ['/'];
mkdirSync(out, { recursive: true });
const b = await open(['--enable-unsafe-swiftshader', '--use-angle=swiftshader']), W = Number(process.env.W || 1440), H = Number(process.env.H || 900), FULL = !!process.env.FULL, DPR = Number(process.env.DPR || 1);
await b.size(W, H, DPR);
for (const p of paths) {
  await b.go(p);
  await new Promise((r) => setTimeout(r, Number(process.env.WAIT || 2500)));
  const name = (p.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '') || 'home') + (process.env.TAG ? '-' + process.env.TAG : '');
  if (FULL) {
    const h = await b.ev('document.documentElement.scrollHeight');
    // reveal everything that waits for scroll
    await b.ev("document.querySelectorAll('.rv').forEach(e=>e.classList.add('is-in'))");
    await b.size(W, Math.min(h, 9000), DPR); await new Promise((r) => setTimeout(r, 1200));
  } else if (process.env.SCROLL) { await b.ev(`scrollTo(0, ${Number(process.env.SCROLL)})`); await new Promise((r) => setTimeout(r, 1200)); }
  const s = await b.send('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
  writeFileSync(join(out, `${name}-${W}.jpg`), Buffer.from(s.data, 'base64'));
  if (FULL) await b.size(W, H, DPR);
}
if (b.errors.length) console.log('errors:', b.errors.slice(0, 8));
await b.close();
