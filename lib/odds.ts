// radar-8 odds: the peers' record, raw, no Platt.
//
//   odds(p) = mean(category rate, TVL-band rate, age-band rate)
//   each rate smoothed with 10 phantom protocols at the base rate 0.5488
//   over ALL 758 snapshot protocols (a protocol "has a token" when it is
//   not pre-token).
//
// Platt scaling was tested in the analysis (odds8.py) and DROPPED: it wins
// Brier (0.2124 vs 0.2267 5-fold) but stretches the top-row odds to 0.176
// for the largest watchlist protocols and the board range to 0.039-0.953.
// The raw record keeps the top rows at 0.41-0.64 and the board range at
// 0.342-0.686. The Brier cost (+0.014 5-fold, +0.049 walk-forward) is
// stated in the dossier, not hidden.
import type { Protocol } from "./types.ts";

export const ODDS_BASE = 0.5488;
export const ODDS_STRENGTH = 10;

const TVL_BANDS: Array<[number, number]> = [
  [0, 1e6],
  [1e6, 1e7],
  [1e7, 5e7],
  [5e7, 2.5e8],
  [2.5e8, Infinity],
];

const AGE_BANDS: Array<[number, number]> = [
  [0, 0.5],
  [0.5, 1],
  [1, 3],
  [3, 99],
];

export function ageYears(p: Protocol, asOf: { y: number; m: number; d: number }): number | null {
  if (!p.listed_at) return null;
  const [y, m, d] = p.listed_at.split("-").map((s) => parseInt(s, 10));
  const a = Date.UTC(asOf.y, asOf.m - 1, asOf.d);
  const b = Date.UTC(y!, m! - 1, d!);
  return (a - b) / 86400000 / 365;
}

export function isPreToken(p: Protocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

function tvlBand(tvl: number): number {
  for (let i = 0; i < TVL_BANDS.length; i++) {
    if (tvl >= TVL_BANDS[i]![0] && tvl < TVL_BANDS[i]![1]) return i;
  }
  return 4;
}

function ageBand(years: number | null): number {
  if (years === null) return 4;
  for (let i = 0; i < AGE_BANDS.length; i++) {
    if (years >= AGE_BANDS[i]![0] && years < AGE_BANDS[i]![1]) return i;
  }
  return 3;
}

function smoothRate(
  all: Protocol[],
  keyOf: (p: Protocol) => string | number,
  key: string | number,
): number {
  let n = 0;
  let k = 0;
  for (const p of all) {
    if (keyOf(p) === key) {
      n++;
      if (!isPreToken(p)) k++;
    }
  }
  return (k + ODDS_STRENGTH * ODDS_BASE) / (n + ODDS_STRENGTH);
}

export interface OddsParts {
  cat: number;
  tvl: number;
  age: number;
}

export function rawOdds(
  p: Protocol,
  all: Protocol[],
  asOf: { y: number; m: number; d: number },
): { odds: number; parts: OddsParts } {
  const cat = smoothRate(all, (r) => r.category, p.category);
  const tvl = smoothRate(all, (r) => tvlBand(r.tvl_usd ?? 0), tvlBand(p.tvl_usd ?? 0));
  const age = smoothRate(all, (r) => ageBand(ageYears(r, asOf)), ageBand(ageYears(p, asOf)));
  return { odds: (cat + tvl + age) / 3, parts: { cat, tvl, age } };
}
