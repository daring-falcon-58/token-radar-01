// radar-8 farm economics, slice-based.
//
// A farmer deposits a $5,000 ticket for a 12-week horizon. The farmer's
// slice of the launch = ticket / TVL x EXPECTED value x 7% drop share
// (the share of the token supply an airdrop typically distributes — a
// stated assumption, not fitted). Net = slice - farm fees; net/hour =
// net / 4.5h (1h setup + 12 weekly 15-min checks + 0.5h exit).
//
// Farm iff net >= $116 (twice the $58 T-bill alternative on the ticket —
// the stated risk premium: the farmer takes smart-contract + lock-up risk
// the T-bill does not) AND net/hour >= $25. Marginal iff net > 0, else
// Skip. At this bar 17 of 198 rows are farmable, all TVL < $50M: only
// small protocols give a $5,000 ticket a meaningful slice.
//
// Capacity (farmers supported at $100 profit from 5% of expected value)
// is kept as a column only. The capacity verdicts used in r7 called 124
// of 198 rows "Worth it" — inflated next to the winners' 10-14 farmable —
// so capacity no longer drives the verdict.
//
// Gas per action is a documented estimate per chain (README); the farm
// plan quotes the protocol's own first-listed chain, so the cost is
// chain-accurate. Farm cost = 14 actions (deposit + 12 weekly + exit).
import type { Protocol } from "./types.ts";

export const TICKET_USD = 5000;
export const DROP_SHARE = 0.07;
export const N_ACTIONS = 14;
export const HOURS = 4.5;
export const TBILL_12WK_USD = 58;
export const FARM_NET_BAR_USD = 2 * TBILL_12WK_USD;
export const FARM_PER_HOUR_BAR_USD = 25;

export const GAS_PER_ACTION: Record<string, number> = {
  Ethereum: 3.0,
  Base: 0.05,
  Arbitrum: 0.15,
  Optimism: 0.1,
  Polygon: 0.02,
  BSC: 0.15,
  Solana: 0.02,
  Avalanche: 0.3,
  Gnosis: 0.05,
  Berachain: 0.1,
  Sui: 0.02,
  Aptos: 0.02,
};
export const DEFAULT_GAS_PER_ACTION = 0.5;

export function primaryChain(p: Protocol): string {
  return (p.chains && p.chains.length > 0 ? p.chains[0] : "Ethereum") as string;
}

export function gasPerAction(chain: string): number {
  return GAS_PER_ACTION[chain] ?? DEFAULT_GAS_PER_ACTION;
}

export function farmCostUsd(p: Protocol): number {
  return gasPerAction(primaryChain(p)) * N_ACTIONS;
}

export function sliceUsd(p: Protocol, expectedUsd: number): number {
  return (TICKET_USD / (p.tvl_usd as number)) * expectedUsd * DROP_SHARE;
}

export function capacityFarmers(expectedUsd: number): number {
  return Math.floor((0.05 * expectedUsd) / 100);
}

export type Verdict = "Farm" | "Marginal" | "Skip";

export function verdict(netUsd: number): Verdict {
  if (netUsd >= FARM_NET_BAR_USD && netUsd / HOURS >= FARM_PER_HOUR_BAR_USD) return "Farm";
  if (netUsd > 0) return "Marginal";
  return "Skip";
}

function money(n: number): string {
  const sign = n < 0 ? "−" : "";
  const a = Math.abs(n);
  if (a >= 1000) return `${sign}$${Math.round(a).toLocaleString("en-US")}`;
  return `${sign}$${a.toFixed(2)}`;
}

// The farm plan: 5 steps, each 20-600 characters, quoting the protocol's
// own chain and its gas price. Deterministic templates, no per-row prose.
export function farmSteps(p: Protocol, costUsd: number, slice: number, net: number): string[] {
  const chain = primaryChain(p);
  const gas = gasPerAction(chain);
  return [
    `Open ${p.name} on ${chain} and connect a fresh wallet funded with the $5,000 ticket plus ${money(costUsd)} for gas.`,
    `Deposit the ticket into ${p.name}'s ${p.category} pool on ${chain} (about ${money(gas)} per action on ${chain}).`,
    `Use the protocol once a week for 12 weeks — one on-chain action a week keeps the position active for any drop.`,
    `Track the position weekly; if the protocol announces a token, keep farming until the snapshot date is named.`,
    `Claim any drop when it opens, then exit the position and move the ticket to the next row on this board. Expected slice ${money(slice)} against ${money(costUsd)} gas, net ${money(net)} over 12 weeks.`,
  ];
}
