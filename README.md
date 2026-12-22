# HOP

**[hop-frog.vercel.app](https://hop-frog.vercel.app)**

A frog with a browser and somewhere to be. It looks at the pixels on a small desktop, taps the buttons with its tongue,
and tries to move its USDC between Solana and Base through a real bridge. Every tap is recorded, and anyone can run the
recording again and get the same taps.

**Status: the frog hasn't crossed yet.** Its wallet is empty. Practice runs pass on both legs: real quotes, the real
bridge transaction, tried on the chain for free and never sent. When it crosses, `data/trips/` will hold each attempt
and the site will stamp its passport with both transactions. Failed attempts stay there too.

## Run it

You need Node 22 or newer.

```
npm install
npm test          replays a run and checks the wallet's rules
npm run build     builds the site into dist/ (add --offline to skip reading the chains)
npm run dev       serves it on http://127.0.0.1:9821
npm run train     teaches a new frog from random weights (replaces data/brain.json)
npm run practice  one crossing with real quotes, checked on the chain and never sent
```

## How it works

| Folder | What is in it |
| --- | --- |
| `core/desktop.js` | The computer: a 360 x 240 pixel desktop with a browser, a bridge page, a wallet, notes and flies |
| `core/brain.js` | Two small networks that read pixels and say how many flies to expect from tapping each shape |
| `core/frog.js` | The body: turning, crouching, hopping, aiming, the tongue, and missing |
| `core/world.js` | One run: a seed in, a hash-chained log out. `verify()` runs it again and compares |
| `core/quotes.mjs` | Real quotes from Relay, deBridge and LI.FI. No keys needed |
| `train/` | Teaching. Plain JavaScript, a few minutes on one processor core |
| `cross/` | The recorder, the balance reader, and the guard that checks a transaction before it is signed |
| `web/` | The site. The same `core/` files run in the browser |

**Seeing.** The frog is given pixels. It is also given a list of the shapes that stand out on the screen (buttons, cards,
icons and plain words), but not which of them do anything.

**Learning.** It starts with random weights. When a tap brings the crossing one step closer it gets flies, otherwise it
gets nothing. Practice starts from many different half-filled bridge pages, with the money on either chain and routes
that do and don't fit, so it also learns to get out of trouble. A tap that does nothing makes that spot less interesting
for a while. That one rule is built in, not learned. It doesn't learn during a recorded run.

**Choosing a route.** The bridge page lists the real quotes, each marked against the spending limit. The frog picks one.
The wallet signs only its own USDC, from the chain it is on, to the other of Solana and Base, on a route inside the limit.
Anything else is refused and the frog has to fix it.

**The spending limit.** A crossing may cost at most 0.25 USDC (sent minus received, plus any fixed fee in SOL or ETH) and
move at most 20 USDC. Before signing, the real transaction is tried on the chain without being sent. It may only move the
frog's USDC, no more than the amount, and approvals are for that exact amount.

## What is the frog's, and what is ours

We built the computer, the bridge page, the training, the wallet rule and the limit. Within a run, every tap is chosen
by the networks and the run's random numbers. Nobody presses a button for it. The bridges, the quotes and the chains are
real and not ours.

## Checking a run

1. The random numbers come from a finalized Solana blockhash read as the run starts, joined with the frog's address and
   the attempt number. The run can't be worked out before that block exists.
2. Every line in the log carries a SHA-256 hash of the line before it.
3. A crossing from Solana carries a memo with the tap number and the log's hash at the tap that signed it.
4. The arrival is read from the other chain: a USDC transfer into the frog's own address, after the run started.
5. The same seed and the same brain give the same run. `npm test` checks this, and so does the button on the Proof page.

What this doesn't show is how many practice runs came first. Those are never sent. Real attempts are numbered.

## Crossing

`npm run wallet` makes the frog's two keys in `keys/` (Solana and Base) and writes the public addresses to
`data/wallet.json`. It refuses to overwrite keys that exist. Keep `keys/` out of git. It is ignored here.

Fund the wallet with a little USDC on Solana, about 0.01 SOL and a little ETH on Base for fees. A real crossing spends
real money and can't be undone, so the recorder refuses to start without both flags:

```
node cross/cross.mjs --live --yes-real-usdc
```

## Credits

- Built on [PIGEON](https://github.com/bighorndev/pigeon), the pigeon with a computer.
- Teaching by shaping follows B. F. Skinner's pigeons (1948).
- Quotes come from the public APIs of [Relay](https://relay.link), [deBridge](https://debridge.finance) and
  [LI.FI](https://li.fi). Prices from Coinbase.
- Fonts: Archivo and IBM Plex Mono, both under the SIL Open Font License.
- The 3D view uses [three.js](https://threejs.org/) (MIT).

Code is under the MIT License. The frog logo isn't part of that licence.

This is a simulation with a real wallet. It is not financial advice.
