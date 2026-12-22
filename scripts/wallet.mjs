// Makes the frog's own wallet: a Solana key and a Base key, kept in keys/ and never published.
//   node scripts/wallet.mjs           writes keys/solana.json, keys/base.key and data/wallet.json (the two addresses)
// It refuses to replace keys that already exist.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Keypair } from '@solana/web3.js';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), KEYS = join(ROOT, 'keys');
if (existsSync(join(KEYS, 'solana.json')) || existsSync(join(KEYS, 'base.key'))) { console.error('keys/ already holds a wallet. Move it away first if you really want a new one.'); process.exit(1); }
mkdirSync(KEYS, { recursive: true });
const sol = Keypair.generate(), pk = generatePrivateKey(), evm = privateKeyToAccount(pk);
writeFileSync(join(KEYS, 'solana.json'), JSON.stringify([...sol.secretKey]), { mode: 0o600 });
writeFileSync(join(KEYS, 'base.key'), pk, { mode: 0o600 });
writeFileSync(join(ROOT, 'data', 'wallet.json'), JSON.stringify({ solana: sol.publicKey.toBase58(), base: evm.address }, null, 1));
console.log(`The frog's wallet:\n  Solana ${sol.publicKey.toBase58()}\n  Base   ${evm.address}\nKeys are in keys/. Back them up somewhere safe; nothing else has a copy.`);
