// lib/farm.ts — costed farm economics (r4, unchanged in radar-7, plus the r5
// gas-text fix: step text quotes the chain's own gas price, never a hardcoded
// "$8/$4 of gas", so the steps can never contradict the Total-gas line).

export const GAS_PER_ACTION: Record<string, number> = {
  ethereum: 6,
  base: 0.3,
  arbitrum: 0.3,
  optimism: 0.3,
  binance: 0.15,
  bnb: 0.15,
  solana: 0.01,
  polygon: 0.05,
  avalanche: 0.5,
};

export function gasPerAction(chains: string[]): number {
  const first = (chains[0] ?? '').toLowerCase();
  for (const k of Object.keys(GAS_PER_ACTION)) {
    if (first.includes(k)) return GAS_PER_ACTION[k]!;
  }
  return 1;
}

export function holdFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** Total gas: one setup action + one action a week through the hold. */
export function farmCost(gas: number, holdDays: number): number {
  return Math.max(1, Math.round(gas * (2 + Math.ceil(holdDays / 7))));
}

/** Farmers supported at $100 profit each, sized on 5% of expected value. */
export function farmCapacity(expectedUsd: number): number {
  return Math.max(0, Math.floor((0.05 * expectedUsd) / 100));
}

export type Verdict = 'Strong' | 'Worth it' | 'Marginal' | 'Thin';

export function verdict(capacity: number, cost: number): Verdict {
  if (capacity >= 5000 && cost <= 15) return 'Strong';
  if (capacity >= 500 && cost <= 40) return 'Worth it';
  if (capacity >= 50) return 'Marginal';
  return 'Thin';
}

function money(x: number): string {
  return x % 1 === 0 ? `$${x}` : `$${x.toFixed(2)}`;
}

/** Three farm steps (gate: 3-12 steps of 20-600 chars each), chain-accurate gas. */
export function farmSteps(
  name: string,
  chain: string,
  gas: number,
  holdDays: number,
  cost: number,
): string[] {
  return [
    `Set up: bridge to ${chain} (about ${money(gas)} of gas) and connect a fresh wallet to ${name}; never farm from a main wallet.`,
    `Farm weekly: do one real action in ${name} (about ${money(gas)} of gas each) — supply, swap or stake in the app's main flow — for ${holdDays} days.`,
    `Exit: claim any points or token allocation ${name} offers, then withdraw; total gas about ${money(cost)} for the whole plan.`,
  ];
}
