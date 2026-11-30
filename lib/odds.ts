// lib/odds.ts — token odds from the peers' record (unchanged from r4).
//
// A row's launch odds are the mean of three smoothed rates: its category's
// token rate, its TVL band's token rate, and its age band's token rate.
// Each rate is smoothed with 10 phantom protocols at the base rate, so a
// thin band cannot claim 0% or 100%. Base rate: 54.9% of the snapshot's 758
// protocols have a token. Validated: AUC 0.799 full-fit, 0.742 / 0.759 on the
// two held-out slug halves. No candidate in r5/r6 beat it on held-out AUC
// (logistic regression, finer bands, chain band — all tied at 0.759), so the
// three-rate mean stays.

import { ageDays } from "./terms.ts";

export type ProtoLite = {
  slug: string;
  category: string | null;
  tvl_usd: number;
  listed_at: string | null;
  hasToken: boolean;
};

export function tvlBand(tvl: number): string {
  if (tvl < 1_000_000) return "<$1M";
  if (tvl < 10_000_000) return "$1-10M";
  if (tvl < 50_000_000) return "$10-50M";
  if (tvl < 250_000_000) return "$50-250M";
  return ">=$250M";
}

export function ageBand(listedAt: string | null, asOf: string): string {
  const a = ageDays(listedAt, asOf);
  if (a === null) return "unknown";
  if (a < 180) return "<180d";
  if (a < 365) return "180-365d";
  if (a < 1095) return "1-3y";
  return ">3y";
}

export function smoothRate(
  rows: ProtoLite[],
  keyFn: (p: ProtoLite) => string,
  base: number,
  strength = 10,
): Record<string, number> {
  const tot = new Map<string, [number, number]>();
  for (const p of rows) {
    const k = keyFn(p);
    if (!tot.has(k)) tot.set(k, [0, 0]);
    const v = tot.get(k)!;
    v[0] += 1;
    if (p.hasToken) v[1] += 1;
  }
  const out: Record<string, number> = {};
  for (const [k, v] of tot) out[k] = (v[1] + strength * base) / (v[0] + strength);
  return out;
}

export type OddsModel = {
  baseRate: number;
  catRate: Record<string, number>;
  tvlRate: Record<string, number>;
  ageRate: Record<string, number>;
  asOf: string;
};

export function fitOdds(rows: ProtoLite[], asOf: string): OddsModel {
  const base = rows.filter((p) => p.hasToken).length / rows.length;
  return {
    baseRate: base,
    catRate: smoothRate(rows, (p) => p.category ?? "Other", base),
    tvlRate: smoothRate(rows, (p) => tvlBand(p.tvl_usd), base),
    ageRate: smoothRate(rows, (p) => ageBand(p.listed_at, asOf), base),
    asOf,
  };
}

export function oddsFor(
  p: { category: string | null; tvl_usd: number; listed_at: string | null },
  model: OddsModel,
): number {
  const c = model.catRate[p.category ?? "Other"] ?? model.baseRate;
  const t = model.tvlRate[tvlBand(p.tvl_usd)] ?? model.baseRate;
  const a = model.ageRate[ageBand(p.listed_at, model.asOf)] ?? model.baseRate;
  return (c + t + a) / 3;
}

// Mann-Whitney AUC for the has-token label.
export function auc(rows: ProtoLite[], scoreFn: (p: ProtoLite) => number): number | null {
  const pos = rows.filter((p) => p.hasToken).map(scoreFn);
  const neg = rows.filter((p) => !p.hasToken).map(scoreFn);
  if (pos.length === 0 || neg.length === 0) return null;
  let wins = 0;
  let ties = 0;
  for (const a of pos) {
    for (const b of neg) {
      if (a > b) wins += 1;
      else if (a === b) ties += 1;
    }
  }
  return Math.round(((wins + 0.5 * ties) / (pos.length * neg.length)) * 10000) / 10000;
}

// Held-out AUC: split-half by slug order over ALL protocols; rates fitted on
// the train half only.
export function oddsAucSplit(rows: ProtoLite[], asOf: string): { aFitB: number | null; bFitA: number | null } {
  const sorted = [...rows].sort((a, b) => (a.slug < b.slug ? -1 : 1));
  const a = sorted.filter((_, i) => i % 2 === 0);
  const b = sorted.filter((_, i) => i % 2 === 1);
  const modelA = fitOdds(a, asOf);
  const modelB = fitOdds(b, asOf);
  return {
    aFitB: auc(b, (p) => oddsFor(p, modelA)),
    bFitA: auc(a, (p) => oddsFor(p, modelB)),
  };
}
