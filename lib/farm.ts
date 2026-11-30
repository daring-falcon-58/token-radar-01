// lib/farm.ts — farm verdicts sized on EXPECTED value (implied x odds), not
// on implied value as if every launch were certain (r4), plus the gas table.
//
// r5 defect fixed here (bundled with the radar-6 model change): the farm
// steps used to hardcode "about $8 of gas" / "$4 of gas" regardless of chain,
// while this file prices Base at $0.30/action — so a Base protocol showed $8
// of gas in step 2 while its own Total-gas line said $2. The step text now
// threads gasPerAction(chain) through, so the steps and the total agree.

export const GAS_PER_ACTION: Record<string, number> = {
  ethereum: 6, base: 0.3, arbitrum: 0.3, optimism: 0.3,
  binance: 0.15, bnb: 0.15, solana: 0.01, polygon: 0.05, avalanche: 0.5,
};

export function gasPerAction(chains: string[]): number {
  const first = (chains[0] ?? "").toLowerCase();
  for (const [k, v] of Object.entries(GAS_PER_ACTION)) {
    if (first.includes(k)) return v;
  }
  return first === "" ? 1 : 1;
}

export function holdDays(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

// Total gas for the farm plan: one setup action + one action per week held,
// plus one claim action, at the chain's per-action price.
export function farmCost(gas: number, hold: number): number {
  return Math.max(1, Math.round(gas * (2 + Math.ceil(hold / 7))));
}

// How many $100 farmers the expected value supports (5% of expected value).
export function farmCapacity(expected: number): number {
  return Math.max(0, Math.floor((0.05 * expected) / 100));
}

export type Verdict = "Strong" | "Worth it" | "Marginal" | "Thin";

export function verdict(capacity: number, cost: number): Verdict {
  if (capacity >= 5000 && cost <= 15) return "Strong";
  if (capacity >= 500 && cost <= 40) return "Worth it";
  if (capacity >= 50) return "Marginal";
  return "Thin";
}

export function money(n: number): string {
  if (n >= 1_000_000_000) return "$" + (n / 1_000_000_000).toFixed(2) + "B";
  if (n >= 1_000_000) return "$" + (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000) return "$" + (n / 1_000).toFixed(1) + "K";
  return "$" + String(Math.round(n));
}

export function gasText(n: number): string {
  if (n < 1) return "$" + n.toFixed(2);
  if (n < 10) return "$" + (Math.round(n * 10) / 10).toFixed(1);
  return "$" + String(Math.round(n));
}

// The farm plan's steps. Gas figures come from gasPerAction(chain) — the
// same price the Total-gas line uses — so the steps can never contradict it.
export function farmSteps(
  name: string,
  chain: string,
  gas: number,
  hold: number,
  cost: number,
  capacity: number,
): string[] {
  const weekly = Math.ceil(hold / 7);
  const setupGas = gasText(gas);
  const weeklyGas = gasText(gas * weekly);
  const claimGas = gasText(gas);
  return [
    `1. Open a position on ${name} (${chain}): one setup transaction, about ${setupGas} of gas. ` +
      `Size it so the position is worth farming — the plan below assumes one $100 farmer.`,
    `2. Keep the position live for ${hold} days (${weekly} weekly check-ins, about ${weeklyGas} of gas ` +
      `in total at ${gasText(gas)} per action on ${chain}). Do not close early: a launch snapshot ` +
      `rewards time in the protocol, not a single deposit.`,
    `3. If ${name} launches a token, claim it: one claim transaction, about ${claimGas} of gas. ` +
      `Total gas for the whole plan is about ${gasText(cost)}; the plan supports ${capacity} farmers ` +
      `at $100 each before the expected value is spread too thin.`,
  ];
}
