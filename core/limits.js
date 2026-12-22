// The frog's spending limit. Fixed: the wallet checks every crossing against it, and so does the script that signs.
export const LIMIT = {
  fee: 0.25, //     USDC a crossing may cost: what leaves minus what arrives, as quoted
  most: 20, //      USDC it moves in one crossing, at most
  sol: 0.01, //     SOL a Solana transaction may use for fees and new accounts
  eth: 0.0002, //   ETH a Base transaction may use for gas
};
/** A route the wallet would sign: its fee is inside the limit. */
export const fits = (r) => !!r && r.fee <= LIMIT.fee && r.gets > 0;
/** Two decimals, the same in every engine. */
export const usd = (v) => (Math.round(v * 100) / 100).toFixed(2);
