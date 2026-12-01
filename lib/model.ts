// lib/model.ts — board assembly (radar-7): watchlist + ALL rankable
// pre-token protocols (198 rows), ridge value + Platt odds + expected value +
// costed farm verdicts. Board rows use the harness gate's snake_case field
// names (implied_value_usd, tvl_usd, farm_steps, expected_value_usd) — the
// r6b gate_failed lesson: camelCase rows do not read.

import { ridgeRatio, type RidgeModel } from './ridge.ts';
import { ageDays, impliedValue } from './terms.ts';
import { farmCapacity, farmCost, farmSteps, gasPerAction, holdFor, verdict, type Verdict } from './farm.ts';

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export function isPre(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const EXCLUDED_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
]);
const CEX_BRAND = /^(binance|coinbase|bybit|kraken|bitget|okx|bitfinex|gemini)\b/i;

export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPre(p) || p.category === 'CEX' || VERSIONED.test(p.name)) return false;
  if (EXCLUDED_CATEGORIES.has(p.category)) return false;
  const words = p.name.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  if (words.includes('wrapped') || words.includes('staked') || words.includes('staking')) return false;
  if (CEX_BRAND.test(p.name)) return false;
  return true;
}

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string;
  chain: string;
  tvl_usd: number;
  change_7d: number | null;
  ageDays: number | null;
  implied_value_usd: number;
  ratio: number;
  growth: number;
  maturity: number;
  odds: number;
  rawOdds: number;
  expected_value_usd: number;
  verdict: Verdict;
  cost_usd: number;
  capacity: number;
  farm_steps: string[];
  watchlist: boolean;
}

export function buildBoard(
  protos: SnapshotProtocol[],
  watchlist: string[],
  ridge: RidgeModel,
  oddsFn: (p: SnapshotProtocol) => { odds: number; raw: number },
  asOf: Date,
): BoardRow[] {
  const bySlug = new Map(protos.map((p) => [p.slug, p]));
  const chosen = new Map<string, SnapshotProtocol>();
  for (const s of watchlist) {
    const p = bySlug.get(s);
    if (p) chosen.set(s, p);
  }
  for (const p of protos) {
    if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
  }
  const rows: BoardRow[] = [];
  for (const p of chosen.values()) {
    const ratio = ridgeRatio({ category: p.category, tvlUsd: p.tvl_usd }, ridge);
    const { implied, growth, maturity } = impliedValue(p.tvl_usd, ratio, p.change_7d, p.listed_at, asOf);
    const { odds, raw } = oddsFn(p);
    const expected = Math.max(1, Math.round(implied * odds));
    const age = ageDays(p.listed_at, asOf);
    const hold = holdFor(age);
    const gas = gasPerAction(p.chains);
    const cost = farmCost(gas, hold);
    const cap = farmCapacity(expected);
    rows.push({
      rank: 0,
      slug: p.slug,
      name: p.name,
      category: p.category,
      chain: p.chains[0] ?? '',
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      ageDays: age,
      implied_value_usd: implied,
      ratio,
      growth,
      maturity,
      odds: Math.round(odds * 1000) / 1000,
      rawOdds: Math.round(raw * 1000) / 1000,
      expected_value_usd: expected,
      verdict: verdict(cap, cost),
      cost_usd: cost,
      capacity: cap,
      farm_steps: farmSteps(p.name, p.chains[0] ?? 'its chain', gas, hold, cost),
      watchlist: watchlist.includes(p.slug),
    });
  }
  rows.sort((a, b) => b.implied_value_usd - a.implied_value_usd || (a.slug < b.slug ? -1 : 1));
  rows.forEach((r, i) => {
    r.rank = i + 1;
  });
  return rows;
}
