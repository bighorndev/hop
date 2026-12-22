// Builds the site into dist/: plain files, no server. Every recorded attempt must replay before it is published.
//   node scripts/build.mjs [--offline]
//   VC_LOGIN=<vercel config folder> VC_SCOPE=<team> [VC_PROJECT=hop-frog] SITE=https://... node scripts/build.mjs --send
// It reads the frog's balances from both chains and asks the bridges for fresh quotes for its next leg. With
// --offline it keeps the last ones in data/state.json.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';
import { Brain } from '../core/brain.js';
import { glyph, widthOf } from '../core/font.js';
import { LIMIT } from '../core/limits.js';
import { verify } from '../core/world.js';
import { plain, quote } from '../core/quotes.mjs';
import { holdings, usdcAccount } from '../cross/chains.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), OUT = join(ROOT, 'dist'), DATA = join(ROOT, 'data'), die = (m) => { console.error(m); process.exit(1); };
const read = (f) => JSON.parse(readFileSync(join(DATA, f))), brain = read('brain.json'), mind = Brain.load(brain), wallets = existsSync(join(DATA, 'wallet.json')) ? read('wallet.json') : {};
const TRIPS = join(DATA, 'trips'), trips = existsSync(join(TRIPS, 'list.json')) ? JSON.parse(readFileSync(join(TRIPS, 'list.json'))) : [];
for (const t of trips) { const r = verify(JSON.parse(readFileSync(join(TRIPS, t.file))), mind); if (!r.ok) die(`Attempt ${t.attempt} does not replay: ${r.why}`); } // never publish a recording that does not check out

/* ---------------------------------------------------------------- where the money is now, and what the next leg costs */
let state = existsSync(join(DATA, 'state.json')) ? read('state.json') : null;
if (!process.argv.includes('--offline')) {
  const h = wallets.solana ? await holdings(wallets).catch(() => null) : null, funded = h && (h.solana.usdc >= 1 || h.base.usdc >= 1);
  const funds = funded ? (h.base.usdc > h.solana.usdc ? 'base' : 'solana') : 'solana', balance = funded ? Math.floor(h[funds].usdc * 100) / 100 : 10;
  const who = wallets.solana ? wallets : { solana: '3oQWStqAGhRVpw1uwJCscshMCLVQMioBsRj7yiGAztzw', base: '0x0516548bD37A16f9B0212e4Fac4053A6F3a6D74B' };
  const q = await quote(funds, Math.min(balance, LIMIT.most), who).catch((e) => { console.warn(`No quotes: ${e.message}`); return null; });
  if (q?.routes.length) state = { funds, balance, sample: !funded, routes: plain(q.routes), quotedAt: q.at, wallets };
  if (q?.missing.length) console.warn(`Not quoted: ${q.missing.join('; ')}`);
}
if (!state) die('No quotes and no data/state.json to fall back on.');
state.wallets = wallets.solana ? { ...wallets, usdc: usdcAccount(wallets.solana) } : {}; writeFileSync(join(DATA, 'state.json'), JSON.stringify(state, null, 1));

rmSync(OUT, { recursive: true, force: true }); mkdirSync(join(OUT, 'data'), { recursive: true });
for (const d of ['fonts', 'img']) cpSync(join(ROOT, 'web', d), join(OUT, d), { recursive: true });
for (const f of ['site.css', 'theme.js']) cpSync(join(ROOT, 'web', f), join(OUT, f));
for (const f of ['brain.json', 'training.json', 'state.json']) cpSync(join(DATA, f), join(OUT, 'data', f));
writeFileSync(join(OUT, 'data', 'trips.json'), JSON.stringify(trips));
if (existsSync(TRIPS)) cpSync(TRIPS, join(OUT, 'data', 'trips'), { recursive: true });
buildSync({ entryPoints: [join(ROOT, 'web', 'src', 'app.js')], bundle: true, minify: true, format: 'esm', target: 'es2022', outfile: join(OUT, 'app.js'), legalComments: 'none' });
const SITE = process.env.SITE || '', card = existsSync(join(ROOT, 'brand', 'card.jpg'));
if (card) cpSync(join(ROOT, 'brand', 'card.jpg'), join(OUT, 'img', 'card.jpg'));
const og = SITE ? `<meta property="og:title" content="HOP: a frog with a browser and somewhere to be">\n<meta property="og:description" content="Crossing chains live. Every tap recorded. Every arrival verified.">\n<meta property="og:url" content="${SITE}/">${card ? `\n<meta property="og:image" content="${SITE}/img/card.jpg">\n<meta name="twitter:card" content="summary_large_image">` : ''}\n<link rel="canonical" href="${SITE}/">` : '';
/** A word in the frog's own screen letters, one square a pixel. */
const pixels = (word) => { let d = '', x = 0; for (const ch of word) { const g = glyph(ch); g.forEach((c, i) => { for (let j = 0; j < 7; j += 1) if ((c >> j) & 1) d += `M${x + i} ${j}h1v1h-1z`; }); x += g.length + 1; } return `<svg viewBox="0 0 ${widthOf(word)} 7" aria-hidden="true" shape-rendering="crispEdges"><path d="${d}"/></svg>`; };
writeFileSync(join(OUT, 'index.html'), readFileSync(join(ROOT, 'web', 'index.html'), 'utf8').replace('<!--og-->', () => og).replace('<!--wordmark-->', () => pixels('HOP')));
const cache = (v) => [{ key: 'Cache-Control', value: v }];
const RPC = 'https://solana-rpc.publicnode.com https://api.mainnet-beta.solana.com https://base-rpc.publicnode.com https://mainnet.base.org';
writeFileSync(join(OUT, 'vercel.json'), JSON.stringify({ framework: null, buildCommand: null, installCommand: null, outputDirectory: '.', headers: [
  { source: '/(.*)', headers: [{ key: 'Content-Security-Policy', value: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' ${RPC}; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'` }, { key: 'X-Content-Type-Options', value: 'nosniff' }, { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' }] },
  { source: '/(fonts|img)/(.*)', headers: cache('public, max-age=86400') }, { source: '/(data/.*|app.js|site.css)', headers: cache('public, max-age=60, must-revalidate') },
] }, null, 2));
console.log(`dist/ is ready: ${trips.length} attempt(s), next leg ${state.funds} with ${state.routes.length} route(s)${state.sample ? ' (sample amount, wallet not funded)' : ''}`);
if (process.argv.includes('--send')) {
  const { VC_LOGIN, VC_SCOPE } = process.env, NAME = process.env.VC_PROJECT || 'hop-frog'; if (!VC_LOGIN || !VC_SCOPE) die('Set VC_LOGIN and VC_SCOPE: this script does not guess the account.');
  const dir = join(tmpdir(), 'hop-deploy', NAME); mkdirSync(dir, { recursive: true });
  for (const f of ['index.html', 'app.js', 'site.css', 'theme.js', 'vercel.json']) rmSync(join(dir, f), { force: true }); for (const d of ['data', 'img', 'fonts']) rmSync(join(dir, d), { recursive: true, force: true });
  cpSync(OUT, dir, { recursive: true });
  const vc = (args) => spawnSync('npx', ['vercel', ...args, '-Q', `"${VC_LOGIN}"`, '--scope', VC_SCOPE], { cwd: dir, timeout: 240_000, shell: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, CI: '1', MSYS_NO_PATHCONV: '1' } });
  const link = join(dir, '.vercel', 'project.json');
  if (!existsSync(link) && vc(['link', '--yes', '--project', NAME]).status !== 0) die('Vercel could not link the project.');
  if (JSON.parse(readFileSync(link, 'utf8')).projectName !== NAME) die(`The copy is linked to another project, not ${NAME}.`);
  rmSync(join(dir, '.env.local'), { force: true });
  const r = vc(['deploy', '--prod', '--yes']); console.log(r.stdout.trim()); if (r.status !== 0) die('The publish failed.');
}
